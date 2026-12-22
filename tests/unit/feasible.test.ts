import { describe, expect, it } from 'vitest';
import {
  gameLink,
  NO_RULES,
  parseGame,
  parseRules,
  rulesText,
  THEME_IDS,
  THEMES,
  withBuilding,
} from '../../src/config/rules';
import { CHECKED_LEVELS, checkGame, repairRules } from '../../src/sim/feasible';

const check = (rules: string, seed = 42) => checkGame({ seed, rules: parseRules(rules) });
const SEEDS = Array.from({ length: 25 }, (_, i) => i * 99_991 + 1);

describe('checkGame', () => {
  it('the normal game and every theme of the menu can be finished, whatever the seed', () => {
    for (const rules of ['', ...Object.values(THEMES)])
      for (const seed of SEEDS)
        expect({ rules, seed, ...check(rules, seed) }).toMatchObject({
          blocked: null,
          upgrades: [],
        });
  });

  it('names the first level without a way', () => {
    expect(check('mine=even,goal=odd').blocked).toEqual({ level: 1, target: 1 });
    expect(check('mine=odd,goal=even').blocked).toEqual({ level: 1, target: 2 });
    // Without ÷, sums, differences and products of even numbers stay even.
    expect(check('mine=even,goal=even,ban=div').blocked).toBeNull();
    expect(check('mine=even,goal=odd,start=add+sub+mul,ban=div').blocked?.level).toBe(1);
  });

  it('counts on the buildings of the level, not on those that come later', () => {
    // 1 + 1 needs the adder, given by level 1.
    expect(check('ban=add').blocked).toEqual({ level: 2, target: 2 });
    expect(check('goal=prime').blocked).toEqual({ level: 1, target: 2 });
  });

  it('stops at the last level', () => {
    expect(check('end=1,ban=add')).toEqual({
      blocked: null,
      levels: 1,
      upgrades: ['belt', 'extractor'],
    });
    expect(check('end=500').levels).toBe(CHECKED_LEVELS);
  });

  it('the Opposé and the adder replace the subtractor', () => {
    // 3 and 5 make every number with a −; the ban leaves it to the Opposé.
    const rules = 'mine=odd,goal=x100,start=add+mul+negate,ban=sub';
    expect(check(rules).blocked).toBeNull();
  });
});

describe('repairRules', () => {
  it('gives what is missing at the start, and nothing banned', () => {
    const repaired = (rules: string): string | null => {
      const fixed = repairRules(42, parseRules(rules));
      if (fixed) expect(checkGame({ seed: 42, rules: fixed }).blocked).toBeNull();
      return fixed && rulesText(fixed);
    };
    expect(repaired('mine=odd,goal=even')).toBe('mine=odd,goal=even,start=add');
    expect(repaired('mine=even,goal=odd')).toBe('mine=even,goal=odd,start=div');
    expect(repaired('mine=even,goal=odd,ban=div')).toBeNull();
    expect(repaired('ban=add')).toBeNull();
  });
});

describe('themes and links', () => {
  it('themes are written in the one text of their rules', () => {
    for (const id of THEME_IDS) expect(rulesText(parseRules(THEMES[id]))).toBe(THEMES[id]);
  });

  it('a building is given, banned or neither, never both', () => {
    let rules = withBuilding(NO_RULES, 'divider', 'start');
    rules = withBuilding(rules, 'adder', 'start');
    expect(rulesText(rules)).toBe('start=add+div');
    rules = withBuilding(rules, 'divider', 'ban');
    expect(rulesText(rules)).toBe('start=add,ban=div');
    expect(rulesText(withBuilding(rules, 'divider', null))).toBe('start=add');
  });

  it('a link gives the same game back', () => {
    const texts = ['42::mine=even,start=add+div', 'chalkflow', 'a&b=c+d #é ?::end=5', '::goal=x7'];
    for (const text of texts) {
      const game = parseGame(text, () => 7);
      const link = gameLink('https://example.test/', game);
      const back = new URL(link).searchParams.get('seed') ?? '';
      expect(parseGame(back, () => 0)).toEqual(game);
    }
    expect(
      gameLink(
        '/',
        parseGame('chalkflow::start=add+div', () => 0),
      ),
    ).toBe('/?seed=chalkflow::start=add+div');
  });
});
