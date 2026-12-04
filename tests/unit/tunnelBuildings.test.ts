import { describe, expect, it } from 'vitest';
import { applyBeltPlan, computeLPath, planBeltPath } from '../../src/build/beltPath';
import { applyPaste, copyArea, planPaste } from '../../src/build/clipboard';
import { History } from '../../src/build/history';
import { applyMove, planMove } from '../../src/build/move';
import { demolishAt } from '../../src/build/placement';
import { TUNNEL } from '../../src/config/obstacles';
import { E, S } from '../../src/core/grid';
import { dirMask } from '../../src/sim/entities';
import { connectedOutputs } from '../../src/sim/outputs';
import { createInitialState } from '../../src/sim/state';
import { runTicks } from '../../src/sim/tick';
import { World } from '../../src/sim/world';
import { deserialize, serialize } from '../../src/save/serialize';
import { validateSave } from '../../src/save/schema';
import { DepositMap } from '../../src/world/chunks';
import { ObstacleMap } from '../../src/world/obstacles';

/**
 * Tunnels under buildings (docs/obstacles/tunnel-visuels.html): a belt drawn across a
 * building passes under it, as under an object of the board.
 */

/** A world without objects of the board, tunnels unlocked or not. */
function emptyWorld(unlockTunnel = true): World {
  const state = createInitialState(7);
  state.unlockedBuildings.push('adder');
  if (unlockTunnel) state.unlockedBuildings.push('tunnel');
  const deposits = new DepositMap(7);
  deposits.obstacles = new ObstacleMap(7, () => [], []);
  return new World(state, deposits);
}

/**
 * An adder at (40, 10), rotation 0: A at (40, 10), B at (41, 10), outputs O on row 11.
 * Its inputs face north (and west / east), its outputs south (and west / east).
 */
function withAdder(unlockTunnel = true): { world: World; history: History; adderId: number } {
  const world = emptyWorld(unlockTunnel);
  const adder = world.addBuilding('adder', 40, 10, 0);
  return { world, history: new History(world), adderId: adder.id };
}

/** Draw a belt from `(x1, y1)` to `(x2, y2)` as one undoable action. */
function draw(world: World, history: History, x1: number, y1: number, x2: number, y2: number) {
  const plan = planBeltPath(world, computeLPath(x1, y1, x2, y2, false));
  history.run(() => applyBeltPlan(world, plan));
  return plan;
}

/** The value, which the test expects to be there. */
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

const item = (value: number) => ({ value, progress: 0, from: null, stamp: 0, src: -1 });

describe('tunnels under buildings: drawing', () => {
  it('a belt drawn across a building passes under it, with a ramp on each side', () => {
    const { world, history } = withAdder();
    const plan = draw(world, history, 37, 10, 45, 10);
    const under = plan.filter((t) => t.status === 'tunnel');
    expect(under.map((t) => t.x)).toEqual([40, 41]);
    expect(plan.some((t) => t.status === 'blocked')).toBe(false);
    expect(plan.filter((t) => t.mouth).map((t) => t.x)).toEqual([39, 42]);
    for (const x of [40, 41]) {
      const b = world.beltAt(x, 10);
      expect(b?.outputs).toBe(dirMask(E));
      expect(b && world.isUnderground(b)).toBe(true);
    }
    expect(world.tunnelRun(must(world.beltAt(40, 10))).ok).toBe(true);
  });

  it('a belt that stops against a building feeds it: no tunnel', () => {
    const { world, history } = withAdder();
    const plan = draw(world, history, 37, 10, 39, 10);
    expect(plan.some((t) => t.status === 'tunnel')).toBe(false);
    expect(world.beltAt(40, 10)).toBeNull();
    // Released on the building itself: the same, its tiles are skipped.
    const onIt = planBeltPath(world, computeLPath(37, 11, 40, 11, false));
    expect(onIt.some((t) => t.status === 'tunnel')).toBe(false);
  });

  it('before tunnels are unlocked, a building is skipped as it always was', () => {
    const { world, history } = withAdder(false);
    const plan = draw(world, history, 37, 10, 45, 10);
    expect(plan.some((t) => t.status === 'tunnel')).toBe(false);
    expect(plan.filter((t) => t.status === 'blocked').map((t) => t.x)).toEqual([40, 41]);
    expect(world.beltAt(40, 10)).toBeNull();
  });

  it('touching buildings make one tunnel, within its reach', () => {
    const world = emptyWorld();
    world.addBuilding('adder', 40, 10, 0);
    world.addBuilding('adder', 42, 10, 0);
    const plan = planBeltPath(world, computeLPath(37, 10, 47, 10, false));
    expect(plan.filter((t) => t.status === 'tunnel')).toHaveLength(TUNNEL.maxLength);
    world.addBuilding('adder', 44, 10, 0);
    const longer = planBeltPath(world, computeLPath(37, 10, 49, 10, false));
    expect(longer.some((t) => t.status === 'tunnel')).toBe(false);
  });

  it('the hub is too wide to pass under', () => {
    const world = emptyWorld();
    const plan = planBeltPath(world, computeLPath(-6, 0, 6, 0, false));
    expect(plan.some((t) => t.status === 'tunnel')).toBe(false);
  });
});

