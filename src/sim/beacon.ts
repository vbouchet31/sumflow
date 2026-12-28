/**
 * Balise (docs/objets/beacon.md). A balise burns its own number, one no level and no upgrade
 * asks for; while it has some left (lit), the operators, the extractors and the Trieurs touching
 * its circle work faster. What the player owns is read from the picks (one card = one balise, its native
 * edition and its number drawn with the offer), what is free from the map: the only saved
 * state is the index of each placed balise and the seconds of light it holds.
 */
import { LEVELS, TICK_DT, TRACKS } from '../config/balance';
import {
  BEACON,
  BEACON_CARD,
  type BeaconSize,
  beaconSpec,
  BIG_BEACON_CARD,
  MAX_BEACONS,
  MAX_BIG_BEACONS,
} from '../config/beacon';
import { type BeaconType, BUILDINGS, isBeaconType } from '../config/buildings';
import { type Edition, EDITION_EFFECTS } from '../config/cards';
import { beaconBoost, TUNED } from '../config/tuning';
import { NO_RULES, type Rules } from '../config/rules';
import type { Rng } from '../core/rng';
import { buildingSize, type Building, isOperator } from './entities';
import { ensureLevels } from './levels';
import { simLists } from './order';
import type { GameState } from './state';
import { ensureSequence } from './upgrades';
import type { World } from './world';

// ---- the number burnt ------------------------------------------------------

/** Range `[lo, hi]` of the number a balise drawn at `level` burns, before exclusions. */
export function fuelRange(target: number): { lo: number; hi: number } {
  const { min, low, high } = BEACON.fuel;
  const lo = Math.max(min, Math.round(low * target));
  return { lo, hi: Math.max(lo, Math.round(high * target)) };
}

/**
 * Numbers something else asks for, up to `hi`: every level target of the game (past, current
 * and generated ahead; later ones are larger) and every term of every upgrade sequence.
 */
export function demandedNumbers(
  seed: number,
  level: number,
  hi: number,
  rules: Rules = NO_RULES,
): Set<number> {
  const out = new Set<number>();
  for (const l of ensureLevels(seed, [], level + LEVELS.lookahead, rules)) out.add(l.target);
  for (const track of TRACKS) {
    const seq: number[] = [];
    // Terms grow: stop once one is above the range.
    while ((seq[seq.length - 1] ?? 0) <= hi) {
      const before = seq.length;
      ensureSequence(seed, track, seq, before + 1, rules);
      if (seq.length === before) break;
    }
    for (const t of seq) out.add(t);
  }
  return out;
}

/** Widest fuel range listed number by number in `drawFuel` (beyond, drawn at random). */
const FUEL_SCAN_MAX = 1_000_000;

/**
 * Draw the number a new balise burns (docs/objets/beacon.md): uniform in the range of the
 * level's target, never a number a level or an upgrade asks for, nor one another balise
 * burns. An empty range is widened upwards by 10 % steps.
 */
export function drawFuel(
  seed: number,
  level: number,
  taken: readonly number[],
  rng: Rng,
  rules: Rules = NO_RULES,
): number {
  const target = ensureLevels(seed, [], level, rules)[level - 1]?.target ?? 1;
  let { lo, hi } = fuelRange(target);
  for (;;) {
    const demanded = demandedNumbers(seed, level, hi, rules);
    // A huge range (the targets of the last levels): demanded numbers are sparse in it, a
    // random draw lands on a free one at once. Listing it would not fit in memory.
    if (hi - lo + 1 > FUEL_SCAN_MAX) {
      for (let k = 0; k < 64; k++) {
        const v = lo + Math.floor(rng() * (hi - lo + 1));
        if (!demanded.has(v) && !taken.includes(v)) return v;
      }
    }
    const free: number[] = [];
    for (let v = lo; v <= hi; v++) if (!demanded.has(v) && !taken.includes(v)) free.push(v);
    if (free.length > 0)
      return free[Math.min(free.length - 1, Math.floor(rng() * free.length))] ?? lo;
    lo = hi + 1;
    hi = Math.ceil(hi * 1.1) + 1;
  }
}

// ---- what the player owns --------------------------------------------------

/** A balise owned: its index (0-based, its number on the map is index + 1). */
export interface OwnedBeacon {
  index: number;
  /** The number it burns. */
  fuel: number;
  /** Its native edition. */
  edition: Edition;
  /** Petite (2×2) or Grande (3×3, docs/objets/big-beacon.md). */
  size: BeaconSize;
}

