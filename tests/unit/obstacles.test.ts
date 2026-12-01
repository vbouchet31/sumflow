import { describe, expect, it } from 'vitest';
import { OBSTACLES, TUNNEL } from '../../src/config/obstacles';
import { CHUNK_SIZE, E, S } from '../../src/core/grid';
import { History } from '../../src/build/history';
import {
  applyBeltPlan,
  computeLPath,
  planBeltPath,
  planSingleBelt,
} from '../../src/build/beltPath';
import { demolishAt } from '../../src/build/placement';
import { dirMask } from '../../src/sim/entities';
import { createInitialState } from '../../src/sim/state';
import { runTicks } from '../../src/sim/tick';
import { World } from '../../src/sim/world';
import { DepositMap } from '../../src/world/chunks';
import { makeObstacle, type Obstacle, ObstacleMap, obstacleCells } from '../../src/world/obstacles';
import { deserialize, serialize } from '../../src/save/serialize';
import { validateSave } from '../../src/save/schema';

const SEEDS = [1, 42, 123456789, 0xdeadbeef];
const R = 5;

function all(map: DepositMap, order: 'forward' | 'reverse'): (Obstacle | null)[] {
  const coords: [number, number][] = [];
  for (let cy = -R; cy < R; cy++) for (let cx = -R; cx < R; cx++) coords.push([cx, cy]);
  if (order === 'reverse') coords.reverse();
  for (const [cx, cy] of coords) map.obstacles.chunk(cx, cy);
  const out: (Obstacle | null)[] = [];
  for (let cy = -R; cy < R; cy++)
    for (let cx = -R; cx < R; cx++) out.push(map.obstacles.chunk(cx, cy));
  return out;
}

describe('objects of the board: generation', () => {
  it('follows the safety rules (hub, deposits, chunk margins, rarity)', () => {
    let count = 0;
    let chunks = 0;
    for (const seed of SEEDS) {
      const map = new DepositMap(seed);
      for (let cy = -R; cy < R; cy++) {
        for (let cx = -R; cx < R; cx++) {
          chunks++;
          const o = map.obstacles.chunk(cx, cy);
          if (!o) continue;
          count++;
          const m = OBSTACLES.chunkMargin;
          const deposits = [];
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) deposits.push(...map.getChunk(cx + dx, cy + dy));
          for (const c of o.cells) {
            expect(Math.hypot(c.x + 0.5, c.y + 0.5)).toBeGreaterThanOrEqual(OBSTACLES.hubClear);
            expect(c.x - cx * CHUNK_SIZE).toBeGreaterThanOrEqual(m);
            expect(c.x - cx * CHUNK_SIZE).toBeLessThan(CHUNK_SIZE - m);
            expect(c.y - cy * CHUNK_SIZE).toBeGreaterThanOrEqual(m);
            expect(c.y - cy * CHUNK_SIZE).toBeLessThan(CHUNK_SIZE - m);
            for (const d of deposits) {
              const near = Math.abs(c.x - d.x) <= 3 && Math.abs(c.y - d.y) <= 3;
              expect(near).toBe(false);
            }
          }
          expect(o.cells).toEqual(obstacleCells(o.kind, o.x, o.y, o.angle));
          const tilt = ((o.angle % 90) + 90) % 90;
          expect(Math.min(tilt, 90 - tilt)).toBeLessThanOrEqual(OBSTACLES.tiltMax + 1e-9);
        }
      }
    }
    // About one chunk in two, never crowded.
    expect(count / chunks).toBeGreaterThan(0.35);
    expect(count / chunks).toBeLessThan(0.6);
  });

  it('does not depend on the order chunks are generated in', () => {
    for (const seed of SEEDS) {
      const a = all(new DepositMap(seed), 'forward');
      const b = all(new DepositMap(seed), 'reverse');
      expect(a).toEqual(b);
    }
  });

  it('blocks more tiles once askew (the eraser: 8 straight, more at 12°)', () => {
    expect(obstacleCells('eraser', 0, 0, 0)).toHaveLength(8);
    expect(obstacleCells('eraser', 0, 0, 12).length).toBeGreaterThan(8);
  });
});

/** A world with a single ruler lying across x = 10, rows 4 and 5 (no other object). */
function rulerWorld(unlockTunnel: boolean, angle = 90): { world: World; ruler: Obstacle } {
  const state = createInitialState(7);
  if (unlockTunnel) state.unlockedBuildings.push('tunnel');
  const deposits = new DepositMap(7);
  const ruler = makeObstacle(1, 'ruler', 10.5, 5, angle);
  deposits.obstacles = new ObstacleMap(7, () => [], [ruler]);
  return { world: new World(state, deposits), ruler };
}

