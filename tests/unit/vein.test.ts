import { describe, expect, it } from 'vitest';
import { demolishArea } from '../../src/build/area';
import { copyArea } from '../../src/build/clipboard';
import { History } from '../../src/build/history';
import { isMovable } from '../../src/build/move';
import { placeVein, planVein } from '../../src/build/placement';
import { TICK_RATE } from '../../src/config/balance';
import { BUILDINGS } from '../../src/config/buildings';
import { CARDS } from '../../src/config/cards';
import { EPHEMERAL_VEIN, VEIN_CARD, VEIN_CHALK, VEIN_TOOLS } from '../../src/config/vein';
import { veinFade } from '../../src/render/layers/vein';
import { E, N, S, W } from '../../src/core/grid';
import { mulberry32 } from '../../src/core/rng';
import { validateSave } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import { portFaces } from '../../src/sim/entities';
import { ensureLevels } from '../../src/sim/levels';
import { drawOffer, isAvailable } from '../../src/sim/offers';
import { grantCard, obtainCard, offerContext } from '../../src/sim/rewards';
import { runTicks } from '../../src/sim/tick';
import { currentExtractorRate } from '../../src/sim/upgrades';
import {
  goalOf,
  heldVeins,
  isGoalOpen,
  ownedVeins,
  secondsLeft,
  VEIN_TICKS,
  veinCandidates,
} from '../../src/sim/vein';
import type { World } from '../../src/sim/world';
import { beltLine, makeWorld } from './helpers/scenario';

const CAM = { x: 0, y: 0, zoom: 1 };
const card = CARDS.find((c) => c.id === VEIN_CARD);

/** A world at level 18 (seed 1), with `n` veins granted. */
function withVeins(n: number): World {
  const world = makeWorld();
  world.state.level = 18;
  for (let i = 0; i < n; i++) expect(grantCard(world.state, VEIN_CARD)).toBeDefined();
  return world;
}

/** Away from the hub and the deposits of seed 1: a bare 3×3 is looked for around here. */
function bareSpot(world: World, slot = 0): { x: number; y: number } {
  for (let r = 10; r < 60; r++) {
    for (let x = -r; x <= r; x += 4) {
      const plan = planVein(world, slot, x, r);
      if (plan.ok) return { x, y: r };
    }
  }
  throw new Error('no bare ground');
}

/** Place the vein of `slot` centred on a bare spot. */
function place(world: World, slot = 0) {
  const at = bareSpot(world, slot);
  const b = placeVein(world, planVein(world, slot, at.x, at.y));
  if (!b) throw new Error('not placed');
  return b;
}

