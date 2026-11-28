/**
 * Trieur (docs/objets/sorter.md): the filters a sorter can apply. Each item goes out of its
 * ✓ port (`Q`) when it passes the filter, of its ✗ port (`R`) otherwise, unchanged.
 */
import { INT_MAX, INT_MIN } from '../core/intmath';

/** `eq`: x = n; `gt`: x > n; `lt`: x < n; `mul`: x is a multiple of n (n ≥ 1). */
export type FilterMode = 'eq' | 'gt' | 'lt' | 'mul';

/** Modes in the order the filter panel lists them. */
export const FILTER_MODES: readonly FilterMode[] = ['eq', 'gt', 'lt', 'mul'];

/** Mode every Trieur knows; the others come from the filter cards. */
export const BASE_FILTER_MODES: readonly FilterMode[] = ['eq'];

export interface SorterFilter {
  mode: FilterMode;
  /** Value compared with (`eq`, `gt`, `lt`) or divisor (`mul`, at least 1). */
  n: number;
}

/** Glyph written before the number on the building and in the panel. */
export const FILTER_SYMBOL: Readonly<Record<FilterMode, string>> = {
  eq: '=',
  gt: '>',
  lt: '<',
  mul: '÷',
};

/** Lowest value of `n` for a mode. */
export function filterMin(mode: FilterMode): number {
  return mode === 'mul' ? 1 : INT_MIN;
}

/** `n` brought into the range of its mode (integer, 32-bit, ≥ 1 for `mul`). */
export function clampFilterValue(mode: FilterMode, n: number): number {
  const v = Number.isFinite(n) ? Math.trunc(n) : 0;
  return Math.min(INT_MAX, Math.max(filterMin(mode), v));
}

/** A valid filter: `n` clamped to its mode. */
export function makeFilter(mode: FilterMode, n: number): SorterFilter {
  return { mode, n: clampFilterValue(mode, n) };
}

/** Does `x` pass `filter`? Negative multiples count (−6 is a multiple of 3), 0 always does. */
export function passesFilter(filter: SorterFilter, x: number): boolean {
  switch (filter.mode) {
    case 'eq':
      return x === filter.n;
    case 'gt':
      return x > filter.n;
    case 'lt':
      return x < filter.n;
    case 'mul':
      return filter.n >= 1 && x % filter.n === 0;
  }
}

/** Short text of a filter, as written on the building (« = 47 », « ÷ 3 »). */
export function filterLabel(filter: SorterFilter, format: (n: number) => string): string {
  return `${FILTER_SYMBOL[filter.mode]} ${format(filter.n)}`;
}
