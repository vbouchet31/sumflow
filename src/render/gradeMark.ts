/**
 * The mark of an edition (issues 186 and 125): a teacher's grade in chalk, circled by hand,
 * A+ in pearly chalk for a brillante and A++, underlined, in golden chalk for a légendaire.
 * The same drawing is the picture of the edition cards and tool, and the sign written at the
 * corner of a building in that edition, on the map, its ghosts and its pictures. The building
 * itself is left as drawn.
 *
 * When the player applies an edition, the grade is written (`drawGrading`): the chalk goes
 * round the building, the grade is circled, then the outline fades and only the grade stays.
 */
import { BUILDINGS, type BuildingType, isBeaconType } from '../config/buildings';
import type { SpecialEdition } from '../config/cards';
import { EDITION_COLORS } from '../config/colors';
import { GRADING } from '../config/effects';
import { type Rot, transformLocal } from '../core/grid';
import { buildingSize } from '../sim/entities';
import type { Camera } from './camera';
import { type Point, powderStroke } from './chalkPowder';
import { drawEditionSparkle, editionGradient } from './editions';

/** Radius of the grade written on a building, in tiles. */
export const GRADE_RADIUS = 0.36;
/**
 * Its centre stands this far outside the corner of the building, in tiles: the numbers waiting
 * on a belt that enters the corner tile do not cover it.
 */
export const GRADE_OUT = 0.17;
/** Below this radius (pixels) letters are unreadable: a plain dot of the edition's chalk. */
export const GRADE_DOT_BELOW = 7;
/** The dot never gets smaller than this, so that editions are still found zoomed out. */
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
/** Bitmaps kept: a few zooms of both grades, and the outlines being drawn. */
const MAX_BITMAPS = 32;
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

/** What is needed of a building to grade it. */
export interface Graded {
  type: BuildingType;
  x: number;
  y: number;
  rot: Rot;
  mirror?: boolean | undefined;
}

/** Tiles of a building, from its top-left corner. */
function footprint(b: Graded): { x: number; y: number }[] {
  const def = BUILDINGS[b.type];
  return def.tiles.map((t) => transformLocal(t.x, t.y, def.w, def.h, b.rot, b.mirror === true));
}

/**
 * Centre of the grade, in tiles from the building's top-left corner: just outside its
 * top-left corner, clear of the port letters. The top-right one instead when an L has its
 * notch there (a belt comes through it), and on a balise (its number is at the top left).
 */
export function gradeCentre(b: Graded): { x: number; y: number } {
  const free = !footprint(b).some((t) => t.x === 0 && t.y === 0);
  const right = free || isBeaconType(b.type);
  return { x: right ? buildingSize(b.type, b.rot).w + GRADE_OUT : -GRADE_OUT, y: -GRADE_OUT };
}

/** The grade at the corner of a building on the map. */
export function drawBuildingGrade(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
): void {
  const c = gradeCentre(b);
  const p = cam.worldToScreen(b.x + c.x, b.y + c.y);
  drawGradeMark(ctx, edition, p.x, p.y, GRADE_RADIUS * cam.scale);
}

/**
 * Corners of the building's outline, clockwise from its top-left one, pushed `out` tiles
 * outward (in tiles from its top-left corner). The first corner is repeated at the end.
 */
export function outlineCorners(tiles: readonly { x: number; y: number }[], out: number): Point[] {
  const has = new Set(tiles.map((t) => `${t.x},${t.y}`));
  const next = new Map<string, Point>();
  for (const { x, y } of tiles) {
    if (!has.has(`${x},${y - 1}`)) next.set(`${x},${y}`, [x + 1, y]);
    if (!has.has(`${x + 1},${y}`)) next.set(`${x + 1},${y}`, [x + 1, y + 1]);
    if (!has.has(`${x},${y + 1}`)) next.set(`${x + 1},${y + 1}`, [x, y + 1]);
    if (!has.has(`${x - 1},${y}`)) next.set(`${x},${y + 1}`, [x, y]);
  }
  const first = [...tiles].sort((a, b) => a.y - b.y || a.x - b.x)[0];
  if (!first) return [];
  const loop: Point[] = [];
  let at: Point = [first.x, first.y];
  do {
    loop.push(at);
    at = next.get(`${at[0]},${at[1]}`) ?? [first.x, first.y];
  } while ((at[0] !== first.x || at[1] !== first.y) && loop.length < 100);
  const corners: Point[] = [];
  loop.forEach((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length] as Point;
    const b = loop[(i + 1) % loop.length] as Point;
    const [ix, iy] = [p[0] - a[0], p[1] - a[1]];
    const [ox, oy] = [b[0] - p[0], b[1] - p[1]];
    if (ix === ox && iy === oy) return;
    // Clockwise with y down: the outside of an edge (dx, dy) is on its left, (dy, -dx).
    corners.push([p[0] + (iy + oy) * out, p[1] - (ix + ox) * out]);
  });
  return corners[0] ? [...corners, corners[0]] : [];
}

