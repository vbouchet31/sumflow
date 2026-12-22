/**
 * Loupe (docs/objets/magnifier.md): find the deposits of one value, nearest to the hub first.
 * Search and drawing values only; the search itself is `DepositMap.findAll`.
 */
import { MAPGEN } from './balance';

export const MAGNIFIER = {
  /** Tiles searched beyond the first distance where a random deposit of the value may appear. */
  searchSpan: 400,
  /** Highest value the pill accepts. */
  maxValue: 999,
  /** Zoom the view is brought down to when it is closer (to see around the deposit). */
  maxZoom: 0.6,
} as const;

/** First distance from the hub where a random deposit of `value` may appear (vmax rule). */
export function firstDistance(value: number): number {
  return Math.max(0, (value - MAPGEN.vmaxBase) * MAPGEN.vmaxDistanceStep);
}

/** A value the pill can search for: an integer in [1, maxValue], not the forbidden 10. */
export function isSearchable(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAGNIFIER.maxValue &&
    value !== MAPGEN.forbiddenValue
  );
}
