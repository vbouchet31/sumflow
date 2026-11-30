import { describe, expect, it } from 'vitest';
import {
  cellSmudges,
  grainScale,
  SMUDGE_CELL,
  smudgeFade,
  smudgesIn,
} from '../../src/render/boardMarks';

describe('board marks', () => {
  it('a cell always holds the same smudges, so they stay put on the board', () => {
    expect(cellSmudges(3, -2)).toEqual(cellSmudges(3, -2));
    expect(cellSmudges(0, 1)).not.toEqual(cellSmudges(1, 0));
  });

  it('smudges lie in their cell and are long and thin', () => {
    for (let cx = -10; cx < 10; cx++) {
      for (let cy = -10; cy < 10; cy++) {
        for (const m of cellSmudges(cx, cy)) {
          expect(Math.floor(m.x / SMUDGE_CELL)).toBe(cx);
          expect(Math.floor(m.y / SMUDGE_CELL)).toBe(cy);
          expect(m.rx).toBeGreaterThan(m.ry * 4);
        }
      }
    }
  });

  it('a mark is the same whatever the view that finds it (pan does not move it)', () => {
    const a = smudgesIn(0, 0, 40, 25);
    const b = smudgesIn(-30, -10, 60, 40);
    expect(a.length).toBeGreaterThan(0);
    for (const m of a) expect(b).toContainEqual(m);
  });

  it('about two smudges per three cells of 16 × 16 tiles', () => {
    const n = smudgesIn(0, 0, 16 * 40 - 1, 16 * 40 - 1).length;
    // 42 × 42 cells are read (the margin), 0.7 smudge each on average.
    expect(n / (42 * 42)).toBeGreaterThan(0.55);
    expect(n / (42 * 42)).toBeLessThan(0.85);
  });

  it('smudges fade out when zoomed far out', () => {
    expect(smudgeFade(1)).toBe(1);
    expect(smudgeFade(0.6)).toBeCloseTo(1);
    expect(smudgeFade(0.15)).toBe(0);
    expect(smudgeFade(0.05)).toBe(0);
  });

  it('the grain scale stays within an octave', () => {
    for (const z of [0.05, 0.1, 0.33, 0.6, 1, 1.4, 2.9, 4]) {
      const k = grainScale(z);
      expect(k).toBeGreaterThanOrEqual(Math.SQRT1_2 - 1e-9);
      expect(k).toBeLessThanOrEqual(Math.SQRT2 + 1e-9);
    }
    expect(grainScale(1)).toBe(1);
  });
});
