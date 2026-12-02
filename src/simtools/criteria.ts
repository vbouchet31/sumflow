/**
 * The balance criteria of PLAN-objets §4 and PLAN-paliers §5.3, evaluated on a run, object by
 * object, against the `none` games of the same seeds (the fil rouge alone):
 * 1. not essential, with `object:<id>` (taken every time it is offered: the abuse test);
 * 2. not useless, with `once:<id>` (taken the first time only: is it worth a choice);
 * 3. visible (offered before its benchmark level in enough games: a floor by default);
 * 4. not invasive (not in too many of the offers drawn while it is available).
 * Thresholds in `config.ts`. The socle (natural sequence) is never drawn nor judged.
 */
import { type CardDef, CARDS } from '../config/cards';
import { firstPalierLevel } from '../sim/levels';
import {
  BENCHMARK_LEVELS,
  CRITERIA,
  CRITERIA_OVERRIDES,
  type CriteriaThresholds,
  DEFAULT_BENCHMARK,
  INDEX_EPSILON,
  USEFUL_ON_OBJECT_RUN,
} from './config';
import { type CardRole, isSocle, naturalLevelOf, unmodeledReason } from './roles';
import type { RunResult, StrategyRun } from './run';

export type CriterionId = 'essential' | 'useful' | 'visible' | 'invasive';
export const CRITERION_IDS: readonly CriterionId[] = ['essential', 'useful', 'visible', 'invasive'];

export interface CriterionResult {
  status: 'pass' | 'fail' | 'n/a';
  /** Measured value (share of games, median share of levels, share of games). */
  value: number;
  /** How far from passing, 0 when it passes or does not apply (the tuner minimises it). */
  distance: number;
  /** What is required, readable. */
  target: string;
  /** Games behind the measure (the tuner's noise margin). */
  n: number;
  note?: string;
}

/** How often an object shows up and is taken with one strategy. */
export interface Exposure {
  /** Share of games where it is offered at least once. */
  offered: number;
  /** Median level of its first offer, among those games (null if never offered). */
  firstOffer: number | null;
  /** Share of games where it is picked at least once. */
  picked: number;
  /** Mean picks per game. */
  picks: number;
}

export interface ObjectEvaluation {
  card: string;
  role: Exclude<CardRole, 'socle'>;
  placeholder: boolean;
  /** Why the cost model cannot see the object's effect (`UNMODELED`), or null if it can. */
  unmodeled: string | null;
  benchmark: number;
  exposure: Record<string, Exposure>;
  criteria: Record<CriterionId, CriterionResult>;
  /** All applicable criteria pass. */
  pass: boolean;
  /** Sum of the criteria distances. */
  distance: number;
}

/** Thresholds of `card`, with its overrides. */
export function thresholdsOf(card: string): CriteriaThresholds {
  const o = CRITERIA_OVERRIDES[card] ?? {};
  return {
    essential: { ...CRITERIA.essential, ...o.essential },
    useful: { ...CRITERIA.useful, ...o.useful },
    visible: { ...CRITERIA.visible, ...o.visible },
    invasive: { ...CRITERIA.invasive, ...o.invasive },
  };
}

/** Benchmark level of `card` (criterion 3). */
export function benchmarkOf(card: string): number {
  return BENCHMARK_LEVELS[card] ?? naturalLevelOf(card) ?? DEFAULT_BENCHMARK;
}

export function median(xs: readonly number[]): number {
  return quantile(xs, 0.5);
}

/** Quantile with linear interpolation (deterministic). NaN for an empty list. */
export function quantile(xs: readonly number[], q: number): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = s[lo] ?? NaN;
  const b = s[hi] ?? NaN;
  return a + (b - a) * (pos - lo);
}

export function exposureOf(run: StrategyRun, card: string): Exposure {
  const n = run.games.length || 1;
  let offered = 0;
  let picked = 0;
  let picks = 0;
  const first: number[] = [];
  for (const g of run.games) {
    const f = g.firstOffered[card];
    if (f !== undefined) {
      offered++;
      first.push(f);
    }
    const p = g.picks.filter((x) => x.card === card).length;
    if (p > 0) picked++;
    picks += p;
  }
  return {
    offered: offered / n,
    firstOffer: first.length > 0 ? median(first) : null,
    picked: picked / n,
    picks: picks / n,
  };
}

