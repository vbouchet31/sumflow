/**
 * Rules of a themed game (docs/themes.md, issue 157): a few settings written after the seed,
 * `chalkflow::mine=even,goal=odd,start=add+div`. Data only, never code. Without rules a seed
 * gives the normal game. Rules are part of the game's identity: they never change once it is
 * started, and equal rules always have the same text (`rulesText`).
 */
import { type Family, isMember, nextMember, parseFamily } from '../core/families';
import { parseSeedChoice, type SeedChoice } from '../core/seed';
import { MAPGEN, PLACEABLE_TYPES, type PlaceableType } from './balance';

export interface Rules {
  /** Family of the deposits. */
  readonly mine: Family;
  /** Family of the level targets and of the numbers the upgrades ask for. */
  readonly goal: Family;
  /** Buildings given at the start, in the order of `PLACEABLE_TYPES`. */
  readonly start: readonly PlaceableType[];
  /** Buildings never given. */
  readonly ban: readonly PlaceableType[];
  /** Last level, or null for the normal end. */
  readonly end: number | null;
}

export const NO_RULES: Rules = { mine: 'all', goal: 'all', start: [], ban: [], end: null };

/** The rules, in the order they are written. */
export const RULE_KEYS = ['mine', 'goal', 'start', 'ban', 'end'] as const;
export type RuleKey = (typeof RULE_KEYS)[number];

/** Highest level `end` accepts. */
export const MAX_END = 999;
/** Between the seed and the rules. */
export const RULES_SEPARATOR = '::';
/** Longest text the menu field accepts, seed and rules together. */
export const GAME_TEXT_MAX_LENGTH = 200;

/** Short names of the operators; the other buildings are written with their type. */
const SHORT: Partial<Record<PlaceableType, string>> = {
  adder: 'add',
  multiplier: 'mul',
  subtractor: 'sub',
  divider: 'div',
  exponent: 'exp',
};

/** Buildings `start` and `ban` accept: all but the extractor, needed by every game. */
export const RULE_BUILDINGS: readonly PlaceableType[] = PLACEABLE_TYPES.filter(
  (b) => b !== 'extractor',
);

export function buildingCode(b: PlaceableType): string {
  return SHORT[b] ?? b;
}

/** Why a text of rules is refused. `text` is the part at fault. */
export type RulesProblem = 'unknown' | 'value' | 'twice' | 'conflict';

export class RulesError extends Error {
  constructor(
    readonly problem: RulesProblem,
    readonly text: string,
  ) {
    super(`Bad rules (${problem}): ${text}`);
  }
}

/** Buildings of `add+div`. A space counts as a `+`: that is what a `+` becomes in a link. */
function parseBuildings(value: string, part: string): PlaceableType[] {
  const codes = value.split(/[\s+]+/);
  for (const c of codes)
    if (!RULE_BUILDINGS.some((b) => buildingCode(b) === c)) throw new RulesError('value', part);
  return RULE_BUILDINGS.filter((b) => codes.includes(buildingCode(b)));
}

/** Read the text of the rules (after `::`). Throws `RulesError`: nothing is ever ignored. */
export function parseRules(text: string): Rules {
  const rules: { -readonly [K in keyof Rules]: Rules[K] } = { ...NO_RULES };
  if (text.trim() === '') return rules;
  const seen = new Set<string>();
  for (const raw of text.toLowerCase().split(',')) {
    const part = raw.trim();
    const at = part.indexOf('=');
    const name = part.slice(0, Math.max(0, at)).trim();
    const value = part.slice(at + 1).trim();
    const key = RULE_KEYS.find((k) => k === name);
    if (!key) throw new RulesError('unknown', part);
    if (seen.has(key)) throw new RulesError('twice', key);
    seen.add(key);
    if (key === 'mine' || key === 'goal') {
      const family = parseFamily(value);
      if (!family) throw new RulesError('value', part);
      rules[key] = family;
    } else if (key === 'end') {
      if (!/^[1-9]\d{0,2}$/.test(value)) throw new RulesError('value', part);
      rules.end = Number(value);
    } else {
      rules[key] = parseBuildings(value, part);
    }
  }
  const both = rules.start.find((b) => rules.ban.includes(b));
  if (both) throw new RulesError('conflict', buildingCode(both));
  return rules;
}

