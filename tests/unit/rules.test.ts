import { afterEach, describe, expect, it } from 'vitest';
import { PLACEABLE_TYPES, TRACKS } from '../../src/config/balance';
import { firstDistance, isSearchable } from '../../src/config/magnifier';
import {
  gameText,
  minedValue,
  NO_RULES,
  normalValue,
  parseGame,
  parseRules,
  RULE_BUILDINGS,
  RulesError,
  rulesText,
} from '../../src/config/rules';
import { type Family, isMember, nextMember, parseFamily } from '../../src/core/families';
import { mulberry32 } from '../../src/core/rng';
import { choiceOf, gameInfo, gameKey, hasGame, listGames, writeGame } from '../../src/save/library';
import { decodeSave, encodeSaveSync } from '../../src/save/persist';
import { deserialize, serialize } from '../../src/save/serialize';
import { demandedNumbers, drawFuel } from '../../src/sim/beacon';
import { ensureLevels } from '../../src/sim/levels';
import { drawOffer, isAvailable } from '../../src/sim/offers';
import { completeLevel, deliver, setLevel } from '../../src/sim/progression';
import { cardDef, offerContext } from '../../src/sim/rewards';
import { createInitialState, type GameState } from '../../src/sim/state';
import { ensureSequence, isTrackUnlocked } from '../../src/sim/upgrades';
import { goalOf, veinCandidates } from '../../src/sim/vein';
import { World } from '../../src/sim/world';
import { DepositMap } from '../../src/world/chunks';

const CAM = { x: 0, y: 0, zoom: 1 };
const FAMILIES: Family[] = ['all', 'even', 'odd', 'prime', 'palindrome', 'x7', 'x10'];
const game = (rules: string, seed = 42): GameState =>
  createInitialState(seed, undefined, parseRules(rules));

function problem(text: string): string {
  try {
    parseRules(text);
  } catch (e) {
    if (e instanceof RulesError) return `${e.problem} ${e.text}`;
  }
  return 'accepted';
}

describe('families of numbers', () => {
  it('nextMember gives the first member from a number on', () => {
    const naive: Record<string, (n: number) => boolean> = {
      all: () => true,
      even: (n) => n % 2 === 0,
      odd: (n) => n % 2 === 1,
      prime: (n) =>
        n > 1 && !Array.from({ length: n - 2 }, (_, i) => i + 2).some((d) => n % d === 0),
      palindrome: (n) => String(n) === [...String(n)].reverse().join(''),
      x7: (n) => n % 7 === 0,
      x10: (n) => n % 10 === 0,
    };
    for (const f of FAMILIES) {
      for (let n = 1; n <= 1200; n++) {
        let v = n;
        while (!naive[f]?.(v)) v++;
        if (nextMember(f, n) !== v) expect([f, n, nextMember(f, n)]).toEqual([f, n, v]);
      }
    }
  });

  it('stays exact and fast up to the largest targets', () => {
    expect(nextMember('palindrome', 1_999_999_992)).toBe(2_000_000_002);
    expect(nextMember('palindrome', 99_999)).toBe(99_999);
    expect(nextMember('palindrome', 100_000)).toBe(100_001);
    expect(isMember('prime', nextMember('prime', 2_000_000_000))).toBe(true);
  });

  it('has one spelling per family', () => {
    expect(parseFamily('x2')).toBe('even');
    for (const bad of ['', 'x1', 'x0', 'x07', 'x101', 'x', 'pair', 'x-3', 'x3.5'])
      expect(parseFamily(bad)).toBeNull();
  });
});

describe('text of the rules', () => {
  it('equal rules have the same text, whatever the order, the case and the spaces', () => {
    const text = 'mine=even,goal=odd,start=add+div,ban=mul,end=10';
    expect(rulesText(parseRules(text))).toBe(text);
    // In a link, a "+" is read as a space.
    expect(rulesText(parseRules(' END=10, ban = mul,start=div add+div,goal=odd,mine=x2'))).toBe(
      text,
    );
    expect(rulesText(parseRules('mine=all'))).toBe('');
    expect(parseRules('  ')).toEqual(NO_RULES);
  });

  it('refuses anything it does not understand', () => {
    expect(problem('mine')).toBe('unknown mine');
    expect(problem('speed=3')).toBe('unknown speed=3');
    expect(problem('mine=even,')).toBe('unknown ');
    expect(problem('mine=pairs')).toBe('value mine=pairs');
    expect(problem('start=')).toBe('value start=');
    expect(problem('start=add+extractor')).toBe('value start=add+extractor');
    expect(problem('ban=adder')).toBe('value ban=adder');
    for (const end of ['0', '-1', '1.5', '1000', 'x'])
      expect(problem(`end=${end}`)).toBe(`value end=${end}`);
    expect(problem('mine=even,mine=odd')).toBe('twice mine');
    expect(problem('start=add+div,ban=div')).toBe('conflict div');
  });

  it('follows the seed', () => {
    const g = parseGame('chalkflow::goal=odd,mine=even', () => 1);
    expect(g.name).toBe('chalkflow');
    expect(gameText(g)).toBe('chalkflow::mine=even,goal=odd');
    expect(parseGame(gameText(g), () => 1)).toEqual(g);
    expect(parseGame('42::', () => 1)).toEqual({ seed: 42, rules: NO_RULES });
    expect(gameText(parseGame('::end=5', () => 7))).toBe('7::end=5');
    expect(() => parseGame('42::a::b', () => 1)).toThrow(RulesError);
  });
});

