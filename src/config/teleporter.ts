/**
 * Téléporteur (docs/objets/teleporter.md): a pair of round buildings, a start (`tele-in`) and
 * an arrival (`tele-out`). Rendering and balance values only; the rules are in
 * `sim/teleporter.ts`.
 */

/** Id of the reward card: one card = one pair. */
export const TELEPORTER_CARD = 'teleporter';

/** Most pairs a game can hold (the card has as many picks). */
export const MAX_TELEPORTERS = 5;

/**
 * Pastel chalk of each pair (index = pair number − 1): sky, rose, pistachio, apricot,
 * lavender. A pair also carries its number, so colour is never the only cue.
 */
export const TELEPORTER_COLORS = ['#8fd5f2', '#f6a9cf', '#b4e58f', '#ffc78a', '#c9b3f4'] as const;

/** Chalk of a pair, by its index (0-based); the first one for anything out of range. */
export function teleporterColor(pair: number): string {
  return TELEPORTER_COLORS[pair] ?? TELEPORTER_COLORS[0];
}

/**
 * Size of a piece, in tiles: the dark disc reaches `TELEPORTER_TILE_RADIUS` from the middle of
 * its tile, the coloured ring sits at `TELEPORTER_RING_RADIUS`. The belts that reach or leave
 * a piece draw their rails up to that ring, so they follow its round shape.
 */
export const TELEPORTER_TILE_RADIUS = 0.46;
export const TELEPORTER_RING_RADIUS = TELEPORTER_TILE_RADIUS * 0.9;
