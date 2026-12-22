/**
 * Filon éphémère (docs/objets/ephemeral-vein.md). A palier card gives a vein of one number
 * something asks for: a level target (the current level or one of the next two) or an upgrade
 * term. The number is drawn with the offer and kept in the pick; its goal and the numbers it
 * gives in all are worked out from it. A vein is held until placed; placing it starts its
 * timer and spends it for good (demolishing gives nothing back, undo never brings it back).
 * The only saved state: the indices of the veins placed (`GameState.veinsPlaced`) and, on
 * each vein of the map, its index, the tick it fades at and the numbers it gave. Veins give
 * out their numbers in `sim/extractor.ts`.
 */
import { LEVELS, TICK_RATE, type Track, TRACKS } from '../config/balance';
import { veinShare } from '../config/tuning';
import { NO_RULES, type Rules, rulesText } from '../config/rules';
import { EPHEMERAL_VEIN, VEIN_CARD, type VeinGoal } from '../config/vein';
import { isMember } from '../core/families';
import type { Building } from './entities';
import { ensureLevels, type GeneratedLevel, quantityFor } from './levels';
import type { GameState } from './state';
import { ensureSequence, isTrackMaxed, isTrackUnlocked } from './upgrades';

// ---- goals -----------------------------------------------------------------

/** A number a new vein may give, the goal it serves and its weight in the draw. */
export interface VeinCandidate {
  value: number;
  goal: VeinGoal;
  weight: number;
}

/** Levels of a seed and rules, generated once (pure: never the game's own list). */
const levelCache = new Map<string, GeneratedLevel[]>();

function levelsOf(seed: number, upTo: number, rules: Rules): readonly GeneratedLevel[] {
  const k = `${seed}::${rulesText(rules)}`;
  let levels = levelCache.get(k);
  if (!levels) {
    if (levelCache.size > 16) levelCache.clear();
    levels = [];
    levelCache.set(k, levels);
  }
  return ensureLevels(seed, levels, upTo, rules);
}

/** Target of level `n` of a seed, or undefined past the last level. */
function targetOf(seed: number, n: number, rules: Rules): number | undefined {
  return levelsOf(seed, n, rules)[n - 1]?.target;
}

/** Upgrade terms still to deliver: the open window of every unlocked track not maxed. */
function openUpgradeTerms(state: GameState): { track: Track; value: number }[] {
  const out: { track: Track; value: number }[] = [];
  for (const track of TRACKS) {
    if (!isTrackUnlocked(state, track) || isTrackMaxed(state, track)) continue;
    for (const r of state.upgradeReqs[track]) {
      if (r.delivered < r.required) out.push({ track, value: r.value });
    }
  }
  return out;
}

/**
 * Numbers a new vein may give (docs/objets/ephemeral-vein.md §2): the targets of the current
 * level and of the next two, and the open upgrade terms, each with its weight. Never a number
 * the player already extracts, nor one a vein held or on the map gives. One entry per number:
 * a level target wins over an upgrade term of the same value.
 */
export function veinCandidates(state: GameState): VeinCandidate[] {
  const { sources } = EPHEMERAL_VEIN;
  const taken = new Set(veinValuesInPlay(state));
  const out: VeinCandidate[] = [];
  const add = (value: number, goal: VeinGoal, weight: number): void => {
    const mined = value <= state.maxExtraction && isMember(state.rules.mine, value);
    if (weight <= 0 || mined || taken.has(value)) return;
    if (out.some((c) => c.value === value)) return;
    out.push({ value, goal, weight });
  };
  const levelWeights = [sources.current, sources.next, sources.afterNext];
  levelWeights.forEach((w, i) => {
    const level = state.level + i;
    const target = targetOf(state.seed, level, state.rules);
    if (target !== undefined) add(target, { kind: 'level', level }, w);
  });
  const terms = openUpgradeTerms(state);
  for (const { track, value } of terms) {
    add(value, { kind: 'upgrade', track }, sources.upgrade / terms.length);
  }
  return out;
}

/**
 * The goal of a vein of `value` picked at `level`, worked out again from the seed: the level
 * target it was drawn among (the offer may have waited a few levels: the search goes up to the
 * lookahead), else the first track whose sequence holds it.
 */
export function goalOf(
  seed: number,
  value: number,
  level: number,
  rules: Rules = NO_RULES,
): VeinGoal | null {
  for (let i = 0; i <= LEVELS.lookahead; i++) {
    if (targetOf(seed, level + i, rules) === value) return { kind: 'level', level: level + i };
  }
  for (const track of TRACKS) {
    const seq: number[] = [];
    while ((seq[seq.length - 1] ?? 0) < value) {
      const before = seq.length;
      ensureSequence(seed, track, seq, before + 1, rules);
      if (seq.length === before) break;
    }
    if (seq.includes(value)) return { kind: 'upgrade', track };
  }
  return null;
}

