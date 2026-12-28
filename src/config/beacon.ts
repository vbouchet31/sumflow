/**
 * Balise (docs/objets/beacon.md): a 2×2 building that burns its own number and, while lit,
 * speeds up the operators, extractors and Trieurs touching its circle. Balance and drawing values
 * only; the rules are in `sim/beacon.ts`.
 */
import type { SpecialEdition } from './cards';

/** Id of the reward card of the Petite balise: one card = one numbered balise. */
export const BEACON_CARD = 'beacon';

/** Id of the reward card of the Grande balise (docs/objets/big-beacon.md). */
export const BIG_BEACON_CARD = 'big-beacon';

/** Both balise cards, in the order of their sizes. */
export const BEACON_CARDS: readonly string[] = [BEACON_CARD, BIG_BEACON_CARD];

/** Size of a balise: the Petite (2×2) or the Grande (3×3, docs/objets/big-beacon.md). */
export type BeaconSize = 'small' | 'big';

/** Most balises a game can hold, small and big together (one numbering, 1 to 5). */
export const MAX_BEACONS = 5;

/** Most Grandes balises among them (docs/objets/big-beacon.md). */
export const MAX_BIG_BEACONS = 2;

/** Balises picked so far, both sizes: one per pick of either card. */
export function beaconPicks(picks: Readonly<Record<string, number>>): number {
  return BEACON_CARDS.reduce((n, id) => n + (picks[id] ?? 0), 0);
}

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

/**
 * Grande balise (docs/objets/big-beacon.md): a 3×3 whose circle reaches 6 tiles beyond its
 * edge (radius 7.5 from its centre, 201 tiles), and each number gives 1 s of light only. Its
 * reserve holds 8 s of light, as the Petite's. Its number is drawn as the Petite's (`fuel`).
 */
export const BIG_BEACON = {
  radius: 7.5,
  burnSeconds: 1,
  reserveItems: 8,
} as const;

/** Radius, light per number and reserve of a balise of `size`. */
export function beaconSpec(size: BeaconSize): {
  radius: number;
  burnSeconds: number;
  reserveItems: number;
} {
  return size === 'big' ? BIG_BEACON : BEACON;
}

/** Acceleration added by the native or applied edition of a balise, on top of its `boost`. */
export const BEACON_EDITION_STEP: Readonly<Record<SpecialEdition, number>> = {
  brillante: 0.25,
  legendaire: 0.5,
};

/** Chalk of the waves and of the smoke, by edition of the balise (yellow, pearly, golden). */
export const BEACON_CHALK = {
  base: '#f3e08a',
  brillante: '#e8ecff',
  legendaire: '#f2c65a',
  /** An unlit balise: grey chalk. */
  off: 'rgba(242, 239, 230, 0.35)',
} as const;

/** Seconds between two big waves of a lit balise (the zone shown on the map). */
export const BEACON_WAVE_SECONDS = 3;