describe('objects of the board: building', () => {
  it('nothing is built on an object', () => {
    const { world } = rulerWorld(true, 0);
    // Lying flat along row 4..5, x from 6.5 to 14.5.
    expect(world.isObstacle(10, 4)).toBe(true);
    expect(world.isFootprintFree('adder', 9, 3, 0)).toBe(false);
    expect(planSingleBelt(world, 10, 4, E)[0]?.status).toBe('blocked');
  });

  it('a belt drawn across an object is blocked until tunnels are unlocked', () => {
    const { world } = rulerWorld(false, 0);
    const plan = planBeltPath(world, computeLPath(10, 0, 10, 9, false));
    expect(plan.filter((t) => t.status === 'blocked').length).toBeGreaterThan(0);
    expect(plan.some((t) => t.status === 'tunnel')).toBe(false);
  });

  it('with tunnels, the belt passes under, with a way in and a way out', () => {
    const { world } = rulerWorld(true, 0);
    const plan = planBeltPath(world, computeLPath(10, 0, 10, 9, false));
    const under = plan.filter((t) => t.status === 'tunnel');
    expect(under.length).toBeGreaterThan(0);
    expect(under.length).toBeLessThanOrEqual(TUNNEL.maxLength);
    expect(plan.some((t) => t.status === 'blocked')).toBe(false);
    expect(plan.filter((t) => t.mouth)).toHaveLength(2);
    applyBeltPlan(world, plan);
    for (const t of under) expect(world.beltAt(t.x, t.y)?.outputs).toBe(dirMask(S));
  });

  it('a run longer than the tunnel reach is blocked', () => {
    const { world } = rulerWorld(true, 0);
    // Along the ruler: 8 tiles under it.
    const plan = planBeltPath(world, computeLPath(4, 4, 17, 4, false));
    expect(plan.some((t) => t.status === 'tunnel')).toBe(false);
    expect(plan.filter((t) => t.status === 'blocked').length).toBeGreaterThan(TUNNEL.maxLength);
  });

  it('a turn under the object is blocked', () => {
    const { world } = rulerWorld(true, 0);
    const plan = planBeltPath(world, computeLPath(10, 0, 13, 4, true));
    expect(plan.some((t) => t.status === 'tunnel')).toBe(false);
  });

  it('items go through at belt speed', () => {
    const { world } = rulerWorld(true, 0);
    applyBeltPlan(world, planBeltPath(world, computeLPath(10, 0, 10, 9, false)));
    const first = world.beltAt(10, 0);
    if (!first) throw new Error('no belt');
    first.item = { value: 3, progress: 0, from: null, stamp: 0, src: -1 };
    runTicks(world, 60 * 12);
    // The line ends at (10, 9): the item waits there, out of the tunnel.
    expect(world.beltAt(10, 9)?.item?.value).toBe(3);
  });

  it('cutting a way in removes the tunnel in the same undoable action', () => {
    const { world } = rulerWorld(true, 0);
    const history = new History(world);
    history.run(() => applyBeltPlan(world, planBeltPath(world, computeLPath(10, 0, 10, 9, false))));
    const underCount = (): number =>
      [...world.state.belts.values()].filter((b) => world.isUnderground(b)).length;
    expect(underCount()).toBeGreaterThan(0);
    history.run(() => demolishAt(world, 10, 3));
    expect(underCount()).toBe(0);
    history.undo();
    expect(underCount()).toBeGreaterThan(0);
    expect(world.beltAt(10, 3)).not.toBeNull();
  });
});

describe('objects of the board: saves', () => {
  it('hides the objects that would fall on a factory of an older save', () => {
    const state = createInitialState(42);
    const world = new World(state, new DepositMap(42));
    const o = world.obstaclesInRect(-96, -96, 95, 95)[0];
    if (!o) throw new Error('no object near the hub');
    const cell = o.cells[0];
    if (!cell) throw new Error('no cell');
    world.setBelt(cell.x, cell.y, dirMask(E));
    const data = serialize(world, { x: 0, y: 0, zoom: 1 });
    delete (data as { hiddenObstacles?: number[] }).hiddenObstacles;
    const loaded = deserialize(validateSave(JSON.parse(JSON.stringify(data))));
    expect(loaded.state.hiddenObstacles).toContain(o.id);
    const back = new World(loaded.state, new DepositMap(42));
    expect(back.isObstacle(cell.x, cell.y)).toBe(false);
    // Saved again, the list is kept as is.
    const again = deserialize(validateSave(serialize(back, { x: 0, y: 0, zoom: 1 })));
    expect(again.state.hiddenObstacles).toEqual(loaded.state.hiddenObstacles);
  });

  it('a new game hides nothing', () => {
    const state = createInitialState(42);
    const world = new World(state, new DepositMap(42));
    const loaded = deserialize(validateSave(serialize(world, { x: 0, y: 0, zoom: 1 })));
    expect(loaded.state.hiddenObstacles).toEqual([]);
  });
});
