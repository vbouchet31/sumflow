/**
 * Téléporteur (docs/objets/teleporter.md). A pair is a start (`tele-in`) and an arrival
 * (`tele-out`) carrying the same `pair` number. Pairs are always placed and removed together,
 * so a piece never has no partner. What the player owns is read from the picks (one card = one
 * pair), what is free from the map: no inventory state to save.
 */
import { isTeleporter } from '../config/buildings';
import { MAX_TELEPORTERS, TELEPORTER_CARD } from '../config/teleporter';
import type { Building } from './entities';
import type { GameState } from './state';

/** Pairs obtained so far: one per pick of the téléporteur card (the card stops at the max). */
export function ownedPairs(state: GameState): number {
  let n = 0;
  for (const p of state.picks) if (p.card === TELEPORTER_CARD) n++;
  return Math.min(n, MAX_TELEPORTERS);
}

/** Pair numbers with at least one piece on the map. */
export function placedPairs(state: GameState): Set<number> {
  const out = new Set<number>();
  for (const b of state.buildings.values()) {
    if (isTeleporter(b.type) && b.pair !== undefined) out.add(b.pair);
  }
  return out;
}

/** The lowest pair number owned and not on the map, or null when every pair is placed. */
export function freePair(state: GameState): number | null {
  const placed = placedPairs(state);
  const owned = ownedPairs(state);
  for (let p = 0; p < owned; p++) if (!placed.has(p)) return p;
  return null;
}

/** Pairs owned and still free to place. */
export function freePairs(state: GameState): number {
  const placed = placedPairs(state);
  let n = 0;
  for (let p = 0; p < ownedPairs(state); p++) if (!placed.has(p)) n++;
  return n;
}

/** The other piece of the pair `b` belongs to, or null (not a téléporteur, or alone). */
export function partnerOf(
  state: GameState,
  b: Pick<Building, 'type' | 'pair' | 'id'>,
): Building | null {
  if (!isTeleporter(b.type) || b.pair === undefined) return null;
  const want = b.type === 'tele-in' ? 'tele-out' : 'tele-in';
  for (const o of state.buildings.values()) {
    if (o.type === want && o.pair === b.pair) return o;
  }
  return null;
}

/**
 * A piece of `type` and `pair` may be put back (undo, redo): the pair is owned and has no
 * piece of that kind on the map.
 */
export function canRestorePiece(state: GameState, type: Building['type'], pair: number): boolean {
  if (pair >= ownedPairs(state)) return false;
  for (const o of state.buildings.values()) if (o.type === type && o.pair === pair) return false;
  return true;
}
