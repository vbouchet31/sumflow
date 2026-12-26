/**
 * What the choice screen shows about an offer (PLAN-recompenses §4.2, §4.4), computed from
 * the game state without touching the DOM: card names, the back of each card, the
 * "1 / 3" position, and when the screen may open by itself.
 */
import { EDITION_EFFECTS, type EditionEffect, type SpecialEdition } from '../config/cards';
import { beaconFactor } from '../sim/beacon';
import { getLocale, type MessageKey, t } from '../i18n';
import { paliersFor } from '../sim/levels';
import type { OfferCard } from '../sim/offers';
import { cardDef } from '../sim/rewards';
import type { GameState, StoredOffer } from '../sim/state';
import { cardLabel, cardParams, veinRibbon } from './labels';
import { goalOf } from '../sim/vein';
import { beaconSpec } from '../config/beacon';
import { EPHEMERAL_VEIN, type VeinGoal } from '../config/vein';
import { formatFull } from '../core/format';

/** `helpSeen` id of the line "You keep this choice for the whole game", shown once. */
export const OFFER_INTRO_ID = 'offer-intro';

export interface OfferCardView {
  card: OfferCard;
  /** Icon id of the catalogue (`kind:name`). */
  icon: string;
  /** Name on the front: the picture already shows the edition. */
  name: string;
  /** Name with its edition, on the back. */
  fullName: string;
  /** Name on the back, under the genre: "Brillante" under "Édition", else the full name. */
  backName: string;
  /** Copies of a building placed a limited number of times ("2 copies"), on both faces. */
  copies?: { n: number; label: string };
  /** Genre of the card (special building, edition, passive…), first line of the back. */
  genre: string;
  /** Effects of a special building's native edition, one line each (else empty). */
  effects: string[];
  /** One sentence; `**` around what is shown in bold. */
  text: string;
  /** Under the picture: the goal of a filon éphémère (docs/objets/ephemeral-vein.md). */
  caption?: string;
}

export interface OfferView {
  level: number;
  /** Palier of the offer (1-based) and the number of paliers of its level (PLAN-paliers §4.2). */
  palier: number;
  paliers: number;
  /** Position of this offer among those waiting (1-based), and their number. */
  index: number;
  total: number;
  /** Show the line "You keep this choice for the whole game" (first screen only). */
  intro: boolean;
  cards: OfferCardView[];
}

/** Effects of a native edition listed on the back of a special building. */
const EFFECT_KEYS = ['speed', 'rate', 'capacity'] as const satisfies (keyof EditionEffect)[];
const OWN_KEY: Record<(typeof EFFECT_KEYS)[number], MessageKey> = {
  speed: 'offer.effect.ownSpeed',
  rate: 'offer.effect.ownRate',
  capacity: 'offer.effect.ownCapacity',
};

/** The edition of an offer card as a building's (base = none). */
function editionOf(card: OfferCard): { edition?: SpecialEdition } {
  return card.edition === 'base' ? {} : { edition: card.edition };
}

/** A multiplier in the current locale: 1.5 → "1,5" in French. */
function factor(x: number): string {
  return x.toLocaleString(getLocale(), { maximumFractionDigits: 2 });
}

/**
 * Effect of the native edition of a special building, read from EDITION_EFFECTS ("Speed ×
 * 1.5"). Nothing for any other card: its sentence says it all (issue 170).
 */
export function editionEffectLines(card: OfferCard): string[] {
  const e = cardDef(card.card)?.effect;
  if (e?.kind !== 'special' || card.edition === 'base') return [];
  const own = EDITION_EFFECTS[e.building]?.[card.edition] ?? {};
  return EFFECT_KEYS.flatMap((key) => {
    const v = own[key];
    return v === undefined ? [] : [t(OWN_KEY[key], { x: factor(v) })];
  });
}

/**
 * The sentence on the back of `card`, what matters most between `**` (shown in bold).
 * `goal`: what the number of a filon éphémère serves.
 */
function cardText(card: OfferCard, goal: VeinGoal | null): string {
  const def = cardDef(card.card);
  if (!def) return '';
  const e = def.effect;
  const params = cardParams(def, card.value);
  if (e.kind === 'edition') {
    // The same factor for the operators and the extractor.
    params['x'] = factor(EDITION_EFFECTS.extractor?.[e.edition].rate ?? 1);
  } else if (e.kind === 'beacon') {
    params['x'] = factor(beaconFactor(editionOf(card)));
    params['r'] = factor(beaconSpec(e.size ?? 'small').radius);
  } else if (e.kind === 'vein') {
    params['n'] = card.value === undefined ? '' : formatFull(card.value, getLocale());
    params['min'] = Math.round(EPHEMERAL_VEIN.seconds / 60);
    params['goal'] = !goal
      ? ''
      : goal.kind === 'level'
        ? t('card.vein.forLevel', { n: goal.level })
        : t('card.vein.forUpgrade', { track: t(`track.${goal.track}`) });
  }
  return t(def.text, params);
}