/** Building type of a balise of `size`. */
export function beaconType(size: BeaconSize): BeaconType {
  return size === 'big' ? 'big-beacon' : 'beacon';
}

/** Size of a placed balise, read from its type. */
export function beaconSize(b: Pick<Building, 'type'>): BeaconSize {
  return b.type === 'big-beacon' ? 'big' : 'small';
}

/**
 * Balises obtained so far, both sizes, in the order of the picks: one numbering for all
 * (1 to 5), at most `MAX_BEACONS` in all and `MAX_BIG_BEACONS` big ones.
 */
export function ownedBeacons(state: Pick<GameState, 'picks'>): OwnedBeacon[] {
  const out: OwnedBeacon[] = [];
  let big = 0;
  for (const p of state.picks) {
    if (out.length >= MAX_BEACONS) break;
    const size: BeaconSize | null =
      p.card === BEACON_CARD ? 'small' : p.card === BIG_BEACON_CARD ? 'big' : null;
    if (size === null || (size === 'big' && big >= MAX_BIG_BEACONS)) continue;
    if (size === 'big') big++;
    out.push({ index: out.length, fuel: p.value ?? 0, edition: p.edition, size });
  }
  return out;
}

/** Numbers burnt by the balises obtained (the offer context reads them). */
export function beaconFuels(state: Pick<GameState, 'picks'>): number[] {
  return ownedBeacons(state).map((b) => b.fuel);
}

/** The balise of index `index`, or undefined. */
export function ownedBeacon(state: GameState, index: number): OwnedBeacon | undefined {
  return ownedBeacons(state)[index];
}

/** Indices of the balises on the map. */
export function placedBeacons(state: GameState): Set<number> {
  const out = new Set<number>();
  for (const b of state.buildings.values()) {
    if (isBeaconType(b.type) && b.beacon !== undefined) out.add(b.beacon);
  }
  return out;
}

/** Balises owned and not on the map, lowest index first. */
export function freeBeaconList(state: GameState): OwnedBeacon[] {
  const placed = placedBeacons(state);
  return ownedBeacons(state).filter((b) => !placed.has(b.index));
}

/** The lowest balise owned and not on the map, or null when every one is placed. */
export function freeBeacon(state: GameState): OwnedBeacon | null {
  return freeBeaconList(state)[0] ?? null;
}

/** Balises owned and still free to place. */
export function freeBeacons(state: GameState): number {
  return freeBeaconList(state).length;
}

/** Balise `index` may be put back (undo, redo): owned and not on the map. */
export function canRestoreBeacon(state: GameState, index: number): boolean {
  return index < ownedBeacons(state).length && !placedBeacons(state).has(index);
}

/** The number burnt by the placed balise `b` (0 if unknown). */
export function fuelOf(state: GameState, b: Pick<Building, 'beacon'>): number {
  return b.beacon === undefined ? 0 : (ownedBeacon(state, b.beacon)?.fuel ?? 0);
}

// ---- light and acceleration -----------------------------------------------

/** Seconds of light a balise of `size` holds at most (8 s for both sizes). */
export function maxLight(size: BeaconSize): number {
  const spec = beaconSpec(size);
  return spec.reserveItems * spec.burnSeconds;
}

/** Seconds of light a balise holds at most, whatever its size (the save checks it). */
export const MAX_LIGHT = Math.max(maxLight('small'), maxLight('big'));

/** Radius of the zone of a placed balise, from the centre of its footprint. */
export function beaconRadius(b: Pick<Building, 'type'>): number {
  return beaconSpec(beaconSize(b)).radius;
}

/** A balise is lit while it holds some light. */
export function isLit(b: Pick<Building, 'fuel'>): boolean {
  return (b.fuel ?? 0) > 0;
}

/**
 * Acceleration of a balise: its tuned `boost`, plus the step of its edition (native or
 * applied). 1.5, 1.75 and 2 by default.
 */
export function beaconFactor(b: Pick<Building, 'edition'>, tuning = TUNED): number {
  const step = b.edition === undefined ? 0 : (EDITION_EFFECTS.beacon?.[b.edition]?.boost ?? 0);
  return beaconBoost(tuning) + step;
}

/** Buildings a balise speeds up: the operators (special ones too), the extractors, the Trieurs. */
export function isAccelerable(type: Building['type']): boolean {
  return type === 'extractor' || type === 'sorter' || isOperator(type);
}

