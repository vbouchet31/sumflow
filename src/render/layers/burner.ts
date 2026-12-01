/**
 * Brûleur drawing (docs/objets/burner.md, proposal B of `docs/objets/burner-visuels.html`): a
 * chalk flame on a small grate, in a dark 1×1 tile. It flickers with the simulation time and
 * flares, with a puff of smoke, each time it destroys an item.
 */
import { BUILDING_COLORS, CHALK } from '../../config/colors';
import type { Camera } from '../camera';
import { LOD } from '../lod';

/** Inner chalk of the flame. */
const FLAME_CORE = CHALK.yellow;
/** Smoke puff of a burnt item. */
const SMOKE = 'rgba(141, 145, 138, 0.85)';

/**
 * Outer flame, in tile units around the tile centre: `[x, y]` of each Bézier point, in two
 * poses (tip left, tip right). The flicker blends them.
 */
const OUTER: readonly (readonly number[])[] = [
  [0, 0.3, -0.2, 0.3, -0.24, 0.1, -0.15, -0.04, -0.09, -0.13, -0.06, -0.2, -0.03, -0.34],
  [0, 0.3, -0.21, 0.3, -0.23, 0.09, -0.13, -0.05, -0.06, -0.15, -0.02, -0.22, 0.03, -0.36],
];
const OUTER_RIGHT: readonly (readonly number[])[] = [
  [0.07, -0.21, 0.2, -0.1, 0.2, 0.08, 0.2, 0.23, 0.12, 0.3, 0, 0.3],
  [0.09, -0.2, 0.21, -0.11, 0.2, 0.07, 0.19, 0.23, 0.12, 0.3, 0, 0.3],
];
const INNER: readonly (readonly number[])[] = [
  [0, 0.27, -0.1, 0.27, -0.12, 0.15, -0.07, 0.07, -0.04, 0.02, -0.02, -0.04, 0, -0.11],
  [0, 0.27, -0.11, 0.27, -0.11, 0.14, -0.06, 0.06, -0.03, 0.01, 0.01, -0.05, 0.02, -0.13],
];
const INNER_RIGHT: readonly (readonly number[])[] = [
  [0.05, -0.03, 0.1, 0.04, 0.1, 0.13, 0.1, 0.22, 0.06, 0.27, 0, 0.27],
  [0.06, -0.03, 0.11, 0.04, 0.1, 0.13, 0.1, 0.22, 0.06, 0.27, 0, 0.27],
];

function blend(a: readonly number[], b: readonly number[], k: number): number[] {
  return a.map((v, i) => v + ((b[i] ?? v) - v) * k);
}

/** One closed flame from its left and right halves (start point, 2 + 2 Bézier curves). */
function flamePath(
  ctx: CanvasRenderingContext2D,
  left: readonly number[],
  right: readonly number[],
  u: number,
): void {
  const p = (i: number, arr: readonly number[]) => (arr[i] ?? 0) * u;
  ctx.beginPath();
  ctx.moveTo(p(0, left), p(1, left));
  ctx.bezierCurveTo(p(2, left), p(3, left), p(4, left), p(5, left), p(6, left), p(7, left));
  ctx.bezierCurveTo(p(8, left), p(9, left), p(10, left), p(11, left), p(12, left), p(13, left));
  ctx.bezierCurveTo(p(0, right), p(1, right), p(2, right), p(3, right), p(4, right), p(5, right));
  ctx.bezierCurveTo(p(6, right), p(7, right), p(8, right), p(9, right), p(10, right), p(11, right));
  ctx.closePath();
}

export interface BurnerOptions {
  /** Opacity of the whole tile (ghosts). */
  alpha?: number;
  /** Wash over the tile, for a ghost that cannot be placed. */
  tint?: string;
  /** Simulation time in seconds: the flame flickers. Absent = still (ghosts, reduced motion). */
  time?: number;
  /** 1 just after an item was burnt, down to 0: the flame flares and a puff of smoke rises. */
  burn?: number;
  /** Draw the grate and the smoke (the map leaves them out from far away). */
  detail?: boolean;
}

