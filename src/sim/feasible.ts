/**
 * Can a themed game be finished? (docs/themes.md, issue 158). Plays the fil rouge level by
 * level and looks for a way to make each target with what the player surely has: the deposits
 * and the buildings given by the levels, never a card that may not be offered.
 *
 * "Feasible" is a proof (a way exists), "not feasible" only means that no way was found: the
 * search does not go through numbers above `SEARCH_MAX`, but for sums and products. It says
 * nothing of how long or how fun a theme is.
 */
import { OPERATOR_BUILDINGS } from '../config/buildings';
import { type OperationId, OPERATIONS } from '../config/operations';
import { type PlaceableType, type Track, TRACKS } from '../config/balance';
import {
  type GameChoice,
  minedValue,
  normalValue,
  type Rules,
  withBuilding,
} from '../config/rules';
import { completeLevel } from './progression';
import { createInitialState, type GameState } from './state';
import { ensureSequence, isTrackUnlocked } from './upgrades';

/** Levels checked: the table (docs PLAN §7.2) and a few more. */
export const CHECKED_LEVELS = 40;
/** Highest intermediate number listed one by one. */
const SEARCH_MAX = 400;
/** First terms of each upgrade track checked. */
const CHECKED_TERMS = 3;

/** Numbers a set of operations makes from raw ones. Grows with the game, never shrinks. */
class Reach {
  private readonly made = new Uint8Array(SEARCH_MAX + 1);
  private readonly list: number[] = [];
  private readonly ops = new Set<OperationId>();

  /** Add raw numbers and operations, and everything they make. */
  grow(raw: readonly number[], ops: readonly OperationId[]): void {
    const fresh = ops.filter((o) => !this.ops.has(o));
    for (const o of fresh) this.ops.add(o);
    // A new operation applies to every number already made: go through them again.
    const queue = fresh.length > 0 ? [...this.list] : [];
    const add = (n: number | undefined): void => {
      if (n === undefined || n < 1 || n > SEARCH_MAX || this.made[n]) return;
      this.made[n] = 1;
      this.list.push(n);
      queue.push(n);
    };
    raw.forEach(add);
    const defs = [...this.ops].map((o) => OPERATIONS[o]);
    for (let a = queue.pop(); a !== undefined; a = queue.pop()) {
      if (this.list.length === SEARCH_MAX) return; // everything is made
      for (const def of defs) {
        if (def.inputs.length === 1) {
          for (const v of Object.values(def.compute(a, 0))) add(v);
          continue;
        }
        for (let i = 0; i < this.list.length; i++) {
          const b = this.list[i] ?? 1;
          for (const v of Object.values(def.compute(a, b))) add(v);
          if (!def.commutative) for (const v of Object.values(def.compute(b, a))) add(v);
        }
      }
    }
  }

  /** Is there a way to make `n`? `depth`: products still allowed inside products. */
  has(n: number, depth = 4): boolean {
    if (n < 1) return false;
    if (n <= SEARCH_MAX) return this.made[n] === 1;
    if (this.ops.has('add')) return this.isSum(n);
    if (depth === 0 || !this.ops.has('mul')) return false;
    for (const a of this.list) {
      if (a < 2) continue;
      if (n % a === 0 && this.has(n / a, depth - 1)) return true;
      // Or a product a little too large, less a number that is made.
      const over = a - (n % a);
      if (this.ops.has('sub') && this.has(over, 0) && this.has((n + over) / a, depth - 1))
        return true;
    }
    return false;
  }

  /** `n` is a number made plus some copies of the smallest one. */
  private isSum(n: number): boolean {
    const step = Math.min(...this.list);
    return this.list.some((v) => (n - v) % step === 0);
  }
}

/** Operations of the ordinary buildings unlocked. */
function operationsOf(buildings: readonly PlaceableType[]): OperationId[] {
  const ops = buildings.flatMap((b) =>
    Object.hasOwn(OPERATOR_BUILDINGS, b)
      ? [OPERATOR_BUILDINGS[b as keyof typeof OPERATOR_BUILDINGS].op]
      : [],
  );
  // The Opposé and the adder make a subtractor.
  if (ops.includes('negate') && ops.includes('add')) ops.push('sub');
  return ops;
}

/** Numbers the game can extract now. */
function rawNumbers(state: GameState): number[] {
  const { mine } = state.rules;
  const last = normalValue(mine, state.maxExtraction) ?? 1;
  return Array.from({ length: last }, (_, i) => minedValue(mine, i + 1));
}

export interface Verdict {
  /** First level with no way found to make its target, or null. */
  blocked: { level: number; target: number } | null;
  /** Levels checked, all of them when `end` is lower. */
  levels: number;
  /** Tracks whose first upgrades ask for a number out of reach (never blocking). */
  upgrades: Track[];
}

export function checkGame({ seed, rules }: Pick<GameChoice, 'seed' | 'rules'>): Verdict {
  const state = createInitialState(seed, undefined, rules);
  const reach = new Reach();
  const levels = Math.min(CHECKED_LEVELS, rules.end ?? CHECKED_LEVELS);
  for (let level = 1; level <= levels; level++) {
    reach.grow(rawNumbers(state), operationsOf(state.unlockedBuildings));
    const target = state.levelRequirement?.value ?? 0;
    if (!reach.has(target)) return { blocked: { level, target }, levels, upgrades: [] };
    completeLevel(state);
  }
  const upgrades = TRACKS.filter(
    (track) =>
      isTrackUnlocked(state, track) &&
      ensureSequence(seed, track, [], CHECKED_TERMS, rules).some((n) => !reach.has(n)),
  );
  return { blocked: null, levels, upgrades };
}

/** Buildings a repair may give, the simplest first. */
const REPAIRS: readonly PlaceableType[] = ['adder', 'divider', 'subtractor', 'multiplier'];

/**
 * The same rules with one or two more buildings at the start, so that every level checked has
 * a way; null when none does. A banned building stays banned.
 */
export function repairRules(seed: number, rules: Rules): Rules | null {
  const free = REPAIRS.filter((b) => !rules.start.includes(b) && !rules.ban.includes(b));
  const tries = [
    ...free.map((b) => [b]),
    ...free.flatMap((a, i) => free.slice(i + 1).map((b) => [a, b])),
  ];
  for (const more of tries) {
    const fixed = more.reduce((r, b) => withBuilding(r, b, 'start'), rules);
    if (!checkGame({ seed, rules: fixed }).blocked) return fixed;
  }
  return null;
}
