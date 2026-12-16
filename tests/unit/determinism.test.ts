import { describe, expect, it } from 'vitest';
import { E, N } from '../../src/core/grid';
import { deserialize, serialize, stateHash } from '../../src/save/serialize';
import type { Building } from '../../src/sim/entities';
import { extractorRate } from '../../src/sim/extractor';
import { runTicks } from '../../src/sim/tick';
import { World } from '../../src/sim/world';
import { beltLine, clearBoard, makeWorld } from './helpers/scenario';
import { DepositMap } from '../../src/world/chunks';

const CAM = { x: 0, y: 0, zoom: 1 };

/** Save then load: the world a player gets back after reloading the page. */
function reload(world: World): World {
  const { state } = deserialize(serialize(world, CAM));
  return new World(state, clearBoard(new DepositMap(state.seed)));
}

/** Values on the belts of column `x`, from `y0` going north (empty tiles skipped). */
function column(world: World, x: number, y0: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    const v = world.beltAt(x, y0 - i)?.item;
    if (v) out += String(v.value);
  }
  return out;
}

/**
 * Issue #132: two extractors on each side of one belt going north. Extractor 1 is removed
 * in a change, which is undone: it comes back last in the building map.
 */
function twoExtractors(): { world: World; first: Building; second: Building } {
  const world = makeWorld(7);
  const first = world.addBuilding('extractor', 100, 100, 0, { extractValue: 1 });
  const second = world.addBuilding('extractor', 104, 100, 0, { extractValue: 2 });
  beltLine(world, 103, 102, N, 8);
  return { world, first, second };
}

describe('determinism (issue #132)', () => {
  it('a game reloaded evolves exactly like the game that went on, after undo and redo', () => {
    const { world, first } = twoExtractors();
    world.beginChange();
    world.removeBuilding(first.id);
    const change = world.endChange();
    if (!change) throw new Error('no change');
    world.applyChange(change, 'before'); // undo: extractor 1 back, last in the map
    world.applyChange(change, 'after'); // redo
    world.applyChange(change, 'before'); // undo again
    runTicks(world, 37);

    const loaded = reload(world);
    expect(stateHash(loaded, CAM)).toBe(stateHash(world, CAM));
    runTicks(world, 600);
    runTicks(loaded, 600);
    expect(column(loaded, 103, 102, 8)).toBe(column(world, 103, 102, 8));
    expect(stateHash(loaded, CAM)).toBe(stateHash(world, CAM));
  });

  it('the order of the building map does not matter, only the ids', () => {
    const { world } = twoExtractors();
    const snap = serialize(world, CAM);
    snap.buildings = [...snap.buildings].reverse();
    const { state } = deserialize(snap);
    const reversed = new World(state, clearBoard(new DepositMap(state.seed)));
    expect([...reversed.state.buildings.keys()]).not.toEqual([...world.state.buildings.keys()]);
    runTicks(world, 600);
    runTicks(reversed, 600);
    expect(column(reversed, 103, 102, 8)).toBe(column(world, 103, 102, 8));
    expect(stateHash(reversed, CAM)).toBe(stateHash(world, CAM));
  });
});

describe('fairness of a belt fed by several buildings (issue #132)', () => {
  it('two extractors on one belt share it in turn', () => {
    const { world } = twoExtractors();
    world.addBuilding('burner', 103, 94, 0);
    runTicks(world, 600);
    const burned = new Map<number, number>();
    world.events.on('burned', ({ value }) => burned.set(value, (burned.get(value) ?? 0) + 1));
    runTicks(world, 1200);
    const one = burned.get(1) ?? 0;
    const two = burned.get(2) ?? 0;
    expect(one + two).toBeGreaterThan(0);
    expect(Math.abs(one - two)).toBeLessThanOrEqual(2);
  });

  it('a full belt line leaves room in turn to a building on its side', () => {
    const world = makeWorld(7);
    world.state.unlockedBuildings.push('storage');
    // A storage of 5s fills the line at full speed; an extractor of 1s sits on its side.
    const st = world.addBuilding('storage', 100, 200, 0);
    st.storeValue = 5;
    st.storeCount = 5000;
    beltLine(world, 103, 201, E, 12);
    world.addBuilding('burner', 115, 201, 0);
    const ex = world.addBuilding('extractor', 107, 202, 0, { extractValue: 1 });
    runTicks(world, 600);
    const burned = new Map<number, number>();
    world.events.on('burned', ({ value }) => burned.set(value, (burned.get(value) ?? 0) + 1));
    const seconds = 20;
    runTicks(world, seconds * 60);
    // The extractor gives out at its own rate; the line carries the storage's 5s in between.
    const made = extractorRate(world, ex) * seconds;
    // Before #132 it got 2 of them: the line took every free tile first.
    expect(burned.get(1) ?? 0).toBeGreaterThanOrEqual(0.75 * made);
    expect(burned.get(5) ?? 0).toBeGreaterThan(0);
  });

  it('a belt and a building merging on one tile take turns: half each', () => {
    const world = makeWorld(7);
    world.state.unlockedBuildings.push('storage');
    // Storage of 5s → line east along y = 201 up to (107, 201), which turns north to a
    // burner. A storage of 1s below feeds that one corner tile only.
    const a = world.addBuilding('storage', 100, 200, 0);
    a.storeValue = 5;
    a.storeCount = 5000;
    beltLine(world, 103, 201, E, 4);
    beltLine(world, 107, 201, N, 6);
    world.addBuilding('burner', 107, 195, 0);
    const b = world.addBuilding('storage', 105, 202, 0);
    b.storeValue = 1;
    b.storeCount = 5000;
    // The side storage touches (105..107, 201): only the corner tile takes from it.
    world.removeBelt(105, 201);
    world.removeBelt(106, 201);
    world.setBridge(105, 201, E, null);
    world.setBridge(106, 201, E, null);
    runTicks(world, 600);
    const burned = new Map<number, number>();
    world.events.on('burned', ({ value }) => burned.set(value, (burned.get(value) ?? 0) + 1));
    runTicks(world, 1200);
    const one = burned.get(1) ?? 0;
    const five = burned.get(5) ?? 0;
    expect(one + five).toBeGreaterThan(10);
    expect(Math.abs(one - five)).toBeLessThanOrEqual(1);
  });
});
