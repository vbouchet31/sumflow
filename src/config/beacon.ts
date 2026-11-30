/**
 * Balise (docs/objets/beacon.md): a 2×2 building that burns its own number and, while lit,
 * speeds up the operators and extractors touching its circle. Balance and drawing values
 * only; the rules are in `sim/beacon.ts`.
 */
import type { SpecialEdition } from './cards';

/** Id of the reward card: one card = one numbered balise. */
export const BEACON_CARD = 'beacon';

/** Most balises a game can hold (the card has as many picks). */
export const MAX_BEACONS = 3;

export const BEACON = {
  /**
   * Radius of the zone, in tiles, from the centre of the balise. A tile counts when any part
   * of it is inside the circle (88 tiles for a 2×2 balise and a radius of 5).
   */
  radius: 5,
  /** Seconds of light one number gives. */
  burnSeconds: 2,
  /** Numbers held at most (reserve = `reserveItems × burnSeconds` seconds). */
  reserveItems: 4,
  /**
   * The number burnt is drawn in `[max(min, low × T), high × T]`, T being the target of the
   * level of the offer, and never one a level or an upgrade asks for.
   */
  fuel: { min: 30, low: 0.15, high: 0.35 },
} as const;

/** Acceleration added by the native or applied edition of a balise, on top of its `boost`. */
export const BEACON_EDITION_STEP: Readonly<Record<SpecialEdition, number>> = {
  brillante: 0.25,
  legendaire: 0.5,
};

/** Chalk of the waves and of the echo, by edition of the balise (yellow, pearly, golden). */
export const BEACON_CHALK = {
  base: '#f3e08a',
  brillante: '#e8ecff',
  legendaire: '#f2c65a',
  /** An unlit balise: grey chalk. */
  off: 'rgba(242, 239, 230, 0.35)',
} as const;

/** Seconds between two big waves of a lit balise (the zone shown on the map). */
export const BEACON_WAVE_SECONDS = 3;
