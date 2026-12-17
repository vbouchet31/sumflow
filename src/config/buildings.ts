import type { Dir } from '../core/grid';
import type { Track } from './balance';
import { type OperationDef, type OperationId, OPERATIONS } from './operations';

/** Operators placed without limit once unlocked (the Inverseur, the Réducteur by a palier card). */
export type BaseOperatorType =
  | 'adder'
  | 'multiplier'
  | 'subtractor'
  | 'divider'
  | 'exponent'
  | 'reverse'
  | 'reducer'
  | 'square'
  | 'negate';

/**
 * Special buildings (PLAN-recompenses §2, §3.5): owned in limited copies, each with a native
 * edition. Every code path reads `SPECIAL_BUILDINGS` and works for any special type.
 */
export type SpecialType = 'concat' | 'totalizer' | 'copier';

/** Buildings that compute: the ordinary operators and the special buildings. */
export type OperatorType = BaseOperatorType | SpecialType;

/** Building kinds that occupy tiles (belts and bridges are handled separately). */
export type BuildingType =
  | 'hub'
  | 'extractor'
  | BaseOperatorType
  | 'storage'
  | 'sorter'
  | 'satellite'
  | 'burner'
  | TeleporterType
  | 'beacon'
  | 'big-beacon'
  | 'vein'
  | SpecialType;

/**
 * The two pieces of a téléporteur (docs/objets/teleporter.md): the start takes items in, the
 * arrival gives them out. A pair is its two pieces, linked by `Building.pair`.
 */
export type TeleporterType = 'tele-in' | 'tele-out';

/** The two balise buildings: the Petite (2×2) and the Grande (3×3, docs/objets/big-beacon.md). */
export type BeaconType = 'beacon' | 'big-beacon';

export function isBeaconType(type: string): type is BeaconType {
  return type === 'beacon' || type === 'big-beacon';
}

export function isTeleporter(type: string): type is TeleporterType {
  return type === 'tele-in' || type === 'tele-out';
}

/** Role of a footprint tile (PLAN §6.1). `any` ports follow the building's `anyRole`. */
export type PortRole = 'A' | 'B' | 'O' | 'Q' | 'R' | 'any' | 'body';

export interface FootprintTile {
  x: number;
  y: number;
  role: PortRole;
  /** Port faces in rotation 0. `'outward'` = every face that leads outside the building. */
  faces: readonly Dir[] | 'outward';
}

export interface BuildingDef {
  w: number;
  h: number;
  tiles: readonly FootprintTile[];
  /** What `any` ports do. */
  anyRole?: 'input' | 'output' | 'dynamic';
  /** Can the player rotate it? */
  rotatable: boolean;
}

/** Full rectangle of `any` tiles. */
function block(size: number): FootprintTile[] {
  const tiles: FootprintTile[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) tiles.push({ x, y, role: 'any', faces: 'outward' });
  }
  return tiles;
}

const N = 0;
const E = 1;
const S = 2;
const W = 3;

