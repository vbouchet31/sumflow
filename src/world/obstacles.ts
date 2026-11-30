import {
  CHALK_TINTS,
  type ChalkTint,
  OBSTACLE_KINDS,
  type ObstacleKind,
  OBSTACLES,
} from '../config/obstacles';
import { CHUNK_SIZE, key } from '../core/grid';
import { hash2, mulberry32, type Rng } from '../core/rng';
import type { Deposit } from './deposits';

/** Salt separating the obstacle stream from the deposit streams. */
const OBSTACLE_SALT = 0x3c6ef372;

/**
 * Shape of an object lying flat, in its own frame: `w × h` tiles before turning, `inside`
 * true for the points it covers (`0 ≤ u < w`, `0 ≤ v < h`). The holes of the set square and
 * the protractor count as covered: a hole would be a pen reachable only by tunnel.
 */
export interface ObstacleShape {
  w: number;
  h: number;
  inside(u: number, v: number): boolean;
}

export const OBSTACLE_SHAPES: Readonly<Record<ObstacleKind, ObstacleShape>> = {
  ruler: { w: 8, h: 1, inside: (u, v) => u > 0.03 && u < 7.97 && v > 0.1 && v < 0.9 },
  square: { w: 6, h: 5, inside: (u, v) => u / 6 + v / 5 < 1 && u > 0.04 && v > 0.04 },
  protractor: {
    w: 5,
    h: 3,
    inside: (u, v) => v < 2.96 && Math.hypot(u - 2.5, v - 2.96) < 2.46,
  },
  eraser: { w: 4, h: 2, inside: (u, v) => u > 0.08 && u < 3.92 && v > 0.05 && v < 1.92 },
  chalk: { w: 2, h: 1, inside: (u, v) => u > 0.08 && u < 1.92 && v > 0.25 && v < 0.75 },
  stub: { w: 1, h: 1, inside: (u, v) => u > 0.15 && u < 0.85 && v > 0.32 && v < 0.68 },
};

/** A tile. */
export interface Cell {
  x: number;
  y: number;
}

/** The wipe an eraser left on the board, from its centre toward `(dx, dy)` (decoration). */
export interface WipeTrace {
  dx: number;
  dy: number;
  length: number;
  /** Sideways sag of the stroke at its middle, in tiles. */
  bend: number;
}

/**
 * An object on the board. `x, y` is its centre (in tiles, the tile `(x, y)` spanning
 * `x..x+1`), `angle` its turn in degrees (clockwise on screen). `cells` are the tiles it
 * blocks. `id` names it for good (its chunk), `seed` picks its chips of paint.
 */
export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  angle: number;
  cells: readonly Cell[];
  /** Tile keys of `cells`. */
  cellKeys: ReadonlySet<number>;
  seed: number;
  /** Colour of a chalk stick (the other objects ignore it). */
  tint: ChalkTint;
  trace?: WipeTrace;
}

/**
 * Tiles blocked by an object of `kind` centred on `(cx, cy)` and turned by `angle` degrees:
 * every tile it covers by more than `OBSTACLES.cover` of its area.
 */
export function obstacleCells(kind: ObstacleKind, cx: number, cy: number, angle: number): Cell[] {
  const o = OBSTACLE_SHAPES[kind];
  const a = (angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const hw = o.w / 2;
  const hh = o.h / 2;
  const ex = Math.abs(hw * cos) + Math.abs(hh * sin);
  const ey = Math.abs(hw * sin) + Math.abs(hh * cos);
  const n = OBSTACLES.samples;
  const cells: Cell[] = [];
  for (let ty = Math.floor(cy - ey); ty < Math.ceil(cy + ey); ty++) {
    for (let tx = Math.floor(cx - ex); tx < Math.ceil(cx + ex); tx++) {
      let hit = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const dx = tx + (i + 0.5) / n - cx;
          const dy = ty + (j + 0.5) / n - cy;
          const u = dx * cos + dy * sin + hw;
          const v = -dx * sin + dy * cos + hh;
          if (u > 0 && u < o.w && v > 0 && v < o.h && o.inside(u, v)) hit++;
        }
      }
      if (hit / (n * n) > OBSTACLES.cover) cells.push({ x: tx, y: ty });
    }
  }
  return cells;
}

/** Weighted draw among the keys of `weights` (in their declared order). */
function weighted<K extends string>(
  rng: Rng,
  keys: readonly K[],
  weights: Readonly<Record<K, number>>,
): K {
  let total = 0;
  for (const k of keys) total += weights[k];
  let r = rng() * total;
  for (const k of keys) {
    r -= weights[k];
    if (r < 0) return k;
  }
  return keys[keys.length - 1] as K;
}

/** Id of the object of a chunk: the chunk's own key. */
export function obstacleId(cx: number, cy: number): number {
  return key(cx, cy);
}

/**
 * The object of chunk `(cx, cy)`, or null (PLAN obstacles, "garde-fous"). `deposits` must
 * hold every deposit that could come near the chunk (its own and its neighbours'). The
 * result depends on the seed and the deposits only: chunks can be generated in any order.
 */
