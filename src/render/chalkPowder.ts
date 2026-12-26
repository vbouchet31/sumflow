/**
 * Strokes made of chalk powder, for the few drawings that must look written on the board (the
 * grade of an edition, `gradeMark.ts`). The usual strokes (`chalk.ts`) are lines: here every
 * stroke is stamped grain by grain, denser in its middle, ragged at its edges, with gaps where
 * the slate does not catch the chalk. Too slow for a whole map every frame: what stays on
 * screen is drawn once in a bitmap by the caller.
 */
import { hash01, rng } from './chalk';

export type Point = readonly [x: number, y: number];

export interface PowderOptions {
  seed: number;
  /** Share of the stroke drawn, 0..1 from its start (a stroke being written). */
  upTo?: number;
  /** Wear: 0 = full chalk, 0.5 = half of it did not catch. */
  wear?: number;
  /** Loose grains beside the stroke, per stroke width of length. */
  loose?: number;
}

/** Grain of the slate at a point (pixels), 0..1: soft patches and finer speckle. */
function slate(x: number, y: number): number {
  const patch = (size: number): number => {
    const u = x / size;
    const v = y / size;
    const a = Math.floor(u);
    const b = Math.floor(v);
    const fu = u - a;
    const fv = v - b;
    const top = hash01(a, b) * (1 - fu) + hash01(a + 1, b) * fu;
    const bottom = hash01(a, b + 1) * (1 - fu) + hash01(a + 1, b + 1) * fu;
    return top * (1 - fv) + bottom * fv;
  };
  return patch(2.6) * 0.55 + patch(1.1) * 0.45;
}

/** Stamp a stroke of width `w` along `points` (pixels). Keeps the context's opacity. */
export function powderStroke(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  w: number,
  color: string | CanvasGradient,
  opts: PowderOptions,
): void {
  const upTo = opts.upTo ?? 1;
  const wear = opts.wear ?? 0.36;
  if (upTo <= 0 || points.length < 2) return;
  const legs: { a: Point; b: Point; from: number; len: number }[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    legs.push({ a, b, from: total, len });
    total += len;
  }
  const r = rng(opts.seed);
  const dot = Math.max(0.55, w * 0.085);
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.fillStyle = color;
  let i = 0;
  for (let d = 0; d <= total * upTo; d += dot * 0.62) {
    while (i < legs.length - 1 && d > (legs[i + 1]?.from ?? Infinity)) i++;
    const leg = legs[i];
    if (!leg) break;
    const t = (d - leg.from) / leg.len;
    const ux = (leg.b[0] - leg.a[0]) / leg.len;
    const uy = (leg.b[1] - leg.a[1]) / leg.len;
    const x = leg.a[0] + ux * leg.len * t;
    const y = leg.a[1] + uy * leg.len * t;
    // The hand presses unevenly, and lighter where the stroke starts and ends.
    const p = d / total;
    const press =
      (0.82 + 0.18 * Math.sin(p * 9 + opts.seed)) * Math.min(1, 0.55 + p * 8, 0.45 + (1 - p) * 6);
    const width = w * press;
    const grains = Math.max(3, Math.ceil((width / dot) * 1.05));
    for (let j = 0; j < grains; j++) {
      const across = (r() + r() - 1) * (0.92 + 0.1 * r());
      const strength = r();
      const size = dot * (0.7 + 0.7 * r());
      const gx = x - uy * across * width * 0.625;
      const gy = y + ux * across * width * 0.625;
      if (slate(gx, gy) < wear + Math.abs(across) * 0.16) continue;
      ctx.globalAlpha = alpha * (0.55 + 0.45 * strength);
      ctx.fillRect(gx - size / 2, gy - size / 2, size, size);
    }
  }
  // Powder fallen beside the stroke.
  const loose = Math.floor((total / w) * (opts.loose ?? 0.4));
  for (let j = 0; j < loose; j++) {
    const at = r();
    const angle = r() * Math.PI * 2;
    const away = (0.6 + r() * r() * 1.3) * w;
    const strength = r();
    if (at > upTo) continue;
    const leg = legs.find((l) => at * total <= l.from + l.len);
    if (!leg) continue;
    const t = (at * total - leg.from) / leg.len;
    ctx.globalAlpha = alpha * 0.4 * strength;
    ctx.fillRect(
      leg.a[0] + (leg.b[0] - leg.a[0]) * t + Math.cos(angle) * away,
      leg.a[1] + (leg.b[1] - leg.a[1]) * t + Math.sin(angle) * away,
      dot,
      dot,
    );
  }
  ctx.restore();
}
