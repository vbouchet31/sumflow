import { describe, expect, it } from 'vitest';
import type { Track } from '../../src/config/balance';
import {
  type BaseOperatorType,
  BUILDINGS,
  OPERATOR_BUILDINGS,
  operationOf,
  SPECIAL_BUILDINGS,
  trackOf,
} from '../../src/config/buildings';
import {
  OPERATION_IDS,
  OPERATIONS,
  type OperationResult,
  isUnary,
  type OutputPort,
} from '../../src/config/operations';
import { add, divmod, INT_MAX, INT_MIN, mul, pow, sub } from '../../src/core/intmath';
import { compute, stepOperators } from '../../src/sim/operators';
import { OPERATOR_TYPES } from '../../src/sim/entities';
import { makeWorld } from './helpers/scenario';

/** Operands covering signs, zero, one, small values and the saturation edges. */
const SAMPLES = [INT_MIN, -100_000, -17, -5, -2, -1, 0, 1, 2, 3, 5, 7, 17, 31, 100_000, INT_MAX];

/** The ordinary operators as they were before the registry (phase 1): computation, symbol, track. */
const LEGACY: Record<
  Exclude<BaseOperatorType, 'reverse' | 'reducer' | 'square' | 'negate'>,
  { compute: (a: number, b: number) => OperationResult; symbol: string; track: Track }
> = {
  adder: { compute: (a, b) => ({ O: add(a, b) }), symbol: '+', track: 'adder' },
  multiplier: { compute: (a, b) => ({ O: mul(a, b) }), symbol: '×', track: 'multiplier' },
  subtractor: { compute: (a, b) => ({ O: sub(a, b) }), symbol: '−', track: 'subdiv' },
  divider: {
    compute: (a, b) => {
      const { q, r } = divmod(a, b);
      return r === 0 ? { Q: q } : { Q: q, R: r };
    },
    symbol: '÷',
    track: 'subdiv',
  },
  exponent: { compute: (a, b) => ({ O: pow(a, b) }), symbol: '^', track: 'exponent' },
};

describe('operations registry', () => {
  it('declares each operation under its own id, with valid ports', () => {
    expect(OPERATION_IDS).toEqual([
      'add',
      'mul',
      'sub',
      'div',
      'pow',
      'concat',
      'reverse',
      'digitsum',
      'square',
      'negate',
      'total',
      'copy',
    ]);
    const unary = new Set(['reverse', 'digitsum', 'square', 'negate', 'total']);
    for (const id of OPERATION_IDS) {
      const op = OPERATIONS[id];
      expect(op.id).toBe(id);
      // Every operation reads A and B, except the unary Inverseur, Réducteur and Totaliseur.
      expect(op.inputs).toEqual(unary.has(id) ? ['A'] : ['A', 'B']);
      expect(isUnary(op)).toBe(unary.has(id));
      expect(op.outputs.length).toBeGreaterThan(0);
      expect(new Set(op.outputs).size).toBe(op.outputs.length);
      expect(op.symbol.length).toBeGreaterThan(0);
    }
  });

  it('computes saturated integers, only on declared outputs, and the main output always', () => {
    for (const id of OPERATION_IDS) {
      const op = OPERATIONS[id];
      for (const a of SAMPLES) {
        for (const b of SAMPLES) {
          const res = op.compute(a, b);
          const ports = Object.keys(res) as OutputPort[];
          for (const p of ports) {
            expect(op.outputs).toContain(p);
            const v = res[p] ?? NaN;
            expect(Number.isInteger(v) && v >= INT_MIN && v <= INT_MAX).toBe(true);
            expect(Object.is(v, -0)).toBe(false);
          }
          // The first output is always emitted (the divider's R may be left out).
          expect(ports).toContain(op.outputs[0]);
        }
      }
    }
  });

  it('flags commutativity truthfully', () => {
    for (const id of OPERATION_IDS) {
      const op = OPERATIONS[id];
      let symmetric = true;
      for (const a of SAMPLES) {
        for (const b of SAMPLES) {
          if (JSON.stringify(op.compute(a, b)) !== JSON.stringify(op.compute(b, a))) {
            symmetric = false;
          }
        }
      }
      expect(symmetric, id).toBe(op.commutative);
    }
  });

  it('the divider emits R only when non-zero', () => {
    expect(OPERATIONS.div.outputs).toEqual(['Q', 'R']);
    expect(OPERATIONS.div.compute(17, 5)).toEqual({ Q: 3, R: 2 });
    expect(OPERATIONS.div.compute(20, 5)).toEqual({ Q: 4 });
    expect(OPERATIONS.div.compute(9, 0)).toEqual({ Q: 0, R: 9 });
  });
});