/** Footprints of the ordinary buildings in rotation 0 (PLAN §6.3). */
const ORDINARY: Record<Exclude<BuildingType, SpecialType>, BuildingDef> = {
  hub: { w: 6, h: 6, tiles: block(6), anyRole: 'input', rotatable: false },
  extractor: { w: 3, h: 3, tiles: block(3), anyRole: 'output', rotatable: false },
  storage: { w: 3, h: 3, tiles: block(3), anyRole: 'dynamic', rotatable: false },
  /** Hub satellite (docs/objets/satellite.md): a 2×2 hub, inputs on every outer face. */
  satellite: { w: 2, h: 2, tiles: block(2), anyRole: 'input', rotatable: false },
  /** Brûleur (docs/objets/burner.md): one tile, every face takes in and destroys. */
  burner: { w: 1, h: 1, tiles: block(1), anyRole: 'input', rotatable: false },
  /** Téléporteur (docs/objets/teleporter.md): one round tile, every face takes in or gives out. */
  'tele-in': { w: 1, h: 1, tiles: block(1), anyRole: 'input', rotatable: false },
  'tele-out': { w: 1, h: 1, tiles: block(1), anyRole: 'output', rotatable: false },
  /** Balise (docs/objets/beacon.md): 2×2, takes its number in on every outer face. */
  beacon: { w: 2, h: 2, tiles: block(2), anyRole: 'input', rotatable: false },
  /** Grande balise (docs/objets/big-beacon.md): 3×3, takes its number in on every outer face. */
  'big-beacon': { w: 3, h: 3, tiles: block(3), anyRole: 'input', rotatable: false },
  /** Filon éphémère (docs/objets/ephemeral-vein.md): 3×3, gives out on every outer face. */
  vein: { w: 3, h: 3, tiles: block(3), anyRole: 'output', rotatable: false },
  adder: {
    w: 2,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W] },
      { x: 1, y: 0, role: 'B', faces: [N, E] },
      { x: 0, y: 1, role: 'O', faces: [S, W] },
      { x: 1, y: 1, role: 'O', faces: [S, E] },
    ],
  },
  multiplier: {
    w: 3,
    h: 1,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W, S] },
      { x: 1, y: 0, role: 'O', faces: [N, S] },
      { x: 2, y: 0, role: 'B', faces: [N, E, S] },
    ],
  },
  subtractor: {
    w: 2,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W, E] },
      { x: 0, y: 1, role: 'O', faces: [W, S] },
      { x: 1, y: 1, role: 'B', faces: [N, E, S] },
    ],
  },
  divider: {
    w: 2,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W] },
      { x: 1, y: 0, role: 'B', faces: [N, E] },
      { x: 0, y: 1, role: 'Q', faces: [W, S] },
      { x: 1, y: 1, role: 'R', faces: [S, E] },
    ],
  },
  exponent: {
    w: 2,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 1, y: 0, role: 'B', faces: [N, W, E] },
      { x: 0, y: 1, role: 'A', faces: [N, W, S] },
      { x: 1, y: 1, role: 'O', faces: [E, S] },
    ],
  },
  /**
   * Inverseur (docs/objets/reverse.md): a single input on top, the result below (1 × 2),
   * read top to bottom like the subtractor's A then O column.
   */
  reverse: {
    w: 1,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W, E] },
      { x: 0, y: 1, role: 'O', faces: [W, S, E] },
    ],
  },
  /** Réducteur (docs/objets/reducer.md): the same 1 × 2 column as the Inverseur. */
  reducer: {
    w: 1,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W, E] },
      { x: 0, y: 1, role: 'O', faces: [W, S, E] },
    ],
  },
  /** Carré (docs/objets/square.md): the same 1 × 2 column as the Inverseur. */
  square: {
    w: 1,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W, E] },
      { x: 0, y: 1, role: 'O', faces: [W, S, E] },
    ],
  },
  /** Opposé (docs/objets/negate.md): the same 1 × 2 column as the Inverseur. */
  negate: {
    w: 1,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W, E] },
      { x: 0, y: 1, role: 'O', faces: [W, S, E] },
    ],
  },
  /**
   * Trieur (docs/objets/sorter.md), shaped like the divider: one input on the top row (both
   * tiles feed the `A` buffer), ✓ (`Q`) bottom left, ✗ (`R`) bottom right.
   */
  sorter: {
    w: 2,
    h: 2,
    rotatable: true,
    tiles: [
      { x: 0, y: 0, role: 'A', faces: [N, W] },
      { x: 1, y: 0, role: 'A', faces: [N, E] },
      { x: 0, y: 1, role: 'Q', faces: [W, S] },
      { x: 1, y: 1, role: 'R', faces: [S, E] },
    ],
  },
};

/**
 * What a computing building performs (PLAN-objets §2): an operation of the registry, sped up
 * by an upgrade track. Its footprint's A, B and output ports must match the operation's.
 */
export interface OperatorDef {
  op: OperationId;
  /** Upgrade track setting its speed; absent = the operation's own track. */
  track?: Track;
}

