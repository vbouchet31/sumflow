import { BUILDINGS, isSpecial, operationOf } from '../../config/buildings';
import {
  BUILDING_COLORS,
  CHALK,
  COLORS,
  FONT_NUM,
  SCAN_LIGHT,
  SPECIAL_ORNAMENT,
} from '../../config/colors';
import { DX, DY, type Rot, transformLocal } from '../../core/grid';
import { buildingSize, type OperatorType, portFaces } from '../../sim/entities';
import type { PortRole } from '../../config/buildings';
import type { SpecialEdition } from '../../config/cards';
import type { Camera } from '../camera';
import { chalkSquare, sketchRect, shade, tileSeed } from '../chalk';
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
   * Small pill on the output tile, away from the symbol: a Totaliseur's progress, « 2/5 »
   * (docs/objets/totalizer.md).
   */
  badge?: string;
  /**
   * Progress of the current cycle, 0..1: a band of light sweeps from the input side to the
   * output side (the Copieur, docs/objets/copier.md). Absent = idle, no band.
   */
  scan?: number;
}

/** Buildings drawn by `drawOperator`: the operators, and the Trieur (docs/objets/sorter.md). */
export type DrawnOperator = OperatorType | 'sorter';

/** Glyph of a Trieur that has no filter to show (tool icon, card picture). */
export const SORTER_SYMBOL = '⑂';

/** Letter written on a port tile, or null for none. The Trieur marks ✓ and ✗ only. */
export function portLetter(type: DrawnOperator, role: PortRole): string | null {
  if (type === 'sorter') return role === 'Q' ? '✓' : role === 'R' ? '✗' : null;
  // Copieur (docs/objets/copier.md): both outputs give the same copy, no letter.
  if (type === 'copier') return role === 'A' || role === 'B' ? role : null;
  return role === 'A' || role === 'B' || role === 'Q' || role === 'R' ? role : null;
}

/** Symbol in the centre: the operation's, or the Trieur's. */
export function centreSymbol(type: DrawnOperator): string {
  return type === 'sorter' ? SORTER_SYMBOL : operationOf(type).symbol;
}

/**
 * Draw an operator (PLAN §10.1): one rounded tile per footprint tile, inputs darker and
 * outputs lighter, letters A/B/Q/R on port tiles, symbol at the centre, port faces marked
 * (dark notch = input, light notch = output). Shape + symbol tell operators apart (§9.5).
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
  const size = buildingSize(type, rot);
  // Symbol anchor: centre of the box for full rectangles, the output tile for L shapes.
  let center = cam.worldToScreen(ox + size.w / 2, oy + size.h / 2);
  if (def.tiles.length < def.w * def.h) {
    const o = def.tiles.find((t) => t.role === 'O');
    if (o) {
      const p = transformLocal(o.x, o.y, def.w, def.h, rot, mirror);
      center = cam.worldToScreen(ox + p.x + 0.5, oy + p.y + 0.5);
    }
  }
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

  if (cam.zoom >= LOD.buildingText && !opts.tint) {
    // Port face notches.
    const len = 0.4 * s;
    const th = Math.max(1.5, 0.09 * s);
    for (const f of portFaces(type, ox, oy, rot, mirror)) {
      const c = cam.worldToScreen(f.x + 0.5 + DX[f.face] * 0.5, f.y + 0.5 + DY[f.face] * 0.5);
      const isIn = f.kind === 'A' || f.kind === 'B';
      ctx.fillStyle = isIn ? CHALK.notchIn : CHALK.mark;
      const back = inset + th / 2;
      const cx = c.x - DX[f.face] * back;
      const cy = c.y - DY[f.face] * back;
      if (DX[f.face] !== 0) ctx.fillRect(cx - th / 2, cy - len / 2, th, len);
      else ctx.fillRect(cx - len / 2, cy - th / 2, len, th);
    }

    // Letters on port tiles, pushed away from the centre so the symbol stays clear.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${0.34 * s}px ${FONT_NUM}`;
    for (const t of def.tiles) {
      const letter = portLetter(type, t.role);
      if (letter === null) continue;
      const p = transformLocal(t.x, t.y, def.w, def.h, rot, mirror);
      const tc = cam.worldToScreen(ox + p.x + 0.5, oy + p.y + 0.5);
      const vx = tc.x - center.x;
      const vy = tc.y - center.y;
      const len2 = Math.hypot(vx, vy) || 1;
      // Push letters away from a symbol at a tile corner; none needed when it sits on a tile.
      const push = def.tiles.length < def.w * def.h ? 0 : 0.14 * s;
      ctx.fillStyle = COLORS.text;
      ctx.fillText(letter, tc.x + (vx / len2) * push, tc.y + (vy / len2) * push);
    }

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
    ctx.arc(center.x, center.y, 0.36 * s, 0, Math.PI * 2);
    ctx.fill();
    if (special) {
      ctx.strokeStyle = SPECIAL_ORNAMENT;
      ctx.lineWidth = Math.max(1, 0.05 * s);
      ctx.beginPath();
      ctx.arc(center.x, center.y, 0.44 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.text;
    ctx.font = `700 ${0.62 * s}px ${FONT_NUM}`;
    ctx.fillText(centreSymbol(type), center.x, center.y + 0.04 * s);
    if (opts.badge !== undefined)
      drawBadge(ctx, cam, type, ox, oy, rot, mirror, center, opts.badge);
  }

  drawFlash(ctx, cam, type, ox, oy, rot, mirror, inset, opts.flash);
  ctx.globalAlpha = 1;
}

/** The `badge` pill on the output tile, pushed away from the symbol at the centre. */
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
  const x = tc.x + (vx / len) * 0.16 * s;
  const y = tc.y + (vy / len) * 0.16 * s;
  ctx.font = `700 ${0.3 * s}px ${FONT_NUM}`;
  const w = ctx.measureText(text).width + 0.18 * s;
  const h = 0.34 * s;
  ctx.fillStyle = CHALK.shadow;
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