describe('buildings perform an operation of the registry', () => {
  it('every operator type, ordinary or special, declares an operation', () => {
    const declared = { ...OPERATOR_BUILDINGS, ...SPECIAL_BUILDINGS };
    expect(Object.keys(declared).sort()).toEqual([...OPERATOR_TYPES].sort());
    for (const t of OPERATOR_TYPES) expect(OPERATIONS[declared[t].op]).toBe(operationOf(t));
  });

  it('footprint ports match the operation: A and B in, its outputs out', () => {
    for (const t of OPERATOR_TYPES) {
      const op = operationOf(t);
      const roles = new Set(BUILDINGS[t].tiles.map((tile) => tile.role));
      roles.delete('body');
      expect([...roles].sort(), t).toEqual([...op.inputs, ...op.outputs].sort());
    }
  });

  it('changes nothing from phase 1: same results, symbols and tracks', () => {
    for (const t of Object.keys(LEGACY) as (keyof typeof LEGACY)[]) {
      const legacy = LEGACY[t];
      expect(operationOf(t).symbol, t).toBe(legacy.symbol);
      expect(trackOf(t), t).toBe(legacy.track);
      for (const a of SAMPLES) {
        for (const b of SAMPLES) expect(operationOf(t).compute(a, b)).toEqual(legacy.compute(a, b));
      }
    }
  });

  it('a new building gets one buffer per output of its operation', () => {
    const world = makeWorld();
    const div = world.addBuilding('divider', 20, 20, 0);
    expect(div.outQ).toEqual([]);
    expect(div.outR).toEqual([]);
    expect(div.out).toBeUndefined();
    const cat = world.addBuilding('concat', 30, 20, 0);
    expect(cat.out).toEqual([]);
    expect(cat.outQ).toBeUndefined();
    // A unary operation has no B port, hence no B buffer.
    const rev = world.addBuilding('reverse', 40, 20, 0);
    expect(rev.inA).toEqual([]);
    expect(rev.inB).toBeUndefined();
    expect(rev.out).toEqual([]);
  });
});

describe('reversal (docs/objets/reverse.md)', () => {
  const rev = (a: number): number | undefined => OPERATIONS.reverse.compute(a, 0).O;

  it('flips the digits, drops the zeros that come first, keeps the sign', () => {
    expect(rev(27)).toBe(72);
    expect(rev(12)).toBe(21);
    expect(rev(120)).toBe(21);
    expect(rev(100)).toBe(1);
    expect(rev(7)).toBe(7);
    expect(rev(727)).toBe(727);
    expect(rev(-34)).toBe(-43);
    expect(rev(-120)).toBe(-21);
    expect(rev(0)).toBe(0);
    expect(Object.is(rev(0), -0)).toBe(false);
  });

  it('saturates like the other operations', () => {
    expect(rev(1_000_000_002)).toBe(2_000_000_001);
    expect(rev(1_999_999_999)).toBe(INT_MAX);
    expect(rev(-1_999_999_999)).toBe(INT_MIN);
    expect(rev(INT_MAX)).toBe(INT_MAX); // 7463847412
    expect(rev(INT_MIN)).toBe(INT_MIN);
  });

  it('ignores B, on the adder track, with one input and one output', () => {
    expect(OPERATIONS.reverse).toMatchObject({
      symbol: '⇆',
      inputs: ['A'],
      outputs: ['O'],
      track: 'adder',
    });
    expect(compute('reverse', 27, 5)).toEqual(compute('reverse', 27, -9));
    expect(BUILDINGS.reverse).toMatchObject({ w: 1, h: 2, rotatable: true });
    // An ordinary operator (unlocked for good by its card), not a special building.
    expect(OPERATOR_BUILDINGS.reverse).toEqual({ op: 'reverse' });
    expect(Object.keys(SPECIAL_BUILDINGS)).not.toContain('reverse');
  });

  it('runs on its single input, never waiting for a B', () => {
    const world = makeWorld();
    const b = world.addBuilding('reverse', 50, 0, 0);
    for (let i = 0; i < 60 * 10; i++) {
      while ((b.inA?.length ?? 4) < 4) b.inA?.push(120);
      stepOperators(world);
      if ((b.out?.length ?? 0) >= 2) break;
    }
    expect(b.inB).toBeUndefined();
    expect(b.out).toEqual([21, 21]);
  });
});

