import { describe, expect, it } from 'vitest';
import { ToolController } from '../../src/build/tools';
import { isMovable } from '../../src/build/move';
import { BUILDINGS } from '../../src/config/buildings';
import { W } from '../../src/core/grid';
import { INT_MAX, INT_MIN } from '../../src/core/intmath';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import { offer, resolveTarget } from '../../src/sim/belts';
import { portFaces } from '../../src/sim/entities';
import { editionCapable } from '../../src/sim/inventory';
import { obtainCard } from '../../src/sim/rewards';
import { runTicks } from '../../src/sim/tick';
import type { World } from '../../src/sim/world';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };

/** Count the items burnt from now on. */
function burnt(world: World): () => number {
  let n = 0;
  world.events.on('burned', () => (n += 1));
  return () => n;
}

/**
 * Brûleur at (31, 0) fed from the east by an extractor of `value` at (35, -1) through a belt
 * (34..32, 0) going west into it.
 */
function withBurner(value = 7) {
  const world = makeWorld();
  world.state.unlockedBuildings.push('burner');
  const burner = world.addBuilding('burner', 31, 0, 0);
  world.addBuilding('extractor', 35, -1, 0, { extractValue: value });
  beltLine(world, 34, 0, W, 3);
  return { world, burner };
}

describe('Brûleur (docs/objets/burner.md)', () => {
  it('is one tile, inputs on its 4 faces, not rotatable, no edition', () => {
    expect(BUILDINGS.burner).toMatchObject({ w: 1, h: 1, rotatable: false, anyRole: 'input' });
    const faces = portFaces('burner', 0, 0, 0);
    expect(faces).toHaveLength(4);
    expect(faces.every((f) => f.kind === 'in')).toBe(true);
    expect(editionCapable('burner')).toBe(false);
  });

  it('its card unlocks it for good', () => {
    const world = makeWorld();
    const tools = new ToolController(world);
    expect(tools.isAvailable('burner')).toBe(false);
    obtainCard(world.state, { card: 'burner', edition: 'base' }, 18);
    expect(world.state.unlockedBuildings).toContain('burner');
    expect(tools.isAvailable('burner')).toBe(true);
  });

  it('takes any number at once, even the level target, and counts it nowhere', () => {
    const { world } = withBurner(1);
    const count = burnt(world);
    let delivered = 0;
    world.events.on('delivered', () => (delivered += 1));
    runTicks(world, 60 * 20);
    // The extractor of 1s (the level 1 target) runs at its pace: never blocked.
    expect(count()).toBeGreaterThanOrEqual(15);
    expect(delivered).toBe(0);
    expect(world.state.totalDelivered).toBe(0);
    expect(world.state.level).toBe(1);
    expect(world.state.levelRequirement?.delivered).toBe(0);
  });

  it('accepts the bounds and odd values', () => {
    const world = makeWorld();
    world.addBuilding('burner', 40, 0, 0);
    const target = resolveTarget(world, 39, 0, 1); // pushing east into (40, 0)
    expect(target.kind).toBe('burner');
    for (const v of [0, -5, INT_MIN, INT_MAX, 123_456]) {
      expect(offer(world, target, v, 0, null, -1)).toBe(true);
    }
    expect(world.state.totalDelivered).toBe(0);
  });

  it('glued to the outputs of a ÷, it keeps the divider running', () => {
    const world = makeWorld();
    const div = world.addBuilding('divider', 60, 0, 0); // Q (60, 1) W/S, R (61, 1) S/E
    world.addBuilding('burner', 60, 2, 0); // under Q
    world.addBuilding('burner', 62, 1, 0); // east of R
    const count = burnt(world);
    for (let i = 0; i < 60 * 30; i++) {
      while ((div.inA?.length ?? 4) < 4) div.inA?.push(14);
      while ((div.inB?.length ?? 4) < 4) div.inB?.push(4);
      runTicks(world, 1);
    }
    // Without the burners, Q and R fill up after 2 cycles (operators.test.ts).
    expect(count()).toBeGreaterThan(8);
    expect(div.outQ?.length ?? 0).toBeLessThan(2);
    expect(div.outR?.length ?? 0).toBeLessThan(2);
  });

  it('places without limit and can be moved and demolished', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('burner');
    const ids = [0, 1, 2, 3, 4].map((i) => world.addBuilding('burner', 20 + i, 20, 0).id);
    expect(new Set(ids).size).toBe(5);
    const b = world.state.buildings.get(ids[0] ?? -1);
    if (!b) throw new Error();
    expect(isMovable(b)).toBe(true);
    expect(world.removeBuilding(b.id)).not.toBeNull();
  });

  it('a save keeps its burners', () => {
    const { world, burner } = withBurner(7);
    const json = JSON.parse(JSON.stringify(serialize(world, CAM))) as Record<string, unknown>;
    const back = deserialize(validateSave(json));
    expect(back.state.buildings.get(burner.id)).toMatchObject({ type: 'burner', x: 31, y: 0 });
    expect(back.state.unlockedBuildings).toContain('burner');
  });
});
