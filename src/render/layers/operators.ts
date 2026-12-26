import { BUILDINGS, isSpecial, operationOf } from '../../config/buildings';
import {
  BUILDING_COLORS,
  CHALK,
  COLORS,
  CYCLE_DISC,
  FONT_NUM,
  PORT_MARK,
  SCAN_LIGHT,
  SPECIAL_ORNAMENT,
} from '../../config/colors';
import { type Rot, rotatedSize, transformLocal } from '../../core/grid';
import {
  type DrawnOperator,
  PORT_MARK_SHAPE,
  type PortMark,
  portMarks,
  symbolAnchor,
} from '../portMarks';

export { type DrawnOperator, portLetter } from '../portMarks';
import type { Camera } from '../camera';
import { chalkSquare, dropPath, sketchRect, shade, tileSeed } from '../chalk';
import { LOD } from '../lod';
import { drawPicture } from '../pictures';

/** A tile of a building on screen: its top-left corner and side, in pixels. */
interface ScreenTile {
  x: number;
  y: number;
  s: number;
  /** Seed of its hand-drawn wobble. */
  seed: number;
}

export interface OperatorDrawOptions {
  alpha?: number;
  /** 0..1 white overlay strength (cycle-end flash). */
  flash?: number;
  /** Ghost tint instead of the building colour. */
  tint?: string;
  /** Mirrored building (mirror applied before the rotation). */
  mirror?: boolean;
  /** Text in the centre instead of the symbol (a Trieur's filter, « = 47 »). */
  label?: string;
  /**
   * Small pill on the output tile's outer edge: a Totaliseur's progress, « 2/5 »
   * (docs/objets/totalizer.md).
   */
  badge?: string;
  /**
   * Progress of the current cycle, 0..1: a band of light sweeps from the input side to the
   * output side (the Copieur, docs/objets/copier.md). Absent = idle, no band.
   */
  scan?: number;
  /** Part of the symbol's disc filled in, 0..1 (one turn per operation). Absent = idle. */
  fill?: number;
  /**
   * Only what is under the fill of the symbol's disc (`base`: tiles, drops, the disc) or over
   * it (`face`: the symbol and the drops hanging on it). Absent = everything.
   */
  layer?: 'base' | 'face';
  /** Zoom the level of detail follows; the camera's by default. */
  lodZoom?: number;
  /** Tile the wobble of the chalk is drawn from; `(ox, oy)` by default. */
  seedAt?: { x: number; y: number };
}

/** Glyph of a Trieur that has no filter to show (tool icon, card picture). */
export const SORTER_SYMBOL = '⑂';

/** From the edge of a tile to its outline, in tiles. */
const FRAME_INSET = 0.06;

/** Symbol in the centre: the operation's, or the Trieur's. */
export function centreSymbol(type: DrawnOperator): string {
  return type === 'sorter' ? SORTER_SYMBOL : operationOf(type).symbol;
}

/**
 * Draw an operator (PLAN §10.1): one rounded tile per footprint tile, inputs darker and
 * outputs lighter, symbol at the centre, and a chalk drop on each port tile (issue 97): dark
 * and pointing at the symbol for an input, light and pointing away for an output, with its
 * letter A/B/Q/R inside. Shape + symbol tell operators apart (§9.5).
 * A special building adds its ornament (inner frame, studs, ringed symbol). An edition is
 * marked by its outline, drawn over the building by the caller (`gradeMark.ts`).
 */