describe('digit sum (docs/objets/reducer.md)', () => {
  const sum = (a: number): number | undefined => OPERATIONS.digitsum.compute(a, 0).O;

  it('adds up the digits once, keeps the sign', () => {
    expect(sum(27)).toBe(9);
    expect(sum(1_234)).toBe(10);
    expect(sum(99)).toBe(18); // one pass, not 9
    expect(sum(120)).toBe(3);
    expect(sum(7)).toBe(7);
    expect(sum(-34)).toBe(-7);
    expect(sum(0)).toBe(0);
    expect(Object.is(sum(0), -0)).toBe(false);
  });

  it('stays small at the saturation edges', () => {
    expect(sum(INT_MAX)).toBe(46); // 2147483647
    expect(sum(INT_MIN)).toBe(-46);
    expect(sum(1_999_999_999)).toBe(82);
  });

  it('ignores B, on the adder track, in the same 1 × 2 column as the Inverseur', () => {
    expect(OPERATIONS.digitsum).toMatchObject({
      symbol: 'Σ',
      inputs: ['A'],
      outputs: ['O'],
      track: 'adder',
    });
    expect(compute('reducer', 1_234, 5)).toEqual(compute('reducer', 1_234, -9));
    expect(BUILDINGS.reducer).toEqual(BUILDINGS.reverse);
    // An ordinary operator (unlocked for good by its card), not a special building.
    expect(OPERATOR_BUILDINGS.reducer).toEqual({ op: 'digitsum' });
    expect(Object.keys(SPECIAL_BUILDINGS)).not.toContain('reducer');
  });

  it('runs on its single input, never waiting for a B', () => {
    const world = makeWorld();
    const b = world.addBuilding('reducer', 50, 0, 0);
    for (let i = 0; i < 60 * 10; i++) {
      while ((b.inA?.length ?? 4) < 4) b.inA?.push(594);
      stepOperators(world);
      if ((b.out?.length ?? 0) >= 2) break;
    }
    expect(b.inB).toBeUndefined();
    expect(b.out).toEqual([18, 18]);
  });
});

describe('square (docs/objets/square.md)', () => {
  const sq = (a: number): number | undefined => OPERATIONS.square.compute(a, 0).O;

  it('multiplies A by itself, never negative', () => {
    expect(sq(7)).toBe(49);
    expect(sq(18)).toBe(324);
    expect(sq(-5)).toBe(25);
    expect(sq(1)).toBe(1);
    expect(sq(0)).toBe(0);
    expect(Object.is(sq(0), -0)).toBe(false);
    for (const a of SAMPLES) expect(sq(a)).toBe(mul(a, a));
  });

  it('saturates like the multiplier', () => {
    expect(sq(46_340)).toBe(2_147_395_600);
    expect(sq(46_341)).toBe(INT_MAX);
    expect(sq(-46_341)).toBe(INT_MAX);
    expect(sq(INT_MIN)).toBe(INT_MAX);
  });

  it('ignores B, on the multiplier track, in the same 1 × 2 column as the Inverseur', () => {
    expect(OPERATIONS.square).toMatchObject({
      symbol: 'x²',
      inputs: ['A'],
      outputs: ['O'],
      track: 'multiplier',
    });
    expect(trackOf('square')).toBe('multiplier');
    expect(compute('square', 12, 5)).toEqual(compute('square', 12, -9));
    expect(BUILDINGS.square).toEqual(BUILDINGS.reverse);
    // An ordinary operator (unlocked for good by its card), not a special building.
    expect(OPERATOR_BUILDINGS.square).toEqual({ op: 'square' });
    expect(Object.keys(SPECIAL_BUILDINGS)).not.toContain('square');
  });

  it('runs on its single input, never waiting for a B', () => {
    const world = makeWorld();
    const b = world.addBuilding('square', 50, 0, 0);
    for (let i = 0; i < 60 * 10; i++) {
      while ((b.inA?.length ?? 4) < 4) b.inA?.push(18);
      stepOperators(world);
      if ((b.out?.length ?? 0) >= 2) break;
    }
    expect(b.inB).toBeUndefined();
    expect(b.out).toEqual([324, 324]);
  });
});