describe('Filon éphémère (docs/objets/ephemeral-vein.md)', () => {
  it('a 3×3 that gives out on its 12 outer faces, never moved', () => {
    expect(BUILDINGS.vein).toMatchObject({ w: 3, h: 3, anyRole: 'output', rotatable: false });
    expect(portFaces('vein', 0, 0, 0).filter((p) => p.kind === 'out')).toHaveLength(12);
    expect(isMovable({ id: 1, type: 'vein', x: 0, y: 0, rot: 0, rrOut: 0, priority: null })).toBe(
      false,
    );
  });

  it('a drawable card without limit from level 16, no edition', () => {
    expect(card).toMatchObject({ drawable: true, minLevel: 16, effect: { kind: 'vein' } });
    expect(card?.maxPicks).toBeUndefined();
    expect(card?.pity).toBeUndefined();
    expect(VEIN_TOOLS).toHaveLength(EPHEMERAL_VEIN.maxHeld);
  });

  it('offers the targets of this level and the next two, and the open upgrade terms', () => {
    const world = makeWorld();
    const s = world.state;
    s.level = 18;
    s.unlockedFeatures.push('upgrades');
    s.upgradeReqs.multiplier = [];
    s.unlockedBuildings.push('multiplier');
    s.upgradeReqs.multiplier = [{ value: 45, required: 200, delivered: 0 }];
    const levels = ensureLevels(s.seed, [], 20);
    const c = veinCandidates(s);
    const goal = (v: number) => c.find((x) => x.value === v);
    expect(goal(levels[17]?.target ?? 0)).toMatchObject({ goal: { kind: 'level', level: 18 } });
    expect(goal(levels[18]?.target ?? 0)).toMatchObject({ goal: { kind: 'level', level: 19 } });
    expect(goal(levels[19]?.target ?? 0)).toMatchObject({ goal: { kind: 'level', level: 20 } });
    expect(goal(45)).toMatchObject({ goal: { kind: 'upgrade', track: 'multiplier' } });
    // Never a number already extracted.
    s.maxExtraction = 50;
    expect(veinCandidates(s).some((x) => x.value === 45)).toBe(false);
  });

  it('the number is drawn with the offer and kept by the pick; its goal is worked out again', () => {
    const world = makeWorld();
    world.state.level = 18;
    const ctx = offerContext(world.state, 18, 1);
    expect(card && isAvailable(card, ctx)).toBe(true);
    const values = new Set(ctx.veinCandidates?.map((c) => c.value));
    let seen = 0;
    for (let i = 0; i < 40 && seen === 0; i++) {
      const offer = drawOffer({ ...ctx, seed: i });
      const vein = offer.cards.find((x) => x.card === VEIN_CARD);
      if (!vein) continue;
      seen++;
      expect(values.has(vein.value ?? -1)).toBe(true);
      obtainCard(world.state, vein, 18, 1);
      const own = ownedVeins(world.state)[0];
      expect(own?.value).toBe(vein.value);
      expect(own?.goal).toEqual(goalOf(world.state.seed, vein.value ?? 0, 18));
    }
    expect(seen).toBe(1);
  });

  it('two in hand: no more vein offered; placed ones do not count', () => {
    const world = withVeins(2);
    expect(card && isAvailable(card, offerContext(world.state, 18, 1))).toBe(false);
    place(world, 0);
    place(world, 0);
    expect(heldVeins(world.state)).toHaveLength(0);
    expect(card && isAvailable(card, offerContext(world.state, 18, 1))).toBe(true);
    // Two veins never give the same number while held or on the map.
    const inPlay = ownedVeins(world.state).map((v) => v.value);
    const next = veinCandidates(world.state).map((c) => c.value);
    expect(next.some((v) => inPlay.includes(v))).toBe(false);
  });

  it('is placed on bare ground only: no deposit, belt, bridge or building', () => {
    const world = withVeins(1);
    const at = bareSpot(world);
    world.setBelt(at.x + 1, at.y + 1, 1 << W);
    expect(planVein(world, 0, at.x, at.y).ok).toBe(false);
    world.removeBelt(at.x + 1, at.y + 1);
    expect(planVein(world, 0, at.x, at.y).ok).toBe(true);
    const d = world.deposits.findNearest(1);
    expect(d && planVein(world, 0, d.x, d.y).ok).toBe(false);
    // No vein held in slot 1.
    expect(planVein(world, 1, at.x, at.y).ok).toBe(false);
  });

  it('placing starts its timer and spends it: it gives its number, then fades', () => {
    const world = withVeins(1);
    const vein = ownedVeins(world.state)[0];
    if (!vein) throw new Error('no vein');
    const b = place(world);
    expect(heldVeins(world.state)).toHaveLength(0);
    expect(world.state.veinsPlaced).toEqual([0]);
    expect(secondsLeft(world.state, b)).toBe(EPHEMERAL_VEIN.seconds);
    // A belt line from its west face carries its numbers away.
    beltLine(world, b.x - 1, b.y + 1, W, 30);
    beltLine(world, b.x - 30, b.y + 1, W, 1);
    let spent: { value: number; made: number } | null = null;
    world.events.on('veinSpent', (e) => (spent = e));
    runTicks(world, 10 * TICK_RATE);
    expect(b.veinMade ?? 0).toBeGreaterThan(0);
    expect(isGoalOpen(world.state, vein)).toBe(true);
    runTicks(world, VEIN_TICKS);
    expect(world.state.buildings.has(b.id)).toBe(false);
    expect(spent).toMatchObject({ value: vein.value });
    expect(heldVeins(world.state)).toHaveLength(0);
  });

  it('gives as much as an extractor of the same upgrade level, at any level of the game', () => {
    for (const [belt, extractor] of [
      [2, 1],
      [4, 4],
      [8, 9],
    ] as const) {
      const world = withVeins(1);
      world.state.upgrades.belt = belt;
      world.state.upgrades.extractor = extractor;
      const b = place(world);
      // Belts away from its 12 faces: nothing holds the numbers back.
      for (let i = 0; i < 3; i++) {
        beltLine(world, b.x - 1, b.y + i, W, 60);
        beltLine(world, b.x + 3, b.y + i, E, 60);
        beltLine(world, b.x + i, b.y - 1, N, 60);
        beltLine(world, b.x + i, b.y + 3, S, 60);
      }
      const rate = currentExtractorRate(world.state);
      runTicks(world, 5 * TICK_RATE);
      expect(b.veinMade ?? 0).toBeGreaterThanOrEqual(Math.floor(5 * rate) - 12);
      expect(b.veinMade ?? 0).toBeLessThanOrEqual(Math.ceil(5 * rate));
    }
  });

  it('demolishing it is for good: undo never brings it back, nor anything under it', () => {
    const world = withVeins(1);
    const history = new History(world);
    const at = bareSpot(world);
    // A belt laid then removed where the vein goes: undoing must not put it under the vein.
    history.run(() => world.setBelt(at.x, at.y, 1 << W));
    history.run(() => world.removeBelt(at.x, at.y));
    const b = placeVein(world, planVein(world, 0, at.x, at.y));
    if (!b) throw new Error('not placed');
    history.undo();
    expect(world.beltAt(at.x, at.y)).toBeNull();
    history.run(() => demolishArea(world, { x0: b.x, y0: b.y, x1: b.x + 2, y1: b.y + 2 }));
    expect(world.state.buildings.has(b.id)).toBe(false);
    history.undo();
    expect([...world.state.buildings.values()].some((o) => o.type === 'vein')).toBe(false);
    expect(heldVeins(world.state)).toHaveLength(0);
  });

  it('is never copied, and a cut leaves it in place', () => {
    const world = withVeins(1);
    const b = place(world);
    const r = { x0: b.x - 1, y0: b.y - 1, x1: b.x + 3, y1: b.y + 3 };
    expect(copyArea(world, r)?.buildings ?? []).toHaveLength(0);
    demolishArea(world, r, { keepTeleporters: true });
    expect(world.state.buildings.has(b.id)).toBe(true);
  });

  it('saves its index, end and output, and the veins placed; a bad save is refused', () => {
    const world = withVeins(2);
    const b = place(world);
    runTicks(world, 5 * TICK_RATE);
    const data = serialize(world, CAM);
    const back = deserialize(validateSave(JSON.parse(JSON.stringify(data))));
    const v = [...back.state.buildings.values()].find((o) => o.type === 'vein');
    expect(v).toMatchObject({ vein: 0, veinEnd: b.veinEnd, veinMade: b.veinMade });
    expect(back.state.veinsPlaced).toEqual([0]);
    expect(heldVeins(back.state).map((x) => x.index)).toEqual([1]);
    const bad = (fn: (d: Record<string, unknown>) => void) => {
      const d = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
      fn(d);
      return () => validateSave(d);
    };
    const veinOf = (d: Record<string, unknown>) =>
      (d['buildings'] as Record<string, unknown>[]).find((o) => o['type'] === 'vein') ?? {};
    // On the map but not placed, not owned, listed twice.
    expect(bad((d) => (d['veinsPlaced'] = []))).toThrow();
    expect(bad((d) => (d['veinsPlaced'] = [0, 5]))).toThrow();
    expect(bad((d) => (d['veinsPlaced'] = [0, 0]))).toThrow();
    expect(bad((d) => Object.assign(veinOf(d), { vein: 1 }))).toThrow();
    // A save made before the veins: none placed.
    const old = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
    delete old['veinsPlaced'];
    old['buildings'] = (old['buildings'] as Record<string, unknown>[]).filter(
      (o) => o['type'] !== 'vein',
    );
    expect(validateSave(old).veinsPlaced).toBeUndefined();
  });

  it('a stale vein says so: its level is done', () => {
    const world = withVeins(1);
    const vein = ownedVeins(world.state)[0];
    if (!vein || vein.goal?.kind !== 'level') return;
    world.state.level = vein.goal.level + 1;
    expect(isGoalOpen(world.state, vein)).toBe(false);
  });

  it('a draw is reproducible', () => {
    const world = makeWorld();
    world.state.level = 18;
    const ctx = offerContext(world.state, 18, 1);
    const a = drawOffer(ctx);
    const b = drawOffer(ctx);
    expect(a.cards).toEqual(b.cards);
    expect(mulberry32(1)()).toBe(mulberry32(1)());
  });
});

describe('Vein: drawing (#127)', () => {
  it('fades its square with its time, down to a trace, and not before it is placed', () => {
    expect(veinFade(undefined)).toBe(1);
    expect(veinFade(1)).toBe(1);
    expect(veinFade(0.5)).toBeCloseTo((1 + VEIN_CHALK.fadeTo) / 2);
    expect(veinFade(0)).toBe(VEIN_CHALK.fadeTo);
    expect(veinFade(-1)).toBe(VEIN_CHALK.fadeTo);
  });
});
