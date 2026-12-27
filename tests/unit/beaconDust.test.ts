import { describe, expect, it } from 'vitest';
import { BEACON_CHALK } from '../../src/config/beacon';
import { BEACON_FIZZ } from '../../src/config/effects';
import {
  type BeaconTier,
  beaconTier,
  keepAt,
  smokeFrame,
  smokeGrains,
  smokeImage,
} from '../../src/render/beaconDust';
import { shapeOf } from '../../src/render/buildingOutline';

const { loop, frames, takes, speed } = BEACON_FIZZ;
const adder = shapeOf({ x: 0, y: 0, type: 'adder', rot: 0 });
const TIERS: BeaconTier[] = ['base', 'brillante', 'legendaire'];

/** Grains of every frame of every take: what a building shows over a whole loop. */
function allGrains(tier: BeaconTier, keep = 1) {
  const out = [];
  for (let take = 0; take < takes; take++)
    for (let i = 0; i < frames; i++) out.push(...smokeGrains(adder, tier, take, i / frames, keep));
  return out;
}

describe('chalk smoke of a balise (issue 205)', () => {
  it('is in the chalk of the balise, with some white', () => {
    for (const tier of TIERS) {
      const colors = new Set(allGrains(tier).map((g) => g.color));
      expect(colors).toEqual(new Set([BEACON_CHALK[tier], '#ffffff']));
    }
    expect(beaconTier(undefined)).toBe('base');
    expect(beaconTier('legendaire')).toBe('legendaire');
  });

  it('rises: grains end higher than they start', () => {
    for (const tier of TIERS) {
      const grains = allGrains(tier);
      const old = grains.filter((g) => g.alpha < 0.3);
      const young = grains.filter((g) => g.alpha > 0.9);
      const mean = (gs: typeof grains) => gs.reduce((n, g) => n + g.y, 0) / gs.length;
      expect(mean(old)).toBeLessThan(mean(young) - 0.4);
      // Up to above the building, never far below it.
      expect(Math.min(...grains.map((g) => g.y))).toBeLessThan(-0.5);
      expect(Math.max(...grains.map((g) => g.y))).toBeLessThan(adder.h + 0.3);
    }
  });

  it('has more grains, and goes faster, for a better balise', () => {
    const counts = TIERS.map((t) => allGrains(t).length);
    expect(counts[0]).toBeLessThan(counts[1] ?? 0);
    expect(counts[1]).toBeLessThan(counts[2] ?? 0);
    expect(speed.base).toBeLessThan(speed.brillante);
    expect(speed.brillante).toBeLessThan(speed.legendaire);
  });

  it('loops at the speed of its balise', () => {
    const b = { x: 12, y: -7 };
    for (const tier of TIERS) {
      const period = loop / speed[tier];
      expect(smokeFrame(b, tier, 3 + period)).toEqual(smokeFrame(b, tier, 3));
      const seen = new Set<number>();
      for (let i = 0; i < frames; i++)
        seen.add(smokeFrame(b, tier, ((i + 0.5) * period) / frames).frame);
      expect(seen.size).toBe(frames);
    }
    const [first, last] = [0, 1].map((t) => smokeGrains(adder, 'brillante', 1, t));
    expect(last?.length).toBe(first?.length);
    last?.forEach((g, i) => expect(g.y).toBeCloseTo(first?.[i]?.y ?? NaN, 5));
  });

  it('never leaves an accelerated building without smoke', () => {
    for (let take = 0; take < takes; take++)
      for (let i = 0; i < frames; i++)
        expect(smokeGrains(adder, 'base', take, i / frames).length).toBeGreaterThan(5);
  });

  it('keeps fewer grains zoomed out, always the same ones', () => {
    expect(keepAt(1.2)).toBe(1);
    expect(keepAt(0.7)).toBe(2);
    expect(keepAt(0.35)).toBe(3);
    const all = smokeGrains(adder, 'legendaire', 0, 0.4);
    const thin = smokeGrains(adder, 'legendaire', 0, 0.4, 3);
    expect(thin.length).toBeLessThan(all.length / 2);
    for (const g of thin) expect(all).toContainEqual(g);
  });

  it('shares its images between buildings of one footprint, whatever their id', () => {
    const divider = shapeOf({ x: 9, y: 9, type: 'divider', rot: 1 });
    expect(smokeImage(divider, 'base', 2, 5)).toBe(smokeImage(adder, 'base', 2, 5));
    expect(smokeImage(adder, 'base', 2, 5)).not.toBe(smokeImage(adder, 'brillante', 2, 5));
  });
});
