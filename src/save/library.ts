/**
 * "My games" (docs/parties.md): one save per seed and rules, in localStorage.
 *
 * - `chalkflow.game.<id>`: the save, without what every game shares;
 * - `chalkflow.meta.<id>`: what the list shows, so that it never has to unpack a save;
 * - `chalkflow.shared`: plans and tutorial cards already seen, common to every game;
 * - `chalkflow.current`: the game last played, also kept per tab (sessionStorage), so two tabs
 *   can each play their own game and reload it.
 *
 * The id is the 32-bit seed as text: "Chalkflow", "chalkflow" and the number they hash to are one
 * map, so one game. The text typed only names it. The rules of a themed game follow the seed
 * (docs/themes.md): `42::mine=even`.
 */
import { pushClip } from '../build/clipboard';
import {
  type GameChoice,
  NO_RULES,
  parseRules,
  type Rules,
  RULES_SEPARATOR,
  withRules,
} from '../config/rules';
import type { Clip } from '../sim/clip';
import type { GameState } from '../sim/state';
import {
  compressSave,
  CORRUPT_KEY,
  decodeSave,
  encodeSave,
  isCompressed,
  readStorage,
  removeStorage,
  SAVE_KEY,
  storageKeys,
  type WriteResult,
  writeStorage,
} from './persist';
import { type SaveData, validateClip } from './schema';

const GAME_PREFIX = 'chalkflow.game.';
const META_PREFIX = 'chalkflow.meta.';
export const CURRENT_KEY = 'chalkflow.current';
export const SHARED_KEY = 'chalkflow.shared';

/** A game of the list. Unknown details are null (its save is still there). */
export interface GameInfo {
  id: string;
  /** Text typed as seed, or the seed number. */
  name: string;
  rules: Rules;
  level: number | null;
  playTimeMs: number | null;
  /** ISO date of the last save, or null. */
  savedAt: string | null;
}

export function gameId(game: { seed: number; rules: Rules }): string {
  return withRules(String(game.seed), game.rules);
}

/** The game a save belongs to. */
export function idOfSave(data: Pick<SaveData, 'seed' | 'rules'>): string {
  return gameId({ seed: data.seed, rules: parseRules(data.rules ?? '') });
}

/** Seed and rules of an id, or null when this version cannot read its rules. */
function parseId(id: string): { seed: number; rules: Rules } | null {
  const [seed = '', ...rules] = id.split(RULES_SEPARATOR);
  try {
    return { seed: Number(seed), rules: parseRules(rules.join(RULES_SEPARATOR)) };
  } catch {
    return null;
  }
}

export function gameKey(id: string): string {
  return GAME_PREFIX + id;
}

/** The seed and rules of a game of the list, to start it again. */
export function choiceOf({ id, name, rules }: GameInfo): GameChoice {
  const seed = parseId(id)?.seed ?? 0;
  return name === String(seed) ? { seed, rules } : { seed, name, rules };
}

export function hasGame(id: string): boolean {
  return parseId(id) !== null && readStorage(gameKey(id)) !== null;
}

export function gameInfo(id: string): GameInfo {
  const { seed, rules } = parseId(id) ?? { seed: id, rules: NO_RULES };
  const info: GameInfo = {
    id,
    name: String(seed),
    rules,
    level: null,
    playTimeMs: null,
    savedAt: null,
  };
  try {
    const o = JSON.parse(readStorage(META_PREFIX + id) ?? '{}') as Record<string, unknown> | null;
    if (typeof o?.['name'] === 'string' && o['name'] !== '') info.name = o['name'];
    if (typeof o?.['level'] === 'number') info.level = o['level'];
    if (typeof o?.['playTimeMs'] === 'number') info.playTimeMs = o['playTimeMs'];
    if (typeof o?.['savedAt'] === 'string' && !Number.isNaN(Date.parse(o['savedAt'])))
      info.savedAt = o['savedAt'];
  } catch {
    // Unreadable details: the game is still listed by its seed.
  }
  return info;
}

/** Every saved game this version can read, the last played first. */
export function listGames(): GameInfo[] {
  return storageKeys()
    .filter((k) => k.startsWith(GAME_PREFIX))
    .map((k) => k.slice(GAME_PREFIX.length))
    .filter((id) => parseId(id) !== null)
    .map(gameInfo)
    .sort((a, b) => ((a.savedAt ?? '') < (b.savedAt ?? '') ? 1 : -1)); // ISO dates
}

/** A save as stored in its slot: without the plans and cards seen, kept in `SHARED_KEY`. */
export function withoutShared(data: SaveData): SaveData {
  return { ...data, clipboard: [], helpSeen: [] };
}

/** Write a game's save (already encoded), then its details for the list. */
export function writeGame(data: SaveData, text: string): WriteResult {
  const id = idOfSave(data);
  const result = writeStorage(gameKey(id), text);
  if (result !== 'ok') return result;
  const { seedName: name, level, playTimeMs, savedAt } = data;
  writeStorage(META_PREFIX + id, JSON.stringify({ name, level, playTimeMs, savedAt }));
  return 'ok';
}

