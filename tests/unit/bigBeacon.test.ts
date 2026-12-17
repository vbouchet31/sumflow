import { describe, expect, it } from 'vitest';
import { placeBeacon, planBeacon } from '../../src/build/placement';
import { ToolController } from '../../src/build/tools';
import { BIG_BEACON, MAX_BEACONS, MAX_BIG_BEACONS } from '../../src/config/beacon';
import { BUILDINGS } from '../../src/config/buildings';

import { TICK_RATE } from '../../src/config/balance';
import { E } from '../../src/core/grid';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import {
  beaconCentre,
  beaconCoverage,
  beaconSpeed,
  freeBeaconList,
  fuelOf,
  inZone,
  isLit,
  maxLight,
  ownedBeacons,
} from '../../src/sim/beacon';
import { drawOffer, isAvailable } from '../../src/sim/offers';
import { cardDef, grantCard, offerContext } from '../../src/sim/rewards';
import { runTicks } from '../../src/sim/tick';
import type { World } from '../../src/sim/world';
import { beaconCapacity } from '../../src/simtools/tools';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };
/** Away from the hub: every test position is relative to this tile. */
const O = 20;

/** A world holding these balises, in this order ('s' a Petite, 'b' a Grande). */
function withBeacons(sizes: string): World {
  const world = makeWorld();
  world.state.level = 22;
  for (const s of sizes) grantCard(world.state, s === 'b' ? 'big-beacon' : 'beacon');
  return world;
}