export function drawOperator(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: DrawnOperator,
  ox: number,
  oy: number,
  rot: Rot,
  opts: OperatorDrawOptions = {},
): void {
  const s = cam.scale;
  const mirror = opts.mirror === true;
  const def = BUILDINGS[type];
  const base = BUILDING_COLORS[type];
  // Symbol anchor: centre of the box for full rectangles, the output tile for L shapes.
  const anchor = symbolAnchor(type, rot, mirror);
  const center = cam.worldToScreen(ox + anchor.x, oy + anchor.y);
  ctx.globalAlpha = opts.alpha ?? 1;
  const inset = FRAME_INSET * s;
  const special = isSpecial(type);
  const drawn: ScreenTile[] = [];
  const zoom = opts.lodZoom ?? cam.zoom;
  const text = zoom >= LOD.buildingText;
  // Port drops: shapes from LOD.depositText, letters with the other text.
  const marks = opts.tint || zoom < LOD.depositText ? [] : portMarks(type, rot, mirror);
  // The ×, − and ^ give out under their symbol: a smaller disc, drops hanging on it.
  const onOutput = marks.some((m) => m.size === 'symbol');
  if (opts.layer === 'face') {
    if (text && opts.label === undefined)
      drawSymbol(ctx, cam, type, ox, oy, center, marks, onOutput);
    ctx.globalAlpha = 1;
    return;
  }

  const seedAt = opts.seedAt ?? { x: ox, y: oy };
  for (const t of def.tiles) {
    const p = transformLocal(t.x, t.y, def.w, def.h, rot, mirror);
    const sp = cam.worldToScreen(ox + p.x, oy + p.y);
    const isIn = t.role === 'A' || t.role === 'B';
    if (opts.tint) {
      // Ghost of an impossible placement: a plain wash of the warning colour.
      ctx.fillStyle = opts.tint;
      ctx.beginPath();
      ctx.roundRect(sp.x + inset, sp.y + inset, s - 2 * inset, s - 2 * inset, 0.18 * s);
      ctx.fill();
      continue;
    }
    const seed = tileSeed(seedAt.x + p.x, seedAt.y + p.y);
    const side = s - 2 * inset;
    // Inputs are coloured in darker than the body and the outputs.
    chalkSquare(
      ctx,
      sp.x + inset,
      sp.y + inset,
      side,
      seed,
      { wash: base, hatch: shade(base, isIn ? 0 : 0.25), outline: shade(base, 0.5) },
      { hatch: Math.max(1, 0.07 * s), outline: Math.max(1.5, 0.08 * s) },
    );
    if (special) drawOrnament(ctx, sp.x + inset, sp.y + inset, side, seed);
    drawn.push({ x: sp.x + inset, y: sp.y + inset, s: side, seed });
  }
  // The caller decides when it shows (the map hides it zoomed out, like the letters).
  if (opts.scan !== undefined && !opts.tint)
    drawScan(ctx, cam, type, ox, oy, rot, mirror, drawn, opts.scan);

  drawPortMarks(ctx, cam, ox, oy, marks, text, false);
  if (!text && onOutput) drawPortMarks(ctx, cam, ox, oy, marks, false, true);

  if (text && !opts.tint) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (opts.label !== undefined) {
      // A Trieur's filter on a dark pill, as wide as the text.
      ctx.font = `700 ${0.42 * s}px ${FONT_NUM}`;
      const w = ctx.measureText(opts.label).width + 0.24 * s;
      ctx.fillStyle = CHALK.shadow;
      ctx.beginPath();
      ctx.roundRect(center.x - w / 2, center.y - 0.28 * s, w, 0.56 * s, 0.28 * s);
      ctx.fill();
      ctx.fillStyle = COLORS.text;
      ctx.fillText(opts.label, center.x, center.y + 0.03 * s);
      drawFlash(ctx, cam, type, ox, oy, rot, mirror, inset, opts.flash);
      ctx.globalAlpha = 1;
      return;
    }

    // Operator symbol in a disc at the centre of the footprint box (ringed on a special one).
    ctx.fillStyle = CHALK.shadow;
    ctx.beginPath();
    const disc = discRadius(onOutput) * s;
    ctx.arc(center.x, center.y, disc, 0, Math.PI * 2);
    ctx.fill();
    if (opts.layer === 'base') {
      ctx.globalAlpha = 1;
      return;
    }
    if (opts.fill !== undefined) fillDisc(ctx, center.x, center.y, disc, opts.fill);
    drawSymbol(ctx, cam, type, ox, oy, center, marks, onOutput);
    if (opts.badge !== undefined)
      drawBadge(ctx, cam, type, ox, oy, rot, mirror, center, opts.badge);
  }

  drawFlash(ctx, cam, type, ox, oy, rot, mirror, inset, opts.flash);
  ctx.globalAlpha = 1;
}

