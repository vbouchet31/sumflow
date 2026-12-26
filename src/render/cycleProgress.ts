import { TICK_RATE } from '../config/balance';
import { CYCLE_DISC, EXTRACTOR_FLASH } from '../config/colors';
import type { Building } from '../sim/entities';

/** Cycle-end flash duration in ticks (150 ms, PLAN §6.2). */
const FLASH_TICKS = 9;

/** Strength of the flash at `tick`, from 1 at the end of a cycle down to 0. */
export function flashStrength(b: Pick<Building, 'flashTick'>, tick: number): number {
  const age = b.flashTick === undefined ? Infinity : tick - b.flashTick;
  return age < FLASH_TICKS ? 1 - age / FLASH_TICKS : 0;
}

/**
 * Same for an extractor (or a vein): one flash per number given out, or a still glow above
 * `EXTRACTOR_FLASH.steadyAbove` numbers per second. Blocked, it goes out.
 */
export function extractorFlash(b: Pick<Building, 'flashTick' | 'cycleLen'>, tick: number): number {
  // Tolerance: a rate that is a product of factors may fall just over the threshold.
  const fast = b.cycleLen !== undefined && 1 / b.cycleLen > EXTRACTOR_FLASH.steadyAbove + 1e-9;
  if (!fast) return flashStrength(b, tick);
  const age = b.flashTick === undefined ? Infinity : (tick - b.flashTick) / TICK_RATE;
  return age < EXTRACTOR_FLASH.hold ? EXTRACTOR_FLASH.steady : 0;
}

/**
 * Progress of the cycle in progress, 0..1, or undefined when idle (or just loaded: the
 * length of a cycle is not saved, its progress comes back with the next cycle).
 */
export function cycleProgress(b: Pick<Building, 'cycle' | 'cycleLen'>): number | undefined {
  const left = b.cycle ?? -1;
  const len = b.cycleLen;
  if (left < 0 || len === undefined || len <= 0) return undefined;
  return 1 - Math.min(1, left / len);
}

/**
 * Part of the disc behind the symbol filled in, 0..1: one full turn per operation. From
 * `CYCLE_DISC.steadyFrom` operations per second, a full disc that no longer moves; it stays
 * for `CYCLE_DISC.hold` seconds after the last operation, so that a fast building short of
 * numbers does not blink. `time`: simulated time, in seconds.
 */
export function discProgress(
  b: Pick<Building, 'cycle' | 'cycleLen' | 'flashTick'>,
  time: number,
): number | undefined {
  const progress = cycleProgress(b);
  // Tolerance: a speed that is a product of factors may fall just under the threshold.
  const fast = b.cycleLen !== undefined && 1 / b.cycleLen >= CYCLE_DISC.steadyFrom - 1e-9;
  if (!fast) return progress;
  const held = b.flashTick !== undefined && time - b.flashTick / TICK_RATE < CYCLE_DISC.hold;
  return progress !== undefined || held ? 1 : undefined;
}