export function deleteGame(id: string): void {
  removeStorage(gameKey(id));
  removeStorage(META_PREFIX + id);
}

// ---- game last played ------------------------------------------------------

/** Remember the game being played, in this tab and for the next visit. */
export function setCurrentGame(id: string): WriteResult {
  try {
    sessionStorage.setItem(CURRENT_KEY, id);
  } catch {
    // Storage unavailable: the result below says so.
  }
  return writeStorage(CURRENT_KEY, id);
}

/** The game to open without `?seed=`: this tab's, else the last one, else the most recent. */
export function currentGame(): string | null {
  let tab: string | null = null;
  try {
    tab = sessionStorage.getItem(CURRENT_KEY);
  } catch {
    // Storage unavailable.
  }
  for (const id of [tab, readStorage(CURRENT_KEY)]) if (id !== null && hasGame(id)) return id;
  return listGames()[0]?.id ?? null;
}

// ---- shared by every game --------------------------------------------------

export interface Shared {
  clipboard: Clip[];
  helpSeen: string[];
}

/** Plans and cards seen. Anything unreadable is dropped, never the rest. */
export function readShared(): Shared {
  const out: Shared = { clipboard: [], helpSeen: [] };
  try {
    const o = JSON.parse(readStorage(SHARED_KEY) ?? '{}') as Record<string, unknown> | null;
    if (Array.isArray(o?.['helpSeen']))
      out.helpSeen = o['helpSeen'].filter((x): x is string => typeof x === 'string');
    if (Array.isArray(o?.['clipboard'])) {
      for (const raw of o['clipboard'] as unknown[]) {
        try {
          out.clipboard.push(validateClip(raw, '$shared'));
        } catch {
          // A plan this build cannot read.
        }
      }
    }
  } catch {
    // Not JSON: nothing shared.
  }
  return out;
}

export function sharedText(state: Pick<GameState, 'clipboard' | 'helpSeen'>): string {
  return JSON.stringify({ clipboard: state.clipboard, helpSeen: state.helpSeen });
}

/** Add the plans and cards of a save (older format, or an imported file) to the shared ones. */
export function mergeShared(from: Shared): WriteResult {
  const shared = readShared();
  const known = new Set(shared.clipboard.map((c) => JSON.stringify(c)));
  for (const clip of [...from.clipboard].reverse())
    if (!known.has(JSON.stringify(clip))) pushClip(shared.clipboard, clip);
  shared.helpSeen = [...new Set([...shared.helpSeen, ...from.helpSeen])];
  return writeStorage(SHARED_KEY, sharedText(shared));
}

/**
 * A game saved before copy and paste came with a card (docs/objets/clipboard.md) keeps them if
 * the player ever copied something. `state` already holds the shared plans.
 */
export function keepOldCopy(state: GameState, data: SaveData): void {
  if (data.copyCard || state.clipboard.length === 0) return;
  if (!state.unlockedFeatures.includes('clipboard')) state.unlockedFeatures.push('clipboard');
}

// ---- migration and upkeep --------------------------------------------------

/**
 * Turn the single save of earlier versions into the first game of the list, once. It is only
 * removed when its copy is written; an unreadable one is kept aside (`CORRUPT_KEY`), as
 * before. Returns the error to report, or null.
 */
export async function adoptSingleSave(): Promise<unknown> {
  const text = readStorage(SAVE_KEY);
  if (text === null) return null;
  let data: SaveData;
  try {
    data = await decodeSave(text);
  } catch (e) {
    removeStorage(SAVE_KEY);
    if (writeStorage(CORRUPT_KEY, text) !== 'ok') writeStorage(SAVE_KEY, text);
    return e;
  }
  const id = idOfSave(data);
  // Written since by an older tab: the most recent of the two wins.
  if (hasGame(id) && (gameInfo(id).savedAt ?? '') >= data.savedAt) {
    removeStorage(SAVE_KEY);
    return null;
  }
  const packed = await encodeSave(withoutShared(data));
  // Freed first: a large save may leave no room for its copy.
  removeStorage(SAVE_KEY);
  if (writeGame(data, packed) !== 'ok') {
    writeStorage(SAVE_KEY, text);
    return null;
  }
  mergeShared(data);
  if (readStorage(CURRENT_KEY) === null) writeStorage(CURRENT_KEY, id);
  return null;
}

/**
 * Compress the saves written as plain text when their page closed (16 times larger, issue
 * 133), but the game being played: several large ones would fill the storage.
 */
export async function compactGames(except: string): Promise<void> {
  for (const k of storageKeys()) {
    if (!k.startsWith(GAME_PREFIX) || k === gameKey(except)) continue;
    const text = readStorage(k);
    if (text === null || isCompressed(text)) continue;
    const packed = await compressSave(text);
    // Not if another tab wrote or deleted it meanwhile.
    if (readStorage(k) === text) writeStorage(k, packed);
  }
}