/**
 * Centre of a placed balise, in tile coordinates (a 2×2: the corner between its tiles; a
 * 3×3: the middle of its centre tile). Without a type, a Petite.
 */
export function beaconCentre(b: Pick<Building, 'x' | 'y'> & { type?: Building['type'] }): {
  x: number;
  y: number;
} {
  const def = BUILDINGS[b.type !== undefined && isBeaconType(b.type) ? b.type : 'beacon'];
  return { x: b.x + def.w / 2, y: b.y + def.h / 2 };
}

/** Distance from point `(cx, cy)` to the closest point of tile `(x, y)`. */
export function tileDistance(cx: number, cy: number, x: number, y: number): number {
  const nx = Math.max(x, Math.min(cx, x + 1));
  const ny = Math.max(y, Math.min(cy, y + 1));
  return Math.hypot(nx - cx, ny - cy);
}

/** Tile `(x, y)` is in the zone of a balise centred at `(cx, cy)`: any part of it. */
export function inZone(
  cx: number,
  cy: number,
  x: number,
  y: number,
  radius: number = BEACON.radius,
): boolean {
  return tileDistance(cx, cy, x, y) < radius;
}

/** Closest distance from the centre `c` to the rectangle of a building, in tiles. */
export function buildingDistance(
  c: { x: number; y: number },
  b: Pick<Building, 'type' | 'x' | 'y' | 'rot'>,
): number {
  const size = buildingSize(b.type, b.rot);
  const nx = Math.max(b.x, Math.min(c.x, b.x + size.w));
  const ny = Math.max(b.y, Math.min(c.y, b.y + size.h));
  return Math.hypot(nx - c.x, ny - c.y);
}

/**
 * Building ids covered by each balise, by building id: the balises whose zone holds at least
 * one of its tiles. Every building is a rectangle, so its closest tile is its closest point.
 */
export function beaconCoverage(world: World): ReadonlyMap<number, readonly Building[]> {
  if (world.beaconCover) return world.beaconCover;
  const out = new Map<number, Building[]>();
  const { beacons, extractors, operators, sorters } = simLists(world);
  if (beacons.length > 0) {
    for (const b of [...extractors, ...operators, ...sorters]) {
      for (const bc of beacons) {
        if (buildingDistance(beaconCentre(bc), b) < beaconRadius(bc)) {
          const list = out.get(b.id);
          if (list) list.push(bc);
          else out.set(b.id, [bc]);
        }
      }
    }
  }
  world.beaconCover = out;
  return out;
}

/** The lit balise speeding up building `id` the most, or null (no cumulation). */
export function bestBeacon(world: World, id: number, tuning = TUNED): Building | null {
  const list = beaconCoverage(world).get(id);
  if (!list) return null;
  let best: Building | null = null;
  let bestFactor = 1;
  for (const bc of list) {
    if (!isLit(bc)) continue;
    const f = beaconFactor(bc, tuning);
    if (f > bestFactor) {
      best = bc;
      bestFactor = f;
    }
  }
  return best;
}

/** Speed factor balises give building `id`: the best lit one, else 1. */
export function beaconSpeed(world: World, id: number): number {
  const bc = bestBeacon(world, id);
  return bc ? beaconFactor(bc) : 1;
}

/** Buildings a balise speeds up now (lit) or would (unlit): the covered accelerable ones. */
export function coveredBy(world: World, beacon: Building): Building[] {
  const out: Building[] = [];
  for (const [id, list] of beaconCoverage(world)) {
    if (!list.includes(beacon)) continue;
    const b = world.state.buildings.get(id);
    if (b) out.push(b);
  }
  return out;
}

/** A balise takes `value` now: its own number, with room left in its reserve. */
export function acceptsFuel(state: GameState, b: Building, value: number): boolean {
  const size = beaconSize(b);
  return (
    value === fuelOf(state, b) &&
    (b.fuel ?? 0) + beaconSpec(size).burnSeconds <= maxLight(size) + 1e-9
  );
}

/** Burn one number: `burnSeconds` more of light (1 s for a Grande, 2 s for a Petite). */
export function feedBeacon(b: Building): void {
  const size = beaconSize(b);
  b.fuel = Math.min(maxLight(size), (b.fuel ?? 0) + beaconSpec(size).burnSeconds);
}

/** Each tick, lit balises burn `TICK_DT` seconds of light. */
export function stepBeacons(world: World): void {
  for (const b of simLists(world).beacons) {
    if (!b.fuel) continue;
    b.fuel = Math.max(0, b.fuel - TICK_DT);
  }
}
