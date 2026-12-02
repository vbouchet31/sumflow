/**
 * Filon éphémère (docs/objets/ephemeral-vein.md), drawn in chalk: the deposit square in
 * golden chalk, a golden wash, three sparkles and its number. Once placed, a chalk ring around
 * it wears away clockwise from the top as its time runs out (no clock on the board: the time
 * left is in its details), red in its last seconds.
 */
import { FONT_NUM } from '../../config/colors';
import { EPHEMERAL_VEIN, VEIN_CHALK } from '../../config/vein';
import { formatCompact } from '../../core/format';
import type { Camera } from '../camera';
import { chalkStroke } from '../chalk';
import { LOD } from '../lod';

/** A four-pointed sparkle centred at `(x, y)`. */
function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/**
 * Path along a rounded square (`x, y`, side `size`, corner radius `r`), from fraction `f0` to
 * `f1` of its perimeter, starting at the top centre and going clockwise.
 */
export function ringPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  r: number,
  f0: number,
  f1: number,
): void {
  const straight = size - 2 * r;
  const arc = (Math.PI * r) / 2;
  const total = 4 * straight + 4 * arc;
  // Sides and corners in order from the top centre: [x, y, dx, dy, length] for a side,
  // [cx, cy, start angle, length] for a corner.
  type Side = { k: 'l'; x: number; y: number; dx: number; dy: number; len: number };
  type Corner = { k: 'a'; cx: number; cy: number; a0: number; len: number };
  const parts: (Side | Corner)[] = [
    { k: 'l', x: x + size / 2, y, dx: 1, dy: 0, len: straight / 2 },
    { k: 'a', cx: x + size - r, cy: y + r, a0: -Math.PI / 2, len: arc },
    { k: 'l', x: x + size, y: y + r, dx: 0, dy: 1, len: straight },
    { k: 'a', cx: x + size - r, cy: y + size - r, a0: 0, len: arc },
    { k: 'l', x: x + size - r, y: y + size, dx: -1, dy: 0, len: straight },
    { k: 'a', cx: x + r, cy: y + size - r, a0: Math.PI / 2, len: arc },
    { k: 'l', x, y: y + size - r, dx: 0, dy: -1, len: straight },
    { k: 'a', cx: x + r, cy: y + r, a0: Math.PI, len: arc },
    { k: 'l', x: x + r, y, dx: 1, dy: 0, len: straight / 2 },
  ];
  const at = (d: number): [number, number] => {
    let rest = Math.min(Math.max(d, 0), total);
    for (const p of parts) {
      if (rest <= p.len) {
        if (p.k === 'l') return [p.x + p.dx * rest, p.y + p.dy * rest];
        const a = p.a0 + (r > 0 ? rest / r : 0);
        return [p.cx + Math.cos(a) * r, p.cy + Math.sin(a) * r];
      }
      rest -= p.len;
    }
    return [x + size / 2, y];
  };
  const steps = Math.max(8, Math.ceil(64 * (f1 - f0)));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const [px, py] = at((f0 + ((f1 - f0) * i) / steps) * total);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
}

export interface VeinDrawOptions {
  /** Its number; absent: none (the help picture). */
  value?: number | undefined;
  /** Share of its time left (1 just placed, 0 faded); absent: no ring (held, card, ghost). */
  left?: number | undefined;
  /** In its last seconds: the ring in red chalk. */
  warn?: boolean;
  /** Draw the number (false when zoomed out). */
  text?: boolean;
  alpha?: number;
  /** A colour washed over the picture (a blocked ghost). */
  tint?: string;
}

/** A vein in a 3×3 square of side `side` at `(x, y)` (screen pixels). */
export function drawVeinShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  opts: VeinDrawOptions = {},
): void {
  const s = side / 3;
  const inset = 0.08 * s;
  const size = side - 2 * inset;
  const r = 0.35 * s;
  const x0 = x + inset;
  const y0 = y + inset;
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.fillStyle = VEIN_CHALK.wash;
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, r);
  ctx.fill();
  if (opts.tint) {
    ctx.fillStyle = opts.tint;
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, r);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, r);
  chalkStroke(
    ctx,
    opts.left === undefined ? VEIN_CHALK.gold : VEIN_CHALK.outline,
    Math.max(1, 0.07 * s),
  );
  const glint = opts.warn ? VEIN_CHALK.warn : VEIN_CHALK.gold;
  ctx.fillStyle = glint;
  sparkle(ctx, x0 + 0.45 * s, y0 + 0.5 * s, 0.17 * s);
  sparkle(ctx, x0 + 0.42 * s, y0 + size - 0.5 * s, 0.11 * s);
  sparkle(ctx, x0 + size - 0.42 * s, y0 + 0.62 * s, 0.09 * s);
  if (opts.value !== undefined && opts.text !== false) {
    const text = formatCompact(opts.value);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fit = text.length >= 4 ? 0.85 : text.length === 3 ? 1.05 : 1.35;
    ctx.font = `700 ${fit * s}px ${FONT_NUM}`;
    ctx.fillStyle = VEIN_CHALK.text;
    ctx.fillText(text, x0 + size / 2, y0 + size / 2 + 0.05 * s);
  }
  if (opts.left !== undefined) {
    // The timer: a ring around the vein, worn away clockwise from the top.
    const o = 0.18 * s;
    const ox = x0 - o;
    const oy = y0 - o;
    const os = size + 2 * o;
    const or = r + o;
    ringPath(ctx, ox, oy, os, or, 0, 1);
    chalkStroke(ctx, VEIN_CHALK.worn, Math.max(1, 0.1 * s));
    const left = Math.min(1, Math.max(0, opts.left));
    if (left > 0) {
      ringPath(ctx, ox, oy, os, or, 1 - left, 1);
      chalkStroke(ctx, opts.warn ? VEIN_CHALK.warn : VEIN_CHALK.gold, Math.max(1.5, 0.12 * s));
    }
  }
  ctx.restore();
}

/** A placed vein on the board, with its timer ring. */
export function drawVeinBuilding(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  x: number,
  y: number,
  value: number | undefined,
  secondsLeft: number,
): void {
  const p = cam.worldToScreen(x, y);
  drawVeinShape(ctx, p.x, p.y, 3 * cam.scale, {
    value,
    left: secondsLeft / EPHEMERAL_VEIN.seconds,
    warn: secondsLeft <= EPHEMERAL_VEIN.warnSeconds,
    text: cam.zoom >= LOD.depositText,
  });
}