/** Point at the share `u` of the way round `corners`. */
function along(corners: readonly Point[], u: number): Point {
  const lens = corners.slice(1).map((b, i) => {
    const a = corners[i] as Point;
    return Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
  });
  let d = u * lens.reduce((n, l) => n + l, 0);
  for (const [i, len] of lens.entries()) {
    const a = corners[i] as Point;
    const b = corners[i + 1] as Point;
    if (d <= len) return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
    d -= len;
  }
  return corners[corners.length - 1] ?? [0, 0];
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
  const corners = outlineCorners(footprint(b), line.out);
  const size = buildingSize(b.type, b.rot);
  const pad = 0.5;
  const key = `outline|${edition}|${b.type}|${b.rot}|${b.mirror === true}|${line.out}|${s.toFixed(2)}`;
  const img = bitmap(ctx, key, (size.w + 2 * pad) * s, (size.h + 2 * pad) * s, (c) => {
    c.translate(pad * s, pad * s);
    const points = corners.slice(1).flatMap((q, i) => {
      const a = corners[i] as Point;
      // Not quite straight, each side its own way.
      const wobble = (((i * 37) % 7) - 3) * 0.004;
      return bent([a[0] * s, a[1] * s], [q[0] * s, q[1] * s], wobble);
    });
    const chalk = editionGradient(c, edition, 0, 0, size.w * s, size.h * s);
    powderStroke(c, points, Math.max(1.4, line.width * s), chalk, { seed: 7, wear: 0.4 });
  });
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
  glint: number;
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
    glint: between(age, g.glint),
    settle: smooth(between(age, g.settle)),
  };
}

/**
 * An edition being applied, `age` milliseconds after the click: ends exactly on
 * `drawBuildingGrade`, which takes over.
 */
export function drawGrading(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  age: number,
): void {
  const at = gradingAt(age);
  const s = cam.scale;
  const colors = EDITION_COLORS[edition];
  ctx.save();
  if (at.settle < 1) {
    ctx.globalAlpha = 1 - at.settle;
    drawOutline(ctx, cam, b, edition, GRADING.line, at.outline);
    if (edition === 'legendaire') drawOutline(ctx, cam, b, edition, GRADING.secondLine, at.second);
    ctx.globalAlpha = 1;
  }

  // Written larger, then it settles. Same strokes throughout: only the scale changes.
  const c = gradeCentre(b);
  const p = cam.worldToScreen(b.x + c.x, b.y + c.y);
  const r = GRADE_RADIUS * s;
  const swell = 1 + (GRADING.scale - 1) * (1 - at.settle);
  const k = swell * (1 + GRADING.popScale * Math.sin(Math.PI * at.pop));
  if (at.ring > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(k, k);
    if (r < GRADE_DOT_BELOW) {
      ctx.globalAlpha = at.ring;
      drawGradeMark(ctx, edition, 0, 0, r);
    } else if (at.underline < 1) writeGrade(ctx, edition, 0, 0, r, true, at);
    else drawGradeMark(ctx, edition, 0, 0, r);
    ctx.restore();
  }

  // The chalk snaps on the last stroke: a few grains fly off the grade.
  if (at.puff > 0 && at.puff < 1) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + 3;
      const far = (0.45 + ((i * 7 + 3) % 5) * 0.12) * s * smooth(at.puff);
      const size = Math.max(1, 0.055 * s);
      ctx.globalAlpha = 0.9 * (1 - at.puff);
      ctx.fillStyle = colors.stops[i % colors.stops.length] as string;
      ctx.fillRect(
        p.x + Math.cos(a) * far - size / 2,
        p.y + Math.sin(a) * far + at.puff * at.puff * s * 0.25 - size / 2,
        size,
        size,
      );
    }
  }

  // A glint runs once round the outline.
  if (at.glint > 0 && at.glint < 1) {
    const corners = outlineCorners(footprint(b), GRADING.line.out);
    for (let i = 0; i < 3; i++) {
      const u = at.glint - i * 0.035;
      if (u <= 0) continue;
      const q = along(corners, u);
      const g = cam.worldToScreen(b.x + q[0], b.y + q[1]);
      ctx.globalAlpha = 1 - i * 0.3;
      drawEditionSparkle(ctx, g.x, g.y, s * (0.2 - i * 0.04), i ? colors.outline : '#ffffff');
    }
  }
  ctx.restore();
}
