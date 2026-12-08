import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../../src/config/balance';
import { createInitialState } from '../../src/sim/state';
import { DeliveryStats } from '../../src/sim/stats';
import { deliveredRows } from '../../src/ui/deliveredRows';

describe('delivered numbers panel rows', () => {
  it('the level first, then upgrade numbers, then the obsolete ones, by rate', () => {
    const state = createInitialState(42);
    state.levelRequirement = { value: 3, required: 50, delivered: 0 };
    state.upgradeReqs.belt = [{ value: 5, required: 100, delivered: 0 }];
    const stats = new DeliveryStats();
    for (let tick = 0; tick < 10 * TICK_RATE; tick++) {
      stats.advance(tick);
      if (tick % TICK_RATE === 0) {
        stats.record(2, 7); // an old line: 1/s
        stats.record(2, 8); // and another source of 2: 1/s
        stats.record(9, 4); // an older one: 1/s
        stats.record(3, 1);
      }
    }
    const rows = deliveredRows(state, stats);
    expect(rows.map((r) => [r.value, r.rank])).toEqual([
      [3, 'target'],
      [5, 'upgrade'],
      [2, 'other'],
      [9, 'other'],
    ]);
    expect(rows[1]?.tracks).toEqual(['belt']);
    expect(rows[1]?.rate).toBe(0);
    expect(rows[2]?.rate).toBeCloseTo(2);
    expect(rows[2]?.sources).toBe(2);
    expect(rows[3]?.sources).toBe(1);
  });
});
