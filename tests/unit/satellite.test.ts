import { describe, expect, it } from 'vitest';
import { ToolController } from '../../src/build/tools';
import { isMovable } from '../../src/build/move';
import { BUILDINGS } from '../../src/config/buildings';
import { W } from '../../src/core/grid';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import { portFaces } from '../../src/sim/entities';
import { obtainCard } from '../../src/sim/rewards';
import { runTicks } from '../../src/sim/tick';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };

/**
 * Hub satellite at (30, -1) fed from the east by an extractor of `value` at (35, -1)
 * through a belt (34..32, 0) going west into the satellite tile (31, 0).
 */
function withSatellite(value = 1) {
  const world = makeWorld();
  world.state.unlockedBuildings.push('satellite');
  const sat = world.addBuilding('satellite', 30, -1, 0);
  world.addBuilding('extractor', 35, -1, 0, { extractValue: value });
  beltLine(world, 34, 0, W, 3);
  return { world, sat };
}

describe('Hub satellite (docs/objets/satellite.md)', () => {
  it('is a 2×2 hub: inputs on its 8 outer faces, not rotatable', () => {
    const def = BUILDINGS.satellite;
    expect(def).toMatchObject({ w: 2, h: 2, rotatable: false, anyRole: 'input' });
    const faces = portFaces('satellite', 0, 0, 0);
    expect(faces).toHaveLength(8);
    expect(faces.every((f) => f.kind === 'in')).toBe(true);
  });

  it('its card unlocks it for good', () => {
    const world = makeWorld();
    const tools = new ToolController(world);
    expect(tools.isAvailable('satellite')).toBe(false);
    obtainCard(world.state, { card: 'satellite', edition: 'base' }, 12);
    expect(world.state.unlockedBuildings).toContain('satellite');
    expect(tools.isAvailable('satellite')).toBe(true);
  });

  it('counts deliveries exactly as the hub: level 1 completes far from the centre', () => {
    const { world } = withSatellite(1);
    let delivered = 0;
    world.events.on('delivered', () => (delivered += 1));
    runTicks(world, 60 * 40);
    expect(delivered).toBeGreaterThanOrEqual(10);
    expect(world.state.level).toBe(2);
    expect(world.state.totalDelivered).toBe(delivered);
  });

  it('feeds upgrade requirements too, and takes any value without blocking', () => {
    const { world } = withSatellite(1);
    world.state.unlockedFeatures.push('upgrades');
    world.state.upgradeReqs.belt = [{ value: 1, required: 1_000, delivered: 0 }];
    runTicks(world, 60 * 5);
    expect(world.state.upgradeReqs.belt[0]?.delivered).toBeGreaterThan(0);
    // A value nobody asks for is absorbed at the extractor's pace (1 item/s): never blocked.
    const other = withSatellite(7).world;
    runTicks(other, 60 * 20);
    expect(other.state.totalDelivered).toBeGreaterThanOrEqual(15);
  });

  it('places without limit and can be moved and demolished, unlike the hub', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('satellite');
    const ids = [0, 1, 2, 3].map((i) => world.addBuilding('satellite', 20 + 3 * i, 20, 0).id);
    expect(new Set(ids).size).toBe(4);
    const b = world.state.buildings.get(ids[0] ?? -1);
    if (!b) throw new Error();
    expect(isMovable(b)).toBe(true);
    expect(world.removeBuilding(b.id)).not.toBeNull();
  });

  it('a save keeps its satellites; the hub stays the only hub', () => {
    const { world, sat } = withSatellite(1);
    const json = JSON.parse(JSON.stringify(serialize(world, CAM))) as Record<string, unknown>;
    const back = deserialize(validateSave(json));
    expect(back.state.buildings.get(sat.id)).toMatchObject({ type: 'satellite', x: 30, y: -1 });
    expect(back.state.unlockedBuildings).toContain('satellite');
  });
});
