/**
 * Filon π (docs/objets/pi-vein.md): a 3×3 vein, placed where the player wants, that gives out
 * the digits of π in order (3, 1, 4, 1, 5, 9…) at an extractor's rate. Balance and drawing
 * values only; the rules are in `sim/piVein.ts`.
 */

/** Id of the reward card (it unlocks the building of the same name). */
export const PI_VEIN_CARD = 'pi-vein';

/**
 * The first 100 digits of π (the 3, then 99 decimals), given out in a loop. Each digit is in
 * it 8 to 14 times; the first 0 is the 33rd.
 */
export const PI_DIGITS =
  '3141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067';

export const PI_VEIN = {
  /** Its output, as a multiple of an extractor's (upgrades, edition and balise included). */
  rateFactor: 1,
  /** Next digits written under the π on the board. */
  preview: 3,
  /** Next digits listed in its details. */
  details: 8,
} as const;

/** Chalk of the vein. */
export const PI_CHALK = {
  line: '#5cc4bc',
  wash: 'rgba(92, 196, 188, 0.12)',
  /** The π itself. */
  glyph: '#bff0ea',
  /** The next digits, under the π. */
  digits: 'rgba(191, 240, 234, 0.7)',
} as const;
