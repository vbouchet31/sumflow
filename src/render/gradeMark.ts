/**
 * Editions on screen (issues 186 and 125). Two drawings, in pearly chalk for a brillante and
 * golden chalk for a légendaire:
 *
 * - the grade, a teacher's A+ or A++ circled by hand: the picture of the edition cards and
 *   tool, and the mark on the pictures of buildings (cards, build bar);
 * - the outline, chalk gone round a building of the map, with dust fizzing off it. The
 *   building itself is left as drawn.
 *
 * When the player applies an edition (`drawGrading`), the chalk goes round the building, the
 * grade is written in its middle, then rubbed off: only the outline stays.
 */
import { isBeaconType } from '../config/buildings';
import type { SpecialEdition } from '../config/cards';
import { EDITION_COLORS } from '../config/colors';
import { EDITION_OUTLINE, GRADING } from '../config/effects';
import { buildingSize } from '../sim/entities';
import type { Camera } from './camera';
import { type Graded, type Shape, outlineCorners, shapeOf } from './buildingOutline';
import { type Point, powderStroke } from './chalkPowder';
import type { DustBatch } from './dustBatch';
import { drawDust } from './editionDust';
import { editionGradient } from './editions';
import { pictureScale } from './pictures';

/** Radius of the grade on a building's picture, in tiles. */
export const GRADE_RADIUS = 0.36;
/** Its centre stands this far outside the corner of the building, in tiles. */
export const GRADE_OUT = 0.17;
/** Below this radius (pixels) letters are unreadable: a plain dot of the edition's chalk. */
export const GRADE_DOT_BELOW = 7;
const MIN_DOT = 2;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/** Progress of `t` between two times, 0..1. */
const between = (t: number, [from, to]: readonly [number, number]): number =>
  clamp01((t - from) / (to - from));
const smooth = (t: number): number => t * t * (3 - 2 * t);

// ---- the strokes ------------------------------------------------------------

/** A slightly bent line, in units of the grade's radius. */
function bent(a: Point, b: Point, bend: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    const k = Math.sin(u * Math.PI) * bend;
    out.push([
      a[0] + (b[0] - a[0]) * u - (b[1] - a[1]) * k,
      a[1] + (b[1] - a[1]) * u + (b[0] - a[0]) * k,
    ]);
  }
  return out;
}

const plus = (x: number, y: number, r: number): Point[][] => [
  bent([x - r, y + 0.02], [x + r, y - 0.03], 0.04),
  bent([x + 0.01, y - r], [x - 0.02, y + r], -0.04),
];

/** Strokes of the letters, in writing order, in units of the grade's radius. */
const LETTERS: Readonly<Record<SpecialEdition, Point[][]>> = {
  brillante: [
    bent([-0.23, -0.58], [-0.67, 0.49], 0.05),
    bent([-0.24, -0.59], [0.14, 0.49], -0.05),
    bent([-0.51, 0.13], [0.03, 0.07], 0.04),
    ...plus(0.52, -0.03, 0.24),
  ],
  legendaire: [
    bent([-0.42, -0.45], [-0.76, 0.39], 0.05),
    bent([-0.43, -0.46], [-0.14, 0.39], -0.05),
    bent([-0.63, 0.1], [-0.21, 0.05], 0.04),
    ...plus(0.14, -0.03, 0.17),
    ...plus(0.6, -0.05, 0.17),
  ],
};
const UNDERLINE = bent([-0.42, 0.62], [0.46, 0.54], -0.08);

/** The circle: a little more than one turn, not quite closed on itself. */
const RING: Point[] = Array.from({ length: 71 }, (_, i) => {
  const u = i / 70;
  const a = -0.8 + u * 1.12 * Math.PI * 2;
  const r = 1 + 0.045 * Math.sin(a * 2 + 1) + 0.13 * (u - 0.5);
  return [Math.cos(a) * r * 1.05, Math.sin(a) * r * 0.93];
});

/** The grade leans, as written in a hurry. */
const LEAN = -0.1;
function place(points: readonly Point[], x: number, y: number, r: number, lean = LEAN): Point[] {
  const c = Math.cos(lean) * r;
  const s = Math.sin(lean) * r;
  return points.map(([a, b]) => [x + a * c - b * s, y + a * s + b * c]);
}

/** How much of the grade is written, each part 0..1. */
export interface GradeProgress {
  ring: number;
  letters: number;
  underline: number;
}
const WRITTEN: GradeProgress = { ring: 1, letters: 1, underline: 1 };

