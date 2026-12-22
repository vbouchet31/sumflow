/**
 * Families of numbers (docs/themes.md): the one list used by every rule of a theme that picks
 * numbers. Pure arithmetic; `all` is the normal game.
 */

/** `x7`: the multiples of 7 (2 is written `even`). */
export type Family = 'all' | 'even' | 'odd' | 'prime' | 'palindrome' | `x${number}`;

/** Largest n of the multiples of n: beyond, the first deposits would be out of any use. */
export const MAX_MULTIPLE = 100;

/** The family written `text`, or null. `x2` is `even`: one spelling per family. */
export function parseFamily(text: string): Family | null {
  if (text === 'all' || text === 'even' || text === 'odd') return text;
  if (text === 'prime' || text === 'palindrome') return text;
  const n = /^x([1-9]\d{0,2})$/.exec(text)?.[1];
  if (n === undefined || Number(n) < 2 || Number(n) > MAX_MULTIPLE) return null;
  return n === '2' ? 'even' : `x${Number(n)}`;
}

/** The n of the multiples of n, or null for the other families. */
export function multipleOf(f: Family): number | null {
  if (f === 'even') return 2;
  return f.startsWith('x') ? Number(f.slice(1)) : null;
}

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}

/** Smallest palindrome ≥ n, built from its first half: they are too sparse to look for. */
function nextPalindrome(n: number): number {
  const s = String(n);
  const half = s.slice(0, Math.ceil(s.length / 2));
  const mirror = (h: string): number =>
    Number(h + [...h.slice(0, Math.floor(s.length / 2))].reverse().join(''));
  const same = mirror(half);
  if (same >= n) return same;
  const up = String(Number(half) + 1);
  // 99…9 is a palindrome itself, so the half never gets one digit longer here.
  return mirror(up);
}

/** Smallest member of `f` that is at least `n` (n ≥ 1). */
export function nextMember(f: Family, n: number): number {
  const from = Math.max(1, Math.ceil(n));
  const step = multipleOf(f);
  if (step !== null) return Math.ceil(from / step) * step;
  if (f === 'odd') return from % 2 === 1 ? from : from + 1;
  if (f === 'palindrome') return nextPalindrome(from);
  if (f === 'prime') {
    let v = from;
    while (!isPrime(v)) v += 1;
    return v;
  }
  return from;
}

export function isMember(f: Family, n: number): boolean {
  return n >= 1 && nextMember(f, n) === n;
}
