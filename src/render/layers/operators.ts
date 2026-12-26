import { BUILDINGS, isSpecial, operationOf } from '../../config/buildings';
import {
  BUILDING_COLORS,
  CHALK,
  COLORS,
  CYCLE_RING,
  FONT_NUM,
  PORT_MARK,
  SCAN_LIGHT,
  SPECIAL_ORNAMENT,
} from '../../config/colors';
import { type Rot, transformLocal } from '../../core/grid';
import {
  type DrawnOperator,
  PORT_MARK_SHAPE,
  type PortMark,
  portMarks,
  symbolAnchor,
} from '../portMarks';

export { type DrawnOperator, portLetter } from '../portMarks';
import type { SpecialEdition } from '../../config/cards';
import type { Camera } from '../camera';
import { chalkSquare, chalkStroke, dropPath, sketchRect, shade, tileSeed } from '../chalk';
import { editionFrame, type ScreenTile } from '../editions';
import { LOD } from '../lod';

export interface OperatorDrawOptions {
  alpha?: number;
  /** 0..1 white overlay strength (cycle-end flash). */
  flash?: number;
  /** Ghost tint instead of the building colour. */
  tint?: string;
  /** Mirrored building (mirror applied before the rotation). */
  mirror?: boolean;
  /** Drawn in the chalk of this edition (PLAN-recompenses §3.4). */
  edition?: SpecialEdition | undefined;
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
  /** Part of the ring drawn around the symbol, 0..1 (one turn per operation). Absent = idle. */
  ring?: number;
}

/** Glyph of a Trieur that has no filter to show (tool icon, card picture). */
export const SORTER_SYMBOL = '⑂';

/** Symbol in the centre: the operation's, or the Trieur's. */
export function centreSymbol(type: DrawnOperator): string {
  return type === 'sorter' ? SORTER_SYMBOL : operationOf(type).symbol;
}

/**
 * Draw an operator (PLAN §10.1): one rounded tile per footprint tile, inputs darker and
 * outputs lighter, symbol at the centre, and a chalk drop on each port tile (issue 97): dark
 * and pointing at the symbol for an input, light and pointing away for an output, with its
 * letter A/B/Q/R inside. Shape + symbol tell operators apart (§9.5).
 * A special building adds its ornament (inner frame, studs, ringed symbol); an edition, its
 * frame of pearly or golden chalk over the building's own colours.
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
  const inset = 0.06 * s;
  const edition = opts.tint ? undefined : opts.edition;
  const special = isSpecial(type);
  const drawn: ScreenTile[] = [];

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
    const seed = tileSeed(ox + p.x, oy + p.y);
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
  if (edition) editionFrame(ctx, edition, drawn, s);
  // The caller decides when it shows (the map hides it zoomed out, like the letters).
  if (opts.scan !== undefined && !opts.tint)
    drawScan(ctx, cam, type, ox, oy, rot, mirror, drawn, opts.scan);

  // Port drops: shapes from LOD.depositText, letters with the other text.
  const marks = opts.tint || cam.zoom < LOD.depositText ? [] : portMarks(type, rot, mirror);
  const text = cam.zoom >= LOD.buildingText;
  drawPortMarks(ctx, cam, ox, oy, marks, text, false);
  // The ×, − and ^ give out under their symbol: a smaller disc, drops hanging on it.
  const onOutput = marks.some((m) => m.size === 'symbol');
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
    const disc = onOutput ? PORT_MARK_SHAPE.discOnOutput : PORT_MARK_SHAPE.disc;
    ctx.arc(center.x, center.y, disc * s, 0, Math.PI * 2);
    ctx.fill();
    if (special) {
      ctx.strokeStyle = SPECIAL_ORNAMENT;
      ctx.lineWidth = Math.max(1, 0.05 * s);
      ctx.beginPath();
      ctx.arc(center.x, center.y, 0.44 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (onOutput) drawPortMarks(ctx, cam, ox, oy, marks, true, true);
    // Over the output drops that hang on the disc, so that the turn is never cut.
    if (opts.ring !== undefined) drawRing(ctx, center.x, center.y, disc * s, s, opts.ring);
    ctx.fillStyle = COLORS.text;
    const font = onOutput ? PORT_MARK_SHAPE.fontOnOutput : PORT_MARK_SHAPE.font;
    ctx.font = `700 ${font * s}px ${FONT_NUM}`;
    ctx.fillText(centreSymbol(type), center.x, center.y + 0.04 * s);
    if (opts.badge !== undefined)
      drawBadge(ctx, cam, type, ox, oy, rot, mirror, center, opts.badge);
  }

  drawFlash(ctx, cam, type, ox, oy, rot, mirror, inset, opts.flash);
  ctx.globalAlpha = 1;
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

/** Yellow chalk ring on the symbol's disc, clockwise from the top, over a faint full track. */
function drawRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  s: number,
  progress: number,
): void {
  ctx.strokeStyle = CYCLE_RING.track;
  ctx.lineWidth = Math.max(1, CYCLE_RING.trackWidth * s);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (progress <= 0.01) return;
  const top = -Math.PI / 2;
  ctx.beginPath();
  ctx.arc(x, y, r, top, top + Math.PI * 2 * Math.min(1, progress));
  chalkStroke(ctx, CYCLE_RING.color, Math.max(1.5, CYCLE_RING.width * s));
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
