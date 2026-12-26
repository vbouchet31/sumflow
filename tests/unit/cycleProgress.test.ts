import { describe, expect, it } from 'vitest';
import { CYCLE_RING } from '../../src/config/colors';
import { cycleProgress, ringProgress } from '../../src/render/cycleProgress';

describe('cycle progress', () => {
  it('goes from 0 to 1 over a cycle', () => {
    expect(cycleProgress({ cycle: 4, cycleLen: 4 })).toBe(0);
    expect(cycleProgress({ cycle: 1, cycleLen: 4 })).toBe(0.75);
    expect(cycleProgress({ cycle: 0, cycleLen: 4 })).toBe(1);
  });

  it('is absent when idle, or when the length of the cycle is unknown', () => {
    expect(cycleProgress({ cycle: -1, cycleLen: 4 })).toBeUndefined();
    expect(cycleProgress({ cycleLen: 4 })).toBeUndefined();
    expect(cycleProgress({ cycle: 2 })).toBeUndefined();
    expect(ringProgress({ cycle: -1, cycleLen: 0.1 }, 0)).toBeUndefined();
  });
});

describe('ring around the symbol', () => {
  it('turns with the cycle under the threshold', () => {
    expect(ringProgress({ cycle: 0.25, cycleLen: 0.5 }, 0)).toBe(0.5);
    const len = 1 / (CYCLE_RING.steadyFrom - 0.1);
    expect(ringProgress({ cycle: len / 2, cycleLen: len }, 0)).toBeCloseTo(0.5);
  });

  it('stays full from the threshold on', () => {
    for (const speed of [CYCLE_RING.steadyFrom, CYCLE_RING.steadyFrom * 2]) {
      expect(ringProgress({ cycle: 0.5 / speed, cycleLen: 1 / speed }, 0)).toBe(1);
    }
  });

  it('holds the still ring for a moment between two operations, and only that one', () => {
    const at = (cycleLen: number, time: number) =>
      ringProgress({ cycle: -1, cycleLen, flashTick: 0 }, time);
    const fast = 1 / CYCLE_RING.steadyFrom;
    expect(at(fast, CYCLE_RING.hold - 0.1)).toBe(1);
    expect(at(fast, CYCLE_RING.hold + 0.1)).toBeUndefined();
    expect(at(1, 0)).toBeUndefined();
  });
});
