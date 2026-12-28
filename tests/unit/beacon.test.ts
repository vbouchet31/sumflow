import { describe, expect, it } from 'vitest';
import { planBeacon, placeBeacon } from '../../src/build/placement';
import { copyArea } from '../../src/build/clipboard';
import { History } from '../../src/build/history';
import { operatorSpeed, TICK_RATE, TRACKS } from '../../src/config/balance';
import { BEACON, MAX_BEACONS } from '../../src/config/beacon';
import { BUILDINGS } from '../../src/config/buildings';
import { CARDS } from '../../src/config/cards';
import { E, N } from '../../src/core/grid';
import { mulberry32 } from '../../src/core/rng';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import {
  beaconCoverage,
  beaconFactor,
  beaconSpeed,
  coveredBy,
  demandedNumbers,
  drawFuel,
  freeBeacon,
  fuelOf,
  fuelRange,
  inZone,
  isAccelerable,
  isLit,
  MAX_LIGHT,
  ownedBeacons,
} from '../../src/sim/beacon';
import { portFaces } from '../../src/sim/entities';
import { extractorRate } from '../../src/sim/extractor';
import { ensureLevels } from '../../src/sim/levels';
import { drawOffer, isAvailable } from '../../src/sim/offers';
import { cycleDuration } from '../../src/sim/operators';
import { describeTile } from '../../src/ui/tooltip';
import { setLocale } from '../../src/i18n';
import { sorterCycle } from '../../src/sim/sorter';
import { grantCard, obtainCard, offerContext } from '../../src/sim/rewards';
import { runTicks } from '../../src/sim/tick';
import { ensureSequence } from '../../src/sim/upgrades';
import type { World } from '../../src/sim/world';
import { beaconCapacity } from '../../src/simtools/tools';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };

/** A world with `n` balises owned (base edition unless given). */
function withBeacons(n: number, edition: 'base' | 'brillante' | 'legendaire' = 'base'): World {
  const world = makeWorld();
  world.state.level = 18;
  for (let i = 0; i < n; i++) grantCard(world.state, 'beacon', edition);
  return world;
}

/** Away from the hub: every test position is relative to this tile. */
const O = 20;

/** Place the next free balise with its top-left tile at `(O + x, O + y)`. */
function place(world: World, x: number, y: number) {
  const plan = planBeacon(world, O + x, O + y);
  expect(plan).toMatchObject({ x: O + x, y: O + y, ok: true });
  const b = placeBeacon(world, plan);
  if (!b) throw new Error('not placed');
  return b;
}