/** Write the grade stroke by stroke, centred on (x, y). `slate`: wiped board behind it. */
function writeGrade(
  ctx: CanvasRenderingContext2D,
  edition: SpecialEdition,
  x: number,
  y: number,
  r: number,
  slate: boolean,
  p: GradeProgress,
): void {
  ctx.save();
  if (slate && p.ring > 0) {
    const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.15);
    const [red, green, blue] = [31, 42, 36];
    g.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0.92)`);
    g.addColorStop(0.75, `rgba(${red}, ${green}, ${blue}, 0.8)`);
    g.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
    ctx.save();
    ctx.globalAlpha *= p.ring;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const chalk = editionGradient(ctx, edition, x - r, y - r, 2 * r, 2 * r);
  const colors = EDITION_COLORS[edition];
  const light = ctx.createLinearGradient(x - r * 0.6, y, x + r * 0.6, y);
  colors.letters.forEach((c, i) => light.addColorStop(i / (colors.letters.length - 1), c));
  // Small: thicker strokes, less worn, to stay readable.
  const w = Math.max(1.5, r * (r < 24 ? 0.13 : 0.1));
  const wear = 0.36 * clamp01(0.3 + (r - 8) / 50);
  powderStroke(ctx, place(RING, x, y, r, 0), w, chalk, { seed: 5, upTo: p.ring, wear });
  const letters = LETTERS[edition];
  letters.forEach((points, i) => {
    powderStroke(ctx, place(points, x, y, r), w * 1.15, light, {
      seed: 20 + i,
      upTo: clamp01(p.letters * letters.length - i),
      wear: wear * 0.72,
    });
  });
  if (edition === 'legendaire')
    powderStroke(ctx, place(UNDERLINE, x, y, r), w * 0.8, chalk, {
      seed: 40,
      upTo: p.underline,
      wear,
    });
  ctx.restore();
}

// ---- bitmaps ----------------------------------------------------------------

interface Bitmap {
  canvas: HTMLCanvasElement;
  /** Side of the bitmap in CSS pixels. */
  w: number;
  h: number;
}
/** Bitmaps kept: the outlines of every shape, turn and edition on screen, and the grades. */
const MAX_BITMAPS = 160;
const bitmaps = new Map<string, Bitmap>();

/** Device pixels per CSS pixel of a context (at least one). */
function pixelRatio(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.max(1, Math.round(Math.hypot(m.a, m.b) * 4) / 4);
}

/** The bitmap `key` of `w` × `h` CSS pixels, drawn once by `draw`; the least used goes first. */
function bitmap(
  ctx: CanvasRenderingContext2D,
  key: string,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
): Bitmap | null {
  const dpr = pixelRatio(ctx);
  const id = `${key}|${dpr}`;
  let hit = bitmaps.get(id);
  if (hit) bitmaps.delete(id);
  else {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * dpr);
    canvas.height = Math.ceil(h * dpr);
    const c = canvas.getContext('2d');
    if (!c) return null;
    c.scale(dpr, dpr);
    draw(c);
    hit = { canvas, w: canvas.width / dpr, h: canvas.height / dpr };
  }
  bitmaps.set(id, hit);
  for (const [old, b] of bitmaps) {
    if (bitmaps.size <= MAX_BITMAPS) break;
    b.canvas.width = 0;
    bitmaps.delete(old);
  }
  return hit;
}

/** Sizes are rounded to steps of 6 %: a zoom gesture reuses the bitmaps, a little scaled. */
function step(size: number): number {
  return Math.pow(1.06, Math.round(Math.log(size) / Math.log(1.06)));
}

/**
 * The grade of `edition` centred on (x, y), `r` pixels in radius. `slate` wipes the board
 * behind it, for a grade written over something else.
 */
export function drawGradeMark(
  ctx: CanvasRenderingContext2D,
  edition: SpecialEdition,
  x: number,
  y: number,
  r: number,
  slate = true,
): void {
  if (r < GRADE_DOT_BELOW) {
    const dot = Math.max(MIN_DOT, r * 0.8);
    ctx.save();
    ctx.fillStyle = '#1f2a24';
    ctx.beginPath();
    ctx.arc(x, y, dot * 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = editionGradient(ctx, edition, x - dot, y - dot, 2 * dot, 2 * dot);
    ctx.beginPath();
    ctx.arc(x, y, dot, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const q = Math.max(GRADE_DOT_BELOW, step(r));
  const half = q * 1.35;
  const b = bitmap(ctx, `grade|${edition}|${q.toFixed(2)}|${slate}`, 2 * half, 2 * half, (c) =>
    writeGrade(c, edition, half, half, q, slate, WRITTEN),
  );
  if (!b) return;
  const k = r / q;
  ctx.drawImage(b.canvas, x - half * k, y - half * k, b.w * k, b.h * k);
}

// ---- on a building ----------------------------------------------------------

/**
 * Centre of the grade on a building's picture, in tiles from its top-left corner: just outside
 * that corner, clear of the port letters. The top-right one instead when an L has its notch
 * there, and on a balise (its number is at the top left).
 */
export function gradeCentre(b: Graded): { x: number; y: number } {
  const free = !shapeOf(b).tiles.some((t) => t.x === 0 && t.y === 0);
  const right = free || isBeaconType(b.type);
  return { x: right ? buildingSize(b.type, b.rot).w + GRADE_OUT : -GRADE_OUT, y: -GRADE_OUT };
}

/** Room round the shape in the outline's bitmaps, in tiles. */
const OUTLINE_PAD = 0.5;

/** The bitmap of one chalk line round `shape`, `s` pixels per tile. */
function lineBitmap(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  edition: SpecialEdition,
  line: { out: number; width: number },
  s: number,
): Bitmap | null {
  const pad = OUTLINE_PAD;
  const key = `line|${edition}|${shape.key}|${line.out}|${s.toFixed(2)}`;
  return bitmap(ctx, key, (shape.w + 2 * pad) * s, (shape.h + 2 * pad) * s, (c) => {
    c.translate(pad * s, pad * s);
    const corners = outlineCorners(shape.tiles, line.out);
    const points = corners.slice(1).flatMap((q, i) => {
      const a = corners[i] as Point;
      // Not quite straight, each side its own way.
      const wobble = (((i * 37) % 7) - 3) * 0.004;
      return bent([a[0] * s, a[1] * s], [q[0] * s, q[1] * s], wobble);
    });
    const chalk = editionGradient(c, edition, 0, 0, shape.w * s, shape.h * s);
    powderStroke(c, points, Math.max(1.6, line.width * s), chalk, {
      seed: 7,
      // Zoomed out, a worn line would vanish.
      wear: s < 18 ? 0.12 : 0.36,
    });
  });
}

/** The lines as they stay, in a single bitmap: this is the one drawn for every building. */
function drawSettledLines(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  settled: boolean,
): void {
  const s = settled ? step(cam.scale) : pictureScale(cam.scale, false);
  const shape = shapeOf(b);
  const pad = OUTLINE_PAD;
  const key = `settled|${edition}|${shape.key}|${s.toFixed(2)}`;
  const img = bitmap(ctx, key, (shape.w + 2 * pad) * s, (shape.h + 2 * pad) * s, (c) => {
    // Whole lines at a lower opacity: grain by grain, it would add up where they overlap.
    const add = (line: { out: number; width: number }, alpha: number): void => {
      const one = lineBitmap(c, shape, edition, line, s);
      c.globalAlpha = alpha;
      if (one) c.drawImage(one.canvas, 0, 0, one.w, one.h);
    };
    add(EDITION_OUTLINE.line, EDITION_OUTLINE.rest[edition]);
    if (edition === 'legendaire') add(EDITION_OUTLINE.secondLine, EDITION_OUTLINE.rest.second);
  });
  if (!img) return;
  const k = cam.scale / s;
  const p = cam.worldToScreen(b.x - pad, b.y - pad);
  ctx.drawImage(img.canvas, p.x, p.y, img.w * k, img.h * k);
}

/** The chalk going round the building, drawn up to the share `upTo` of the way. */
function drawOutline(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  line: { out: number; width: number },
  upTo: number,
): void {
  if (upTo <= 0) return;
  const s = step(cam.scale);
  const shape = shapeOf(b);
  const corners = outlineCorners(shape.tiles, line.out);
  const pad = OUTLINE_PAD;
  const img = lineBitmap(ctx, shape, edition, line, s);
  if (!img) return;
  const k = cam.scale / s;
  const p = cam.worldToScreen(b.x - pad, b.y - pad);
  ctx.save();
  if (upTo < 1) {
    // Uncover the sides already drawn.
    const o = cam.worldToScreen(b.x, b.y);
    const m = (line.width * 1.5 + 0.03) * cam.scale;
    const lens = corners.slice(1).map((q, i) => {
      const a = corners[i] as Point;
      return Math.abs(q[0] - a[0]) + Math.abs(q[1] - a[1]);
    });
    let left = upTo * lens.reduce((n, l) => n + l, 0);
    ctx.beginPath();
    for (const [i, len] of lens.entries()) {
      if (left <= 0) break;
      const a = corners[i] as Point;
      const q = corners[i + 1] as Point;
      const f = Math.min(1, left / len);
      left -= len;
      const x0 = o.x + a[0] * cam.scale;
      const y0 = o.y + a[1] * cam.scale;
      const x1 = x0 + (q[0] - a[0]) * f * cam.scale;
      const y1 = y0 + (q[1] - a[1]) * f * cam.scale;
      ctx.rect(
        Math.min(x0, x1) - m,
        Math.min(y0, y1) - m,
        Math.abs(x1 - x0) + 2 * m,
        Math.abs(y1 - y0) + 2 * m,
      );
    }
    ctx.clip();
  }
  ctx.drawImage(img.canvas, p.x, p.y, img.w * k, img.h * k);
  ctx.restore();
}

/** State of the writing at `age` milliseconds, every part 0..1. */
export function gradingAt(age: number): GradeProgress & {
  outline: number;
  second: number;
  pop: number;
  puff: number;
  settle: number;
} {
  const g = GRADING;
  return {
    outline: smooth(between(age, g.outline)),
    second: smooth(between(age, g.second)),
    ring: smooth(between(age, g.ring)),
    letters: between(age, g.letters),
    underline: between(age, g.underline),
    pop: between(age, g.pop),
    puff: between(age, g.puff),
    settle: smooth(between(age, g.settle)),
  };
}

/** The chalk lines round a building; `settle` 0 as just drawn, 1 as they stay. */
function drawEditionLines(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  settle: number,
  first = 1,
  second = 1,
): void {
  const rest = EDITION_OUTLINE.rest;
  ctx.save();
  ctx.globalAlpha = 1 + (rest[edition] - 1) * settle;
  drawOutline(ctx, cam, b, edition, EDITION_OUTLINE.line, first);
  if (edition === 'legendaire') {
    ctx.globalAlpha = 1 + (rest.second - 1) * settle;
    drawOutline(ctx, cam, b, edition, EDITION_OUTLINE.secondLine, second);
  }
  ctx.restore();
}

/**
 * A building of the map in an edition: its chalk outline and the dust fizzing off it. Without
 * `time` (reduced motion, ghosts), the outline alone. `settled`: the zoom is not changing.
 * `dust`: the frame's batch, drawn later with the rest of the dust (the map).
 */
export function drawBuildingEdition(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  time?: number,
  settled = true,
  dust?: DustBatch,
): void {
  drawSettledLines(ctx, cam, b, edition, settled);
  if (time !== undefined) drawDust(ctx, cam, b, edition, time, dust);
}

/**
 * An edition being applied, `age` milliseconds after the click: ends exactly on
 * `drawBuildingEdition`, which takes over.
 */
export function drawGrading(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  age: number,
  time?: number,
): void {
  const at = gradingAt(age);
  drawEditionLines(ctx, cam, b, edition, at.settle, at.outline, at.second);
  if (time !== undefined && at.settle > 0) {
    ctx.save();
    ctx.globalAlpha = at.settle;
    drawDust(ctx, cam, b, edition, time);
    ctx.restore();
  }

  // In the middle of the building, as large as it allows: it only passes.
  const { w, h } = buildingSize(b.type, b.rot);
  const p = cam.worldToScreen(b.x + w / 2, b.y + h / 2);
  const r = Math.min(GRADING.maxRadius, Math.min(w, h) * GRADING.radiusShare) * cam.scale;
  ctx.save();
  if (at.ring > 0 && at.settle < 1) {
    // It swells on the last stroke, and a little more while it is rubbed off.
    const k = 1 + GRADING.popScale * Math.sin(Math.PI * at.pop) + 0.12 * at.settle;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(k, k);
    ctx.globalAlpha = 1 - at.settle;
    if (r < GRADE_DOT_BELOW || at.underline >= 1) drawGradeMark(ctx, edition, 0, 0, r);
    else writeGrade(ctx, edition, 0, 0, r, true, at);
    ctx.restore();
  }
  // The chalk snaps on the last stroke: a few grains fly off the grade.
  if (at.puff > 0 && at.puff < 1) {
    const stops = EDITION_COLORS[edition].stops;
    const px = Math.max(1, 0.065 * cam.scale);
    ctx.globalAlpha = 0.9 * (1 - at.puff);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + 3;
      const far = r * (1 + (0.35 + ((i * 7 + 3) % 5) * 0.14) * smooth(at.puff));
      const fall = at.puff * at.puff * cam.scale * 0.2;
      ctx.fillStyle = stops[i % stops.length] as string;
      ctx.fillRect(
        p.x + Math.cos(a) * far - px / 2,
        p.y + Math.sin(a) * far + fall - px / 2,
        px,
        px,
      );
    }
  }
  ctx.restore();
}