/** Operation of each ordinary operator. */
export const OPERATOR_BUILDINGS: Readonly<Record<BaseOperatorType, OperatorDef>> = {
  adder: { op: 'add' },
  multiplier: { op: 'mul' },
  subtractor: { op: 'sub' },
  divider: { op: 'div' },
  exponent: { op: 'pow' },
  reverse: { op: 'reverse' },
  reducer: { op: 'digitsum' },
  square: { op: 'square' },
  negate: { op: 'negate' },
};

export interface SpecialDef extends OperatorDef {
  /** Footprint and ports in rotation 0 (an ordinary one may be reused as is). */
  footprint: BuildingDef;
  /** Placeholder object, to be removed or replaced. */
  placeholder?: boolean;
}

/**
 * Concaténateur (docs/objets/concat.md): "A then B", read top to bottom on the left column,
 * the result on the right column.
 */
const CONCAT: BuildingDef = {
  w: 2,
  h: 2,
  rotatable: true,
  tiles: [
    { x: 0, y: 0, role: 'A', faces: [N, W] },
    { x: 0, y: 1, role: 'B', faces: [S, W] },
    { x: 1, y: 0, role: 'O', faces: [N, E] },
    { x: 1, y: 1, role: 'O', faces: [S, E] },
  ],
};

/**
 * Special buildings, in build bar order. A new one may bring a new operation: add it to
 * `config/operations.ts`, then declare the building here with its own footprint.
 */
/**
 * Totaliseur (docs/objets/totalizer.md): one input on top, the total below (1 × 2), the same
 * column as the Inverseur.
 */
const TOTALIZER: BuildingDef = {
  w: 1,
  h: 2,
  rotatable: true,
  tiles: [
    { x: 0, y: 0, role: 'A', faces: [N, W, E] },
    { x: 0, y: 1, role: 'O', faces: [W, S, E] },
  ],
};

/**
 * Copieur (docs/objets/copier.md): shaped like the divider, A (the number to copy) top left,
 * B (the fuel) top right, one copy on each bottom tile.
 */
const COPIER: BuildingDef = {
  w: 2,
  h: 2,
  rotatable: true,
  tiles: [
    { x: 0, y: 0, role: 'A', faces: [N, W] },
    { x: 1, y: 0, role: 'B', faces: [N, E] },
    { x: 0, y: 1, role: 'Q', faces: [W, S] },
    { x: 1, y: 1, role: 'R', faces: [S, E] },
  ],
};

export const SPECIAL_BUILDINGS: Readonly<Record<SpecialType, SpecialDef>> = {
  concat: { op: 'concat', footprint: CONCAT },
  totalizer: { op: 'total', footprint: TOTALIZER },
  copier: { op: 'copy', footprint: COPIER },
};

export const SPECIAL_TYPES = Object.keys(SPECIAL_BUILDINGS) as SpecialType[];

export function isSpecial(type: string): type is SpecialType {
  return Object.hasOwn(SPECIAL_BUILDINGS, type);
}

export const BUILDINGS: Readonly<Record<BuildingType, BuildingDef>> = {
  ...ORDINARY,
  ...(Object.fromEntries(SPECIAL_TYPES.map((t) => [t, SPECIAL_BUILDINGS[t].footprint])) as Record<
    SpecialType,
    BuildingDef
  >),
};

/** Operation and track of every computing building, resolved once (read on every cycle). */
interface ResolvedOperator {
  operation: OperationDef;
  track: Track;
}

const RESOLVED = Object.fromEntries(
  Object.entries<OperatorDef>({ ...OPERATOR_BUILDINGS, ...SPECIAL_BUILDINGS }).map(([t, d]) => {
    const operation = OPERATIONS[d.op];
    return [t, { operation, track: d.track ?? operation.track }];
  }),
) as Record<OperatorType, ResolvedOperator>;

/** The operation `type` performs (ordinary operator or special building). */
export function operationOf(type: OperatorType): OperationDef {
  return RESOLVED[type].operation;
}

/** The upgrade track setting the speed of `type`. */
export function trackOf(type: OperatorType): Track {
  return RESOLVED[type].track;
}