describe('mine: numbers of the deposits', () => {
  it('the k-th number of the family stands for the k-th normal one, never 10', () => {
    const first = (f: Family): number[] =>
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 11].map((v) => minedValue(f, v));
    expect(first('all')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 11]);
    expect(first('even')).toEqual([2, 4, 6, 8, 12, 14, 16, 18, 20, 22]);
    expect(first('x10').slice(0, 3)).toEqual([20, 30, 40]);
    for (const f of FAMILIES)
      for (let v = 1; v <= 200; v++) if (v !== 10) expect(normalValue(f, minedValue(f, v))).toBe(v);
    expect(normalValue('even', 3)).toBeNull();
    expect(normalValue('even', 10)).toBeNull();
  });

  it('changes the numbers of the map, not the places nor the objects', () => {
    const normal = new DepositMap(42);
    const themed = new DepositMap(42, 'prime');
    for (let cy = -4; cy <= 4; cy++) {
      for (let cx = -4; cx <= 4; cx++) {
        expect(themed.getChunk(cx, cy)).toEqual(
          normal.getChunk(cx, cy).map((d) => ({ ...d, value: minedValue('prime', d.value) })),
        );
      }
    }
    expect(themed.obstacles.at(30, 30)).toEqual(normal.obstacles.at(30, 30));
  });

  it('extraction goes on in the family, at the same levels', () => {
    const plain = game('');
    const even = game('mine=even');
    expect(even.maxExtraction).toBe(2);
    for (let i = 0; i < 40; i++) {
      completeLevel(plain);
      completeLevel(even);
      expect(even.maxExtraction).toBe(minedValue('even', plain.maxExtraction));
      expect(even.picks.map((p) => p.card)).toEqual(plain.picks.map((p) => p.card));
    }
    const jump = game('mine=even');
    setLevel(jump, 21);
    const same = game('');
    setLevel(same, 21);
    expect(jump.maxExtraction).toBe(minedValue('even', same.maxExtraction));
  });

  it('the Loupe looks for the numbers of the map only, from where they appear', () => {
    expect(isSearchable(10)).toBe(false);
    expect(isSearchable(7, 'even')).toBe(false);
    expect(isSearchable(8, 'even')).toBe(true);
    expect(firstDistance(minedValue('prime', 30), 'prime')).toBe(firstDistance(30));
    const value = minedValue('prime', 30);
    const from = firstDistance(value, 'prime');
    expect(new DepositMap(42, 'prime').findAll(value, from, from + 400)).toHaveLength(
      new DepositMap(42).findAll(30, from, from + 400).length,
    );
  });
});

describe('goal: numbers asked for', () => {
  it('targets and upgrade terms are of the family, increasing', () => {
    for (const f of FAMILIES) {
      const rules = parseRules(`goal=${f}`);
      for (const seed of [1, 42]) {
        const targets = ensureLevels(seed, [], 60, rules).map((l) => l.target);
        const series = [targets, ...TRACKS.map((tr) => ensureSequence(seed, tr, [], 14, rules))];
        for (const s of series) {
          expect(s.every((v) => isMember(f, v))).toBe(true);
          expect(s.every((v, i) => i === 0 || v > (s[i - 1] ?? 0))).toBe(true);
        }
        for (const s of series.slice(1)) expect(s).not.toContain(10);
      }
    }
    expect(
      game('goal=odd')
        .levels.slice(0, 5)
        .map((l) => l.target),
    ).toEqual([1, 3, 5, 7, 11]);
  });

  it('the game still ends, on numbers a save accepts', () => {
    for (const f of FAMILIES) {
      const levels = ensureLevels(3, [], 5000, parseRules(`goal=${f}`));
      expect(levels.at(-1)?.final).toBe(true);
      expect(levels.at(-1)?.target).toBeLessThan(2 ** 31);
    }
  });

  it('balises and filons read the same numbers as the game', () => {
    const s = game('mine=even,goal=prime');
    setLevel(s, 18);
    const target = s.levelRequirement?.value ?? 0;
    expect(goalOf(s.seed, target, 18, s.rules)).toEqual({ kind: 'level', level: 18 });
    expect(veinCandidates(s).map((c) => c.value)).toContain(target);
    for (const c of veinCandidates(s)) expect(isMember('prime', c.value)).toBe(true);
    const demanded = demandedNumbers(s.seed, 18, 5000, s.rules);
    expect(demanded.has(target)).toBe(true);
    for (let i = 0; i < 50; i++)
      expect(demanded.has(drawFuel(s.seed, 18, [], mulberry32(i), s.rules))).toBe(false);
  });

  it('a filon may give a number below the highest extracted when no deposit has it', () => {
    const s = game('mine=even,goal=odd');
    s.maxExtraction = 1000;
    expect(veinCandidates(s).map((c) => c.value)).toContain(1);
  });
});

