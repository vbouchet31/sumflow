import { describe, expect, it } from 'vitest';
import { ToolController } from '../../src/build/tools';
import { BUILDINGS, isTeleporter } from '../../src/config/buildings';
import { CARDS } from '../../src/config/cards';
import { MAX_TELEPORTERS, TELEPORTER_COLORS } from '../../src/config/teleporter';
import { W } from '../../src/core/grid';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import { portFaces } from '../../src/sim/entities';
import { isAvailable } from '../../src/sim/offers';
import { grantCard, offerContext } from '../../src/sim/rewards';
import {
  canRestorePiece,
  freePair,
  freePairs,
  ownedPairs,
  partnerOf,
  placedPairs,
} from '../../src/sim/teleporter';
import { runTicks } from '../../src/sim/tick';
import type { World } from '../../src/sim/world';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };
const NO_MODS = { ctrl: false, shift: false, alt: false };

function give(world: World, n: number): void {
  for (let i = 0; i < n; i++) grantCard(world.state, 'teleporter');
}

/**
 * Start at (31, 0), fed from the east by an extractor of `value` through a belt (34..32, 0).
 * Arrival at (14, 20), a belt (13..12, 20) going west into a satellite hub at (10, 20).
 */
function withPair(value = 1) {
  const world = makeWorld();
  give(world, 1);
  world.state.unlockedBuildings.push('satellite');
  world.addBuilding('satellite', 10, 20, 0);
  world.addBuilding('extractor', 35, -1, 0, { extractValue: value });
  beltLine(world, 34, 0, W, 3);
  beltLine(world, 13, 20, W, 2);
  const start = world.addBuilding('tele-in', 31, 0, 0, { pair: 0 });
  const arrival = world.addBuilding('tele-out', 14, 20, 0, { pair: 0 });
  return { world, start, arrival };
}

function press(tools: ToolController, x: number, y: number): void {
  tools.pointerMove(x, y, NO_MODS);
  tools.pointerDown(x, y, NO_MODS);
  tools.pointerUp(x, y, NO_MODS);
}