/**
 * Copies a card gives of a building that can only be placed a limited number of times (issue
 * 170), or null: a building unlocked for good, a feature or an edition has no count.
 */
export function copiesOf(card: OfferCard): { n: number; label: string } | null {
  const e = cardDef(card.card)?.effect;
  switch (e?.kind) {
    case 'special':
      return {
        n: e.count,
        label: t(e.count === 1 ? 'offer.copies.one' : 'offer.copies.many', { n: e.count }),
      };
    // A pair of teleporters is one copy: the back says it is a pair.
    case 'teleporter':
    case 'beacon':
    case 'vein':
      return { n: 1, label: t('offer.copies.one', { n: 1 }) };
    default:
      return null;
  }
}

/** Genre name on the back of a card: the kind of its effect. */
export function genreLabel(card: OfferCard): string {
  const kind = cardDef(card.card)?.effect.kind;
  return kind ? t(`offer.genre.${kind}`) : '';
}

/** Names on the back of the sorting cards: their title without its genre. */
const BACK_NAME: Readonly<Record<string, MessageKey>> = {
  'sorter-compare': 'card.sorterCompare.short',
  'sorter-multiple': 'card.sorterMultiple.short',
};

/** Name on the back of a card, which never repeats its genre (issue 170). */
function backName(card: OfferCard): string {
  const e = cardDef(card.card)?.effect;
  const short = BACK_NAME[card.card];
  if (short) return t(short);
  if (e?.kind !== 'edition') return cardLabel(card);
  const name = t(`edition.${e.edition}`);
  return name.charAt(0).toLocaleUpperCase(getLocale()) + name.slice(1);
}

/** Everything the screen shows for `offer`, the first pending one. */
export function offerView(
  state: GameState,
  offer: StoredOffer,
  position: { index: number; total: number },
): OfferView {
  const cards = offer.cards.map((card): OfferCardView => {
    const def = cardDef(card.card);
    const params = def ? cardParams(def, card.value) : {};
    const copies = copiesOf(card);
    // Filon éphémère (docs/objets/ephemeral-vein.md): the goal its number serves.
    const goal =
      def?.effect.kind === 'vein' && card.value !== undefined
        ? goalOf(state.seed, card.value, offer.level, state.rules)
        : null;
    const caption = veinRibbon(goal);
    return {
      card,
      icon: def?.icon ?? '',
      name: def ? t(def.title, params) : card.card,
      fullName: cardLabel(card),
      backName: backName(card),
      genre: genreLabel(card),
      effects: editionEffectLines(card),
      text: cardText(card, goal),
      ...(caption ? { caption } : {}),
      ...(copies ? { copies } : {}),
    };
  });
  return {
    level: offer.level,
    palier: offer.palier,
    paliers: Math.max(offer.palier, paliersFor(offer.level).length),
    index: position.index,
    total: position.total,
    intro: !state.helpSeen.includes(OFFER_INTRO_ID),
    cards,
  };
}

/**
 * Position of the offers shown one after the other ("1 / 3"): the levels shown in this
 * series, so the count keeps its total while offers are chosen. A series ends when no offer
 * is left.
 */
export class OfferSeries {
  private readonly shown: number[] = [];

  /** Position of the offer of `level`, with `pending` offers waiting (this one included). */
  position(level: number, pending: number): { index: number; total: number } {
    if (!this.shown.includes(level)) this.shown.push(level);
    const before = this.shown.indexOf(level);
    return { index: before + 1, total: before + pending };
  }

  reset(): void {
    this.shown.length = 0;
  }
}

/** What decides whether the choice screen may open by itself (§4.4). */
export interface OfferGate {
  /** Level of the newest offer waiting, or null when none waits. */
  newest: number | null;
  /**
   * Newest waiting level when the player closed the screen with "Choose later": those offers
   * wait for the badge; a level completed afterwards opens the screen again.
   */
  minimized: number | null;
  /** A dialog is open: menu, tutorial card, end screen, marker editor. */
  modal: boolean;
  /** A press is in progress on the map (belt, zone, paste, move, pan). */
  gesture: boolean;
  /** Missed time is being simulated. */
  catchingUp: boolean;
  /** A tutorial card waits: cards first, then the next offer. */
  tipPending: boolean;
}

export function canOpenOffer(g: OfferGate): boolean {
  return (
    g.newest !== null &&
    g.newest !== g.minimized &&
    !g.modal &&
    !g.gesture &&
    !g.catchingUp &&
    !g.tipPending
  );
}
