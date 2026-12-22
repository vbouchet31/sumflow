import { describe, expect, it } from 'vitest';
import { firstDistance, isSearchable, MAGNIFIER } from '../../src/config/magnifier';
import { DepositMap } from '../../src/world/chunks';
import { type Deposit, depositDistance } from '../../src/world/deposits';
import { CHUNK_SIZE } from '../../src/core/grid';

/** Loupe (docs/objets/magnifier.md): the search behind the pill. */
describe('magnifier search', () => {
  it('accepts whole values from 1 to 999, never the 10', () => {
    for (const v of [1, 9, 11, 19, 999]) expect(isSearchable(v)).toBe(true);
    for (const v of [0, -3, 10, 1.5, 1000, NaN]) expect(isSearchable(v)).toBe(false);
  });

  it('knows from where a random deposit of a value may appear', () => {
    expect(firstDistance(1)).toBe(0);
    expect(firstDistance(13)).toBe(242);
    expect(firstDistance(19)).toBe(374);
  });

  it.each([1, 42, 2026])('finds every deposit in range, nearest first (seed %i)', (seed) => {
    for (const value of [1, 13, 19]) {
      const max = firstDistance(value) + MAGNIFIER.searchSpan;
      const found = new DepositMap(seed).findAll(value, firstDistance(value), max);
      // Reference: every chunk of a square larger than the range, unfiltered.
      const map = new DepositMap(seed);
      const all: Deposit[] = [];
      const r = Math.ceil(max / CHUNK_SIZE) + 2;
      for (let cy = -r; cy <= r; cy++)
        for (let cx = -r; cx <= r; cx++) all.push(...map.getChunk(cx, cy));
      const expected = all.filter((d) => d.value === value && depositDistance(d.x, d.y) <= max);
      const key = (d: Deposit): string => `${d.x},${d.y}`;
      expect(found.map(key).sort()).toEqual(expected.map(key).sort());
      const dist = found.map((d) => depositDistance(d.x, d.y));
      expect(dist).toEqual([...dist].sort((a, b) => a - b));
      expect(found[0]).toEqual(map.findNearest(value));
    }
  });

  it('always finds a guaranteed value (1 to 80)', () => {
    const map = new DepositMap(7);
    for (const value of [11, 25, 50, 80]) {
      expect(
        map.findAll(value, firstDistance(value), firstDistance(value) + MAGNIFIER.searchSpan)
          .length,
      ).toBeGreaterThan(0);
    }
  });
});
