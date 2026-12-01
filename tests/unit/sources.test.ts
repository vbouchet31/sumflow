import { describe, expect, it } from 'vitest';
import { E, W } from '../../src/core/grid';
import { grantCard } from '../../src/sim/rewards';
import { DeliveryStats } from '../../src/sim/stats';
import { runTicks } from '../../src/sim/tick';
import { beltLine, makeWorld } from './helpers/scenario';

describe('Sources of the delivered numbers', () => {
  it('stats split each value by building, biggest rate first, unknown origins left out', () => {
    const s = new DeliveryStats();
    for (let tick = 0; tick < 60 * 10; tick++) {
      s.advance(tick);
      if (tick % 60 === 0) s.record(7, 4); // 1/s from building 4
      if (tick % 30 === 0) s.record(7, 9); // 2/s from building 9
      if (tick % 60 === 0) s.record(7); // unknown origin
    }
    expect(s.rate(7)).toBeCloseTo(4, 1);
    expect(s.sources(7).map((x) => x.id)).toEqual([9, 4]);
    expect(s.sources(7)[0]?.rate).toBeCloseTo(2, 1);
    expect(s.sources(8)).toEqual([]);
  });

  it('an extractor feeding a satellite is the source of its number', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('satellite');
    world.addBuilding('satellite', 30, -1, 0); // tiles x 30..31
    const ex = world.addBuilding('extractor', 20, -1, 0, { extractValue: 3 }); // x 20..22
    beltLine(world, 23, 0, E, 7); // x 23..29
    runTicks(world, 60 * 10);
    expect(world.stats.sources(3).map((x) => x.id)).toEqual([ex.id]);
  });

  it('a storage is the source of what it releases', () => {
    const world = makeWorld();
    world.state.unlockedBuildings.push('satellite');
    world.addBuilding('satellite', 30, -1, 0);
    const st = world.addBuilding('storage', 20, -1, 0);
    st.storeValue = 5;
    st.storeCount = 20;
    beltLine(world, 23, 0, E, 7);
    runTicks(world, 60 * 10);
    expect(world.stats.sources(5).map((x) => x.id)).toEqual([st.id]);
  });

  it('a téléporteur is transparent: the item keeps its origin', () => {
    const world = makeWorld();
    grantCard(world.state, 'teleporter');
    world.state.unlockedBuildings.push('satellite');
    world.addBuilding('satellite', 10, 20, 0);
    const ex = world.addBuilding('extractor', 35, -1, 0, { extractValue: 2 });
    beltLine(world, 34, 0, W, 3);
    beltLine(world, 13, 20, W, 2);
    world.addBuilding('tele-in', 31, 0, 0, { pair: 0 });
    world.addBuilding('tele-out', 14, 20, 0, { pair: 0 });
    runTicks(world, 60 * 10);
    expect(world.stats.rate(2)).toBeGreaterThan(0);
    expect(world.stats.sources(2).map((x) => x.id)).toEqual([ex.id]);
  });
});