describe('tunnels under buildings: simulation', () => {
  it('items go under the building untouched, and the building gets none of them', () => {
    const { world, history, adderId } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    must(world.beltAt(37, 10)).item = item(5);
    runTicks(world, 60 * 12);
    expect(world.beltAt(45, 10)?.item?.value).toBe(5);
    expect(world.state.buildings.get(adderId)?.inA).toEqual([]);
  });

  it('an input face across the tunnel still takes from its own belt', () => {
    const { world, history, adderId } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    // Feeding A from the north, across the tunnel.
    draw(world, history, 40, 7, 40, 9);
    must(world.beltAt(40, 7)).outputs = dirMask(S);
    must(world.beltAt(40, 7)).item = item(2);
    runTicks(world, 60 * 6);
    expect(world.state.buildings.get(adderId)?.inA?.length).toBe(1);
    for (const x of [40, 41, 42, 43, 44, 45]) expect(world.beltAt(x, 10)?.item ?? null).toBeNull();
  });

  it('a building never pushes into the ramps of a tunnel under it', () => {
    const { world, history, adderId } = withAdder();
    const adder = must(world.state.buildings.get(adderId));
    // A belt leaving from the east output face: connected.
    draw(world, history, 42, 11, 45, 11);
    expect(connectedOutputs(world, adder, 'O')).toBe(1);
    // The same belt as the way out of a tunnel along the output row: cut.
    draw(world, history, 37, 11, 45, 11);
    expect(world.isPortCut(41, 11, E)).toBe(true);
    expect(connectedOutputs(world, adder, 'O')).toBe(0);
  });
});

describe('tunnels under buildings: editing', () => {
  it('demolishing the building leaves the line, and undo puts it back over the tunnel', () => {
    const { world, history, adderId } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    const line = (): number[] => [37, 38, 39, 40, 41, 42].filter((x) => world.beltAt(x, 10));
    expect(line()).toHaveLength(6);
    history.run(() => demolishAt(world, 40, 10));
    expect(world.state.buildings.has(adderId)).toBe(false);
    expect(line()).toHaveLength(6);
    expect(world.isUnderground(must(world.beltAt(40, 10)))).toBe(false);
    history.undo();
    expect(world.state.buildings.has(adderId)).toBe(true);
    expect(line()).toHaveLength(6);
    expect(world.isUnderground(must(world.beltAt(40, 10)))).toBe(true);
    history.redo();
    expect(world.state.buildings.has(adderId)).toBe(false);
    expect(line()).toHaveLength(6);
  });

  it('cutting a ramp removes the tunnel under the building, undo brings both back', () => {
    const { world, history } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    history.run(() => demolishAt(world, 42, 10));
    expect(world.beltAt(40, 10)).toBeNull();
    expect(world.beltAt(41, 10)).toBeNull();
    history.undo();
    expect(world.beltAt(40, 10)).not.toBeNull();
    expect(world.beltAt(42, 10)).not.toBeNull();
  });

  it('moving the building does not drag the tunnel line along', () => {
    const { world, history, adderId } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    const plan = must(planMove(world, adderId, 40, 20, 0));
    expect(plan.belts).toEqual([]);
    history.run(() => applyMove(world, plan));
    for (const x of [37, 38, 39, 40, 41, 42]) expect(world.beltAt(x, 10)).not.toBeNull();
  });

  it('a copy keeps the tunnel under the building', () => {
    const { world, history } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    const clip = copyArea(world, { x0: 38, y0: 9, x1: 43, y1: 12 });
    if (!clip) throw new Error('nothing copied');
    const plan = planPaste(world, clip, 38, 30);
    history.run(() => applyPaste(world, plan));
    // The copy starts at the first belt of row 10: everything lands 20 rows lower.
    expect(world.buildingAt(40, 30)?.type).toBe('adder');
    expect(world.beltAt(40, 30)?.outputs).toBe(dirMask(E));
    expect(world.beltAt(41, 30)?.outputs).toBe(dirMask(E));
    expect(world.tunnelRun(must(world.beltAt(40, 30))).ok).toBe(true);
  });

  it('a save keeps the tunnel under the building', () => {
    const { world, history } = withAdder();
    draw(world, history, 37, 10, 45, 10);
    const data = validateSave(
      JSON.parse(JSON.stringify(serialize(world, { x: 0, y: 0, zoom: 1 }))),
    );
    const loaded = deserialize(data);
    const back = new World(loaded.state, world.deposits);
    expect(back.buildingAt(40, 10)?.type).toBe('adder');
    expect(back.beltAt(40, 10)?.outputs).toBe(dirMask(E));
    expect(back.tunnelRun(must(back.beltAt(40, 10))).ok).toBe(true);
  });
});