describe('Balise (docs/objets/beacon.md)', () => {
  it('a 2×2 that takes its number in on its 8 outer faces', () => {
    expect(BUILDINGS.beacon).toMatchObject({ w: 2, h: 2, rotatable: false, anyRole: 'input' });
    const faces = portFaces('beacon', 0, 0, 0);
    expect(faces).toHaveLength(8);
    expect(faces.every((f) => f.kind === 'in')).toBe(true);
  });

  it('one card is one balise, five at most, from level 14 once − is unlocked', () => {
    const card = CARDS.find((c) => c.id === 'beacon');
    if (!card) throw new Error();
    expect(card).toMatchObject({
      drawable: true,
      effect: { kind: 'beacon' },
      requires: [{ building: 'subtractor' }],
      minLevel: 14,
      maxPicks: MAX_BEACONS,
      pity: 6,
    });
    const world = makeWorld();
    world.state.unlockedBuildings.push('subtractor');
    const ctx = (level: number) => offerContext(world.state, level);
    expect(isAvailable(card, ctx(13))).toBe(false);
    expect(isAvailable(card, ctx(14))).toBe(true);
    for (let i = 0; i < MAX_BEACONS; i++) grantCard(world.state, 'beacon');
    expect(isAvailable(card, ctx(30))).toBe(false);
  });

  it('burns a number nothing else asks for, in the range of the level target', () => {
    for (const seed of [1, 2, 3, 77, 4242]) {
      for (const level of [14, 18, 24, 35]) {
        const target = ensureLevels(seed, [], level)[level - 1]?.target ?? 0;
        const { lo, hi } = fuelRange(target);
        const taken: number[] = [];
        for (let k = 0; k < MAX_BEACONS; k++) {
          const fuel = drawFuel(seed, level, taken, mulberry32(seed * 31 + level * 7 + k));
          expect(fuel).toBeGreaterThanOrEqual(lo);
          expect(fuel).toBeLessThanOrEqual(hi);
          expect(taken).not.toContain(fuel);
          // No level target of the game, no term of any upgrade sequence.
          for (const l of ensureLevels(seed, [], level + 30)) expect(l.target).not.toBe(fuel);
          for (const track of TRACKS)
            expect(ensureSequence(seed, track, [], 40)).not.toContain(fuel);
          expect(demandedNumbers(seed, level, hi).has(fuel)).toBe(false);
          taken.push(fuel);
        }
      }
    }
    expect(fuelRange(324)).toEqual({ lo: 49, hi: 113 });
    expect(fuelRange(10)).toEqual({ lo: 30, hi: 30 });
  });

  it('the number is drawn with the offer, shown on the card, kept by the pick', () => {
    const world = makeWorld(5);
    world.state.unlockedBuildings.push('multiplier', 'subtractor');
    let found = null;
    for (let palier = 1; palier < 200 && !found; palier++) {
      const offer = drawOffer({ ...offerContext(world.state, 20, palier), pity: { beacon: 99 } });
      found = offer.cards.find((c) => c.card === 'beacon') ?? null;
    }
    if (!found) throw new Error('never offered');
    expect(found.value).toBeGreaterThanOrEqual(30);
    // Same context, same card: a reload shows the same number.
    obtainCard(world.state, found, 20, 1);
    expect(ownedBeacons(world.state)).toEqual([
      { index: 0, fuel: found.value, edition: found.edition, size: 'small' },
    ]);
    // The next balise burns another number.
    expect(offerContext(world.state, 20, 2).beaconFuels).toEqual([found.value]);
  });

  it('five balises at most, each one placed and saved under its own index', () => {
    expect(MAX_BEACONS).toBe(5);
    const world = withBeacons(MAX_BEACONS + 1);
    const own = ownedBeacons(world.state);
    expect(own.map((b) => b.index)).toEqual([0, 1, 2, 3, 4]);
    expect(new Set(own.map((b) => b.fuel)).size).toBe(MAX_BEACONS);
    for (let i = 0; i < MAX_BEACONS; i++) place(world, i * 3, 0);
    expect(freeBeacon(world.state)).toBeNull();
    const back = deserialize(validateSave(JSON.parse(JSON.stringify(serialize(world, CAM)))));
    const indices = [...back.state.buildings.values()]
      .filter((b) => b.type === 'beacon')
      .map((b) => b.beacon)
      .sort();
    expect(indices).toEqual([0, 1, 2, 3, 4]);
  });

  it('a tile counts when any part of it touches the circle: 88 tiles', () => {
    let n = 0;
    for (let x = -10; x < 10; x++) for (let y = -10; y < 10; y++) if (inZone(0, 0, x, y)) n++;
    expect(BEACON.radius).toBe(5);
    expect(n).toBe(88);
    // Tile (3, 3): its corner is 4.24 away; tile (4, 3): 5 away (outside).
    expect(inZone(0, 0, 3, 3)).toBe(true);
    expect(inZone(0, 0, 4, 3)).toBe(false);
  });

  it('covers the operators and extractors with one tile in the zone, nothing else', () => {
    const world = withBeacons(1);
    world.state.unlockedBuildings.push('adder', 'storage');
    const bc = place(world, 0, 0); // centre (1, 1)
    const near = world.addBuilding('adder', O + 4, O + 4, 0); // corner (4, 4): 4.24 away
    const far = world.addBuilding('adder', O + 5, O + 4, 0); // corner (5, 4): 5 away
    const storage = world.addBuilding('storage', O + -4, O + 0, 0);
    const ext = world.addBuilding('extractor', O + -6, O + -4, 0, { extractValue: 1 }); // corner (-3, -1)
    const cover = beaconCoverage(world);
    expect(cover.get(near.id)).toEqual([bc]);
    expect(cover.has(far.id)).toBe(false);
    expect(cover.has(storage.id)).toBe(false);
    expect(cover.get(ext.id)).toEqual([bc]);
    // Moving a building recomputes the coverage.
    world.removeBuilding(near.id);
    expect(beaconCoverage(world).has(near.id)).toBe(false);
  });

  it('only its own number feeds it, four at most; then it burns 2 s each', () => {
    const world = withBeacons(1);
    const bc = place(world, 0, 0);
    const fuel = fuelOf(world.state, bc);
    expect(isLit(bc)).toBe(false);
    beltLine(world, O + -3, O + 0, E, 3);
    const belt = world.beltAt(O + -1, O + 0);
    if (!belt) throw new Error();
    // Another number waits on its belt, refused.
    belt.item = { value: fuel + 1, progress: 1, from: null, stamp: 0, src: -1 };
    runTicks(world, 30);
    expect(world.beltAt(O + -1, O + 0)?.item?.value).toBe(fuel + 1);
    expect(isLit(bc)).toBe(false);
    // Its own number: taken, lit.
    for (let i = 0; i < 6; i++) {
      belt.item = { value: fuel, progress: 1, from: null, stamp: world.state.tick, src: -1 };
      runTicks(world, 1);
    }
    expect(isLit(bc)).toBe(true);
    // Full after 4 numbers (8 s): the fifth waits.
    expect(bc.fuel).toBeLessThanOrEqual(MAX_LIGHT);
    expect(world.beltAt(O + -1, O + 0)?.item?.value).toBe(fuel);
    runTicks(world, Math.round(MAX_LIGHT * TICK_RATE));
    // The waiting number went in as room was made; it burns out 2 s later.
    runTicks(world, Math.round((BEACON.burnSeconds + 0.1) * TICK_RATE));
    expect(isLit(bc)).toBe(false);
  });

  it('speeds up by 1.5, 1.75, 2 with its edition, on top of the building’s own edition', () => {
    const world = withBeacons(1);
    world.state.unlockedBuildings.push('adder');
    const bc = place(world, 0, 0);
    const add = world.addBuilding('adder', O + 2, O + 0, 0);
    const base = 1 / operatorSpeed('adder', world.state.upgrades.adder);
    // Unlit: no effect.
    expect(cycleDuration(world, { type: 'adder', id: add.id })).toBeCloseTo(base, 10);
    bc.fuel = MAX_LIGHT;
    expect(beaconSpeed(world, add.id)).toBeCloseTo(1.5, 10);
    expect(cycleDuration(world, { type: 'adder', id: add.id })).toBeCloseTo(base / 1.5, 10);
    // A brillante adder: 1.25 × 1.5.
    expect(cycleDuration(world, { type: 'adder', edition: 'brillante', id: add.id })).toBeCloseTo(
      base / (1.25 * 1.5),
      10,
    );
    world.setBuildingEdition(bc, 'brillante', true);
    expect(beaconFactor(bc)).toBeCloseTo(1.75, 10);
    world.setBuildingEdition(bc, 'legendaire', true);
    expect(beaconSpeed(world, add.id)).toBeCloseTo(2, 10);
  });

  it('two balises do not stack: the best lit one counts', () => {
    const world = withBeacons(2);
    world.state.unlockedBuildings.push('adder');
    const a = place(world, 0, 0);
    const b = place(world, 6, 0);
    world.setBuildingEdition(b, 'legendaire', true);
    const add = world.addBuilding('adder', O + 3, O + 0, 0);
    expect(beaconCoverage(world).get(add.id)).toHaveLength(2);
    a.fuel = MAX_LIGHT;
    expect(beaconSpeed(world, add.id)).toBeCloseTo(1.5, 10);
    b.fuel = MAX_LIGHT;
    expect(beaconSpeed(world, add.id)).toBeCloseTo(2, 10);
    a.fuel = 0;
    expect(beaconSpeed(world, add.id)).toBeCloseTo(2, 10);
  });

  it('extractors produce faster too', () => {
    const world = withBeacons(1);
    const bc = place(world, 0, 0);
    const ext = world.addBuilding('extractor', O + 2, O + 0, 0, { extractValue: 1 });
    const rate = extractorRate(world, ext);
    bc.fuel = MAX_LIGHT;
    expect(extractorRate(world, ext)).toBeCloseTo(rate * 1.5, 10);
  });

  it('Trieurs sort faster too, by the same factors, times their edition (issue 203)', () => {
    const world = withBeacons(1);
    world.state.unlockedBuildings.push('sorter');
    const bc = place(world, 0, 0); // centre (1, 1)
    const near = world.addBuilding('sorter', O + 4, O + 4, 0); // corner (4, 4): 4.24 away
    const far = world.addBuilding('sorter', O + 5, O + 4, 0); // corner (5, 4): 5 away
    expect(isAccelerable('sorter')).toBe(true);
    expect(beaconCoverage(world).get(near.id)).toEqual([bc]);
    expect(beaconCoverage(world).has(far.id)).toBe(false);
    expect(coveredBy(world, bc)).toEqual([near]);
    const base = sorterCycle(world, far);
    // Unlit: no effect.
    expect(sorterCycle(world, near)).toBeCloseTo(base, 10);
    bc.fuel = MAX_LIGHT;
    expect(sorterCycle(world, far)).toBeCloseTo(base, 10);
    // Without an id (not placed), no balise.
    expect(sorterCycle(world, { type: 'sorter' })).toBeCloseTo(base, 10);
    // Edition of the Trieur × edition of the balise: the table of issue 203.
    const table = [
      [null, null, 1.5],
      [null, 'brillante', 1.75],
      [null, 'legendaire', 2],
      ['brillante', null, 1.875],
      ['brillante', 'brillante', 2.1875],
      ['brillante', 'legendaire', 2.5],
      ['legendaire', null, 2.25],
      ['legendaire', 'brillante', 2.625],
      ['legendaire', 'legendaire', 3],
    ] as const;
    for (const [own, beacon, x] of table) {
      world.setBuildingEdition(bc, beacon, true);
      world.setBuildingEdition(near, own, true);
      expect(sorterCycle(world, near)).toBeCloseTo(base / x, 10);
    }
  });

  it('the tooltip of a Trieur gives its speed with the balise, and which balise', () => {
    setLocale('en');
    const world = withBeacons(1);
    world.state.unlockedBuildings.push('sorter');
    const bc = place(world, 0, 0);
    const s = world.addBuilding('sorter', O + 3, O + 0, 0);
    const speed = (): string | undefined =>
      describeTile(world, s.x, s.y).find((l) => l.startsWith('Speed'));
    const before = speed();
    expect(describeTile(world, s.x, s.y).some((l) => l.startsWith('Sped up'))).toBe(false);
    bc.fuel = MAX_LIGHT;
    expect(speed()).not.toBe(before);
    expect(describeTile(world, s.x, s.y)).toContain('Sped up × 1.5 (beacon 1)');
  });

  it('a Trieur in the zone sorts 1.5 times more items in the same time', () => {
    const sorted = (lit: boolean): number => {
      const world = withBeacons(1);
      world.state.unlockedBuildings.push('sorter');
      const bc = place(world, 0, 0);
      const s = world.addBuilding('sorter', O + 3, O + 0, 0, { filter: { mode: 'gt', n: 4 } });
      bc.fuel = lit ? 1e9 : 0;
      // Alternately through ✓ and ✗: two outputs of 2 each, nothing waits.
      s.inA = [1, 5, 2, 6, 3, 7];
      runTicks(world, TICK_RATE);
      return 6 - (s.inA?.length ?? 0);
    };
    expect(sorted(false)).toBe(2);
    expect(sorted(true)).toBe(3);
  });

  it('each balise has its index, native edition and number; placing takes the lowest free', () => {
    const world = makeWorld();
    world.state.level = 18;
    grantCard(world.state, 'beacon', 'legendaire');
    grantCard(world.state, 'beacon');
    const own = ownedBeacons(world.state);
    expect(own.map((b) => b.edition)).toEqual(['legendaire', 'base']);
    expect(own[0]?.fuel).not.toBe(own[1]?.fuel);
    const first = place(world, 0, 0);
    expect(first).toMatchObject({ beacon: 0, edition: 'legendaire' });
    expect(fuelOf(world.state, first)).toBe(own[0]?.fuel);
    const second = place(world, 5, 0);
    expect(second.beacon).toBe(1);
    expect(second.edition).toBeUndefined();
    expect(freeBeacon(world.state)).toBeNull();
    expect(planBeacon(world, O + 20, O + 20).ok).toBe(false);
    // Demolished, then placed again: the same balise (index, edition, number).
    world.removeBuilding(first.id);
    expect(freeBeacon(world.state)?.index).toBe(0);
    expect(place(world, 10, 10)).toMatchObject({ beacon: 0, edition: 'legendaire' });
  });

  it('undo and redo put the same balise back', () => {
    const world = withBeacons(1);
    const history = new History(world);
    history.run(() => placeBeacon(world, planBeacon(world, O, O)));
    expect(ownedBeacons(world.state)).toHaveLength(1);
    expect([...world.state.buildings.values()].some((b) => b.type === 'beacon')).toBe(true);
    history.undo();
    expect([...world.state.buildings.values()].some((b) => b.type === 'beacon')).toBe(false);
    history.redo();
    const b = [...world.state.buildings.values()].find((o) => o.type === 'beacon');
    expect(b?.beacon).toBe(0);
  });

  it('is never copied', () => {
    const world = withBeacons(1);
    place(world, 0, 0);
    world.setBelt(O + 3, O, 1 << N);
    const clip = copyArea(world, { x0: O - 1, y0: O - 1, x1: O + 4, y1: O + 3 });
    expect(clip?.buildings).toHaveLength(0);
    expect(clip?.belts).toHaveLength(1);
  });

  it('saves its index and light; a bad save is refused', () => {
    const world = withBeacons(2, 'brillante');
    const bc = place(world, 0, 0);
    bc.fuel = 3.5;
    const data = serialize(world, CAM);
    const back = deserialize(validateSave(JSON.parse(JSON.stringify(data))));
    const b = [...back.state.buildings.values()].find((o) => o.type === 'beacon');
    expect(b).toMatchObject({ beacon: 0, fuel: 3.5, edition: 'brillante' });
    const bad = (fn: (d: Record<string, unknown>) => void) => {
      const d = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
      fn(d);
      return () => validateSave(d);
    };
    const beaconOf = (d: Record<string, unknown>) =>
      (d['buildings'] as Record<string, unknown>[]).find((o) => o['type'] === 'beacon') ?? {};
    // Index not owned, light out of range, native edition not the pick's.
    expect(bad((d) => Object.assign(beaconOf(d), { beacon: 2 }))).toThrow();
    expect(bad((d) => Object.assign(beaconOf(d), { fuel: MAX_LIGHT + 1 }))).toThrow();
    expect(bad((d) => Object.assign(beaconOf(d), { edition: 'legendaire' }))).toThrow();
    // Two balises with the same index.
    expect(
      bad((d) => {
        const list = d['buildings'] as Record<string, unknown>[];
        list.push({ ...beaconOf(d), id: 999, x: O + 30, y: O + 30 });
      }),
    ).toThrow();
  });
});

describe('Balise in the simulator (docs/objets/beacon.md)', () => {
  it('adds capacity for each balise, best first, minus its numbers; never below', () => {
    const picks = [
      { card: 'beacon', edition: 'base' as const, value: 100 },
      { card: 'beacon', edition: 'legendaire' as const, value: 200 },
    ];
    // Free numbers: 20 × (1 + 0.25 × 1 [légendaire] + 0.25 × 0.5 [base]).
    expect(beaconCapacity({ picks: picks as never }, 20, () => 0)).toBeCloseTo(27.5, 10);
    // A number that costs 2 building-seconds: 0.5 / s each costs 1 building.
    expect(beaconCapacity({ picks: picks as never }, 20, () => 2)).toBeCloseTo(25.5, 10);
    // Too dear: left unfed.
    expect(beaconCapacity({ picks: picks as never }, 20, () => 1000)).toBe(20);
  });
});