export function generateObstacle(
  seed: number,
  cx: number,
  cy: number,
  deposits: readonly Deposit[],
): Obstacle | null {
  const rng = mulberry32(hash2(seed ^ OBSTACLE_SALT, cx, cy));
  if (rng() >= OBSTACLES.chance) return null;
  const kind = weighted(rng, OBSTACLE_KINDS, OBSTACLES.weights);
  const tint = weighted(rng, CHALK_TINTS, OBSTACLES.tints);
  const angle = Math.floor(rng() * 4) * 90 + (rng() * 2 - 1) * OBSTACLES.tiltMax;
  const artSeed = Math.floor(rng() * 2 ** 32);
  const side = rng() < 0.5 ? 1 : -1;
  const traceLength =
    OBSTACLES.traceLength.min + rng() * (OBSTACLES.traceLength.max - OBSTACLES.traceLength.min);
  const bend = (rng() - 0.5) * 1.4;
  // Centre on a tile corner or a tile middle: the blocked tiles of every position are then
  // the ones of this base position, shifted by whole tiles.
  const fx = rng() < 0.5 ? 0 : 0.5;
  const fy = rng() < 0.5 ? 0 : 0.5;
  const base = obstacleCells(kind, fx, fy, angle);
  if (base.length === 0) return null;
  const minX = Math.min(...base.map((c) => c.x));
  const maxX = Math.max(...base.map((c) => c.x));
  const minY = Math.min(...base.map((c) => c.y));
  const maxY = Math.max(...base.map((c) => c.y));
  const m = OBSTACLES.chunkMargin;
  const x0 = cx * CHUNK_SIZE;
  const y0 = cy * CHUNK_SIZE;
  const loX = x0 + m - minX;
  const hiX = x0 + CHUNK_SIZE - 1 - m - maxX;
  const loY = y0 + m - minY;
  const hiY = y0 + CHUNK_SIZE - 1 - m - maxY;
  if (hiX < loX || hiY < loY) return null;
  const reach = 1 + OBSTACLES.depositClear;
  const fits = (cells: readonly Cell[]): boolean =>
    cells.every(
      (c) =>
        Math.hypot(c.x + 0.5, c.y + 0.5) >= OBSTACLES.hubClear &&
        deposits.every((d) => Math.abs(c.x - d.x) > reach || Math.abs(c.y - d.y) > reach),
    );
  for (let i = 0; i < OBSTACLES.attempts; i++) {
    // Always the same number of draws per attempt, accepted or not.
    const ox = loX + Math.floor(rng() * (hiX - loX + 1));
    const oy = loY + Math.floor(rng() * (hiY - loY + 1));
    const cells = base.map((c) => ({ x: c.x + ox, y: c.y + oy }));
    if (!fits(cells)) continue;
    const a = (angle * Math.PI) / 180;
    const o: Obstacle = {
      id: obstacleId(cx, cy),
      kind,
      x: fx + ox,
      y: fy + oy,
      angle,
      cells,
      cellKeys: new Set(cells.map((c) => key(c.x, c.y))),
      seed: artSeed,
      tint,
    };
    if (kind === 'eraser') {
      // Wiped across its long side: the trace leaves perpendicular to it.
      o.trace = { dx: -Math.sin(a) * side, dy: Math.cos(a) * side, length: traceLength, bend };
    }
    return o;
  }
  return null;
}

/** An object placed by hand (tutorial scenes): its blocked tiles are computed. */
export function makeObstacle(
  id: number,
  kind: ObstacleKind,
  x: number,
  y: number,
  angle: number,
  seed = id,
): Obstacle {
  const cells = obstacleCells(kind, x, y, angle);
  return {
    id,
    kind,
    x,
    y,
    angle,
    cells,
    cellKeys: new Set(cells.map((c) => key(c.x, c.y))),
    seed,
    tint: 'white',
  };
}

/**
 * Lazily generated objects of one seed. Like deposits they are never saved: they are
 * recomputed from the seed. The blocked tiles of an object stay inside its own chunk.
 */
export class ObstacleMap {
  private readonly chunks = new Map<number, Obstacle | null>();

  /**
   * `depositsOf(cx, cy)` gives the deposits of a chunk. `fixed`: the objects of a hand-made
   * map (tutorial scenes), nothing generated.
   */
  constructor(
    private readonly seed: number,
    private readonly depositsOf: (cx: number, cy: number) => readonly Deposit[],
    private readonly fixed: readonly Obstacle[] | null = null,
  ) {}

  /** The object of chunk `(cx, cy)`, if any, generated on first access. */
  chunk(cx: number, cy: number): Obstacle | null {
    const k = obstacleId(cx, cy);
    const known = this.chunks.get(k);
    if (known !== undefined) return known;
    let o: Obstacle | null = null;
    if (!this.fixed) {
      const near: Deposit[] = [];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) near.push(...this.depositsOf(cx + dx, cy + dy));
      o = generateObstacle(this.seed, cx, cy, near);
    }
    this.chunks.set(k, o);
    return o;
  }

  /** The object blocking tile `(x, y)`, if any. */
  at(x: number, y: number): Obstacle | null {
    const k = key(x, y);
    if (this.fixed) return this.fixed.find((o) => o.cellKeys.has(k)) ?? null;
    const o = this.chunk(Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE));
    return o?.cellKeys.has(k) ? o : null;
  }

  /** Objects whose chunk overlaps the tile rectangle (inclusive). */
  inRect(x0: number, y0: number, x1: number, y1: number): Obstacle[] {
    if (this.fixed) {
      return this.fixed.filter((o) =>
        o.cells.some((c) => c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1),
      );
    }
    const out: Obstacle[] = [];
    for (let cy = Math.floor(y0 / CHUNK_SIZE); cy <= Math.floor(y1 / CHUNK_SIZE); cy++) {
      for (let cx = Math.floor(x0 / CHUNK_SIZE); cx <= Math.floor(x1 / CHUNK_SIZE); cx++) {
        const o = this.chunk(cx, cy);
        if (o) out.push(o);
      }
    }
    return out;
  }
}
