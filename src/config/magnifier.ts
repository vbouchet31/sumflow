/**
 * Loupe (docs/objets/magnifier.md): find the deposits of one value, nearest to the hub first.
 * Search and drawing values only; the search itself is `DepositMap.findAll`.
 */
import type { Family } from '../core/families';
import { MAPGEN } from './balance';
import { normalValue } from './rules';

export const MAGNIFIER = {
  /** Tiles searched beyond the first distance where a random deposit of the value may appear. */
  searchSpan: 400,
  /** Highest value the pill accepts. */
  maxValue: 999,
  /** Zoom the view is brought down to when it is closer (to see around the deposit). */
  maxZoom: 0.6,
} as const;

/**
 * First distance from the hub where a random deposit of `value` may appear (vmax rule), when
 * the deposits are of family `mine`.
 */
export function firstDistance(value: number, mine: Family = 'all'): number {
  return Math.max(
    0,
    ((normalValue(mine, value) ?? value) - MAPGEN.vmaxBase) * MAPGEN.vmaxDistanceStep,
  );
}

/** A value the pill can search for: an integer in [1, maxValue] that deposits can have. */
export function isSearchable(value: number, mine: Family = 'all'): boolean {
  return (
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAGNIFIER.maxValue &&
    normalValue(mine, value) !== null
  );
}
