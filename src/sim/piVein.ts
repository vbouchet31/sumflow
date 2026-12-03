/**
 * Filon π (docs/objets/pi-vein.md). Its card unlocks the building for good, but one only is on
 * the map at a time: demolishing it puts it back in hand (nothing is stored, the map says
 * whether it is placed). It gives out the digits of π in order at an extractor's rate; the
 * only saved state is the position of the next digit (`GameState.piPos`), kept when the vein
 * is moved or demolished.
 */
import { TICK_DT } from '../config/balance';
import { PI_DIGITS, PI_VEIN } from '../config/piVein';
import { EPS } from './belts';
import type { Building } from './entities';
import { extractorRate } from './extractor';
import { pushOut } from './outputs';
import { type GameState, isBuildingUnlocked } from './state';
import type { World } from './world';

/** The digit at position `pos` of the loop (any integer, wrapped). */
export function piDigitAt(pos: number): number {
  const n = PI_DIGITS.length;
  return Number(PI_DIGITS[((Math.trunc(pos) % n) + n) % n]);
}

/** The next `count` digits the vein gives, from the saved position. */
export function nextPiDigits(state: Pick<GameState, 'piPos'>, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(piDigitAt(state.piPos + i));
  return out;
}

/** The Filon π on the map, or undefined. */
export function placedPiVein(state: GameState): Building | undefined {
  for (const b of state.buildings.values()) if (b.type === 'pi-vein') return b;
  return undefined;
}

/** The player owns the Filon π and it is not on the map: it can be placed. */
export function canPlacePiVein(state: GameState): boolean {
  return isBuildingUnlocked(state, 'pi-vein') && placedPiVein(state) === undefined;
}

/** Output of the Filon π in items/s: an extractor's, times its factor. */
export function piVeinRate(world: World, b: Building): number {
  return extractorRate(world, b) * PI_VEIN.rateFactor;
}

/**
 * The Filon π gives out its digits (PLAN §11.2, with the extractors): one item per output
 * slot of time, the next digit each time. Blocked, it waits: no digit is skipped.
 */
export function stepPiVeins(world: World): void {
  const { state } = world;
  for (const b of state.buildings.values()) {
    if (b.type !== 'pi-vein') continue;
    let acc = (b.extractAcc ?? 0) + piVeinRate(world, b) * TICK_DT;
    while (acc >= 1 - EPS) {
      if (!pushOut(world, b, 'out', piDigitAt(state.piPos))) {
        acc = Math.min(acc, 1);
        break;
      }
      state.piPos = (state.piPos + 1) % PI_DIGITS.length;
      acc -= 1;
    }
    b.extractAcc = Math.max(0, acc);
  }
}