/** The one text of `rules`: fixed order, nothing written for a rule left as normal. */
export function rulesText(rules: Rules): string {
  const parts: string[] = [];
  if (rules.mine !== 'all') parts.push(`mine=${rules.mine}`);
  if (rules.goal !== 'all') parts.push(`goal=${rules.goal}`);
  if (rules.start.length > 0) parts.push(`start=${rules.start.map(buildingCode).join('+')}`);
  if (rules.ban.length > 0) parts.push(`ban=${rules.ban.map(buildingCode).join('+')}`);
  if (rules.end !== null) parts.push(`end=${rules.end}`);
  return parts.join(',');
}

/** `rules` with `building` given at the start, banned, or neither (null). */
export function withBuilding(
  rules: Rules,
  building: PlaceableType,
  as: 'start' | 'ban' | null,
): Rules {
  const put = (list: readonly PlaceableType[], on: boolean): PlaceableType[] =>
    RULE_BUILDINGS.filter((b) => (b === building ? on : list.includes(b)));
  return { ...rules, start: put(rules.start, as === 'start'), ban: put(rules.ban, as === 'ban') };
}

/**
 * Themes offered in the menu (docs/themes.md), as texts of rules. Each one can be finished
 * whatever the seed (tested). The names are the `theme.*` messages.
 */
export const THEMES = {
  parity: 'mine=even,goal=odd,start=add+div',
  primes: 'goal=prime,start=add',
  mirror: 'goal=palindrome',
  seven: 'mine=x7,goal=x7',
  noMul: 'ban=mul',
  sprint: 'end=10',
} as const;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

// ---- a game: seed and rules --------------------------------------------------

/** A game chosen by the player: its seed, the text typed for it, and its rules. */
export interface GameChoice extends SeedChoice {
  rules: Rules;
}

/** `seed` alone, or `seed::rules`. */
export function withRules(seed: string, rules: Rules): string {
  const text = rulesText(rules);
  return text === '' ? seed : seed + RULES_SEPARATOR + text;
}

/** Text that gives this game again, in the menu or in a link. */
export function gameText(choice: GameChoice): string {
  return withRules(choice.name ?? String(choice.seed), choice.rules);
}

/**
 * Link that opens this game from the address `page` (without its query). Written by hand to
 * stay readable: only the seed needs escaping, the rules are made of plain characters.
 */
export function gameLink(page: string, choice: GameChoice): string {
  const seed = encodeURIComponent(choice.name ?? String(choice.seed));
  return `${page}?seed=${withRules(seed, choice.rules)}`;
}

/**
 * Read `seed` or `seed::rules`. Without a seed, `randomSeed` gives it. Throws `RulesError`
 * when the rules are not valid.
 */
export function parseGame(text: string, randomSeed: () => number): GameChoice {
  const at = text.indexOf(RULES_SEPARATOR);
  const rules = at < 0 ? NO_RULES : parseRules(text.slice(at + RULES_SEPARATOR.length));
  const seed = parseSeedChoice(at < 0 ? text : text.slice(0, at));
  return { ...(seed ?? { seed: randomSeed() }), rules };
}

// ---- numbers of a family -----------------------------------------------------

/** Next number of `f` that a deposit can have after `value`: never the forbidden 10. */
export function nextMined(f: Family, value: number): number {
  const v = nextMember(f, value + 1);
  return v === MAPGEN.forbiddenValue ? nextMember(f, v + 1) : v;
}

/** Numbers of each family in order, as far as asked so far (pure, so shared). */
const mined = new Map<Family, number[]>();

function minedList(f: Family): number[] {
  let list = mined.get(f);
  if (!list) mined.set(f, (list = []));
  return list;
}

/**
 * The number that takes the place of `value` in a game whose deposits are of family `f`: the
 * k-th number of the family for the k-th normal one (1, 2, … 9, 11, …).
 */
export function minedValue(f: Family, value: number): number {
  if (f === 'all') return value;
  const rank = value > MAPGEN.forbiddenValue ? value - 1 : value;
  const list = minedList(f);
  while (list.length < rank) list.push(nextMined(f, list[list.length - 1] ?? 0));
  return list[rank - 1] ?? value;
}

/** The normal number whose place `value` takes (inverse of `minedValue`); null if none. */
export function normalValue(f: Family, value: number): number | null {
  if (value === MAPGEN.forbiddenValue || !isMember(f, value)) return null;
  if (f === 'all') return value;
  const list = minedList(f);
  while ((list[list.length - 1] ?? 0) < value) list.push(nextMined(f, list[list.length - 1] ?? 0));
  const rank = list.indexOf(value) + 1;
  return rank >= MAPGEN.forbiddenValue ? rank + 1 : rank;
}
