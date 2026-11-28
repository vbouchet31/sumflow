import { describe, expect, it } from 'vitest';
import { copyArea, applyPaste, planPaste } from '../../src/build/clipboard';
import { selectionRect } from '../../src/build/area';
import { ToolController } from '../../src/build/tools';
import { OUTPUT_BUFFER_SIZE, sorterSpeed, UPGRADE_CAPS } from '../../src/config/balance';
import { BUILDINGS } from '../../src/config/buildings';
import { clampFilterValue, filterLabel, makeFilter, passesFilter } from '../../src/config/sorter';
import { INT_MAX, INT_MIN } from '../../src/core/intmath';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import { portFaces } from '../../src/sim/entities';
import { obtainCard } from '../../src/sim/rewards';
import { ownedFilterModes, sorterCycle } from '../../src/sim/sorter';
import { runTicks } from '../../src/sim/tick';
import { isTrackUnlocked } from '../../src/sim/upgrades';
import { World } from '../../src/sim/world';
import { DepositMap } from '../../src/world/chunks';
import { makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };

/** A world with the Trieur unlocked and one placed at (20, -1), facing north. */
function withSorter(mode: 'eq' | 'gt' | 'lt' | 'mul' = 'eq', n = 5) {
  const world = makeWorld();
  world.state.unlockedBuildings.push('sorter');
  const b = world.addBuilding('sorter', 20, -1, 0, { filter: makeFilter(mode, n) });
  return { world, b };
}

describe('Trieur filters (docs/objets/sorter.md)', () => {
  it('= n, > n, < n and multiples, edge cases included', () => {
    expect(passesFilter({ mode: 'eq', n: 47 }, 47)).toBe(true);
    expect(passesFilter({ mode: 'eq', n: 47 }, 46)).toBe(false);
    expect(passesFilter({ mode: 'gt', n: 40 }, 41)).toBe(true);
    expect(passesFilter({ mode: 'gt', n: 40 }, 40)).toBe(false);
    expect(passesFilter({ mode: 'lt', n: 9 }, 8)).toBe(true);
    expect(passesFilter({ mode: 'lt', n: 9 }, 9)).toBe(false);
    expect(passesFilter({ mode: 'gt', n: INT_MAX }, INT_MAX)).toBe(false);
    expect(passesFilter({ mode: 'lt', n: INT_MIN }, INT_MIN)).toBe(false);
    // Multiples: negatives count, 0 is a multiple of everything, 1 lets everything through.
    expect(passesFilter({ mode: 'mul', n: 3 }, 9)).toBe(true);
    expect(passesFilter({ mode: 'mul', n: 3 }, -6)).toBe(true);
    expect(passesFilter({ mode: 'mul', n: 3 }, 0)).toBe(true);
    expect(passesFilter({ mode: 'mul', n: 3 }, 10)).toBe(false);
    expect(passesFilter({ mode: 'mul', n: 1 }, 7)).toBe(true);
    expect(passesFilter({ mode: 'mul', n: 2 }, INT_MIN)).toBe(true);
  });

  it('values are clamped to their mode: 32-bit integers, a divisor of at least 1', () => {
    expect(clampFilterValue('eq', 3.7)).toBe(3);
    expect(clampFilterValue('eq', 1e12)).toBe(INT_MAX);
    expect(clampFilterValue('lt', -1e12)).toBe(INT_MIN);
    expect(clampFilterValue('mul', 0)).toBe(1);
    expect(clampFilterValue('mul', -4)).toBe(1);
    expect(clampFilterValue('gt', Number.NaN)).toBe(0);
    expect(makeFilter('mul', -2)).toEqual({ mode: 'mul', n: 1 });
    expect(filterLabel({ mode: 'mul', n: 3 }, String)).toBe('÷ 3');
    expect(filterLabel({ mode: 'eq', n: 47 }, String)).toBe('= 47');
  });

  it('the filters come with the Trieur (=) and its cards (> <, then ÷)', () => {
    const world = makeWorld();
    const s = world.state;
    expect(ownedFilterModes(s)).toEqual(['eq']);
    obtainCard(s, { card: 'sorter', edition: 'base' }, 8);
    expect(s.unlockedBuildings).toContain('sorter');
    obtainCard(s, { card: 'sorter-compare', edition: 'base' }, 12);
    expect(ownedFilterModes(s)).toEqual(['eq', 'gt', 'lt']);
    obtainCard(s, { card: 'sorter-multiple', edition: 'base' }, 16);
    expect(ownedFilterModes(s)).toEqual(['eq', 'gt', 'lt', 'mul']);
  });
});

