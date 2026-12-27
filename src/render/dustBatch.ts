/**
 * Chalk dust drawn in bulk: the dust of the editions (`render/editionDust.ts`) and the smoke of
 * the balises (`render/beaconDust.ts`). A film image is kept as its grains grouped by colour
 * and opacity step; the grains of every building on screen go into a `DustBatch` and are drawn
 * in one path per colour and step, as squares of whole device pixels. A frame costs a few dozen
 * fills, not one call per grain with its own opacity (measured: a quarter less time for the
 * dust of the editions zoomed out, issue 205).
 */

/** What a grain needs to be drawn: tiles from the building's corner. */
export interface DustGrain {
  x: number;
  y: number;
  size: number;
  alpha: number;
  color: string;
}

/** Grains of one colour and one opacity step: `[x, y, size]` in tiles, one after the other. */
export interface DustGroup {
  /** Same colour and opacity: the key of the batch. */
  key: string;
  color: string;
  alpha: number;
  pts: Float32Array;
}

/** Gather grains by colour and opacity step (rounded up, so that no grain vanishes early). */
export function groupGrains(grains: readonly DustGrain[], steps: number): DustGroup[] {
  const lists = new Map<string, { color: string; alpha: number; pts: number[] }>();
  for (const g of grains) {
    const alpha = Math.ceil(g.alpha * steps) / steps;
    const key = `${g.color}|${alpha}`;
    let list = lists.get(key);
    if (!list) {
      list = { color: g.color, alpha, pts: [] };
      lists.set(key, list);
    }
    list.pts.push(g.x, g.y, g.size);
  }
  return [...lists].map(([key, l]) => ({
    key,
    color: l.color,
    alpha: l.alpha,
    pts: Float32Array.from(l.pts),
  }));
}

/** Device pixels per CSS pixel of `ctx`. */
export function pixelRatio(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.max(1, Math.round(Math.hypot(m.a, m.b) * 4) / 4);
}

/**
 * Add the squares of `pts`, the building's corner at `(ox, oy)` on screen, to the path: whole
 * device pixels (two at least), on the pixel grid. Sharp chalk, and squares the rasteriser
 * fills without smoothing their edges (about a third faster than free squares).
 */
function addSquares(
  ctx: CanvasRenderingContext2D,
  pts: Float32Array,
  ox: number,
  oy: number,
  scale: number,
  ratio: number,
): void {
  const k = scale * ratio;
  const dx = ox * ratio;
  const dy = oy * ratio;
  for (let i = 0; i < pts.length; i += 3) {
    const side = Math.max(2, Math.round((pts[i + 2] as number) * k));
    const x = Math.round(dx + (pts[i] as number) * k - side / 2);
    const y = Math.round(dy + (pts[i + 1] as number) * k - side / 2);
    ctx.rect(x / ratio, y / ratio, side / ratio, side / ratio);
  }
}

/** Draw the groups of one building at once, with the opacity of `ctx` (a ghost, a grading). */
export function drawGroups(
  ctx: CanvasRenderingContext2D,
  groups: readonly DustGroup[],
  ox: number,
  oy: number,
  scale: number,
  ratio: number,
): void {
  const alpha = ctx.globalAlpha;
  for (const g of groups) {
    ctx.globalAlpha = alpha * g.alpha;
    ctx.fillStyle = g.color;
    ctx.beginPath();
    addSquares(ctx, g.pts, ox, oy, scale, ratio);
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
}

interface Bucket {
  color: string;
  alpha: number;
  /** Grains of each building, and where its corner is on screen (two numbers each). */
  parts: Float32Array[];
  at: number[];
  n: number;
}

/**
 * Grains of a whole frame, by colour and opacity: `add` each building, then `flush` once.
 * Its buckets and lists are kept from one frame to the next: nothing is allocated once warm.
 */
export class DustBatch {
  private buckets = new Map<string, Bucket>();

  add(groups: readonly DustGroup[], x: number, y: number): void {
    for (const g of groups) {
      let b = this.buckets.get(g.key);
      if (!b) {
        b = { color: g.color, alpha: g.alpha, parts: [], at: [], n: 0 };
        this.buckets.set(g.key, b);
      }
      b.parts[b.n] = g.pts;
      b.at[2 * b.n] = x;
      b.at[2 * b.n + 1] = y;
      b.n++;
    }
  }

  /**
   * Draw what was added, then empty the batch: `scale` CSS pixels per tile, `ratio` device
   * pixels per CSS pixel.
   */
  flush(ctx: CanvasRenderingContext2D, scale: number, ratio: number): void {
    const alpha = ctx.globalAlpha;
    for (const b of this.buckets.values()) {
      if (b.n === 0) continue;
      ctx.globalAlpha = alpha * b.alpha;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      for (let p = 0; p < b.n; p++) {
        addSquares(
          ctx,
          b.parts[p] as Float32Array,
          b.at[2 * p] as number,
          b.at[2 * p + 1] as number,
          scale,
          ratio,
        );
      }
      ctx.fill();
      b.n = 0;
    }
    ctx.globalAlpha = alpha;
  }
}