/** Longest run of consecutive levels with an index under `below`. */
export function longestRunBelow(index: readonly number[], below: number): number {
  let best = 0;
  let cur = 0;
  for (const x of index) {
    cur = x < below - INDEX_EPSILON ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
}

const pct = (x: number): string => `${Math.round(x * 100)} %`;

/** Criterion 1: share of games without a run of more than `maxRun` levels under `below`. */
export function essentialCriterion(run: StrategyRun, t: CriteriaThresholds): CriterionResult {
  const { below, maxRun, games } = t.essential;
  const ok = run.index.filter((ix) => longestRunBelow(ix, below) <= maxRun).length;
  const value = ok / (run.index.length || 1);
  return {
    status: value >= games ? 'pass' : 'fail',
    value,
    distance: Math.max(0, games - value),
    target: `≥ ${pct(games)} des parties sans plus de ${maxRun} niveaux de suite sous ${below}`,
    n: run.index.length,
  };
}

/** Criterion 2: median share of the levels after the first pick with an index under `below`. */
export function usefulCriterion(
  run: StrategyRun,
  card: string,
  t: CriteriaThresholds,
): CriterionResult {
  const { below, levels } = t.useful;
  const shares: number[] = [];
  run.games.forEach((g, i) => {
    const first = g.picks.find((p) => p.card === card)?.level;
    const ix = run.index[i];
    if (first === undefined || !ix) return;
    // The card picked at a palier of level p already plays in the rest of level p.
    const after = ix.slice(first - 1);
    if (after.length === 0) return;
    shares.push(after.filter((x) => x < below - INDEX_EPSILON).length / after.length);
  });
  const target = `médiane ≥ ${pct(levels)} des niveaux après la 1re prise sous ${below}`;
  if (shares.length === 0)
    return { status: 'fail', value: 0, distance: levels, target, n: 0, note: 'jamais pris' };
  const value = median(shares);
  return {
    status: value >= levels ? 'pass' : 'fail',
    value,
    distance: Math.max(0, levels - value),
    target,
    n: shares.length,
  };
}

/** Criterion 3: share of games offering the card at a level before its benchmark. */
export function visibleCriterion(
  run: StrategyRun,
  card: string,
  benchmark: number,
  t: CriteriaThresholds,
): CriterionResult {
  const { min, max } = t.visible;
  const target =
    max >= 1
      ? `≥ ${pct(min)} des parties, offert avant le niveau ${benchmark}`
      : `${pct(min)} à ${pct(max)} des parties, offert avant le niveau ${benchmark}`;
  if (benchmark <= firstPalierLevel())
    return {
      status: 'n/a',
      value: 0,
      distance: 0,
      target,
      n: run.games.length,
      note: 'aucune offre avant le niveau repère',
    };
  const seen = run.games.filter((g) => (g.firstOffered[card] ?? Infinity) < benchmark).length;
  const value = seen / (run.games.length || 1);
  return {
    status: value >= min && value <= max ? 'pass' : 'fail',
    value,
    distance: Math.max(0, min - value, value - max),
    target,
    n: run.games.length,
  };
}

/**
 * Criterion 4: median over the games of the share of the offers showing the card among those
 * drawn while it was available. Games where it never was available do not count. It does not
 * apply to a card with `maxPicks` (taken the first time it shows, it cannot come back).
 */
export function invasiveCriterion(
  run: StrategyRun,
  card: string,
  t: CriteriaThresholds,
): CriterionResult {
  const { max } = t.invasive;
  const target = `offert dans ≤ ${pct(max)} des offres où il est disponible (médiane)`;
  const def = CARDS.find((c) => c.id === card);
  if (def?.maxPicks !== undefined)
    return { status: 'n/a', value: 0, distance: 0, target, n: 0, note: 'nombre de prises limité' };
  const shares = run.games.flatMap((g) => {
    const available = g.available[card] ?? 0;
    return available > 0 ? [(g.offered[card] ?? 0) / available] : [];
  });
  if (shares.length === 0)
    return { status: 'n/a', value: 0, distance: 0, target, n: 0, note: 'jamais disponible' };
  const value = median(shares);
  return {
    status: value <= max ? 'pass' : 'fail',
    value,
    distance: Math.max(0, value - max),
    target,
    n: shares.length,
  };
}

/**
 * The criteria and the exposure of `card` in `result`: criteria 1, 3 and 4 on its
 * `object:<id>` run, criterion 2 on its `once:<id>` run (the `object:<id>` one if absent, or
 * for a consumable, `USEFUL_ON_OBJECT_RUN`).
 * Null for a socle card (not judged) or without an `object:<id>` run.
 */
export function evaluateObject(result: RunResult, card: CardDef): ObjectEvaluation | null {
  const run = result.runs.get(`object:${card.id}`);
  if (!run || isSocle(card.id)) return null;
  const once = USEFUL_ON_OBJECT_RUN.has(card.id)
    ? run
    : (result.runs.get(`once:${card.id}`) ?? run);
  const t = thresholdsOf(card.id);
  const benchmark = benchmarkOf(card.id);
  const unmodeled = unmodeledReason(card.id);
  const exposure: Record<string, Exposure> = {};
  for (const [name, r] of result.runs) exposure[name] = exposureOf(r, card.id);
  const useful = usefulCriterion(once, card.id, t);
  const criteria: Record<CriterionId, CriterionResult> = {
    essential: essentialCriterion(run, t),
    useful: unmodeled
      ? { ...useful, status: 'n/a', distance: 0, note: `non modélisé : ${unmodeled}` }
      : useful,
    visible: visibleCriterion(run, card.id, benchmark, t),
    invasive: invasiveCriterion(run, card.id, t),
  };
  const applicable = CRITERION_IDS.map((k) => criteria[k]).filter((c) => c.status !== 'n/a');
  return {
    card: card.id,
    role: card.placeholder === true ? 'factice' : 'objet',
    placeholder: card.placeholder === true,
    unmodeled,
    benchmark,
    exposure,
    criteria,
    pass: applicable.every((c) => c.status === 'pass'),
    distance: applicable.reduce((s, c) => s + c.distance, 0),
  };
}

/** Evaluation of every judged object with an `object:<id>` run, in catalogue order. */
export function evaluateCatalogue(
  result: RunResult,
  cards: readonly CardDef[] = CARDS,
): ObjectEvaluation[] {
  return cards.flatMap((c) => {
    const e = evaluateObject(result, c);
    return e ? [e] : [];
  });
}
