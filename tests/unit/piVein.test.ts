import { describe, expect, it } from 'vitest';
import { demolishArea } from '../../src/build/area';
import { copyArea } from '../../src/build/clipboard';
import { History } from '../../src/build/history';
import { applyMove, isMovable, planMove } from '../../src/build/move';
import { applyBuildingPlan, planOperator } from '../../src/build/placement';
import { TICK_RATE } from '../../src/config/balance';
import { BUILDINGS } from '../../src/config/buildings';
import { CARDS, EDITION_EFFECTS } from '../../src/config/cards';
import { PI_DIGITS, PI_VEIN, PI_VEIN_CARD } from '../../src/config/piVein';
import { W } from '../../src/core/grid';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import { extractorRate } from '../../src/sim/extractor';
import { portFaces } from '../../src/sim/entities';
import { canPlaceType } from '../../src/sim/inventory';
import { isAvailable, nextPity } from '../../src/sim/offers';
import { grantCard, offerContext } from '../../src/sim/rewards';
import {
  canPlacePiVein,
  nextPiDigits,
  piDigitAt,
  piVeinRate,
  placedPiVein,
} from '../../src/sim/piVein';
import { runTicks } from '../../src/sim/tick';
import type { World } from '../../src/sim/world';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };
const card = CARDS.find((c) => c.id === PI_VEIN_CARD);

/** A world at level 8 (seed 1) with the Trieur and, if `pi`, the Filon π. */
function world8(pi = true): World {
  const world = makeWorld();
  world.state.level = 8;
  expect(grantCard(world.state, 'sorter')).toBeDefined();
  if (pi) expect(grantCard(world.state, PI_VEIN_CARD)).toBeDefined();
  return world;
}

/** Away from the hub: a free 3×3 (nothing built, no obstacle) is looked for around here. */
function freeSpot(world: World): { x: number; y: number } {
  for (let r = 10; r < 60; r++) {
    for (let x = -r; x <= r; x += 4) {
      if (world.isFootprintFree('pi-vein', x, r, 0)) return { x, y: r };
    }
  }
  throw new Error('no free ground');
}

/** Place the Filon π on a free spot. */
function place(world: World) {
  const at = freeSpot(world);
  const b = applyBuildingPlan(world, planOperator(world, 'pi-vein', at.x, at.y, 0));
  if (!b) throw new Error('not placed');
  return b;
}

/** Items on the belts of the world, in no particular order. */
function itemsOnBelts(world: World): number[] {
  const out: number[] = [];
  for (const b of world.state.belts.values()) if (b.item) out.push(b.item.value);
  return out;
}

