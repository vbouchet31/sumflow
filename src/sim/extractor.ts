import { TICK_DT } from '../config/balance';
import { veinOf, veinRate } from './vein';
import { EPS } from './belts';
import { editionEffect } from './inventory';
import { beaconSpeed } from './beacon';
import type { Building } from './entities';
import { pushOut } from './outputs';
import { currentExtractorRate } from './upgrades';
import type { World } from './world';

/**
 * Output of one extractor in items/s: the upgraded rate times its edition (PLAN-recompenses
 * §3.4) and the best lit balise reaching it (docs/objets/beacon.md).
 */
export function extractorRate(world: World, b: Building): number {
  return (
    currentExtractorRate(world.state) * (editionEffect(b).rate ?? 1) * beaconSpeed(world, b.id)
  );
}

/** Extractors produce (PLAN §11.2 step 1). At most one pending item: no internal stock. */
export function stepExtractors(world: World): void {
  const rate = currentExtractorRate(world.state);
  for (const b of world.state.buildings.values()) {
    if (b.type !== 'extractor' || b.extractValue === undefined) continue;
    const own =
      (b.edition === undefined ? rate : rate * (editionEffect(b).rate ?? 1)) *
      beaconSpeed(world, b.id);
    let acc = (b.extractAcc ?? 0) + own * TICK_DT;
    while (acc >= 1 - EPS) {
      if (!pushOut(world, b, 'out', b.extractValue)) {
        acc = Math.min(acc, 1);
        break;
      }
      acc -= 1;
    }
    b.extractAcc = Math.max(0, acc);
  }
}

/**
 * Veins give out their number at their own rate (PLAN §11.2, with the extractors), never
 * more than their amount, and fade at the end of their time: the building goes away (no
 * undo brings it back) and `veinSpent` is emitted.
 */
export function stepVeins(world: World): void {
  const { state } = world;
  let spent: Building[] | null = null;
  for (const b of state.buildings.values()) {
    if (b.type !== 'vein') continue;
    if (state.tick >= (b.veinEnd ?? 0)) {
      (spent ??= []).push(b);
      continue;
    }
    const vein = veinOf(state, b);
    if (!vein) continue;
    let made = b.veinMade ?? 0;
    let acc = (b.extractAcc ?? 0) + veinRate(vein) * TICK_DT;
    while (acc >= 1 - EPS && made < vein.amount) {
      if (!pushOut(world, b, 'out', vein.value)) {
        acc = Math.min(acc, 1);
        break;
      }
      acc -= 1;
      made += 1;
    }
    b.extractAcc = Math.max(0, acc);
    b.veinMade = made;
  }
  if (!spent) return;
  for (const b of spent) {
    const value = veinOf(state, b)?.value ?? 0;
    world.removeBuilding(b.id);
    world.events.emit('veinSpent', { value, x: b.x, y: b.y, made: b.veinMade ?? 0 });
  }
}