describe('Trieur building', () => {
  it('has one input on its top row and ✓ (Q), ✗ (R) below, like the divider', () => {
    const roles = BUILDINGS.sorter.tiles.map((t) => t.role);
    expect(roles).toEqual(['A', 'A', 'Q', 'R']);
    const kinds = portFaces('sorter', 0, 0, 0).map((f) => `${f.x},${f.y}:${f.kind}:${f.face}`);
    expect(kinds).toEqual([
      '0,0:A:0',
      '0,0:A:3',
      '1,0:A:0',
      '1,0:A:1',
      '0,1:Q:2',
      '0,1:Q:3',
      '1,1:R:1',
      '1,1:R:2',
    ]);
  });

  it('sends what passes to ✓ and the rest to ✗, unchanged and in order', () => {
    const { world, b } = withSorter('eq', 5);
    b.inA = [5, 7, 5, 3];
    runTicks(world, 150); // 2 items/s at level 1
    expect(b.inA).toEqual([]);
    expect(b.outQ).toEqual([5, 5]);
    expect(b.outR).toEqual([7, 3]);
  });

  it('waits while the output of its head item is full (nothing is lost)', () => {
    const { world, b } = withSorter('eq', 5);
    b.inA = [7, 7, 7, 5];
    runTicks(world, 120);
    expect(b.outR).toHaveLength(OUTPUT_BUFFER_SIZE);
    // The third 7 waits for room on ✗, and the 5 behind it waits too.
    expect(b.inA).toEqual([7, 5]);
    expect(b.outQ).toEqual([]);
  });

  it('sorts at the speed of its track, faster with an edition', () => {
    const { world, b } = withSorter();
    expect(1 / sorterCycle(world.state, b)).toBe(sorterSpeed(1));
    world.state.upgrades.sorter = 4;
    expect(1 / sorterCycle(world.state, b)).toBe(5);
    b.edition = 'brillante';
    b.editionApplied = true;
    expect(1 / sorterCycle(world.state, b)).toBeCloseTo(6.25);
    expect([1, 8, 9, 200].map(sorterSpeed)).toEqual([2, 10, 10.1, UPGRADE_CAPS.sorterSpeed]);
    // At level 1 (2 items/s), one second sorts 2 items.
    world.state.upgrades.sorter = 1;
    delete b.edition;
    delete b.editionApplied;
    b.inA = [1, 2, 3, 4];
    b.filter = { mode: 'gt', n: 0 };
    runTicks(world, 60);
    expect((b.outQ?.length ?? 0) + (b.outR?.length ?? 0)).toBe(2);
  });

  it('its upgrade track opens with the Trieur and the upgrades', () => {
    const world = makeWorld();
    const s = world.state;
    s.unlockedFeatures.push('upgrades');
    expect(isTrackUnlocked(s, 'sorter')).toBe(false);
    s.unlockedBuildings.push('sorter');
    expect(isTrackUnlocked(s, 'sorter')).toBe(true);
  });
});

describe('Trieur filter: tools, undo, copy, save', () => {
  it('a new Trieur filters « = target of the level », then takes the last filter set', () => {
    const { world, b } = withSorter();
    const tools = new ToolController(world);
    const target = world.state.levelRequirement?.value ?? 0;
    expect(tools.nextSorterFilter()).toEqual({ mode: 'eq', n: target });
    expect(tools.setSorterFilter(b.id, 'eq', 47)).toBe(true);
    expect(tools.nextSorterFilter()).toEqual({ mode: 'eq', n: 47 });
    // A filter the player does not own is refused.
    expect(tools.setSorterFilter(b.id, 'gt', 3)).toBe(false);
    expect(b.filter).toEqual({ mode: 'eq', n: 47 });
  });

  it('setting a filter is undoable and redoable, items kept', () => {
    const { world, b } = withSorter('eq', 5);
    b.inA = [9];
    const tools = new ToolController(world);
    tools.setSorterFilter(b.id, 'eq', 12);
    expect(b.filter).toEqual({ mode: 'eq', n: 12 });
    tools.undo();
    const back = world.state.buildings.get(b.id);
    expect(back?.filter).toEqual({ mode: 'eq', n: 5 });
    expect(back?.inA).toEqual([9]);
    tools.redo();
    expect(world.state.buildings.get(b.id)?.filter).toEqual({ mode: 'eq', n: 12 });
  });

  it('copy and paste keep the filter', () => {
    const { world } = withSorter('lt', -3);
    const clip = copyArea(world, selectionRect({ x: 20, y: -1 }, { x: 21, y: 0 }));
    expect(clip?.buildings[0]?.filter).toEqual({ mode: 'lt', n: -3 });
    if (!clip) throw new Error();
    const plan = planPaste(world, clip, 30, -1);
    expect(applyPaste(world, plan)).toBe(1);
    const pasted = [...world.state.buildings.values()].find((x) => x.x === 30);
    expect(pasted?.filter).toEqual({ mode: 'lt', n: -3 });
  });

  it('a save keeps the filter; a version 3 save without the sorter track still loads', () => {
    const { world, b } = withSorter('mul', 7);
    b.inA = [14, 3];
    const data = serialize(world, CAM);
    const json = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
    const back = deserialize(validateSave(json));
    expect(back.state.buildings.get(b.id)?.filter).toEqual({ mode: 'mul', n: 7 });
    expect(back.state.buildings.get(b.id)?.inA).toEqual([14, 3]);
    // An older save: no `sorter` in the per-track records, no Trieur.
    const old = JSON.parse(JSON.stringify(serialize(makeWorld(), CAM))) as Record<
      string,
      Record<string, unknown>
    >;
    for (const k of ['upgrades', 'upgradeSeqs', 'upgradeReqs']) delete old[k]?.['sorter'];
    const loaded = deserialize(validateSave(old)).state;
    expect(loaded.upgrades.sorter).toBe(1);
    expect(loaded.upgradeSeqs.sorter).toEqual([]);
    const reload = new World(loaded, new DepositMap(loaded.seed));
    expect(reload.state.upgradeReqs.sorter).toEqual([]);
  });

  it('a filter on another building, or out of range, is refused', () => {
    const { world } = withSorter('mul', 7);
    const data = JSON.parse(JSON.stringify(serialize(world, CAM))) as {
      buildings: Record<string, unknown>[];
    };
    const sorter = data.buildings.find((x) => x['type'] === 'sorter');
    if (!sorter) throw new Error();
    sorter['filter'] = { mode: 'mul', n: 0 };
    expect(() => validateSave(data)).toThrow();
    sorter['filter'] = { mode: 'eq', n: 4 };
    const hub = data.buildings.find((x) => x['type'] === 'hub');
    if (hub) hub['filter'] = { mode: 'eq', n: 4 };
    expect(() => validateSave(data)).toThrow();
  });
});
