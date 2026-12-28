import { describe, expect, it } from 'vitest';
import { copyArea } from '../../src/build/clipboard';
import { ToolController } from '../../src/build/tools';
import { E, S } from '../../src/core/grid';
import { dirMask } from '../../src/sim/entities';
import { makeWorld as emptyWorld } from './helpers/scenario';

/** A world with the Copier-coller card (docs/objets/clipboard.md). */
function makeWorld(): ReturnType<typeof emptyWorld> {
  const world = emptyWorld();
  world.state.unlockedFeatures.push('clipboard');
  return world;
}

const NO_MODS = { ctrl: false, shift: false, alt: false };

function click(tools: ToolController, x: number, y: number): void {
  tools.pointerDown(x, y, NO_MODS);
  tools.pointerUp(x, y, NO_MODS);
}

describe('selection without a tool', () => {
  it('a click selects a building, and it stays selected until a click elsewhere', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('adder');
    const adder = world.addBuilding('adder', 20, 20, 0);
    const tools = new ToolController(world);
    click(tools, 21, 21);
    expect(tools.selection).toEqual({ kind: 'building', id: adder.id });
    expect(tools.selectionRect).toEqual({ x0: 20, y0: 20, x1: 21, y1: 21 });
    // Moving the pointer around does not drop it.
    tools.pointerMove(40, 40, NO_MODS);
    tools.clearHover();
    expect(tools.selection).not.toBeNull();
    // A click on empty ground does.
    click(tools, 40, 40);
    expect(tools.selection).toBeNull();
  });

  it('a click on a belt selects its tile, a click on another object moves the selection', () => {
    const world = makeWorld();
    world.setBelt(30, 30, dirMask(E));
    world.setBelt(31, 30, dirMask(S));
    const tools = new ToolController(world);
    click(tools, 30, 30);
    expect(tools.selection).toEqual({ kind: 'tile', x: 30, y: 30 });
    click(tools, 31, 30);
    expect(tools.selection).toEqual({ kind: 'tile', x: 31, y: 30 });
  });

  it('Escape and choosing a tool drop the selection', () => {
    const world = makeWorld();
    world.setBelt(30, 30, dirMask(E));
    const tools = new ToolController(world);
    click(tools, 30, 30);
    tools.cancel();
    expect(tools.selection).toBeNull();
    expect(tools.tool).toBe('none');
    click(tools, 30, 30);
    tools.setTool('belt');
    expect(tools.selection).toBeNull();
  });

  it('the selection goes away with its object (demolished, undone)', () => {
    const world = makeWorld();
    const tools = new ToolController(world);
    tools.setTool('belt');
    click(tools, 30, 30);
    tools.setTool('none');
    click(tools, 30, 30);
    expect(tools.selection).not.toBeNull();
    tools.undo();
    expect(tools.selection).toBeNull();
  });

  it('delete demolishes the selection in one undoable step; the hub cannot be deleted', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('adder');
    world.addBuilding('adder', 20, 20, 0);
    const tools = new ToolController(world);
    click(tools, 20, 20);
    expect(tools.canDeleteSelection).toBe(true);
    tools.deletePressed();
    expect(world.buildingAt(20, 20)).toBeNull();
    expect(tools.selection).toBeNull();
    tools.undo();
    expect(world.buildingAt(20, 20)?.type).toBe('adder');

    click(tools, 0, 0);
    expect(tools.selection?.kind).toBe('building');
    expect(tools.canDeleteSelection).toBe(false);
    expect(tools.canPickSelection).toBe(false);
    expect(tools.deleteSelection()).toBe(false);
  });

  it('the pipette on the selection takes its tool and orientation', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('multiplier');
    world.addBuilding('multiplier', 20, 20, 1);
    const tools = new ToolController(world);
    click(tools, 20, 21);
    expect(tools.canPickSelection).toBe(true);
    expect(tools.pickSelection()).toBe(true);
    expect(tools.tool).toBe('multiplier');
    expect(tools.rot).toBe(1);
    expect(tools.selection).toBeNull();
  });

  it('copy takes the selected building alone, then pastes it facing the same way', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('multiplier');
    world.addBuilding('multiplier', 20, 20, 1); // vertical: (20, 20) to (20, 22)
    world.setBelt(20, 23, dirMask(S)); // touching it, but not copied
    const tools = new ToolController(world);
    click(tools, 20, 21);
    expect(tools.canCopySelection).toBe(true);
    expect(tools.copySelection()).toBe(true);
    expect(tools.tool).toBe('paste');
    expect(world.state.clipboard).toHaveLength(1);
    const clip = world.state.clipboard[0];
    expect(clip?.belts).toEqual([]);
    expect(clip?.buildings).toEqual([
      { type: 'multiplier', x: 0, y: 0, rot: 1, mirror: false, priority: null },
    ]);
    // The paste builds a second one, in the same orientation.
    click(tools, 30, 30);
    const copies = [...world.state.buildings.values()].filter((b) => b.type === 'multiplier');
    expect(copies).toHaveLength(2);
    expect(copies.every((b) => b.rot === 1)).toBe(true);
  });

  it('the hub and belts cannot be copied from the selection', () => {
    const world = makeWorld();
    world.setBelt(30, 30, dirMask(E));
    const tools = new ToolController(world);
    click(tools, 0, 0); // the hub
    expect(tools.selection?.kind).toBe('building');
    expect(tools.canCopySelection).toBe(false);
    expect(tools.copySelection()).toBe(false);
    click(tools, 30, 30);
    expect(tools.canCopySelection).toBe(false);
    expect(world.state.clipboard).toHaveLength(0);
  });
});