describe('Grande balise (docs/objets/big-beacon.md)', () => {
  it('is a 3×3 whose circle has radius 7.5 from its centre: 201 tiles', () => {
    expect(BUILDINGS['big-beacon']).toMatchObject({ w: 3, h: 3, anyRole: 'input' });
    let n = 0;
    for (let x = -12; x < 12; x++)
      for (let y = -12; y < 12; y++) if (inZone(0.5, 0.5, x, y, BIG_BEACON.radius)) n++;
    expect(n).toBe(201);
  });

  it('shares one numbering with the Petites, five in all, two Grandes at most', () => {
    const world = withBeacons('sbbbsss');
    const own = ownedBeacons(world.state);
    expect(own.map((b) => b.size)).toEqual(['small', 'big', 'big', 'small', 'small']);
    expect(own.map((b) => b.index)).toEqual([0, 1, 2, 3, 4]);
    expect(own).toHaveLength(MAX_BEACONS);
    expect(own.filter((b) => b.size === 'big')).toHaveLength(MAX_BIG_BEACONS);
  });

  it('is offered after a Petite, from level 20, never beside a Petite, never past five', () => {
    const world = withBeacons('');
    world.state.unlockedBuildings.push('multiplier', 'subtractor');
    const big = cardDef('big-beacon');
    const small = cardDef('beacon');
    if (!big || !small) throw new Error('no card');
    expect(isAvailable(big, offerContext(world.state, 22, 1))).toBe(false);
    grantCard(world.state, 'beacon');
    expect(isAvailable(big, offerContext(world.state, 19, 1))).toBe(false);
    expect(isAvailable(big, offerContext(world.state, 22, 1))).toBe(true);
    // Never in the same offer, even with four cards and the Petite overdue (forced first).
    world.state.picks.push(
      { card: 'eventail', edition: 'base' },
      { card: 'eventail-2', edition: 'base' },
    );
    let both = 0;
    let seen = 0;
    for (let palier = 1; palier < 300; palier++) {
      const ctx = {
        ...offerContext(world.state, 30, palier),
        pity: palier % 2 ? { beacon: 99 } : {},
      };
      const ids = drawOffer(ctx).cards.map((c) => c.card);
      if (ids.includes('big-beacon')) seen++;
      if (ids.includes('beacon') && ids.includes('big-beacon')) both++;
    }
    expect(seen).toBeGreaterThan(0);
    expect(both).toBe(0);
    // Five balises in all: neither card once they are reached.
    for (let i = 0; i < 4; i++) grantCard(world.state, i < 2 ? 'big-beacon' : 'beacon');
    const ctx = offerContext(world.state, 30, 1);
    expect(isAvailable(small, ctx)).toBe(false);
    expect(isAvailable(big, ctx)).toBe(false);
  });

  it('places the chosen balise with the footprint of its size', () => {
    const world = withBeacons('sb');
    const plan = planBeacon(world, O + 1, O + 1, 1);
    expect(plan).toMatchObject({ type: 'big-beacon', x: O, y: O, ok: true, beacon: 1 });
    const b = placeBeacon(world, plan);
    if (!b) throw new Error('not placed');
    expect(b).toMatchObject({ type: 'big-beacon', beacon: 1 });
    expect(beaconCentre(b)).toEqual({ x: O + 1.5, y: O + 1.5 });
    // The Petite is left: the next plan is a 2×2 of index 0, whatever was chosen.
    expect(freeBeaconList(world.state).map((f) => f.index)).toEqual([0]);
    expect(planBeacon(world, O + 10, O + 10, 1)).toMatchObject({ type: 'beacon', beacon: 0 });
  });

  it('reaches farther, burns a number a second, holds 8 s of light', () => {
    const world = withBeacons('b');
    world.state.unlockedBuildings.push('adder');
    const bc = placeBeacon(world, planBeacon(world, O + 1, O + 1));
    if (!bc) throw new Error('not placed');
    // Centre (O + 1.5, O + 1.5): an adder on the 6th tile beyond its edge is covered, not on the 7th.
    const near = world.addBuilding('adder', O + 8, O + 1, 0);
    const far = world.addBuilding('adder', O + 9, O + 1, 0);
    expect(beaconCoverage(world).get(near.id)).toEqual([bc]);
    expect(beaconCoverage(world).has(far.id)).toBe(false);
    expect(maxLight('big')).toBe(8);
    // Fed by a belt: one number gives 1 s.
    const fuel = fuelOf(world.state, bc);
    beltLine(world, O - 3, O + 1, E, 3);
    const belt = world.beltAt(O - 1, O + 1);
    if (!belt) throw new Error();
    belt.item = { value: fuel, progress: 1, from: null, stamp: 0, src: -1 };
    runTicks(world, 1);
    expect(isLit(bc)).toBe(true);
    expect(bc.fuel).toBeLessThanOrEqual(1);
    expect(beaconSpeed(world, near.id)).toBeCloseTo(1.5, 10);
    runTicks(world, Math.round(1.1 * TICK_RATE));
    expect(isLit(bc)).toBe(false);
  });

  it('is saved and loaded with its size; a save with the wrong size is refused', () => {
    const world = withBeacons('bs');
    placeBeacon(world, planBeacon(world, O + 1, O + 1, 0));
    const json = JSON.parse(JSON.stringify(serialize(world, CAM)));
    const back = deserialize(validateSave(json));
    const placed = [...back.state.buildings.values()].filter((b) => b.type === 'big-beacon');
    expect(placed.map((b) => b.beacon)).toEqual([0]);
    const bad = JSON.parse(JSON.stringify(json));
    for (const b of bad.buildings) if (b.type === 'big-beacon') b.type = 'beacon';
    expect(() => validateSave(bad)).toThrow();
  });

  it('the O key goes through the free balises, the strip chooses one', () => {
    const world = withBeacons('sbs');
    const tools = new ToolController(world);
    expect(tools.beaconKey()).toBe(true);
    expect(tools.tool).toBe('beacon');
    expect(tools.nextBeacon?.index).toBe(0);
    tools.beaconKey();
    expect(tools.nextBeacon).toMatchObject({ index: 1, size: 'big' });
    tools.beaconKey();
    tools.beaconKey();
    expect(tools.nextBeacon?.index).toBe(0);
    tools.chooseBeacon(2);
    expect(tools.nextBeacon?.index).toBe(2);
    expect(tools.beaconChoices.map((b) => b.index)).toEqual([0, 1, 2]);
    expect(tools.beaconStock).toEqual({ owned: 3, free: 3 });
  });

  it('counts for more generic capacity in the simulator, at twice the number cost', () => {
    const small = withBeacons('s');
    const big = withBeacons('b');
    // Same number burnt, free numbers: the Grande covers a larger share.
    const fuel = ownedBeacons(small.state)[0]?.fuel;
    const pick = big.state.picks[big.state.picks.length - 1];
    if (fuel === undefined || !pick) throw new Error('no balise');
    pick.value = fuel;
    expect(beaconCapacity(big.state, 100, () => 0)).toBeCloseTo(100 + 100 * 0.375 * 0.5, 10);
    expect(beaconCapacity(small.state, 100, () => 0)).toBeCloseTo(100 + 100 * 0.25 * 0.5, 10);
    // Each number costs 1: the Grande burns one a second, the Petite one every 2 s.
    expect(beaconCapacity(big.state, 100, () => 1)).toBeCloseTo(100 + 18.75 - 1, 10);
    expect(beaconCapacity(small.state, 100, () => 1)).toBeCloseTo(100 + 12.5 - 0.5, 10);
  });
});
