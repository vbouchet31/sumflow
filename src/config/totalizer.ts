/** Totaliseur (docs/objets/totalizer.md): how many numbers make one total. */
export const TOTALIZER_SIZE = {
  min: 2,
  max: 9,
  /** A new Totaliseur, before the player sets one. */
  default: 3,
} as const;

/** `n` clamped to the allowed sizes (an integer). */
export function clampTotalSize(n: number): number {
  return Math.min(TOTALIZER_SIZE.max, Math.max(TOTALIZER_SIZE.min, Math.round(n)));
}
