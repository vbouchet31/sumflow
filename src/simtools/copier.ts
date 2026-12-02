/**
 * Copieur in the cost model (docs/objets/copier.md). A copy makes no new number: it turns one
 * item of the target plus one fuel item into two items of the target. The recipe search
 * cannot say that (a recipe makes one item), so the gain is a throughput, computed here on
 * top of the plain item cost, like the balises' capacity (`beaconCapacity`).
 *
 * The factory has `G` of generic capacity. Per second it makes `x` targets (each `c` of
 * capacity, the plain item cost) and `z` fuel items (each `r`, the cheapest raw item); the
 * copiers turn them into `z` more targets. Limits:
 * - `c·x + r·z ≤ G` (capacity);
 * - `z ≤ K`, the copy operations per second of every copier owned;
 * - `z ≤ (2^k − 1)·x`: `k` copiers in a row multiply a line by `2^k` at most (each copy needs
 *   an item already made).
 * The best `x + z` is a small linear programme, solved on its vertices. Belts are assumed to
 * keep up (the model has no belts).
 */
import { isSpecial, operationOf } from '../config/buildings';
import type { OperationId } from '../config/operations';
import type { GameState } from '../sim/state';

export interface CopierLine {
  /** Copiers owned (any edition). */
  copies: number;
  /** Copy operations per second of all of them. */
  opsPerSecond: number;
}

/**
 * Items of the target per second with the copiers (never below `G / c`).
 * `c`: plain item cost; `r`: cost of a fuel item; `G`: generic capacity.
 */
export function copierRate(c: number, r: number, G: number, line: CopierLine): number {
  const plain = G / c;
  if (!Number.isFinite(c) || c <= 0) return plain;
  const K = line.opsPerSecond;
  if (line.copies <= 0 || !(K > 0) || r >= c) return plain;
  const m = 2 ** line.copies - 1;
  let best = plain;
  // Depth bound: z = m·x, the capacity used up.
  const x2 = G / (c + r * m);
  if (m * x2 <= K) best = Math.max(best, x2 * (1 + m));
  // Copier bound: z = K, the rest of the capacity on targets.
  const x3 = (G - r * K) / c;
  if (x3 >= K / m) best = Math.max(best, x3 + K);
  // Both bounds: z = K = m·x (when the capacity is not used up).
  const x4 = K / m;
  if (c * x4 + r * K <= G) best = Math.max(best, x4 + K);
  return best;
}

/** Effective item cost (`G / rate`): the plain cost `c` when there is no copier. */
export function copierItemCost(c: number, r: number, G: number, line: CopierLine): number {
  return G / copierRate(c, r, G, line);
}

/** The copiers of `state`: buildings whose operation is `copy`, and their speed (`limited`). */
export function copierLine(
  state: Pick<GameState, 'specials'>,
  limited: Partial<Record<OperationId, number>>,
): CopierLine {
  let copies = 0;
  for (const [key, count] of Object.entries(state.specials)) {
    const type = key.split(':')[0] ?? '';
    if (isSpecial(type) && operationOf(type).id === 'copy') copies += Math.max(0, count);
  }
  return { copies, opsPerSecond: copies > 0 ? (limited.copy ?? 0) : 0 };
}