/**
 * Numbers a vein gives in all: `share` of the quantity of the level it serves (the level it
 * was picked at for an upgrade term), rounded, at least one step.
 */
export function veinAmount(goal: VeinGoal | null, level: number, share = veinShare()): number {
  const n = goal?.kind === 'level' ? goal.level : Math.max(1, level);
  const step = EPHEMERAL_VEIN.rounding;
  return Math.max(step, Math.round((share * quantityFor(n)) / step) * step);
}

// ---- what the player owns --------------------------------------------------

/** A vein obtained: its index among the vein picks (0-based), number, goal and amount. */
export interface OwnedVein {
  index: number;
  value: number;
  /** Level of the offer it was picked in. */
  level: number;
  goal: VeinGoal | null;
  /** Numbers it gives in all. */
  amount: number;
}

type VeinState = Pick<GameState, 'picks' | 'seed' | 'rules'>;

const ownedCache = new WeakMap<object, { n: number; share: number; veins: OwnedVein[] }>();

/** Veins obtained so far, in the order of the picks (memoised on the picks list). */
export function ownedVeins(state: VeinState, share = veinShare()): readonly OwnedVein[] {
  const cached = ownedCache.get(state.picks);
  if (cached && cached.n === state.picks.length && cached.share === share) return cached.veins;
  const veins: OwnedVein[] = [];
  for (const p of state.picks) {
    if (p.card !== VEIN_CARD || p.value === undefined) continue;
    const goal = goalOf(state.seed, p.value, p.level, state.rules);
    veins.push({
      index: veins.length,
      value: p.value,
      level: p.level,
      goal,
      amount: veinAmount(goal, p.level, share),
    });
  }
  ownedCache.set(state.picks, { n: state.picks.length, share, veins });
  return veins;
}

/** The veins held: obtained and never placed, in pick order. */
export function heldVeins(
  state: Pick<GameState, 'picks' | 'seed' | 'rules' | 'veinsPlaced'>,
): OwnedVein[] {
  const placed = new Set(state.veinsPlaced);
  return ownedVeins(state).filter((v) => !placed.has(v.index));
}

/** The vein a slot of the build bar places (the `slot`-th held one), or null. */
export function heldVein(state: GameState, slot: number): OwnedVein | null {
  return heldVeins(state)[slot] ?? null;
}

/** The vein of a placed building (null if unknown). */
export function veinOf(state: GameState, b: Pick<Building, 'vein'>): OwnedVein | null {
  return b.vein === undefined ? null : (ownedVeins(state)[b.vein] ?? null);
}

/** Numbers given by the veins held or on the map: a new vein gives another one. */
export function veinValuesInPlay(state: GameState): number[] {
  const out = heldVeins(state).map((v) => v.value);
  for (const b of state.buildings.values()) {
    if (b.type !== 'vein') continue;
    const v = veinOf(state, b);
    if (v) out.push(v.value);
  }
  return out;
}

/**
 * Is the goal of a vein still asked for? A level target until that level is done, an upgrade
 * term while some track still asks for it.
 */
export function isGoalOpen(state: GameState, vein: OwnedVein): boolean {
  const g = vein.goal;
  if (!g) return false;
  if (g.kind === 'level') return state.level <= g.level && state.levelRequirement !== null;
  return state.upgradeReqs[g.track].some((r) => r.value === vein.value && r.delivered < r.required);
}

// ---- on the map ------------------------------------------------------------

/** Ticks a placed vein lasts. */
export const VEIN_TICKS = Math.round(EPHEMERAL_VEIN.seconds * TICK_RATE);

/** Game seconds left to a placed vein (0 once faded). */
export function secondsLeft(state: GameState, b: Pick<Building, 'veinEnd'>): number {
  return Math.max(0, ((b.veinEnd ?? 0) - state.tick) / TICK_RATE);
}

/** Share of its time a placed vein still has, from 1 (just placed) to 0. */
export function timeLeftShare(state: GameState, b: Pick<Building, 'veinEnd'>): number {
  return Math.min(1, secondsLeft(state, b) / EPHEMERAL_VEIN.seconds);
}

/** Numbers per second a vein gives: its amount spread over its time. */
export function veinRate(vein: Pick<OwnedVein, 'amount'>): number {
  return vein.amount / EPHEMERAL_VEIN.seconds;
}

/** Start the timer of a vein just placed and spend it for good. */
export function startVein(state: GameState, b: Building, index: number): void {
  b.vein = index;
  b.veinEnd = state.tick + VEIN_TICKS;
  b.veinMade = 0;
  b.extractAcc = 0;
  if (!state.veinsPlaced.includes(index)) state.veinsPlaced.push(index);
}
