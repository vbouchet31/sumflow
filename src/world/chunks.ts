import { minedValue } from '../config/rules';
import type { Family } from '../core/families';
import { CHUNK_SIZE, chunkOf } from '../core/grid';
import { type Deposit, depositContains, depositDistance } from './deposits';
import { generateChunk, generateGuaranteed } from './mapgen';
import { ObstacleMap } from './obstacles';

const chunkKey = (cx: number, cy: number): string => `${cx},${cy}`;

/**
 * Lazily generated deposit map for one seed. Deposits are never saved: they are
 * recomputed from the seed (PLAN §4.4). `mine`: family of their numbers (docs/themes.md); the
 * places are those of the normal game, each number takes the place of one.
 */
export class DepositMap {
  readonly guaranteed: readonly Deposit[];
  private readonly guaranteedByChunk = new Map<string, Deposit[]>();
  private readonly chunks = new Map<string, Deposit[]>();
  /**
   * Objects left on the board (docs/obstacles), generated from the same seed and kept clear
   * of the deposits. A hand-made map (tutorial scenes) replaces it.
   */
  obstacles: ObstacleMap;

  constructor(
    readonly seed: number,
    readonly mine: Family = 'all',
  ) {
    this.obstacles = new ObstacleMap(seed, (cx, cy) => this.getChunk(cx, cy));
    this.guaranteed = this.themed(generateGuaranteed(seed));
    for (const d of this.guaranteed) {
      const { cx, cy } = chunkOf(d.x, d.y);
      const k = chunkKey(cx, cy);
      const list = this.guaranteedByChunk.get(k);
      if (list) list.push(d);
      else this.guaranteedByChunk.set(k, [d]);
    }
  }

  /** `deposits` with the numbers of the family; those of `done` already have theirs. */
  private themed(deposits: Deposit[], done: readonly Deposit[] = []): Deposit[] {
    if (this.mine === 'all') return deposits;
    return deposits.map((d) =>
      done.includes(d) ? d : { ...d, value: minedValue(this.mine, d.value) },
    );
  }

  /** Deposits whose centre lies in chunk `(cx, cy)`, generated on first access. */
  getChunk(cx: number, cy: number): readonly Deposit[] {
    const k = chunkKey(cx, cy);
    let deposits = this.chunks.get(k);
    if (!deposits) {
      const nearby: Deposit[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = this.guaranteedByChunk.get(chunkKey(cx + dx, cy + dy));
          if (list) nearby.push(...list);
        }
      }
      deposits = this.themed(generateChunk(this.seed, cx, cy, nearby), nearby);
      this.chunks.set(k, deposits);
    }
    return deposits;
  }

  /** The deposit covering tile `(x, y)`, if any. */
  depositAt(x: number, y: number): Deposit | null {
    const { cx, cy } = chunkOf(x, y);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const d of this.getChunk(cx + dx, cy + dy)) {
          if (depositContains(d, x, y)) return d;
        }
      }
    }
    return null;
  }

  /**
   * Every deposit of `value` whose centre is at most `maxDist` tiles from the hub, nearest
   * first (ties: `y`, then `x`). No random deposit of `value` lies closer than `minDist`: the
   * chunks inside it are skipped (guaranteed deposits are always looked at). Chunks are
   * generated on the way (Loupe, docs/objets/magnifier.md).
   */
  findAll(value: number, minDist: number, maxDist: number): Deposit[] {
    const out: Deposit[] = [];
    const seen = new Set<string>();
    const keep = (d: Deposit): void => {
      const k = `${d.x},${d.y}`;
      if (d.value !== value || seen.has(k) || depositDistance(d.x, d.y) > maxDist) return;
      seen.add(k);
      out.push(d);
    };
    for (const d of this.guaranteed) keep(d);
    // A chunk whose nearest tile is beyond maxDist holds nothing in range.
    const r = Math.ceil(maxDist / CHUNK_SIZE) + 1;
    for (let cy = -r; cy <= r; cy++) {
      for (let cx = -r; cx <= r; cx++) {
        const nx = Math.max(0, cx * CHUNK_SIZE, -(cx + 1) * CHUNK_SIZE);
        const ny = Math.max(0, cy * CHUNK_SIZE, -(cy + 1) * CHUNK_SIZE);
        if (Math.hypot(nx, ny) > maxDist) continue;
        // Same for a chunk whose farthest corner is closer than minDist.
        if (Math.hypot(nx + CHUNK_SIZE, ny + CHUNK_SIZE) < minDist) continue;
        for (const d of this.getChunk(cx, cy)) keep(d);
      }
    }
    return out.sort(
      (a, b) => depositDistance(a.x, a.y) - depositDistance(b.x, b.y) || a.y - b.y || a.x - b.x,
    );
  }

  /** Nearest deposit of `value` to the hub, searching chunks ring by ring up to `maxRadius`. */
  findNearest(value: number, maxRadius = 64): Deposit | null {
    let best: Deposit | null = null;
    for (const d of this.guaranteed) {
      if (
        d.value === value &&
        (!best || depositDistance(d.x, d.y) < depositDistance(best.x, best.y))
      )
        best = d;
    }
    for (let r = 0; r <= maxRadius; r++) {
      // Chunks at Chebyshev ring r are at least (r - 1) * CHUNK_SIZE tiles away.
      if (best && depositDistance(best.x, best.y) < (r - 1) * CHUNK_SIZE) break;
      for (let cy = -r; cy <= r; cy++) {
        for (let cx = -r; cx <= r; cx++) {
          if (Math.max(Math.abs(cx), Math.abs(cy)) !== r) continue;
          for (const d of this.getChunk(cx, cy)) {
            if (
              d.value === value &&
              (!best || depositDistance(d.x, d.y) < depositDistance(best.x, best.y))
            )
              best = d;
          }
        }
      }
    }
    return best;
  }

  /** Number of chunks generated so far (for debugging and memory checks). */
  get generatedChunks(): number {
    return this.chunks.size;
  }
}