describe('Filon π (docs/objets/pi-vein.md)', () => {
  it('holds the first 100 digits of π, every digit 8 times at least, the first 0 at 33', () => {
    expect(PI_DIGITS).toHaveLength(100);
    expect(PI_DIGITS.startsWith('31415926535897932384626433832795')).toBe(true);
    for (let d = 0; d <= 9; d++) {
      const n = [...PI_DIGITS].filter((c) => c === String(d)).length;
      expect(n).toBeGreaterThanOrEqual(8);
    }
    expect(PI_DIGITS.indexOf('0')).toBe(32);
  });

  it('reads its digits in a loop, from any position', () => {
    expect([0, 1, 2, 3, 4, 5].map(piDigitAt)).toEqual([3, 1, 4, 1, 5, 9]);
    expect(piDigitAt(100)).toBe(3);
    expect(piDigitAt(-1)).toBe(7);
    expect(nextPiDigits({ piPos: 98 }, 4)).toEqual([6, 7, 3, 1]);
  });

  it('a 3×3 that gives out on its 12 outer faces, movable, the extractor’s editions', () => {
    expect(BUILDINGS['pi-vein']).toMatchObject({ w: 3, h: 3, anyRole: 'output', rotatable: false });
    expect(portFaces('pi-vein', 0, 0, 0).filter((p) => p.kind === 'out')).toHaveLength(12);
    const b = place(world8());
    expect(isMovable(b)).toBe(true);
    expect(EDITION_EFFECTS['pi-vein']).toEqual(EDITION_EFFECTS.extractor);
  });

  it('a card with the Trieur, from level 6, once, its safety net off past its season', () => {
    expect(card).toMatchObject({ drawable: true, minLevel: 6, maxPicks: 1, pity: 3 });
    expect(card?.effect).toEqual({ kind: 'unlock', building: 'pi-vein' });
    if (!card) throw new Error('no card');
    const world = world8(false);
    world.state.level = 5;
    expect(isAvailable(card, offerContext(world.state, 5, 1))).toBe(false);
    world.state.level = 6;
    expect(isAvailable(card, offerContext(world.state, 6, 1))).toBe(true);
    // Without the Trieur: never offered.
    const bare = makeWorld();
    bare.state.level = 8;
    expect(isAvailable(card, offerContext(bare.state, 8, 1))).toBe(false);
    // Weight 0 from level 19: the safety net neither counts it nor forces it.
    world.state.level = 12;
    expect(nextPity(offerContext(world.state, 12, 1), [])[PI_VEIN_CARD]).toBe(1);
    world.state.level = 20;
    world.state.pity = { [PI_VEIN_CARD]: 5 };
    expect(nextPity(offerContext(world.state, 20, 1), [])[PI_VEIN_CARD]).toBe(5);
  });

  it('one on the map at a time: demolishing it puts it back in hand', () => {
    const world = world8();
    expect(canPlacePiVein(world.state)).toBe(true);
    const b = place(world);
    expect(placedPiVein(world.state)).toBe(b);
    expect(canPlaceType(world.state, 'pi-vein')).toBe(false);
    const at = freeSpot(world);
    expect(planOperator(world, 'pi-vein', at.x, at.y, 0).ok).toBe(false);
    world.removeBuilding(b.id);
    expect(canPlaceType(world.state, 'pi-vein')).toBe(true);
    // Not unlocked: never.
    expect(canPlaceType(world8(false).state, 'pi-vein')).toBe(false);
  });

  it('gives the digits of π in order, at an extractor’s rate', () => {
    const world = world8();
    const b = place(world);
    expect(piVeinRate(world, b)).toBeCloseTo(extractorRate(world, b) * PI_VEIN.rateFactor);
    // A long belt from its west face keeps every digit it gives.
    beltLine(world, b.x - 1, b.y + 1, W, 60);
    runTicks(world, 20 * TICK_RATE);
    const given = world.state.piPos;
    expect(given).toBeGreaterThan(5);
    const items = itemsOnBelts(world).sort((x, y) => x - y);
    const expected = [...PI_DIGITS.slice(0, given)].map(Number).sort((x, y) => x - y);
    expect(items).toEqual(expected);
  });

  it('blocked, it waits: no digit is skipped', () => {
    const world = world8();
    const b = place(world);
    // A 3-tile belt that leads nowhere: it fills, then the vein waits.
    beltLine(world, b.x - 1, b.y + 1, W, 3);
    runTicks(world, 30 * TICK_RATE);
    const pos = world.state.piPos;
    runTicks(world, 10 * TICK_RATE);
    expect(world.state.piPos).toBe(pos);
    const items = itemsOnBelts(world).sort((x, y) => x - y);
    expect(items).toEqual([...PI_DIGITS.slice(0, pos)].map(Number).sort((x, y) => x - y));
  });

  it('moved or demolished then put back, it goes on where it stopped', () => {
    const world = world8();
    const history = new History(world);
    const b = place(world);
    beltLine(world, b.x - 1, b.y + 1, W, 60);
    runTicks(world, 5 * TICK_RATE);
    const pos = world.state.piPos;
    expect(pos).toBeGreaterThan(0);
    const plan = planMove(world, b.id, b.x + 4, b.y + 4, 0);
    expect(plan?.building.ok).toBe(true);
    if (plan) history.run(() => applyMove(world, plan));
    expect(world.state.piPos).toBe(pos);
    history.run(() => world.removeBuilding(b.id));
    expect(placedPiVein(world.state)).toBeUndefined();
    // Undo brings it back (it is free again), redo takes it away.
    history.undo();
    expect(placedPiVein(world.state)).toBeDefined();
    history.redo();
    expect(placedPiVein(world.state)).toBeUndefined();
    const again = place(world);
    expect(again).toBeDefined();
    expect(world.state.piPos).toBe(pos);
  });

  it('is never copied, and a cut leaves it in place', () => {
    const world = world8();
    const b = place(world);
    const r = { x0: b.x - 1, y0: b.y - 1, x1: b.x + 3, y1: b.y + 3 };
    expect(copyArea(world, r)?.buildings ?? []).toHaveLength(0);
    demolishArea(world, r, { keepTeleporters: true });
    expect(world.state.buildings.has(b.id)).toBe(true);
  });

  it('saves its position in the digits; a bad save is refused', () => {
    const world = world8();
    const b = place(world);
    beltLine(world, b.x - 1, b.y + 1, W, 60);
    runTicks(world, 5 * TICK_RATE);
    const data = serialize(world, CAM);
    expect(data.piPos).toBe(world.state.piPos);
    const back = deserialize(validateSave(JSON.parse(JSON.stringify(data))));
    expect(back.state.piPos).toBe(world.state.piPos);
    expect(placedPiVein(back.state)).toMatchObject({ x: b.x, y: b.y });
    const bad = (fn: (d: Record<string, unknown>) => void) => {
      const d = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
      fn(d);
      return () => validateSave(d);
    };
    expect(bad((d) => (d['piPos'] = 100))).toThrow();
    expect(bad((d) => (d['piPos'] = -1))).toThrow();
    // Two on the map, or one without the card.
    const pi = (d: Record<string, unknown>) =>
      (d['buildings'] as Record<string, unknown>[]).find((o) => o['type'] === 'pi-vein') ?? {};
    expect(
      bad((d) =>
        (d['buildings'] as Record<string, unknown>[]).push({
          ...pi(d),
          id: 999,
          x: Number(pi(d)['x']) + 6,
        }),
      ),
    ).toThrow();
    expect(
      bad(
        (d) =>
          (d['unlockedBuildings'] = (d['unlockedBuildings'] as string[]).filter(
            (t) => t !== 'pi-vein',
          )),
      ),
    ).toThrow();
    // A save made before the Filon π: position 0.
    const old = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
    delete old['piPos'];
    expect(deserialize(validateSave(old)).state.piPos).toBe(0);
  });
});
