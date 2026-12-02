import { describe, expect, it } from 'vitest';
import { OUTPUT_BUFFER_SIZE } from '../../src/config/balance';
import { BUILDINGS, operationOf, trackOf } from '../../src/config/buildings';
import { CARDS } from '../../src/config/cards';
import { OPERATIONS } from '../../src/config/operations';
import { INT_MAX, INT_MIN } from '../../src/core/intmath';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize, stateHash } from '../../src/save/serialize';
import { cycleDuration } from '../../src/sim/operators';
import { runTicks } from '../../src/sim/tick';
import { World } from '../../src/sim/world';
import { DepositMap } from '../../src/world/chunks';
import { makeWorld } from './helpers/scenario';

function setup(): World {
  const world = makeWorld();
  world.state.unlockedBuildings.push('adder', 'multiplier', 'subtractor', 'divider');
  world.state.specials = { 'copier:base': 2 };
  return world;
}

describe('Copieur (docs/objets/copier.md)', () => {
  it('is a 2 × 2 like the divider: A and B on top, one copy on each bottom tile', () => {
    expect(operationOf('copier').id).toBe('copy');
    expect(trackOf('copier')).toBe('multiplier');
    expect(BUILDINGS.copier).toMatchObject({ w: 2, h: 2, rotatable: true });
    expect(BUILDINGS.copier.tiles.map((t) => t.role)).toEqual(['A', 'B', 'Q', 'R']);
    const card = CARDS.find((c) => c.id === 'copier');
    expect(card?.effect).toEqual({ kind: 'special', building: 'copier', count: 1 });
    expect(card).toMatchObject({ minLevel: 22, maxPicks: 2 });
    expect(card?.pity).toBeUndefined();
  });

  it('copies A twice whatever B is: negatives, 0, the bounds', () => {
    const { compute } = OPERATIONS.copy;
    for (const [a, b] of [
      [631, 1],
      [631, 631],
      [-34, 5],
      [0, -7],
      [INT_MAX, INT_MIN],
      [INT_MIN, 0],
    ] as const) {
      expect(compute(a, b)).toEqual({ Q: a, R: a });
    }
  });

  it('burns one B per cycle and gives two copies of A', () => {
    const world = setup();
    const b = world.addBuilding('copier', 20, 20, 0);
    b.inA?.push(631, 631, 631);
    b.inB?.push(1, 4, 8);
    runTicks(world, 600);
    // Unconnected outputs: two cycles fill both buffers, the third waits (nothing is lost).
    expect(b.inA).toEqual([631]);
    expect(b.inB).toEqual([8]);
    expect(b.outQ).toEqual([631, 631]);
    expect(b.outR).toEqual([631, 631]);
    // Its scan bar reads the length of the cycle it started (runtime only, never saved).
    expect(b.cycleLen).toBeCloseTo(cycleDuration(world, { type: 'copier', id: b.id }), 10);
  });

  it('waits for fuel, and waits while one output is full (no copy lost)', () => {
    const world = setup();
    const b = world.addBuilding('copier', 20, 20, 0);
    b.inA?.push(7);
    runTicks(world, 600);
    expect(b.inA).toEqual([7]);
    expect(b.outQ).toEqual([]);
    // R full (its buffer holds OUTPUT_BUFFER_SIZE items): the cycle never starts.
    for (let i = 0; i < OUTPUT_BUFFER_SIZE; i++) b.outR?.push(9);
    b.inB?.push(1);
    runTicks(world, 600);
    expect(b.inA).toEqual([7]);
    expect(b.inB).toEqual([1]);
    expect(b.outQ).toEqual([]);
  });

  it('round trip keeps a copier and its buffers', () => {
    const world = setup();
    world.state.specials['copier:legendaire'] = 1;
    const b = world.addBuilding('copier', 20, 20, 1, { native: 'legendaire' });
    b.inA?.push(12);
    const cam = { x: 0, y: 0, zoom: 1 };
    const data = validateSave(JSON.parse(JSON.stringify(serialize(world, cam))));
    const { state } = deserialize(data);
    const back = new World(state, new DepositMap(state.seed));
    expect(stateHash(back, cam)).toBe(stateHash(world, cam));
    expect(back.buildingAt(20, 20)).toMatchObject({ type: 'copier', edition: 'legendaire' });
  });
});