describe('start, ban and end', () => {
  it('a building given at the start is not given again: the next reward comes earlier', () => {
    const s = game('start=add+div');
    expect(s.unlockedBuildings).toEqual(['extractor', 'adder', 'divider']);
    completeLevel(s);
    expect(s.picks.map((p) => p.card)).toEqual(['upgrades']);
    expect(isTrackUnlocked(s, 'subdiv')).toBe(true);
  });

  it('a banned building is never given nor offered, whatever is played', () => {
    for (const ban of ['add', 'mul', 'storage+sorter+satellite+bridge']) {
      const s = game(`ban=${ban}`);
      for (let i = 0; i < 60; i++) {
        completeLevel(s);
        for (const palier of [1, 2, 3])
          for (const c of drawOffer(offerContext(s, s.level, palier)).cards) {
            const e = cardDef(c.card)?.effect;
            if (e?.kind === 'unlock') expect(s.rules.ban).not.toContain(e.building);
          }
      }
      for (const b of s.rules.ban) expect(s.unlockedBuildings).not.toContain(b);
    }
    const all = game(`ban=${rulesText(parseRules(`ban=add`)).slice(4)}`);
    completeLevel(all);
    completeLevel(all);
    expect(isTrackUnlocked(all, 'adder')).toBe(false);
    expect(isTrackUnlocked(all, 'belt')).toBe(true);
    const sorter = cardDef('sorter');
    const ctx = offerContext(game('ban=sorter'), 30, 1);
    expect(sorter && isAvailable(sorter, ctx)).toBe(false);
  });

  it('end is the last level', () => {
    const s = game('end=3');
    expect(s.levels).toHaveLength(3);
    for (let level = 1; level <= 3; level++) {
      const { value, required } = s.levelRequirement ?? { value: 0, required: 0 };
      for (let i = 0; i < required; i++) deliver(s, value);
    }
    expect(s.level).toBe(3);
    expect(s.levelRequirement).toBeNull();
    expect(s.finishedAtTick).not.toBeNull();
    const jump = game('end=3');
    setLevel(jump, 50);
    expect(jump.level).toBe(3);
  });

  it('every building but the extractor can be given or banned', () => {
    expect(RULE_BUILDINGS).toHaveLength(PLACEABLE_TYPES.length - 1);
  });
});

describe('saves of themed games', () => {
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('keep the rules; a normal game has none written', async () => {
    const state = game('mine=even,goal=odd,start=add+div,end=12');
    setLevel(state, 7);
    const data = serialize(new World(state, new DepositMap(42, 'even')), CAM);
    expect(data.rules).toBe('mine=even,goal=odd,start=add+div,end=12');
    const back = deserialize(await decodeSave(encodeSaveSync(data))).state;
    expect(back.rules).toEqual(state.rules);
    expect(serialize(new World(back, new DepositMap(42, 'even')), CAM)).toEqual(data);
    expect('rules' in serialize(new World(game(''), new DepositMap(42)), CAM)).toBe(false);
  });

  it('are refused when their rules cannot be read', async () => {
    const data = serialize(new World(game(''), new DepositMap(42)), CAM);
    for (const rules of ['speed=3', 7, null])
      await expect(decodeSave(JSON.stringify({ ...data, rules }))).rejects.toMatchObject({
        path: '$.rules',
      });
  });

  it('one save per seed and rules', () => {
    const map = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    for (const [i, text] of ['Chalkflow', 'chalkflow::mine=even', '5::end=3'].entries()) {
      const g = parseGame(text, () => 0);
      const w = new World(createInitialState(g.seed, g.name, g.rules), new DepositMap(0));
      const data = serialize(w, CAM, `2026-01-0${i + 1}T00:00:00.000Z`);
      writeGame(data, encodeSaveSync(data));
    }
    expect(listGames().map((g) => gameText(choiceOf(g)))).toEqual([
      '5::end=3',
      'chalkflow::mine=even',
      'Chalkflow',
    ]);
    expect(gameInfo('5::end=3')).toMatchObject({ name: '5', rules: { end: 3 } });
    // Rules of a later version: kept, but not listed nor opened.
    map.set(gameKey('5::speed=3'), 'x');
    expect(listGames()).toHaveLength(3);
    expect(hasGame('5::speed=3')).toBe(false);
  });
});
