/** Saturating 32-bit signed integer arithmetic (PLAN §5). Pure functions. */

export const INT_MIN = -2_147_483_648;
export const INT_MAX = 2_147_483_647;

/** Clamp to [INT_MIN, INT_MAX] (no wrap-around). Non-integers are truncated. */
export function clamp(n: number): number {
  if (Number.isNaN(n)) return 0;
  if (n >= INT_MAX) return INT_MAX;
  if (n <= INT_MIN) return INT_MIN;
  return Math.trunc(n) || 0; // avoid -0
}

export function add(a: number, b: number): number {
  return clamp(a + b);
}

/** `a - b`. Negatives are allowed; `a - a = 0` is the only way to get 0. */
export function sub(a: number, b: number): number {
  return clamp(a - b);
}

/** Double precision is enough: any out-of-range product saturates. */
export function mul(a: number, b: number): number {
  return clamp(a * b);
}

/**
 * Truncated division: `b = 0` ⇒ `q = 0, r = a`; otherwise `q = trunc(a / b)` and
 * `r = a - q·b` (the remainder has the sign of the dividend).
 */
export function divmod(a: number, b: number): { q: number; r: number } {
  if (b === 0) return { q: 0, r: a };
  const q = clamp(Math.trunc(a / b)); // INT_MIN / -1 saturates to INT_MAX
  const r = clamp(a - Math.trunc(a / b) * b);
  return { q, r };
}

/**
 * `a^b`: `b = 0` ⇒ 1 (including 0^0); `b < 0` ⇒ 1 for a = 1, ±1 for a = -1 by parity,
 * else 0; `b > 0` ⇒ fast exponentiation, saturating as soon as |r| > INT_MAX.
 */
export function pow(a: number, b: number): number {
  if (b === 0) return 1;
  if (b < 0) {
    if (a === 1) return 1;
    if (a === -1) return b % 2 === 0 ? 1 : -1;
    return 0;
  }
  const negative = a < 0 && b % 2 !== 0;
  let base = Math.abs(a);
  let exp = b;
  let result = 1;
  const saturated = negative ? INT_MIN : INT_MAX;
  while (exp > 0) {
    if (exp & 1) {
      result *= base;
      if (result > INT_MAX) return saturated;
    }
    exp = Math.floor(exp / 2);
    if (exp > 0) {
      base *= base;
      // Squaring overflow only matters if a later multiplication uses it (it will, since exp > 0
      // and base ≥ 2 grows): any base > INT_MAX makes the final result saturate.
      if (base > INT_MAX) return saturated;
    }
  }
  return negative ? -result : result;
}

/**
 * Concatenation `a ‖ b` (Concaténateur): the digits of `|b|` written after those of `a`,
 * `a × 10^(digits of |b|) + sign(a) × |b|`. The sign of `b` is ignored (|INT_MIN| counts as
 * INT_MAX), the sign of `a` is kept; `b = 0` counts as one digit (`a ‖ 0 = 10a`); `a = 0`
 * gives `|b|`. Saturating like the other operations.
 */
export function concat(a: number, b: number): number {
  const digitsOf = b === INT_MIN ? INT_MAX : Math.abs(b);
  if (a === 0) return clamp(digitsOf);
  const shift = 10 ** String(digitsOf).length;
  return clamp(a * shift + Math.sign(a) * digitsOf);
}

/**
 * Digits of `|a|` in reverse order, sign kept (Inverseur, docs/objets/reverse.md):
 * 27 → 72, 120 → 21 (the zeros that come first are dropped), −34 → −43, 0 → 0. |INT_MIN|
 * counts as INT_MAX; the result saturates like the other operations (1 999 999 999 → INT_MAX).
 */
export function reverseDigits(a: number): number {
  let m = a === INT_MIN ? INT_MAX : Math.abs(a);
  let r = 0;
  while (m > 0) {
    r = r * 10 + (m % 10);
    m = Math.floor(m / 10);
  }
  return clamp(a < 0 ? -r : r);
}

/**
 * Sum of the digits of `|a|`, sign kept (Réducteur, docs/objets/reducer.md): 27 → 9,
 * 1 234 → 10, 99 → 18, −34 → −7, 0 → 0. One pass only (99 gives 18, not 9). Never
 * saturates: |INT_MIN| counts as INT_MAX, whose digits add up to 46.
 */
export function digitSum(a: number): number {
  let m = a === INT_MIN ? INT_MAX : Math.abs(a);
  let s = 0;
  while (m > 0) {
    s += m % 10;
    m = Math.floor(m / 10);
  }
  return a < 0 ? -s : s;
}

/**
 * `a × a` (Carré, docs/objets/square.md): never negative, saturating like `mul`
 * (|a| > 46 340 gives INT_MAX, INT_MIN included).
 */
export function square(a: number): number {
  return mul(a, a);
}

/**
 * `−a` (Opposé, docs/objets/negate.md): 0 gives 0 (never −0), −INT_MIN saturates to INT_MAX
 * (the only saturating case). Twice gives `a` back, except for INT_MIN.
 */
export function negate(a: number): number {
  return clamp(-a);
}