/** Radius of the disc behind the symbol, in tiles. */
function discRadius(onOutput: boolean): number {
  return onOutput ? PORT_MARK_SHAPE.discOnOutput : PORT_MARK_SHAPE.disc;
}

/** The symbol at `center`, over its disc: ringed on a special one, with its output drops. */
function drawSymbol(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: DrawnOperator,
  ox: number,
  oy: number,
  center: { x: number; y: number },
  marks: readonly PortMark[],
  onOutput: boolean,
): void {
  const s = cam.scale;
  if (isSpecial(type)) {
    ctx.strokeStyle = SPECIAL_ORNAMENT;
    ctx.lineWidth = Math.max(1, 0.05 * s);
    ctx.beginPath();
    ctx.arc(center.x, center.y, 0.44 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (onOutput) drawPortMarks(ctx, cam, ox, oy, marks, true, true);
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const font = onOutput ? PORT_MARK_SHAPE.fontOnOutput : PORT_MARK_SHAPE.font;
  ctx.font = `700 ${font * s}px ${FONT_NUM}`;
  ctx.fillText(centreSymbol(type), center.x, center.y + 0.04 * s);
}

/** Different hands a building is drawn with: neighbours of a type do not look copied. */
export const DRAWN_HANDS = 6;

/** Which hand draws the building at `(x, y)`. */
export function drawnHand(x: number, y: number): number {
  return tileSeed(x, y) % DRAWN_HANDS;
}

/** Images of the film of the symbol's disc, one turn. */
const DISC_FRAMES = 72;

/**
 * An operator of the map: the same as `drawOperator`, from pictures drawn once. Only what
 * moves changes from one frame to the next: the disc filling up and the flash are films too.
 * Buildings of a type share their pictures, drawn by `DRAWN_HANDS` different hands.
 */
export function drawOperatorPictures(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: DrawnOperator,
  ox: number,
  oy: number,
  rot: Rot,
  opts: Pick<OperatorDrawOptions, 'flash' | 'mirror' | 'label' | 'badge' | 'fill'>,
  settled: boolean,
): void {
  const mirror = opts.mirror === true;
  const { label } = opts;
  const lodZoom = cam.zoom;
  const text = lodZoom >= LOD.buildingText;
  const { w, h } = rotatedSize(BUILDINGS[type].w, BUILDINGS[type].h, rot);
  const box = { x: ox, y: oy, w, h, pad: 0.1 };
  // The level of detail counts too: close to a threshold, two zooms share a scale.
  const lod = text ? 2 : lodZoom >= LOD.depositText ? 1 : 0;
  const shape = `${type}|${rot}|${mirror}|${lod}`;
  const hand = drawnHand(ox, oy);
  drawPicture(ctx, cam, settled, {
    ...box,
    // The filter of a Trieur may be wider than the building.
    pad: label === undefined ? box.pad : 1,
    key: `base|${shape}|${hand}|${label ?? ''}`,
    paint: (c, local) =>
      drawOperator(c, local, type, 0, 0, rot, {
        mirror,
        layer: 'base',
        lodZoom,
        seedAt: { x: hand * 64, y: 0 },
        ...(label === undefined ? {} : { label }),
      }),
  });
  if (text && label === undefined) {
    const anchor = symbolAnchor(type, rot, mirror);
    if (opts.fill !== undefined && opts.fill > 0) {
      const onOutput = portMarks(type, rot, mirror).some((m) => m.size === 'symbol');
      const r = discRadius(onOutput);
      const frame = Math.max(1, Math.round(Math.min(1, opts.fill) * DISC_FRAMES));
      drawPicture(ctx, cam, settled, {
        key: `disc|${r}|${frame}`,
        x: ox,
        y: oy,
        dx: anchor.x - r,
        dy: anchor.y - r,
        w: 2 * r,
        h: 2 * r,
        pad: 0.03,
        paint: (c, local) =>
          fillDisc(c, ...point(local, r, r), r * local.scale, frame / DISC_FRAMES),
      });
    }
    drawPicture(ctx, cam, settled, {
      ...box,
      key: `face|${shape}`,
      paint: (c, local) =>
        drawOperator(c, local, type, 0, 0, rot, { mirror, layer: 'face', lodZoom }),
    });
    if (opts.badge !== undefined) {
      const center = cam.worldToScreen(ox + anchor.x, oy + anchor.y);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawBadge(ctx, cam, type, ox, oy, rot, mirror, center, opts.badge);
    }
  }
  if (opts.flash !== undefined && opts.flash > 0) {
    ctx.globalAlpha = opts.flash;
    drawPicture(ctx, cam, settled, {
      ...box,
      key: `flash|${type}|${rot}|${mirror}`,
      paint: (c, local) =>
        drawFlash(c, local, type, 0, 0, rot, mirror, FRAME_INSET * local.scale, 1),
    });
    ctx.globalAlpha = 1;
  }
}

function point(cam: Camera, x: number, y: number): [number, number] {
  const p = cam.worldToScreen(x, y);
  return [p.x, p.y];
}

/**
 * The drops of `marks` for a building whose top-left tile is `(ox, oy)`: those under the
 * symbol when `symbol`, the others otherwise. Letters only when `text`.
 */
function drawPortMarks(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  ox: number,
  oy: number,
  marks: readonly PortMark[],
  text: boolean,
  symbol: boolean,
): void {
  const s = cam.scale;
  for (const m of marks) {
    if ((m.size === 'symbol') !== symbol) continue;
    const c = cam.worldToScreen(ox + m.x, oy + m.y);
    drawPortDrop(ctx, c.x, c.y, m, PORT_MARK_SHAPE[m.size].r * s, {
      rim: text ? Math.max(0.8, (m.input ? 0.035 : 0.03) * s) : 0,
      font: text ? 0.3 * s : 0,
    });
  }
}

/**
 * One port drop of radius `r` centred on `(x, y)`, coloured for an input or an output. A
 * thin edge when `rim` > 0: light around a dark drop, dark around a light one hanging on the
 * symbol's disc. Its letter, upright, when `font` > 0.
 */
export function drawPortDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  m: PortMark,
  r: number,
  style: { rim: number; font: number },
): void {
  dropPath(ctx, x, y, r, m.angle, PORT_MARK_SHAPE[m.size].tip);
  ctx.fillStyle = m.input ? PORT_MARK.inFill : PORT_MARK.outFill;
  ctx.fill();
  if (style.rim > 0 && (m.input || m.size === 'symbol')) {
    ctx.strokeStyle = m.input ? PORT_MARK.inRim : PORT_MARK.outRim;
    ctx.lineWidth = style.rim;
    ctx.stroke();
  }
  if (style.font > 0 && m.letter !== null) {
    ctx.fillStyle = m.input ? PORT_MARK.inInk : PORT_MARK.outInk;
    ctx.font = `700 ${style.font}px ${FONT_NUM}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.letter, x, y + style.font * 0.07);
  }
}

/** The `badge` pill on the output tile's outer edge, away from the symbol at the centre. */
function drawBadge(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: DrawnOperator,
  ox: number,
  oy: number,
  rot: Rot,
  mirror: boolean,
  center: { x: number; y: number },
  text: string,
): void {
  const s = cam.scale;
  const def = BUILDINGS[type];
  const o = def.tiles.find((t) => t.role === 'O');
  if (!o) return;
  const p = transformLocal(o.x, o.y, def.w, def.h, rot, mirror);
  const tc = cam.worldToScreen(ox + p.x + 0.5, oy + p.y + 0.5);
  const vx = tc.x - center.x;
  const vy = tc.y - center.y;
  const len = Math.hypot(vx, vy) || 1;
  // On the tile's outer edge, astride the frame: the middle of the tile holds the output drop.
  const x = tc.x + (vx / len) * 0.5 * s;
  const y = tc.y + (vy / len) * 0.5 * s;
  ctx.font = `700 ${0.3 * s}px ${FONT_NUM}`;
  const w = ctx.measureText(text).width + 0.18 * s;
  const h = 0.34 * s;
  // Nearly opaque, so the frame line does not show through the digits.
  ctx.fillStyle = PORT_MARK.badge;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.fillText(text, x, y + 0.02 * s);
}

/**
 * The Copieur's band of light at `progress` (0 = input side, 1 = output side), across the
 * whole footprint, clipped to its tiles. Drawn under the notches, letters and symbol.
 */
function drawScan(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: DrawnOperator,
  ox: number,
  oy: number,
  rot: Rot,
  mirror: boolean,
  tiles: readonly ScreenTile[],
  progress: number,
): void {
  const s = cam.scale;
  const def = BUILDINGS[type];
  // A point of the footprint in rotation 0 (continuous, in tiles) on the screen: the tile
  // transform is affine, so it maps tile centres and any point alike.
  const at = (x: number, y: number): { x: number; y: number } => {
    const p = transformLocal(x - 0.5, y - 0.5, def.w, def.h, rot, mirror);
    return cam.worldToScreen(ox + p.x + 0.5, oy + p.y + 0.5);
  };
  const y = Math.min(1, Math.max(0, progress)) * def.h;
  const half = 0.16;
  const a = at(0, y - half);
  const b = at(def.w, y + half);
  const from = at(def.w / 2, y - half);
  const to = at(def.w / 2, y + half);
  ctx.save();
  ctx.beginPath();
  for (const t of tiles) ctx.roundRect(t.x, t.y, t.s, t.s, 0.18 * s);
  ctx.clip();
  const g = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
  g.addColorStop(0, `rgba(${SCAN_LIGHT}, 0)`);
  g.addColorStop(0.5, `rgba(${SCAN_LIGHT}, 0.8)`);
  g.addColorStop(1, `rgba(${SCAN_LIGHT}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  const l0 = at(0, y);
  const l1 = at(def.w, y);
  ctx.strokeStyle = `rgba(${SCAN_LIGHT}, 0.9)`;
  ctx.lineWidth = Math.max(1, 0.05 * s);
  ctx.beginPath();
  ctx.moveTo(l0.x, l0.y);
  ctx.lineTo(l1.x, l1.y);
  ctx.stroke();
  ctx.restore();
}

/** The symbol's disc of radius `r` filled in light yellow, clockwise from the top. */
function fillDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  progress: number,
): void {
  if (progress <= 0) return;
  const alpha = ctx.globalAlpha;
  const top = -Math.PI / 2;
  ctx.globalAlpha = alpha * CYCLE_DISC.alpha;
  ctx.fillStyle = CYCLE_DISC.color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, top, top + Math.PI * 2 * Math.min(1, progress));
  ctx.fill();
  ctx.globalAlpha = alpha;
}

/** White overlay of a cycle end, `flash` ∈ 0..1. */
function drawFlash(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: DrawnOperator,
  ox: number,
  oy: number,
  rot: Rot,
  mirror: boolean,
  inset: number,
  flash: number | undefined,
): void {
  if (!flash || flash <= 0) return;
  const s = cam.scale;
  const def = BUILDINGS[type];
  ctx.fillStyle = `rgba(242, 239, 230, ${0.35 * flash})`;
  for (const t of def.tiles) {
    const p = transformLocal(t.x, t.y, def.w, def.h, rot, mirror);
    const sp = cam.worldToScreen(ox + p.x, oy + p.y);
    ctx.beginPath();
    ctx.roundRect(sp.x + inset, sp.y + inset, s - 2 * inset, s - 2 * inset, 0.18 * s);
    ctx.fill();
  }
}

/**
 * Ornament of a special building on one of its tiles (`x, y, side`: the tile outline): a
 * second frame inside the outline and a stud in each corner, like an old carved tablet.
 */
export function drawOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  seed: number,
): void {
  const inner = side * 0.16;
  const lw = Math.max(1, side * 0.035);
  sketchRect(
    ctx,
    x + inner,
    y + inner,
    side - 2 * inner,
    side - 2 * inner,
    seed ^ 0x2f,
    SPECIAL_ORNAMENT,
    lw,
  );
  const r = Math.max(0.8, side * 0.045);
  const d = side * 0.08;
  ctx.fillStyle = SPECIAL_ORNAMENT;
  ctx.beginPath();
  for (const [cx, cy] of [
    [x + d, y + d],
    [x + side - d, y + d],
    [x + d, y + side - d],
    [x + side - d, y + side - d],
  ] as const) {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.fill();
}