describe('Téléporteur (docs/objets/teleporter.md)', () => {
  it('two round 1×1 pieces: the start takes in on 4 faces, the arrival gives out on 4', () => {
    expect(BUILDINGS['tele-in']).toMatchObject({ w: 1, h: 1, rotatable: false, anyRole: 'input' });
    expect(BUILDINGS['tele-out']).toMatchObject({
      w: 1,
      h: 1,
      rotatable: false,
      anyRole: 'output',
    });
    for (const [type, kind] of [
      ['tele-in', 'in'],
      ['tele-out', 'out'],
    ] as const) {
      const faces = portFaces(type, 0, 0, 0);
      expect(faces).toHaveLength(4);
      expect(faces.every((f) => f.kind === kind)).toBe(true);
      expect(isTeleporter(type)).toBe(true);
    }
    expect(isTeleporter('sorter')).toBe(false);
  });

  it('five pastel chalks, one per pair', () => {
    expect(TELEPORTER_COLORS).toHaveLength(MAX_TELEPORTERS);
    expect(new Set(TELEPORTER_COLORS).size).toBe(MAX_TELEPORTERS);
  });

  it('one card is one pair, five at most, rare, from level 18', () => {
    const card = CARDS.find((c) => c.id === 'teleporter');
    expect(card).toMatchObject({
      drawable: true,
      effect: { kind: 'teleporter' },
      minLevel: 18,
      maxPicks: 5,
      pity: 6,
    });
    const world = makeWorld();
    const ctx = (level: number) => offerContext(world.state, level);
    if (!card) throw new Error();
    expect(isAvailable(card, ctx(17))).toBe(false);
    expect(isAvailable(card, ctx(18))).toBe(true);
    give(world, 4);
    expect(isAvailable(card, ctx(30))).toBe(true);
    give(world, 1);
    expect(ownedPairs(world.state)).toBe(5);
    expect(isAvailable(card, ctx(30))).toBe(false);
  });

  it('owned pairs come from the picks; free ones from the map', () => {
    const world = makeWorld();
    expect(ownedPairs(world.state)).toBe(0);
    expect(freePair(world.state)).toBeNull();
    give(world, 3);
    expect(ownedPairs(world.state)).toBe(3);
    expect(freePair(world.state)).toBe(0);
    world.addBuilding('tele-in', 5, 5, 0, { pair: 0 });
    world.addBuilding('tele-out', 8, 5, 0, { pair: 0 });
    expect(placedPairs(world.state)).toEqual(new Set([0]));
    expect(freePair(world.state)).toBe(1);
    expect(freePairs(world.state)).toBe(2);
  });

  it('an item entering the start comes out of the arrival at once', () => {
    const { world, start, arrival } = withPair(1);
    expect(partnerOf(world.state, start)?.id).toBe(arrival.id);
    expect(partnerOf(world.state, arrival)?.id).toBe(start.id);
    const belt = world.beltAt(32, 0);
    if (!belt) throw new Error();
    belt.item = { value: 5, progress: 1, from: null, stamp: 0, src: -1 };
    runTicks(world, 1);
    // Gone from the belt in front of the start, and already on the belts after the arrival.
    expect(world.beltAt(32, 0)?.item).toBeNull();
    const after = [world.beltAt(13, 20)?.item, world.beltAt(12, 20)?.item];
    expect(after.filter((i) => i?.value === 5)).toHaveLength(1);
  });

  it('carries every value unchanged, in order, whatever the colour of the pair', () => {
    const { world } = withPair(1);
    const seen: number[] = [];
    world.events.on('delivered', ({ value }) => seen.push(value));
    // A belt that mixes values, fed one by one: 3, 1, 4, 1, 5, 9, 2, 6.
    const sent = [3, 1, 4, 1, 5, 9, 2, 6];
    for (const v of sent) {
      const belt = world.beltAt(32, 0);
      if (!belt) throw new Error();
      // Wait for room on the belt in front of the start, then put the next value on it.
      for (let i = 0; i < 600 && belt.item; i++) runTicks(world, 1);
      belt.item = { value: v, progress: 1, from: null, stamp: world.state.tick, src: -1 };
    }
    runTicks(world, 60 * 5);
    // The extractor of 1s also feeds the belt: keep only what was sent by hand.
    const mixed = seen.filter((v) => v !== 1 || sent.includes(1));
    expect(mixed.filter((v) => v !== 1)).toEqual(sent.filter((v) => v !== 1));
    expect(seen.filter((v) => v === 1).length).toBeGreaterThanOrEqual(2);
  });

  it('both pieces pulse when an item goes through (drawing only)', () => {
    const { world, start, arrival } = withPair(1);
    expect(start.flashTick).toBeUndefined();
    const belt = world.beltAt(32, 0);
    if (!belt) throw new Error();
    belt.item = { value: 5, progress: 1, from: null, stamp: 0, src: -1 };
    runTicks(world, 1);
    expect(start.flashTick).toBe(world.state.tick);
    expect(arrival.flashTick).toBe(world.state.tick);
    // Never saved.
    const json = JSON.stringify(serialize(world, CAM));
    expect(json).not.toContain('flashTick');
  });

  it('carries a real flow: level 1 completes through the pair', () => {
    const { world } = withPair(1);
    let delivered = 0;
    world.events.on('delivered', () => (delivered += 1));
    runTicks(world, 60 * 40);
    expect(delivered).toBeGreaterThanOrEqual(10);
    expect(world.state.level).toBe(2);
  });

  it('refuses the item while the arrival cannot give it out (nothing lost, nothing stored)', () => {
    const { world } = withPair(1);
    // Cut the only belt leaving the arrival.
    world.removeBelt(13, 20);
    const belt = world.beltAt(32, 0);
    if (!belt) throw new Error();
    belt.item = { value: 7, progress: 1, from: null, stamp: 0, src: -1 };
    runTicks(world, 30);
    expect(world.beltAt(32, 0)?.item?.value).toBe(7);
    // The belt comes back: the item goes through.
    beltLine(world, 13, 20, W, 1);
    runTicks(world, 5);
    expect(world.beltAt(32, 0)?.item).toBeNull();
  });

  it('an arrival next to another start does not chain (no endless loop)', () => {
    const world = makeWorld();
    give(world, 2);
    world.addBuilding('extractor', 35, -1, 0, { extractValue: 3 });
    beltLine(world, 34, 0, W, 3);
    world.addBuilding('tele-in', 31, 0, 0, { pair: 0 });
    world.addBuilding('tele-out', 20, 20, 0, { pair: 0 });
    // Pair 1's start touches pair 0's arrival, and its own arrival touches pair 0's start.
    world.addBuilding('tele-in', 21, 20, 0, { pair: 1 });
    world.addBuilding('tele-out', 30, 0, 0, { pair: 1 });
    const belt = world.beltAt(32, 0);
    if (!belt) throw new Error();
    belt.item = { value: 3, progress: 1, from: null, stamp: 0, src: -1 };
    expect(() => runTicks(world, 60)).not.toThrow();
    // The first arrival has nowhere to put it but the next start, which refuses to chain.
    expect(world.beltAt(32, 0)?.item?.value).toBe(3);
  });

  it('demolishing one piece takes the pair; undo and redo move the pair as a whole', () => {
    const { world, start, arrival } = withPair(1);
    const tools = new ToolController(world);
    tools.select(31, 0);
    expect(tools.selectedBuilding?.id).toBe(start.id);
    expect(tools.deleteSelection()).toBe(true);
    expect(world.state.buildings.has(start.id)).toBe(false);
    expect(world.state.buildings.has(arrival.id)).toBe(false);
    expect(freePair(world.state)).toBe(0);
    expect(tools.undo()).toBe(true);
    expect(world.state.buildings.has(start.id)).toBe(true);
    expect(world.state.buildings.has(arrival.id)).toBe(true);
    expect(placedPairs(world.state)).toEqual(new Set([0]));
    expect(tools.redo()).toBe(true);
    expect(placedPairs(world.state).size).toBe(0);
  });

  it('a piece cannot be put back when its pair was used meanwhile', () => {
    const { world } = withPair(1);
    expect(canRestorePiece(world.state, 'tele-in', 0)).toBe(false);
    expect(canRestorePiece(world.state, 'tele-in', 1)).toBe(false);
    world.removeBuilding(world.buildingAt(31, 0)?.id ?? -1);
    expect(canRestorePiece(world.state, 'tele-in', 0)).toBe(true);
  });

  it('the tool puts the start down, then the arrival; both land as one undoable action', () => {
    const world = makeWorld();
    give(world, 2);
    const tools = new ToolController(world);
    let errors = 0;
    const events = { onError: () => (errors += 1) };
    const t = new ToolController(world, events);
    expect(tools.isAvailable('teleporter')).toBe(true);
    t.setTool('teleporter');
    press(t, 5, 5);
    // Only a ghost for now: nothing is on the map.
    expect(world.buildingAt(5, 5)).toBeNull();
    expect(t.teleporterWaiting).toBe(true);
    t.pointerMove(9, 5, NO_MODS);
    const ghost = t.ghost();
    expect(ghost.buildings.map((b) => [b.type, b.x, b.ok, b.pair])).toEqual([
      ['tele-in', 5, true, 0],
      ['tele-out', 9, true, 0],
    ]);
    expect(ghost.link).toEqual({ from: { x: 5, y: 5 }, to: { x: 9, y: 5 }, pair: 0 });
    // The same tile is no arrival.
    press(t, 5, 5);
    expect(errors).toBe(1);
    press(t, 9, 5);
    expect(world.buildingAt(5, 5)?.type).toBe('tele-in');
    expect(world.buildingAt(9, 5)).toMatchObject({ type: 'tele-out', pair: 0 });
    expect(t.teleporterWaiting).toBe(false);
    // A pair is still free: the tool stays, on the next pair.
    expect(t.tool).toBe('teleporter');
    expect(t.teleporterPair).toBe(1);
    expect(t.undo()).toBe(true);
    expect(world.buildingAt(5, 5)).toBeNull();
    expect(world.buildingAt(9, 5)).toBeNull();
  });

  it('stopping halfway takes the start back: no piece is ever left alone', () => {
    const world = makeWorld();
    give(world, 1);
    const tools = new ToolController(world);
    tools.setTool('teleporter');
    press(tools, 5, 5);
    expect(tools.teleporterWaiting).toBe(true);
    tools.cancel();
    expect(tools.teleporterWaiting).toBe(false);
    expect(tools.tool).toBe('teleporter');
    expect(tools.ghost().link).toBeUndefined();
    expect([...world.state.buildings.values()].filter((b) => isTeleporter(b.type))).toHaveLength(0);
    // Another tool, or leaving the tool, also drops it.
    press(tools, 5, 5);
    tools.setTool('belt');
    expect(tools.teleporterWaiting).toBe(false);
    tools.setTool('teleporter');
    press(tools, 5, 5);
    tools.cancel();
    tools.cancel();
    expect(tools.tool).toBe('none');
    expect(world.state.buildings.size).toBe(1);
  });

  it('puts the tool down once the last pair is placed, and refuses a taken tile', () => {
    const world = makeWorld();
    give(world, 1);
    world.addBuilding('adder', 20, 20, 0);
    let errors = 0;
    const tools = new ToolController(world, { onError: () => (errors += 1) });
    tools.setTool('teleporter');
    press(tools, 20, 20);
    expect(errors).toBe(1);
    expect(tools.teleporterWaiting).toBe(false);
    press(tools, 5, 5);
    press(tools, 9, 5);
    expect(tools.tool).toBe('none');
    expect(freePair(world.state)).toBeNull();
    // Nothing left: the tool cannot place, the ghost is red.
    tools.setTool('teleporter');
    tools.pointerMove(12, 12, NO_MODS);
    expect(tools.ghost().buildings[0]?.ok).toBe(false);
    press(tools, 12, 12);
    expect(errors).toBe(2);
  });

  it('is never copied, and a cut leaves it (the pair is not split)', () => {
    const { world, start } = withPair(1);
    const tools = new ToolController(world);
    tools.select(31, 0);
    expect(tools.selectedBuilding?.id).toBe(start.id);
    expect(tools.canCopySelection).toBe(false);
    // The pipette gives the téléporteur tool (to place another pair), never a copy.
    expect(tools.canPickSelection).toBe(true);
    expect(tools.pickSelection()).toBe(true);
    expect(tools.tool).toBe('teleporter');
    tools.setTool('none');
    tools.select(31, 0);
    // A zone around the start copies nothing of it.
    expect(tools.copyRect({ x0: 30, y0: -1, x1: 31, y1: 1 }, true)).toBe(false);
    expect(world.state.buildings.has(start.id)).toBe(true);
  });

  it('the selected piece knows its link for the dotted line', () => {
    const { world, start, arrival } = withPair(1);
    const tools = new ToolController(world);
    expect(tools.selectedLink).toBeNull();
    tools.select(14, 20);
    expect(tools.selectedLink).toMatchObject({ pair: 0 });
    expect(tools.selectedLink?.from.id).toBe(start.id);
    expect(tools.selectedLink?.to.id).toBe(arrival.id);
    tools.setTool('belt');
    expect(tools.selectedLink).toBeNull();
  });

  it('can be moved: the pair stays linked', () => {
    const { world, start } = withPair(1);
    const tools = new ToolController(world);
    expect(world.moveBuilding(start.id, 40, 40, 0)).not.toBeNull();
    expect(world.buildingAt(40, 40)).toMatchObject({ type: 'tele-in', pair: 0 });
    expect(partnerOf(world.state, start)?.type).toBe('tele-out');
    expect(tools.canCopySelection).toBe(false);
  });

  it('a save keeps both pieces and their pair number', () => {
    const { world, start, arrival } = withPair(1);
    const json = JSON.parse(JSON.stringify(serialize(world, CAM))) as Record<string, unknown>;
    const back = deserialize(validateSave(json));
    expect(back.state.buildings.get(start.id)).toMatchObject({ type: 'tele-in', pair: 0 });
    expect(back.state.buildings.get(arrival.id)).toMatchObject({ type: 'tele-out', pair: 0 });
  });

  it('a save is refused with a piece alone, a pair not owned, or a pair on another building', async () => {
    const { world, arrival } = withPair(1);
    const base = (): Record<string, unknown> =>
      JSON.parse(JSON.stringify(serialize(world, CAM))) as Record<string, unknown>;
    const buildings = (d: Record<string, unknown>) => d['buildings'] as Record<string, unknown>[];
    const alone = base();
    alone['buildings'] = buildings(alone).filter((b) => b['id'] !== arrival.id);
    expect(() => validateSave(alone)).toThrow();
    const unowned = base();
    for (const b of buildings(unowned)) if (isTeleporter(String(b['type']))) b['pair'] = 1;
    expect(() => validateSave(unowned)).toThrow();
    const noPair = base();
    for (const b of buildings(noPair)) if (b['type'] === 'tele-out') delete b['pair'];
    expect(() => validateSave(noPair)).toThrow();
    const wrong = base();
    for (const b of buildings(wrong)) if (b['type'] === 'satellite') b['pair'] = 0;
    expect(() => validateSave(wrong)).toThrow();
    expect(() => validateSave(base())).not.toThrow();
  });
});
