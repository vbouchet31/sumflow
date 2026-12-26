import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NO_RULES } from '../../src/config/rules';
import { parseSeed, parseSeedChoice } from '../../src/core/seed';
import {
  adoptSingleSave,
  choiceOf,
  compactGames,
  CURRENT_KEY,
  currentGame,
  deleteGame,
  gameInfo,
  gameKey,
  hasGame,
  keepOldCopy,
  listGames,
  mergeShared,
  readShared,
  setCurrentGame,
  SHARED_KEY,
  withoutShared,
  writeGame,
} from '../../src/save/library';
import { SaveManager } from '../../src/save/manager';
import {
  CORRUPT_KEY,
  decodeSave,
  encodeSave,
  encodeSaveSync,
  isCompressed,
  SAVE_KEY,
} from '../../src/save/persist';
import type { SaveData } from '../../src/save/schema';
import { deserialize, serialize } from '../../src/save/serialize';
import type { Clip } from '../../src/sim/clip';
import { createInitialState } from '../../src/sim/state';
import { World } from '../../src/sim/world';
import { DepositMap } from '../../src/world/chunks';

const CAM = { x: 0, y: 0, zoom: 1 };

/** A Storage in memory that refuses to hold more than `limit` characters. */
class FakeStorage {
  readonly map = new Map<string, string>();
  limit = Infinity;
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    let total = v.length;
    for (const [other, text] of this.map) if (other !== k) total += text.length;
    if (total > this.limit) throw new DOMException('full', 'QuotaExceededError');
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const clip = (name: string): Clip => ({
  name,
  w: 1,
  h: 1,
  belts: [{ x: 0, y: 0, outputs: 1, priority: null }],
  bridges: [],
  buildings: [],
});

function world(seed: number, name?: string): World {
  return new World(createInitialState(seed, name), new DepositMap(seed));
}

function saved(seed: number, savedAt: string, name?: string): SaveData {
  return serialize(world(seed, name), CAM, savedAt);
}

let store: FakeStorage;
let session: FakeStorage;
const g = globalThis as { localStorage?: unknown; sessionStorage?: unknown };
beforeEach(() => {
  g.localStorage = store = new FakeStorage();
  g.sessionStorage = session = new FakeStorage();
});
afterEach(() => {
  delete g.localStorage;
  delete g.sessionStorage;
});

describe('seed and name of a game', () => {
  it('keeps the text typed, not for a number', () => {
    expect(parseSeedChoice('  Chalkflow   B ')).toEqual({
      seed: parseSeed('chalkflow b'),
      name: 'Chalkflow B',
    });
    expect(parseSeedChoice(' 42 ')).toEqual({ seed: 42 });
    expect(parseSeedChoice('  ')).toBeNull();
  });

  it('the name goes through a save; one that does not match the seed is dropped', async () => {
    const { seed } = parseSeedChoice('Chalkflow') ?? { seed: 0 };
    const data = saved(seed, '', 'Chalkflow');
    expect(deserialize(await decodeSave(encodeSaveSync(data))).state.seedName).toBe('Chalkflow');
    const wrong = await decodeSave(encodeSaveSync({ ...data, seedName: 'Alice' }));
    expect(wrong.seedName).toBeUndefined();
    expect('seedName' in saved(42, '')).toBe(false);
  });
});

describe('one save per seed', () => {
  it('lists the games, last played first, and deletes one without touching the others', () => {
    const chalkflow = parseSeedChoice('Chalkflow') ?? { seed: 0 };
    for (const d of [
      saved(1, '2026-01-01T00:00:00.000Z'),
      saved(chalkflow.seed, '2026-03-01T00:00:00.000Z', 'Chalkflow'),
      saved(3, '2026-02-01T00:00:00.000Z'),
    ])
      expect(writeGame(d, encodeSaveSync(d))).toBe('ok');
    expect(listGames().map((x) => x.name)).toEqual(['Chalkflow', '3', '1']);
    expect(gameInfo('1')).toMatchObject({ level: 1, playTimeMs: 0 });
    expect(choiceOf(gameInfo(String(chalkflow.seed)))).toEqual({
      ...chalkflow,
      rules: NO_RULES,
    });
    expect(choiceOf(gameInfo('3'))).toEqual({ seed: 3, rules: NO_RULES });
    deleteGame('3');
    expect(listGames().map((x) => x.name)).toEqual(['Chalkflow', '1']);
    expect([...store.map.keys()].some((k) => k.endsWith('.3'))).toBe(false);
  });

  it('a game whose details are lost is still listed', () => {
    store.setItem(gameKey('7'), 'x');
    store.setItem('chalkflow.meta.7', '{broken');
    expect(listGames()).toEqual([
      { id: '7', name: '7', rules: NO_RULES, level: null, playTimeMs: null, savedAt: null },
    ]);
  });

  it('opens the game of this tab, else the last one, else the most recent, never a deleted one', () => {
    expect(currentGame()).toBeNull();
    for (const [seed, at] of [
      [1, '2026-01-01T00:00:00.000Z'],
      [2, '2026-02-01T00:00:00.000Z'],
      [3, '2026-03-01T00:00:00.000Z'],
    ] as const) {
      const d = saved(seed, at);
      writeGame(d, encodeSaveSync(d));
    }
    expect(currentGame()).toBe('3');
    setCurrentGame('1');
    store.setItem(CURRENT_KEY, '2'); // another tab opened game 2
    expect(currentGame()).toBe('1');
    session.map.clear(); // a new visit
    expect(currentGame()).toBe('2');
    deleteGame('2');
    expect(currentGame()).toBe('3');
  });
});

describe('plans and cards seen, shared by every game', () => {
  it('the manager writes them apart, and only when this tab changed them', async () => {
    const a = world(1);
    const manager = new SaveManager(a, CAM);
    store.setItem(SHARED_KEY, JSON.stringify({ clipboard: [clip('autre')], helpSeen: ['x'] }));
    await manager.save();
    expect(readShared().clipboard.map((c) => c.name)).toEqual(['autre']);
    a.state.clipboard.push(clip('mien'));
    a.state.helpSeen.push('start');
    manager.saveSync();
    expect(readShared()).toEqual({ clipboard: [clip('mien')], helpSeen: ['start'] });
    const inSlot = await decodeSave(store.getItem(gameKey('1')) ?? '');
    expect(inSlot).toMatchObject({ clipboard: [], helpSeen: [] });
  });

  it('merging adds what is missing, once; an unreadable plan does not lose the others', () => {
    mergeShared({ clipboard: [clip('a'), clip('b')], helpSeen: ['start'] });
    mergeShared({ clipboard: [clip('b'), clip('c')], helpSeen: ['start', 'adder'] });
    expect(readShared().clipboard.map((c) => c.name)).toEqual(['c', 'a', 'b']);
    expect(readShared().helpSeen).toEqual(['start', 'adder']);
    store.setItem(SHARED_KEY, JSON.stringify({ clipboard: [{ w: 'no' }, clip('a')] }));
    expect(readShared()).toEqual({ clipboard: [clip('a')], helpSeen: [] });
    store.setItem(SHARED_KEY, '{broken');
    expect(readShared()).toEqual({ clipboard: [], helpSeen: [] });
  });
});

describe('a game saved before copy and paste came with a card', () => {
  /** What the game unlocks once loaded, with `plans` in the clipboard shared by the games. */
  const loaded = async (old: boolean, plans: Clip[]): Promise<string[]> => {
    const { copyCard, ...before } = serialize(world(42), CAM, '2026-01-01T00:00:00.000Z');
    expect(copyCard).toBe(true);
    const text = encodeSaveSync((old ? before : { ...before, copyCard }) as SaveData);
    const data = await decodeSave(text);
    const { state } = deserialize(data);
    state.clipboard = plans;
    keepOldCopy(state, data);
    return state.unlockedFeatures;
  };

  it('keeps them if the player already copied something', async () => {
    expect(await loaded(true, [clip('plan')])).toContain('clipboard');
    expect(await loaded(true, [])).not.toContain('clipboard');
  });

  it('a newer game waits for the card, whatever the plans of the other games', async () => {
    expect(await loaded(false, [clip('plan')])).not.toContain('clipboard');
  });
});

describe('SaveManager', () => {
  it('flush saves the latest state even while a save is being written', async () => {
    const w = world(5);
    const manager = new SaveManager(w, CAM);
    const first = manager.save();
    w.state.tick = 99;
    await manager.flush();
    await first;
    expect((await decodeSave(store.getItem(gameKey('5')) ?? '')).tick).toBe(99);
  });

  it('a save being written when the game is left never reaches the slot', async () => {
    const manager = new SaveManager(world(5), CAM);
    const pending = manager.save();
    manager.suspend();
    await pending;
    expect(hasGame('5')).toBe(false);
  });
});

describe('the single save of earlier versions', () => {
  const old = (): SaveData => {
    const w = world(42);
    w.state.level = 1;
    w.state.tick = 1234;
    w.state.helpSeen.push('start');
    w.state.clipboard.push(clip('plan'));
    return serialize(w, CAM, '2026-01-01T00:00:00.000Z');
  };

  it('becomes the first game of the list, its plans and cards seen shared', async () => {
    store.setItem(SAVE_KEY, encodeSaveSync(old()));
    expect(await adoptSingleSave()).toBeNull();
    expect(store.getItem(SAVE_KEY)).toBeNull();
    expect(currentGame()).toBe('42');
    expect((await decodeSave(store.getItem(gameKey('42')) ?? '')).tick).toBe(1234);
    expect(readShared()).toEqual({ clipboard: [clip('plan')], helpSeen: ['start'] });
  });

  it('is put back when its copy cannot be written', async () => {
    const text = encodeSaveSync(old());
    store.setItem(SAVE_KEY, text);
    const setItem = store.setItem.bind(store);
    store.setItem = (k, v) => {
      if (k !== SAVE_KEY) throw new DOMException('full', 'QuotaExceededError');
      setItem(k, v);
    };
    await adoptSingleSave();
    expect(store.getItem(SAVE_KEY)).toBe(text);
  });

  it('fits even when the storage is nearly full', async () => {
    const text = encodeSaveSync(old());
    store.setItem(SAVE_KEY, text);
    store.limit = text.length + 50;
    await adoptSingleSave();
    expect(hasGame('42')).toBe(true);
  });

  it('is kept aside when unreadable, and never replaces a more recent game', async () => {
    store.setItem(SAVE_KEY, 'broken');
    expect(await adoptSingleSave()).not.toBeNull();
    expect(store.getItem(CORRUPT_KEY)).toBe('broken');
    expect(store.getItem(SAVE_KEY)).toBeNull();
    const recent = { ...old(), tick: 9999, savedAt: '2026-06-01T00:00:00.000Z' };
    writeGame(recent, encodeSaveSync(recent));
    store.setItem(SAVE_KEY, encodeSaveSync(old()));
    await adoptSingleSave();
    expect((await decodeSave(store.getItem(gameKey('42')) ?? '')).tick).toBe(9999);
  });
});

describe('compactGames', () => {
  it('compresses the saves left as plain text, but the game being played', async () => {
    for (const seed of [1, 2, 3]) {
      const d = withoutShared(saved(seed, ''));
      writeGame(d, seed === 3 ? await encodeSave(d) : encodeSaveSync(d));
    }
    const third = store.getItem(gameKey('3'));
    await compactGames('1');
    expect(isCompressed(store.getItem(gameKey('1')) ?? '')).toBe(false);
    expect(isCompressed(store.getItem(gameKey('2')) ?? '')).toBe(true);
    expect((await decodeSave(store.getItem(gameKey('2')) ?? '')).seed).toBe(2);
    expect(store.getItem(gameKey('3'))).toBe(third);
  });
});