/** The brûleur in the `side` × `side` square at `(x, y)` (screen pixels). */
export function drawBurnerTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  opts: BurnerOptions = {},
): void {
  const { time, burn = 0, detail = true } = opts;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  const inset = Math.max(1, 0.06 * side);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.strokeStyle = CHALK.rail;
  ctx.lineWidth = Math.max(1, 0.04 * side);
  ctx.beginPath();
  ctx.roundRect(x + inset, y + inset, side - 2 * inset, side - 2 * inset, 0.12 * side);
  ctx.fill();
  ctx.stroke();

  ctx.translate(x + side / 2, y + side / 2);
  // Flicker: the tip sways and the flame breathes a little; a burnt item makes it flare.
  const sway = time === undefined ? 0.3 : 0.5 + 0.5 * Math.sin(time * 9.3 + Math.sin(time * 3.1));
  const grow = 0.92 + 0.2 * burn + (time === undefined ? 0 : 0.03 * Math.sin(time * 13.7));
  const u = side * grow;
  ctx.save();
  ctx.translate(0, side * 0.02);
  // Glow under the flame.
  const glow = ctx.createRadialGradient(0, 0.06 * side, 0, 0, 0.06 * side, 0.34 * side);
  glow.addColorStop(0, `rgba(243, 163, 90, ${0.28 + 0.25 * burn})`);
  glow.addColorStop(1, 'rgba(243, 163, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-0.4 * side, -0.4 * side, 0.8 * side, 0.8 * side);

  const outerL = blend(OUTER[0] ?? [], OUTER[1] ?? [], sway);
  const outerR = blend(OUTER_RIGHT[0] ?? [], OUTER_RIGHT[1] ?? [], sway);
  flamePath(ctx, outerL, outerR, u);
  ctx.fillStyle = 'rgba(229, 96, 58, 0.4)';
  ctx.fill();
  ctx.strokeStyle = BUILDING_COLORS.burner;
  ctx.lineWidth = Math.max(1, 0.055 * side);
  ctx.lineJoin = 'round';
  ctx.stroke();
  const innerL = blend(INNER[0] ?? [], INNER[1] ?? [], 1 - sway);
  const innerR = blend(INNER_RIGHT[0] ?? [], INNER_RIGHT[1] ?? [], 1 - sway);
  flamePath(ctx, innerL, innerR, u);
  ctx.fillStyle = 'rgba(243, 224, 138, 0.5)';
  ctx.fill();
  ctx.strokeStyle = FLAME_CORE;
  ctx.lineWidth = Math.max(0.8, 0.04 * side);
  ctx.stroke();
  ctx.restore();

  if (detail) {
    // The grate under the flame.
    ctx.strokeStyle = CHALK.rail;
    ctx.lineWidth = Math.max(1, 0.04 * side);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.3 * side, 0.37 * side);
    ctx.lineTo(0.3 * side, 0.37 * side);
    for (const gx of [-0.2, 0, 0.2]) {
      ctx.moveTo(gx * side, 0.33 * side);
      ctx.lineTo(gx * side, 0.41 * side);
    }
    ctx.stroke();
    // Smoke of the last burnt item: two small rings rising and fading.
    if (burn > 0) {
      const rise = 1 - burn;
      ctx.strokeStyle = SMOKE;
      ctx.lineWidth = Math.max(1, 0.035 * side);
      ctx.globalAlpha = (opts.alpha ?? 1) * Math.min(1, burn * 1.5);
      for (const [dx, r0, lag] of [
        [-0.07, 0.06, 0],
        [0.09, 0.045, 0.15],
      ] as const) {
        const t = Math.max(0, rise - lag);
        ctx.beginPath();
        ctx.arc(dx * side, (-0.3 - 0.25 * t) * side, (r0 + 0.05 * t) * side, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  if (opts.tint) {
    ctx.save();
    ctx.fillStyle = opts.tint;
    ctx.beginPath();
    ctx.roundRect(x + inset, y + inset, side - 2 * inset, side - 2 * inset, 0.12 * side);
    ctx.fill();
    ctx.restore();
  }
}

/** Ticks a burnt item keeps the flame flared and its smoke rising (0.5 s). */
export const BURN_TICKS = 30;

/** The brûleur `b` on the map. */
export function drawBurner(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  bx: number,
  by: number,
  burn: number,
  time?: number,
): void {
  const p = cam.worldToScreen(bx, by);
  drawBurnerTile(ctx, p.x, p.y, cam.scale, {
    burn,
    detail: cam.zoom >= LOD.buildingText,
    ...(time === undefined ? {} : { time }),
  });
}
