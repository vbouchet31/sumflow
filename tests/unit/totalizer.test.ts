import { describe, expect, it } from 'vitest';
import { clearArea } from '../../src/build/area';
import { copyArea } from '../../src/build/clipboard';
import { ToolController } from '../../src/build/tools';
import { beltSpeed } from '../../src/config/balance';
import { BUILDINGS, operationOf, trackOf } from '../../src/config/buildings';
import { CARDS } from '../../src/config/cards';
import { INT_MAX } from '../../src/core/intmath';
import { TOTALIZER_SIZE } from '../../src/config/totalizer';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize, stateHash } from '../../src/save/serialize';
import { cycleDuration } from '../../src/sim/operators';
import { runTicks } from '../../src/sim/tick';
import { World } from '../../src/sim/world';
import { DepositMap } from '../../src/world/chunks';
import { makeWorld } from './helpers/scenario';

const NO_MODS = { ctrl: false, shift: false, alt: false };

function setup(): { world: World; tools: ToolController } {
  const world = makeWorld();
  world.state.unlockedBuildings.push('adder', 'multiplier');
  world.state.specials = { 'totalizer:base': 2 };
  return { world, tools: new ToolController(world, {}) };
}

/** Feed `values` to the Totaliseur `b`, then let it run. */
function feed(world: World, b: ReturnType<World['addBuilding']>, values: number[]): void {
  for (const v of values) {
    b.inA?.push(v);
    runTicks(world, 60);
  }
}

describe('Totaliseur (docs/objets/totalizer.md)', () => {
  it('is a 1 × 2 column, one input on top, the total below, on the belt track', () => {
    expect(operationOf('totalizer').id).toBe('total');
    expect(operationOf('totalizer').folds).toBe(true);
    expect(trackOf('totalizer')).toBe('belt');
    expect(BUILDINGS.totalizer).toMatchObject({ w: 1, h: 2, rotatable: true });
    expect(BUILDINGS.totalizer.tiles.map((t) => t.role)).toEqual(['A', 'O']);
    const card = CARDS.find((c) => c.id === 'totalizer');
    expect(card?.effect).toEqual({ kind: 'special', building: 'totalizer', count: 2 });
  });

  it('adds up N numbers in a row, then lets the total out (five 2 → 10)', () => {
    const { world } = setup();
    const b = world.addBuilding('totalizer', 20, 20, 0, { totalSize: 5 });
    feed(world, b, [2, 2, 2, 2]);
    expect(b.out).toEqual([]);
    expect(b).toMatchObject({ totalCount: 4, totalSum: 8 });
    feed(world, b, [2]);
    expect(b.out).toEqual([10]);
    expect(b).toMatchObject({ totalCount: 0, totalSum: 0 });
  });

  it('a new one sums 3 numbers; negatives count, the sum saturates like +', () => {
    const { world } = setup();
    const b = world.addBuilding('totalizer', 20, 20, 0);
    expect(b.totalSize).toBe(TOTALIZER_SIZE.default);
    feed(world, b, [7, -2, 4]);
    expect(b.out).toEqual([9]);
    b.out = [];
    feed(world, b, [INT_MAX, 5, 1]);
    expect(b.out).toEqual([INT_MAX]);
  });

  it('runs at belt pace, times its edition', () => {
    const { world } = setup();
    world.state.upgrades.belt = 4;
    expect(cycleDuration(world, { type: 'totalizer' })).toBeCloseTo(1 / beltSpeed(4), 10);
    expect(cycleDuration(world, { type: 'totalizer', edition: 'brillante' })).toBeCloseTo(
      1 / (beltSpeed(4) * 1.25),
      10,
    );
  });

  it('− and + in the bubble set N between 2 and 9, undoably; the next one takes it', () => {
    const { world, tools } = setup();
    const b = world.addBuilding('totalizer', 20, 20, 0);
    tools.pointerDown(20, 20, NO_MODS);
    tools.pointerUp(20, 20, NO_MODS);
    expect(tools.canSizeSelection).toBe(true);
    tools.stepSelectionSize(1);
    tools.stepSelectionSize(1);
    expect(b.totalSize).toBe(5);
    tools.undo();
    expect(world.state.buildings.get(b.id)?.totalSize).toBe(4);
    tools.redo();
    expect(world.state.buildings.get(b.id)?.totalSize).toBe(5);
    for (let i = 0; i < 10; i++) tools.stepSelectionSize(1);
    expect(b.totalSize).toBe(TOTALIZER_SIZE.max);
    for (let i = 0; i < 10; i++) tools.stepSelectionSize(-1);
    expect(b.totalSize).toBe(TOTALIZER_SIZE.min);
  });

  it('clearing the zone empties the sum in progress', () => {
    const { world } = setup();
    const b = world.addBuilding('totalizer', 20, 20, 0, { totalSize: 4 });
    feed(world, b, [5, 5]);
    expect(clearArea(world, { x0: 20, y0: 20, x1: 20, y1: 21 })).toBe(2);
    expect(b).toMatchObject({ totalCount: 0, totalSum: 0 });
  });

  it('round trip keeps N, the sum in progress and a copied N', () => {
    const { world } = setup();
    const b = world.addBuilding('totalizer', 20, 20, 1, { totalSize: 7 });
    feed(world, b, [6, 6]);
    const clip = copyArea(world, { x0: 20, y0: 20, x1: 21, y1: 20 });
    if (clip) world.state.clipboard.unshift(clip);
    const cam = { x: 0, y: 0, zoom: 1 };
    const data = validateSave(JSON.parse(JSON.stringify(serialize(world, cam))));
    const { state } = deserialize(data);
    const back = new World(state, new DepositMap(state.seed));
    expect(stateHash(back, cam)).toBe(stateHash(world, cam));
    expect(back.buildingAt(20, 20)).toMatchObject({ totalSize: 7, totalSum: 12, totalCount: 2 });
    expect(state.clipboard[0]?.buildings[0]).toMatchObject({ totalSize: 7 });
  });

  it('rejects N out of 2..9, or on another building', () => {
    const { world } = setup();
    world.addBuilding('totalizer', 20, 20, 0);
    world.addBuilding('adder', 30, 20, 0);
    const good = JSON.parse(JSON.stringify(serialize(world, { x: 0, y: 0, zoom: 1 })));
    const at = (d: { buildings: { type: string }[] }, type: string) =>
      d.buildings.find((x) => x.type === type) as Record<string, unknown>;
    for (const [type, field, v] of [
      ['totalizer', 'totalSize', 10],
      ['totalizer', 'totalSize', 1],
      ['totalizer', 'totalCount', 3],
      ['adder', 'totalSize', 3],
    ] as const) {
      const d = structuredClone(good);
      at(d, type)[field] = v;
      expect(() => validateSave(d), `${type}.${field} = ${v}`).toThrow();
    }
  });
});
