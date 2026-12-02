import { describe, expect, it } from 'vitest';
import { copierItemCost, copierLine, copierRate } from '../../src/simtools/copier';

describe('Copieur in the cost model (docs/objets/copier.md)', () => {
  const G = 30;

  it('changes nothing without a copier, or when the target is cheaper than its fuel', () => {
    expect(copierRate(10, 1, G, { copies: 0, opsPerSecond: 0 })).toBe(G / 10);
    expect(copierRate(1, 2, G, { copies: 1, opsPerSecond: 5 })).toBe(G);
  });

  it('one copier at most doubles the output; a fast one reaches the cap', () => {
    const fast = copierRate(10, 0, G, { copies: 1, opsPerSecond: 100 });
    expect(fast).toBeCloseTo((2 * G) / 10, 10);
    // Two in a row multiply by 4 at most.
    expect(copierRate(10, 0, G, { copies: 2, opsPerSecond: 100 })).toBeCloseTo((4 * G) / 10, 10);
  });

  it('a slow copier adds its speed, minus the fuel it burns', () => {
    const K = 0.5;
    const r = 1;
    expect(copierRate(10, r, G, { copies: 1, opsPerSecond: K })).toBeCloseTo(
      (G - r * K) / 10 + K,
      10,
    );
  });

  it('is monotone: faster copiers or more copies never cost more', () => {
    let last = Infinity;
    for (const K of [0, 0.1, 0.5, 1, 2, 5, 50]) {
      for (const copies of [1, 2, 3]) {
        const cost = copierItemCost(12, 0.4, G, { copies, opsPerSecond: K * copies });
        expect(cost).toBeLessThanOrEqual(12 + 1e-9);
        if (copies === 1) {
          expect(cost).toBeLessThanOrEqual(last + 1e-9);
          last = cost;
        }
      }
    }
  });

  it('counts the copiers of every edition', () => {
    const line = copierLine(
      { specials: { 'copier:base': 1, 'copier:legendaire': 1, 'concat:base': 3 } },
      {
        copy: 1.7,
      },
    );
    expect(line).toEqual({ copies: 2, opsPerSecond: 1.7 });
  });
});
