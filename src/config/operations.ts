/**
 * Operations registry (PLAN-objets §2). Every operation a building can perform is declared
 * here once: symbol, ports, pure computation and default upgrade track. The game (cycle logic
 * in `sim/operators.ts`, buffers, rendering, tooltips) and the draw simulator both read it.
 *
 * Adding an operation: one entry in `OPERATIONS` (and its id in `OperationId`), then the
 * building that performs it (`config/buildings.ts`: footprint with matching ports, `op`),
 * its art and its texts.
 */
import {
  add,
  concat,
  digitSum,
  divmod,
  mul,
  negate,
  pow,
  reverseDigits,
  square,
  sub,
} from '../core/intmath';
import type { Track } from './balance';

export type OperationId =
  | 'add'
  | 'mul'
  | 'sub'
  | 'div'
  | 'pow'
  | 'concat'
  | 'reverse'
  | 'digitsum'
  | 'square'
  | 'negate'
  | 'total'
  | 'copy';

export type InputPort = 'A' | 'B';
export type OutputPort = 'O' | 'Q' | 'R';

/** Values one cycle emits, by output port. An absent port emits nothing this cycle. */
export type OperationResult = Partial<Record<OutputPort, number>>;

export interface OperationDef {
  id: OperationId;
  /** Glyph drawn on the building, its tool icon and the hub reward icon. */
  symbol: string;
  /**
   * Input ports: one item of each is consumed per cycle, `A` is the first operand. A unary
   * operation (`['A']`, the Inverseur, the Réducteur) never reads `B`: its building has no `B` port.
   */
  inputs: readonly ['A', 'B'] | readonly ['A'];
  /**
   * Output ports, each with its own buffer. A cycle starts only when every one of them has
   * room, even a port the result may leave empty.
   */
  outputs: readonly OutputPort[];
  /**
   * Result of one cycle on `A = a`, `B = b`: pure, saturating 32-bit integers like
   * `core/intmath.ts`. Every key is one of `outputs`; a missing one emits nothing. A unary
   * operation ignores `b`.
   */
  compute: (a: number, b: number) => OperationResult;
  /** `compute(a, b)` equals `compute(b, a)` for every `a`, `b`. */
  commutative: boolean;
  /** Upgrade track setting the speed of the buildings performing it (unless they name one). */
  track: Track;
  /**
   * Running total (docs/objets/totalizer.md): each cycle folds one `A` into the building's
   * sum (`compute(a, sum)`), and the sum leaves on `O` only after `N` of them (`N` set on the
   * building). Absent = every cycle emits its result.
   */
  folds?: boolean;
}

/** The operations, in build bar order of the ordinary operators performing them. */
export const OPERATIONS: Readonly<Record<OperationId, OperationDef>> = {
  add: {
    id: 'add',
    symbol: '+',
    inputs: ['A', 'B'],
    outputs: ['O'],
    compute: (a, b) => ({ O: add(a, b) }),
    commutative: true,
    track: 'adder',
  },
  mul: {
    id: 'mul',
    symbol: '×',
    inputs: ['A', 'B'],
    outputs: ['O'],
    compute: (a, b) => ({ O: mul(a, b) }),
    commutative: true,
    track: 'multiplier',
  },
  sub: {
    id: 'sub',
    symbol: '−',
    inputs: ['A', 'B'],
    outputs: ['O'],
    compute: (a, b) => ({ O: sub(a, b) }),
    commutative: false,
    track: 'subdiv',
  },
  div: {
    id: 'div',
    symbol: '÷',
    inputs: ['A', 'B'],
    outputs: ['Q', 'R'],
    // Truncated quotient and remainder; R is emitted only when non-zero (PLAN §6.3).
    compute: (a, b) => {
      const { q, r } = divmod(a, b);
      return r === 0 ? { Q: q } : { Q: q, R: r };
    },
    commutative: false,
    track: 'subdiv',
  },
  pow: {
    id: 'pow',
    symbol: '^',
    inputs: ['A', 'B'],
    outputs: ['O'],
    compute: (a, b) => ({ O: pow(a, b) }),
    commutative: false,
    track: 'exponent',
  },
  concat: {
    id: 'concat',
    symbol: '‖',
    inputs: ['A', 'B'],
    outputs: ['O'],
    // Digits of B written after those of A (docs/objets/concat.md).
    compute: (a, b) => ({ O: concat(a, b) }),
    commutative: false,
    track: 'multiplier',
  },
  reverse: {
    id: 'reverse',
    symbol: '⇆',
    inputs: ['A'],
    outputs: ['O'],
    // Digits of A in reverse order, sign kept (docs/objets/reverse.md).
    compute: (a) => ({ O: reverseDigits(a) }),
    commutative: false,
    track: 'adder',
  },
  digitsum: {
    id: 'digitsum',
    symbol: 'Σ',
    inputs: ['A'],
    outputs: ['O'],
    // Sum of the digits of A, sign kept, one pass (docs/objets/reducer.md).
    compute: (a) => ({ O: digitSum(a) }),
    commutative: false,
    track: 'adder',
  },
  square: {
    id: 'square',
    symbol: 'x²',
    inputs: ['A'],
    outputs: ['O'],
    // A × A, saturating like `mul` (docs/objets/square.md).
    compute: (a) => ({ O: square(a) }),
    commutative: false,
    // The multiplier's track, upgraded long before the Exposant's: faster than A ^ 2.
    track: 'multiplier',
  },
  negate: {
    id: 'negate',
    symbol: '−x',
    inputs: ['A'],
    outputs: ['O'],
    // −A, saturating like `sub` (docs/objets/negate.md): fed into an adder, a subtraction.
    compute: (a) => ({ O: negate(a) }),
    commutative: false,
    // The adder's track, upgraded long before the subtractor's: Opposé + adder is a faster −.
    track: 'adder',
  },
  total: {
    id: 'total',
    symbol: '⊞',
    inputs: ['A'],
    outputs: ['O'],
    // One step of a running total: B is the sum so far, saturating like `add`. The building
    // emits the sum after N steps (`folds`, docs/objets/totalizer.md).
    compute: (a, sum) => ({ O: add(sum, a) }),
    commutative: true,
    // One step per item, at belt pace: it never slows its line down.
    track: 'belt',
    folds: true,
  },
  copy: {
    id: 'copy',
    symbol: '⧉',
    inputs: ['A', 'B'],
    // Two copies of A, one per output port: a cycle starts only when both have room, so no
    // copy is ever lost (docs/objets/copier.md).
    outputs: ['Q', 'R'],
    // B is fuel: burnt whatever its value, it never reaches an output.
    compute: (a) => ({ Q: a, R: a }),
    commutative: false,
    track: 'multiplier',
  },
};

/** Does `op` read a single input (`A`)? */
export function isUnary(op: OperationDef): boolean {
  return op.inputs.length === 1;
}

export const OPERATION_IDS = Object.keys(OPERATIONS) as OperationId[];