describe('negation (docs/objets/negate.md)', () => {
  const neg = (a: number): number | undefined => OPERATIONS.negate.compute(a, 0).O;

  it('changes the sign of A, 0 staying 0', () => {
    expect(neg(12)).toBe(-12);
    expect(neg(-15)).toBe(15);
    expect(neg(0)).toBe(0);
    expect(Object.is(neg(0), -0)).toBe(false);
    for (const a of SAMPLES) if (a !== INT_MIN) expect(neg(neg(a) ?? 0)).toBe(a);
  });

  it('saturates only on INT_MIN', () => {
    expect(neg(INT_MAX)).toBe(-INT_MAX);
    expect(neg(INT_MIN)).toBe(INT_MAX);
  });

  it('fed into an adder, it subtracts', () => {
    for (const a of SAMPLES) {
      for (const b of SAMPLES) {
        if (b === INT_MIN) continue;
        expect(add(a, neg(b) ?? 0)).toBe(sub(a, b));
      }
    }
  });

  it('ignores B, on the adder track, in the same 1 × 2 column as the Inverseur', () => {
    expect(OPERATIONS.negate).toMatchObject({
      symbol: '−x',
      inputs: ['A'],
      outputs: ['O'],
      track: 'adder',
    });
    expect(trackOf('negate')).toBe('adder');
    expect(compute('negate', 12, 5)).toEqual(compute('negate', 12, -9));
    expect(BUILDINGS.negate).toEqual(BUILDINGS.reverse);
    expect(OPERATOR_BUILDINGS.negate).toEqual({ op: 'negate' });
    expect(Object.keys(SPECIAL_BUILDINGS)).not.toContain('negate');
  });

  it('runs on its single input, never waiting for a B', () => {
    const world = makeWorld();
    const b = world.addBuilding('negate', 50, 0, 0);
    for (let i = 0; i < 60 * 10; i++) {
      while ((b.inA?.length ?? 4) < 4) b.inA?.push(8);
      stepOperators(world);
      if ((b.out?.length ?? 0) >= 2) break;
    }
    expect(b.inB).toBeUndefined();
    expect(b.out).toEqual([-8, -8]);
  });
});

describe('concatenation (docs/objets/concat.md)', () => {
  const cat = (a: number, b: number): number | undefined => OPERATIONS.concat.compute(a, b).O;

  it('writes the digits of B after those of A', () => {
    expect(cat(4, 7)).toBe(47);
    expect(cat(89, 1)).toBe(891);
    expect(cat(1, 23)).toBe(123);
    expect(cat(12, 345)).toBe(12_345);
    expect(cat(4, 100)).toBe(4_100);
    expect(cat(7, 7)).toBe(77);
  });

  it('B = 0 counts as one digit, A = 0 gives |B|', () => {
    expect(cat(4, 0)).toBe(40);
    expect(cat(-4, 0)).toBe(-40);
    expect(cat(0, 7)).toBe(7);
    expect(cat(0, -7)).toBe(7);
    expect(cat(0, 0)).toBe(0);
    expect(Object.is(cat(0, 0), -0)).toBe(false);
  });

  it('ignores the sign of B and keeps the sign of A', () => {
    expect(cat(4, -7)).toBe(47);
    expect(cat(-4, 7)).toBe(-47);
    expect(cat(-4, -7)).toBe(-47);
    expect(cat(-12, 34)).toBe(-1_234);
  });

  it('saturates like the other operations', () => {
    expect(cat(214_748, 3_647)).toBe(INT_MAX);
    expect(cat(214_748, 3_648)).toBe(INT_MAX);
    expect(cat(-214_748, 3_648)).toBe(INT_MIN);
    expect(cat(INT_MAX, 1)).toBe(INT_MAX);
    expect(cat(INT_MIN, 1)).toBe(INT_MIN);
    expect(cat(1, INT_MIN)).toBe(INT_MAX);
    expect(cat(0, INT_MIN)).toBe(INT_MAX);
    expect(cat(-1, INT_MIN)).toBe(INT_MIN);
    expect(cat(21, 47_483_647)).toBe(INT_MAX);
    expect(cat(21, 47_483_646)).toBe(2_147_483_646);
  });

  it('is not commutative, on the multiplier track, with one output', () => {
    expect(OPERATIONS.concat).toMatchObject({
      symbol: '‖',
      commutative: false,
      track: 'multiplier',
      outputs: ['O'],
    });
    expect(cat(4, 7)).not.toBe(cat(7, 4));
  });
});
