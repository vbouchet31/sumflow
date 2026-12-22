/**
 * Reward cards applied to the game (PLAN-recompenses §3.2, §3.5, §3.6): the offer context
 * read from the state, the effect of each card kind and the record of picks. The draw itself
 * is in `offers.ts`.
 */
import { CARDS, type CardDef, type Edition } from '../config/cards';
import { hash2, mulberry32 } from '../core/rng';
import { beaconFuels, drawFuel } from './beacon';
import { drawCandidate, nextValue, type OfferCard, type OfferContext } from './offers';
import { heldVeins, veinCandidates } from './vein';

/** Salt of the number drawn for a balise granted outside an offer (debug). */
const GRANT_SALT = 0x4245434e; // "BECN"
import type { CardPick, GameState } from './state';
import { syncUpgradeRequirements } from './upgrades';

/** The catalogue entry of `id`, or undefined. */
export function cardDef(id: string): CardDef | undefined {
  return CARDS.find((c) => c.id === id);
}

/** Times each card id was picked. */
export function pickCounts(state: GameState): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of state.picks) counts[p.card] = (counts[p.card] ?? 0) + 1;
  return counts;
}

/**
 * What a draw reads from the game, for the offer of `level` and `palier` (1-based; 0 = not a
 * palier offer, as in the debug panel's weight table).
 */
export function offerContext(state: GameState, level: number, palier = 0): OfferContext {
  return {
    seed: state.seed,
    rules: state.rules,
    level,
    palier,
    maxExtraction: state.maxExtraction,
    unlockedBuildings: state.unlockedBuildings,
    unlockedFeatures: state.unlockedFeatures,
    picks: pickCounts(state),
    pity: { ...state.pity },
    beaconFuels: beaconFuels(state),
    veinCandidates: veinCandidates(state),
    veinsHeld: heldVeins(state).length,
  };
}

/**
 * The offer card `id` would be as a grant: edition cards carry their own edition, special
 * buildings take `edition` (base by default), every other card is base. Undefined if unknown.
 */
export function grantedCard(id: string, edition: Edition = 'base'): OfferCard | undefined {
  const def = cardDef(id);
  if (!def) return undefined;
  const e = def.effect;
  if (e.kind === 'edition') return { card: id, edition: e.edition };
  if (e.kind === 'special' || e.kind === 'beacon') return { card: id, edition };
  return { card: id, edition: 'base' };
}

/**
 * Apply the effect of `card` (one place for every kind). Returns the value obtained for a
 * value card, else undefined. Values come one by one, in order (9 → 11).
 */
export function applyCard(state: GameState, card: OfferCard): number | undefined {
  const def = cardDef(card.card);
  if (!def) return undefined;
  const e = def.effect;
  let value: number | undefined;
  switch (e.kind) {
    case 'value':
      state.maxExtraction = nextValue(state.maxExtraction, state.rules);
      value = state.maxExtraction;
      break;
    case 'unlock':
      if (!state.unlockedBuildings.includes(e.building)) state.unlockedBuildings.push(e.building);
      break;
    case 'feature':
      if (!state.unlockedFeatures.includes(e.feature)) state.unlockedFeatures.push(e.feature);
      break;
    case 'edition':
      state.editionCards[e.edition] += 1;
      break;
    case 'special': {
      const k = `${e.building}:${card.edition}`;
      state.specials[k] = (state.specials[k] ?? 0) + e.count;
      break;
    }
    case 'passive':
      state.passives.push(e.id);
      break;
    case 'meta':
      // Read from the picks by `offerSize` (Éventail adds a card to the next offers).
      break;
    case 'filter':
      // Read from the picks by `ownedFilterModes` (sim/sorter.ts).
      break;
    case 'teleporter':
      // Read from the picks by `ownedPairs` (sim/teleporter.ts).
      break;
    case 'beacon':
      // Read from the picks by `ownedBeacons` (sim/beacon.ts): edition and number.
      break;
    case 'vein':
      // Read from the picks by `ownedVeins` (sim/vein.ts): its number, drawn with the offer.
      break;
  }
  syncUpgradeRequirements(state);
  return value;
}

/**
 * Obtain `card` at `level`: apply it and record the pick. `palier` (1-based) is the palier
 * offer it was chosen from; absent for the reward of a level and for grants.
 */
export function obtainCard(
  state: GameState,
  card: OfferCard,
  level: number,
  palier?: number,
): OfferCard {
  const value = applyCard(state, card);
  const obtained: OfferCard = { card: card.card, edition: card.edition };
  // A value card's value, the number a balise burns or a vein gives (drawn with the offer).
  const kept = value ?? card.value;
  if (kept !== undefined) obtained.value = kept;
  const pick: CardPick = { level, ...obtained, tick: state.tick };
  if (palier !== undefined) pick.palier = palier;
  state.picks.push(pick);
  return obtained;
}

/**
 * The number a balise given outside an offer burns (debug grants and forced offers): drawn
 * like an offer would, at the current level.
 */
export function grantedFuel(state: GameState): number {
  const rng = mulberry32(hash2(state.seed ^ GRANT_SALT, state.level, state.picks.length));
  return drawFuel(state.seed, Math.max(1, state.level), beaconFuels(state), rng, state.rules);
}

/**
 * The number a filon éphémère given outside an offer gives (debug grants and forced offers):
 * drawn like an offer would, or undefined when nothing is asked for.
 */
export function grantedVeinValue(state: GameState): number | undefined {
  const rng = mulberry32(hash2(state.seed ^ GRANT_SALT, state.level + 1, state.picks.length));
  return drawCandidate(veinCandidates(state), rng);
}

/** Give card `id` outside an offer (level reward, debug). Undefined if the id is unknown. */
export function grantCard(
  state: GameState,
  id: string,
  edition: Edition = 'base',
  level = 0,
): OfferCard | undefined {
  const card = grantedCard(id, edition);
  if (card && cardDef(id)?.effect.kind === 'beacon') card.value = grantedFuel(state);
  if (card && cardDef(id)?.effect.kind === 'vein') {
    // A vein is worked out from its number and its level: granted at the current level.
    const value = grantedVeinValue(state);
    if (value === undefined) return undefined;
    card.value = value;
    return obtainCard(state, card, Math.max(1, state.level));
  }
  return card && obtainCard(state, card, level);
}