function drag(tools: ToolController, from: [number, number], to: [number, number]): void {
  tools.pointerDown(from[0], from[1], NO_MODS);
  tools.pointerMove(to[0], to[1], NO_MODS);
  tools.pointerUp(to[0], to[1], NO_MODS);
}

describe('zone selection (select tool) and the copy target', () => {
  it('without the Copier-coller card: no select tool, no copy, cut, paste or plan', () => {
    const world = emptyWorld();
    world.state.unlockedBuildings.push('adder');
    world.addBuilding('adder', 20, 20, 0);
    const plan = copyArea(world, { x0: 20, y0: 20, x1: 21, y1: 21 });
    if (!plan) throw new Error('nothing copied');
    world.state.clipboard.push(plan); // a plan of another game: the clipboard is shared
    const tools = new ToolController(world);
    click(tools, 21, 21);
    expect(tools.canCopySelection).toBe(false);
    expect(tools.copyTarget).toBeNull();
    for (const tool of ['copy', 'cut', 'paste'] as const) {
      tools.setTool(tool);
      expect(tools.tool).toBe('none');
    }
    tools.usePlan(0);
    expect(tools.tool).toBe('none');
    expect(tools.canPickSelection).toBe(true);
    // Sélection comes with the card too: without it, a zone could only be deleted (Démolir).
    expect(tools.isAvailable('select')).toBe(false);
    tools.setTool('select');
    expect(tools.tool).toBe('none');
    expect(tools.isAvailable('demolish')).toBe(true);
    world.state.unlockedFeatures.push('clipboard');
    expect(tools.isAvailable('select')).toBe(true);
    tools.setTool('paste');
    expect(tools.tool).toBe('paste');
  });

  it('nothing selected: no copy target', () => {
    const tools = new ToolController(makeWorld());
    expect(tools.copyTarget).toBeNull();
    tools.setTool('select');
    expect(tools.copyTarget).toBeNull();
    expect(tools.copyTargetRect(false)).toBe(false);
  });

  it('a drag selects a zone that stays drawn; a click or another tool drops it', () => {
    const world = makeWorld();
    world.setBelt(30, 30, dirMask(E));
    const tools = new ToolController(world);
    tools.setTool('select');
    drag(tools, [29, 29], [32, 31]);
    const zone = { x0: 29, y0: 29, x1: 32, y1: 31 };
    expect(tools.selectedZone).toEqual(zone);
    expect(tools.copyTarget).toEqual(zone);
    expect(tools.tool).toBe('select');
    // Still drawn once the pointer has left the map (finger lifted).
    tools.clearHover();
    expect(tools.ghost().area).toEqual({ rect: zone, kind: 'select' });
    // A click drops it.
    click(tools, 40, 40);
    expect(tools.selectedZone).toBeNull();
    // As does another tool.
    drag(tools, [29, 29], [32, 31]);
    tools.setTool('belt');
    expect(tools.selectedZone).toBeNull();
    expect(tools.copyTarget).toBeNull();
  });

  it('dragging near a corner moves that corner; the opposite one stays', () => {
    const tools = new ToolController(makeWorld());
    const finger = { ...NO_MODS, touch: true, reach: 1 };
    tools.setTool('select');
    drag(tools, [10, 10], [15, 14]);
    // One tile off the bottom right corner: the offset is kept.
    tools.pointerDown(16, 15, finger);
    tools.pointerMove(19, 15, finger);
    expect(tools.dragArea).toEqual({ w: 9, h: 5 });
    tools.pointerUp(19, 15, finger);
    expect(tools.selectedZone).toEqual({ x0: 10, y0: 10, x1: 18, y1: 14 });
    // The top left one, with a mouse right on it.
    drag(tools, [10, 10], [12, 8]);
    expect(tools.selectedZone).toEqual({ x0: 12, y0: 8, x1: 18, y1: 14 });
    // A tap on a corner keeps the zone; an interrupted drag leaves it as it was.
    click(tools, 12, 8);
    tools.pointerDown(18, 14, finger);
    tools.pointerMove(30, 30, finger);
    tools.pointerCancel();
    expect(tools.selectedZone).toEqual({ x0: 12, y0: 8, x1: 18, y1: 14 });
    // Out of reach: a new zone.
    drag(tools, [15, 11], [16, 12]);
    expect(tools.selectedZone).toEqual({ x0: 15, y0: 11, x1: 16, y1: 12 });
  });

  it('deleting a zone demolishes what it holds, in one undoable action', () => {
    const world = makeWorld();
    for (const x of [30, 31, 40]) world.setBelt(x, 30, dirMask(E));
    const tools = new ToolController(world);
    expect(tools.deleteZone()).toBe(false);
    tools.setTool('select');
    drag(tools, [30, 30], [32, 31]);
    expect(tools.deleteZone()).toBe(true);
    expect(world.state.belts.size).toBe(1);
    expect(tools.selectedZone).toBeNull();
    expect(tools.tool).toBe('select');
    tools.undo();
    expect(world.state.belts.size).toBe(3);
    // The Delete key does the same; an empty zone stays, for another try.
    drag(tools, [30, 30], [32, 31]);
    tools.deletePressed();
    expect(world.state.belts.size).toBe(1);
    drag(tools, [50, 50], [52, 52]);
    expect(tools.deleteZone()).toBe(false);
    expect(tools.selectedZone).not.toBeNull();
  });

  it('cancel drops the zone first, then the tool', () => {
    const tools = new ToolController(makeWorld());
    tools.setTool('select');
    drag(tools, [1, 1], [3, 3]);
    tools.cancel();
    expect(tools.selectedZone).toBeNull();
    expect(tools.tool).toBe('select');
    tools.cancel();
    expect(tools.tool).toBe('none');
  });

  it('copy and cut act on the selected zone, then switch to paste mode', () => {
    const world = makeWorld();
    world.setBelt(30, 30, dirMask(E));
    world.setBelt(31, 30, dirMask(E));
    const tools = new ToolController(world);
    tools.setTool('select');
    drag(tools, [30, 30], [31, 30]);
    expect(tools.copyTargetRect(false)).toBe(true);
    expect(tools.tool).toBe('paste');
    expect(world.state.clipboard[0]?.belts).toHaveLength(2);
    expect(world.state.belts.size).toBe(2);

    tools.setTool('select');
    drag(tools, [30, 30], [31, 30]);
    expect(tools.copyTargetRect(true)).toBe(true);
    expect(world.state.clipboard).toHaveLength(2);
    expect(world.state.belts.size).toBe(0);
    // The cut is one undoable action.
    tools.undo();
    expect(world.state.belts.size).toBe(2);
  });

  it('without a tool, the selected building is the copy target (not the hub)', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('adder');
    world.addBuilding('adder', 20, 20, 0);
    const tools = new ToolController(world);
    click(tools, 21, 21);
    expect(tools.copyTarget).toEqual({ x0: 20, y0: 20, x1: 21, y1: 21 });
    expect(tools.copyTargetRect(true)).toBe(true);
    expect(world.buildingAt(20, 20)).toBeNull();
    expect(tools.tool).toBe('paste');
    tools.setTool('paste');
    click(tools, 0, 0); // the hub
    expect(tools.copyTarget).toBeNull();
  });
});
