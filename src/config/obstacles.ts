/**
 * Obstacles of the board (docs/obstacles/obstacles-visuels.html): classroom objects left on
 * the slate, a little askew. Nothing can be built on them; a tunnel passes under them
 * (docs/obstacles/tunnel-visuels.html). Gameplay values only; the shapes are in
 * `world/obstacles.ts`, the pictures in `render/obstacleArt.ts`.
 */

export const OBSTACLE_KINDS = ['ruler', 'square', 'protractor', 'eraser', 'chalk', 'stub'] as const;

export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

/** Chalk sticks come in a few colours (the others are painted wood or felt). */
export const CHALK_TINTS = ['white', 'pink', 'yellow'] as const;

export type ChalkTint = (typeof CHALK_TINTS)[number];

export const OBSTACLES = {
  /** Chance that a 32 × 32 chunk holds an object (at most one per chunk). */
  chance: 0.5,
  /** Draw weights: chalk the most frequent, the set square and protractor the rarest. */
  weights: { chalk: 34, stub: 18, ruler: 16, eraser: 14, protractor: 9, square: 9 },
  /** Chalk colours, by weight. */
  tints: { white: 6, pink: 2, yellow: 2 },
  /** No blocked tile closer than this to the hub centre (tile centres, in tiles). */
  hubClear: 12,
  /** Free tiles kept between a blocked tile and any deposit tile. */
  depositClear: 2,
  /**
   * Free tiles kept between the blocked tiles and the chunk edges: two objects of
   * neighbouring chunks are always at least twice this apart (rule "3 tiles at least").
   */
  chunkMargin: 2,
  /** A quarter turn at random, then a tilt drawn in [-tiltMax, tiltMax] degrees. */
  tiltMax: 15,
  /** A tile is blocked when the object covers more than this share of it. */
  cover: 0.02,
  /** Samples per tile side to measure that cover. */
  samples: 12,
  /** Positions tried in a chunk before giving up (no object there). */
  attempts: 8,
  /** Wipe trace left by an eraser (decoration): length range in tiles. */
  traceLength: { min: 7, max: 11 },
} as const;

/** Tunnel (docs/obstacles/tunnel-visuels.html): the longest run of tiles under an object. */
export const TUNNEL = {
  maxLength: 4,
} as const;
