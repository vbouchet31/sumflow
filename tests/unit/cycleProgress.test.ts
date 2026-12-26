import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../../src/config/balance';
import { CYCLE_RING, EXTRACTOR_FLASH } from '../../src/config/colors';
import { cycleProgress, extractorFlash, ringProgress } from '../../src/render/cycleProgress';
import { W } from '../../src/core/grid';
import { runTicks } from '../../src/sim/tick';
import { beltLine, makeWorld } from './helpers/scenario';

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

describe('flash of an extractor', () => {
  it('fades after each number up to the threshold, included', () => {
    const b = { flashTick: 100, cycleLen: 1 / EXTRACTOR_FLASH.steadyAbove };
    expect(extractorFlash(b, 100)).toBe(1);
    expect(extractorFlash(b, 103)).toBeCloseTo(2 / 3);
    expect(extractorFlash(b, 109)).toBe(0);
    expect(extractorFlash({}, 100)).toBe(0);
  });

  it('is a still glow above the threshold, and goes out once blocked', () => {
    const b = { flashTick: 100, cycleLen: 1 / (EXTRACTOR_FLASH.steadyAbove + 0.5) };
    for (const age of [0, 5, 60]) expect(extractorFlash(b, 100 + age)).toBe(EXTRACTOR_FLASH.steady);
    expect(extractorFlash(b, 100 + (EXTRACTOR_FLASH.hold + 0.1) * TICK_RATE)).toBe(0);
  });

  it('follows the numbers really given out', () => {
    const world = makeWorld();
    const b = world.addBuilding('extractor', 13, -1, 0, { extractValue: 1 });
    runTicks(world, 2 * TICK_RATE);
    expect(b.flashTick).toBeUndefined(); // no belt: nothing comes out
    beltLine(world, 12, 0, W, 10);
    runTicks(world, 2 * TICK_RATE);
    expect(b.flashTick).toBeGreaterThan(0);
    expect(b.cycleLen).toBe(1);
  });

  it.each([1, 8])('goes out when every belt is blocked (level %i), and comes back', (level) => {
    const world = makeWorld();
    world.state.upgrades.extractor = level;
    const b = world.addBuilding('extractor', 13, -1, 0, { extractValue: 1 });
    beltLine(world, 12, 0, W, 3); // leads nowhere: it fills up
    runTicks(world, 30 * TICK_RATE);
    const last = b.flashTick;
    expect(last).toBeGreaterThan(0);
    for (let i = 0; i < 2 * TICK_RATE; i++) {
      runTicks(world, 1);
      expect(extractorFlash(b, world.state.tick)).toBe(0);
    }
    expect(b.flashTick).toBe(last);
    beltLine(world, 9, 0, W, 7); // on to the hub: the numbers move again
    runTicks(world, 5 * TICK_RATE);
    expect(b.flashTick).toBeGreaterThan(last ?? 0);
  });
});
