/**
 * Reward card catalogue (PLAN-recompenses §3, §5.1). Every card and every offer setting lives
 * here; the draw itself is in `sim/offers.ts`. No card-specific rule is written elsewhere.
 */
import type { MessageKey } from '../i18n';
import { BEACON_EDITION_STEP, MAX_BEACONS, MAX_BIG_BEACONS } from './beacon';
import type { Feature, PlaceableType } from './balance';
import type { BuildingType, SpecialType } from './buildings';
import type { FilterMode } from './sorter';

export type { SpecialType } from './buildings';

export type Edition = 'base' | 'brillante' | 'legendaire';
export type SpecialEdition = Exclude<Edition, 'base'>;
export const EDITIONS: readonly Edition[] = ['base', 'brillante', 'legendaire'];
/** Editions of an edition card (every edition but base). */
export const SPECIAL_EDITIONS: readonly SpecialEdition[] = ['brillante', 'legendaire'];

/** One point of a weight curve: weight `w` at level `level`. */
export interface CurvePoint {
  level: number;
  w: number;
}

export type PassiveId = 'operatorsBoost';
export type MetaId = 'eventail';

export type Prereq =
  | { building: PlaceableType }
  | { feature: Feature }
  /** Extraction cap reached (`maxExtraction ≥ value`). */
  | { value: number }
  /** Card picked at least once. */
  | { card: string }
  /** Offer level reached. */
  | { level: number };

export type CardEffect =
  /** Next extractable value: `maxExtraction` + 1, skipping the forbidden value. */
  | { kind: 'value' }
  | { kind: 'unlock'; building: PlaceableType }
  | { kind: 'feature'; feature: Feature }
  | { kind: 'special'; building: SpecialType; count: number }
  | { kind: 'edition'; edition: SpecialEdition }
  | { kind: 'passive'; id: PassiveId }
  | { kind: 'meta'; id: MetaId }
  /** Filters added to every Trieur (docs/objets/sorter.md). */
  | { kind: 'filter'; modes: readonly FilterMode[] }
  /** One pair of téléporteurs (docs/objets/teleporter.md); read from the picks. */
  | { kind: 'teleporter' }
  /**
   * One numbered balise (docs/objets/beacon.md), read from the picks: its native edition and
   * the number it burns (`value`) are drawn with the offer. `size` 'big': a Grande balise
   * (docs/objets/big-beacon.md).
   */
  | { kind: 'beacon'; size?: 'big' }
  /**
   * One filon éphémère (docs/objets/ephemeral-vein.md), read from the picks: the number it
   * gives (`value`) is drawn with the offer among the numbers something asks for.
   */
  | { kind: 'vein' };

export interface CardDef {
  id: string;
  /**
   * Drawn in the palier offers (PLAN-paliers §3.4). False for the socle, the fil rouge cards
   * every level gives at once: they are never drawn.
   */
  drawable: boolean;
  effect: CardEffect;
  requires?: readonly Prereq[];
  /** First offer level where the card can appear. */
  minLevel?: number;
  /** 1 = unique card; absent = unlimited. */
  maxPicks?: number;
  /** Relative weight curve, interpolated by level (empty only for never-drawn cards). */
  weight: readonly CurvePoint[];
  /**
   * Safety net (PLAN-paliers §3.5): after this many palier offers where the card was
   * available but not offered, it is forced into the next one. Absent = never forced.
   */
  pity?: number;
  /** Help bubble id shown the first time (ui/help.ts). */
  tip?: string;
  /** Icon id read by the offer screen: `kind:name`. */
  icon: string;
  title: MessageKey;
  text: MessageKey;
  /** Placeholder object, removed or replaced in phase 2. */
  placeholder?: boolean;
  /**
   * Cards of one group never share an offer, even when the diversity rule gives way (the
   * Petite and the Grande balise, docs/objets/big-beacon.md).
   */
  exclusiveGroup?: string;
}

/** Palier offer settings (PLAN-paliers §3.4): what each magasin (shop) shows. */
export const OFFERS = {
  /** Cards of an offer without Éventail. */
  baseCards: 2,
  /** Most cards of an offer, Éventail included. */
  maxCards: 4,
  /** Cards of one genre (`effect.kind`) in an offer, while other genres are available. */
  maxPerGenre: 1,
} as const;

/** Native edition odds of a special building (relative weights). */
export const SPECIAL_EDITION_ODDS: Readonly<Record<Edition, number>> = {
  base: 85,
  brillante: 10,
  legendaire: 5,
};

/** How applied editions behave (PLAN-recompenses §3.5). */
export interface EditionRules {
  /** Demolishing a building gives its applied edition card back (else the card is lost). */
  returnOnDemolish: boolean;
  /**
   * "Remove the edition" is offered, and swapping editions gives the old card back (else
   * the old card is lost: editions are permanent, as in Balatro).
   */
  removable: boolean;
}

/** Applied editions: given back on demolish, removable without demolishing (§3.5). */
export const EDITION_RULES: Readonly<EditionRules> = { returnOnDemolish: true, removable: true };

/** Multipliers of an edition. Absent = unchanged. */
export interface EditionEffect {
  /** Operations per second (the cycle gets shorter). */
  speed?: number;
  /** Extractor output. */
  rate?: number;
  /** Balise (docs/objets/beacon.md): acceleration added on top of its tuned `boost`. */
  boost?: number;
}

const operatorEdition = { brillante: { speed: 1.25 }, legendaire: { speed: 1.5 } } as const;

/** Both balise sizes take the same edition steps (docs/objets/big-beacon.md). */
const beaconEdition = {
  brillante: { boost: BEACON_EDITION_STEP.brillante },
  legendaire: { boost: BEACON_EDITION_STEP.legendaire },
} as const;

/** Provisional edition effects by building type (§3.4). Absent = visual only, to be defined. */
export const EDITION_EFFECTS: Partial<
  Record<BuildingType, Readonly<Record<SpecialEdition, EditionEffect>>>
> = {
  adder: operatorEdition,
  multiplier: operatorEdition,
  subtractor: operatorEdition,
  divider: operatorEdition,
  exponent: operatorEdition,
  reverse: operatorEdition,
  reducer: operatorEdition,
  square: operatorEdition,
  negate: operatorEdition,
  extractor: { brillante: { rate: 1.25 }, legendaire: { rate: 1.5 } },
  sorter: operatorEdition,
  concat: operatorEdition,
  totalizer: operatorEdition,
  copier: operatorEdition,
  beacon: beaconEdition,
  'big-beacon': beaconEdition,
};

/**
 * Effect of each passive card. No card gives a passive for now: the placeholder « Opérateurs
 * +5 % » was removed (PLAN-paliers, P6). The genre stays ready for a real passive.
 */
export const PASSIVE_EFFECTS: Readonly<Record<PassiveId, { operatorSpeed: number }>> = {
  operatorsBoost: { operatorSpeed: 1.05 },
};

/** Effect of each meta card on the following offers: cards added per copy picked. */
export const META_EFFECTS: Readonly<Record<MetaId, { extraCards: number }>> = {
  eventail: { extraCards: 1 },
};

/** What a guard can read (a subset of the offer context, see `sim/offers.ts`). */
export interface GuardView {
  level: number;
  maxExtraction: number;
  unlockedBuildings: readonly PlaceableType[];
  unlockedFeatures: readonly Feature[];
}

/** A readable weight rule: when `when` holds, the weight of `cards` is multiplied by `factor`. */
export interface Guard {
  id: string;
  when: (ctx: GuardView) => boolean;
  cards: readonly string[];
  factor: number;
  placeholder?: boolean;
}

/** Weight guards (§3.3). None for now: the mechanism waits for real rules. */
export const GUARDS: readonly Guard[] = [];

const flat = (w: number): readonly CurvePoint[] => [{ level: 1, w }];

/** The catalogue (§3.2). Order matters only for ties in the debug weight table. */
export const CARDS: readonly CardDef[] = [
  {
    id: 'value',
    drawable: false,
    effect: { kind: 'value' },
    weight: [],
    tip: 'value',
    icon: 'value',
    title: 'card.value.title',
    text: 'card.value.text',
  },
  {
    id: 'adder',
    drawable: false,
    effect: { kind: 'unlock', building: 'adder' },
    weight: [],
    tip: 'adder',
    icon: 'building:adder',
    title: 'card.adder.title',
    text: 'card.adder.text',
  },
  {
    id: 'upgrades',
    drawable: false,
    effect: { kind: 'feature', feature: 'upgrades' },
    weight: [],
    tip: 'upgrades',
    icon: 'feature:upgrades',
    title: 'card.upgrades.title',
    text: 'card.upgrades.text',
  },
  {
    id: 'mult',
    drawable: false,
    effect: { kind: 'unlock', building: 'multiplier' },
    requires: [{ building: 'adder' }],
    weight: [],
    tip: 'multiplier',
    icon: 'building:multiplier',
    title: 'card.mult.title',
    text: 'card.mult.text',
  },
  {
    id: 'sub',
    drawable: false,
    effect: { kind: 'unlock', building: 'subtractor' },
    requires: [{ building: 'multiplier' }],
    weight: [],
    tip: 'subtractor',
    icon: 'building:subtractor',
    title: 'card.sub.title',
    text: 'card.sub.text',
  },
  {
    id: 'div',
    drawable: false,
    effect: { kind: 'unlock', building: 'divider' },
    requires: [{ building: 'subtractor' }],
    weight: [],
    tip: 'divider',
    icon: 'building:divider',
    title: 'card.div.title',
    text: 'card.div.text',
  },
  {
    id: 'exp',
    drawable: false,
    effect: { kind: 'unlock', building: 'exponent' },
    requires: [{ building: 'multiplier' }],
    weight: [],
    tip: 'exponent',
    icon: 'building:exponent',
    title: 'card.exp.title',
    text: 'card.exp.text',
  },
  {
    id: 'bridge',
    drawable: false,
    effect: { kind: 'unlock', building: 'bridge' },
    weight: [],
    tip: 'bridge',
    icon: 'building:bridge',
    title: 'card.bridge.title',
    text: 'card.bridge.text',
  },
  {
    id: 'tunnel',
    drawable: false,
    effect: { kind: 'unlock', building: 'tunnel' },
    weight: [],
    tip: 'tunnel',
    icon: 'building:tunnel',
    title: 'card.tunnel.title',
    text: 'card.tunnel.text',
  },
  {
    id: 'priorities',
    drawable: false,
    effect: { kind: 'feature', feature: 'priorities' },
    requires: [{ building: 'bridge' }],
    weight: [],
    tip: 'priorities',
    icon: 'feature:priorities',
    title: 'card.priorities.title',
    text: 'card.priorities.text',
  },
  {
    id: 'storage',
    drawable: false,
    effect: { kind: 'unlock', building: 'storage' },
    requires: [{ level: 12 }],
    weight: [],
    tip: 'storage',
    icon: 'building:storage',
    title: 'card.storage.title',
    text: 'card.storage.text',
  },
  {
    id: 'edition-brillante',
    drawable: true,
    effect: { kind: 'edition', edition: 'brillante' },
    weight: flat(6),
    tip: 'edition.brillante',
    icon: 'edition:brillante',
    title: 'card.editionBrillante.title',
    text: 'card.editionBrillante.text',
  },
  {
    id: 'edition-legendaire',
    drawable: true,
    effect: { kind: 'edition', edition: 'legendaire' },
    weight: flat(2),
    tip: 'edition.legendaire',
    icon: 'edition:legendaire',
    title: 'card.editionLegendaire.title',
    text: 'card.editionLegendaire.text',
  },
  {
    // Concaténateur (docs/objets/concat.md). 3 copies at most (PLAN-paliers, P6).
    id: 'concat',
    drawable: true,
    effect: { kind: 'special', building: 'concat', count: 1 },
    requires: [{ building: 'multiplier' }],
    minLevel: 8,
    maxPicks: 3,
    weight: [
      { level: 8, w: 2 },
      { level: 12, w: 5 },
      { level: 20, w: 5 },
      { level: 30, w: 3 },
    ],
    tip: 'concat',
    icon: 'special:concat',
    title: 'card.concat.title',
    text: 'card.concat.text',
  },
  {
    // Totaliseur (docs/objets/totalizer.md): two copies per pick, four at most. After the ×,
    // which it shortcuts on a single line (five 2 → 10).
    id: 'totalizer',
    drawable: true,
    effect: { kind: 'special', building: 'totalizer', count: 2 },
    requires: [{ building: 'multiplier' }],
    minLevel: 9,
    maxPicks: 2,
    weight: [
      { level: 9, w: 3 },
      { level: 12, w: 5 },
      { level: 24, w: 5 },
      { level: 36, w: 3 },
    ],
    tip: 'totalizer',
    icon: 'special:totalizer',
    title: 'card.totalizer.title',
    text: 'card.totalizer.text',
  },
  {
    // Copieur (docs/objets/copier.md): a limited edition. One copy per pick, two at most,
    // late (its numbers are dear only once the targets are), rare and never forced.
    id: 'copier',
    drawable: true,
    effect: { kind: 'special', building: 'copier', count: 1 },
    requires: [{ building: 'divider' }],
    minLevel: 22,
    maxPicks: 2,
    weight: [
      { level: 22, w: 2 },
      { level: 30, w: 3 },
      { level: 45, w: 3 },
    ],
    tip: 'copier',
    icon: 'special:copier',
    title: 'card.copier.title',
    text: 'card.copier.text',
  },
  {
    // Inverseur (docs/objets/reverse.md): unlocked for good, placed without limit.
    id: 'reverse',
    drawable: true,
    effect: { kind: 'unlock', building: 'reverse' },
    requires: [{ building: 'multiplier' }],
    minLevel: 9,
    maxPicks: 1,
    weight: flat(5),
    tip: 'reverse',
    icon: 'building:reverse',
    title: 'card.reverse.title',
    text: 'card.reverse.text',
  },
  {
    // Réducteur (docs/objets/reducer.md): unlocked for good, once the numbers have several
    // digits worth adding up.
    id: 'reducer',
    drawable: true,
    effect: { kind: 'unlock', building: 'reducer' },
    requires: [{ building: 'multiplier' }],
    minLevel: 16,
    maxPicks: 1,
    weight: flat(5),
    tip: 'reducer',
    icon: 'building:reducer',
    title: 'card.reducer.title',
    text: 'card.reducer.text',
  },
  {
    // Carré (docs/objets/square.md): unlocked for good, before the Exposant (level 21), on the
    // multiplier's track: a square for one item, faster than A ^ 2.
    id: 'square',
    drawable: true,
    effect: { kind: 'unlock', building: 'square' },
    requires: [{ building: 'multiplier' }],
    minLevel: 12,
    maxPicks: 1,
    weight: flat(5),
    tip: 'square',
    icon: 'building:square',
    title: 'card.square.title',
    text: 'card.square.text',
  },
  {
    // Opposé (docs/objets/negate.md): unlocked for good once the subtractor is (level 14), on
    // the adder's track: fed into an adder, a subtraction faster than the subtractor's.
    id: 'negate',
    drawable: true,
    effect: { kind: 'unlock', building: 'negate' },
    requires: [{ building: 'subtractor' }],
    minLevel: 15,
    maxPicks: 1,
    weight: flat(5),
    tip: 'negate',
    icon: 'building:negate',
    title: 'card.negate.title',
    text: 'card.negate.text',
  },
  {
    // Trieur (docs/objets/sorter.md): unlocked for good, with the « = n » filter. From level
    // 13, when the target doubles (82 → 174): before, every line carries a single number.
    id: 'sorter',
    drawable: true,
    effect: { kind: 'unlock', building: 'sorter' },
    minLevel: 13,
    maxPicks: 1,
    weight: flat(6),
    pity: 4,
    tip: 'sorter',
    icon: 'building:sorter',
    title: 'card.sorter.title',
    text: 'card.sorter.text',
  },
  {
    id: 'sorter-compare',
    drawable: true,
    effect: { kind: 'filter', modes: ['gt', 'lt'] },
    requires: [{ card: 'sorter' }],
    minLevel: 15,
    maxPicks: 1,
    weight: flat(5),
    tip: 'sorter.compare',
    icon: 'filter:gt',
    title: 'card.sorterCompare.title',
    text: 'card.sorterCompare.text',
  },
  {
    id: 'sorter-multiple',
    drawable: true,
    effect: { kind: 'filter', modes: ['mul'] },
    // With the ÷: isolate the multiples of k before a ÷ k.
    requires: [{ card: 'sorter' }, { building: 'divider' }],
    minLevel: 18,
    maxPicks: 1,
    weight: flat(4),
    tip: 'sorter.multiple',
    icon: 'filter:mul',
    title: 'card.sorterMultiple.title',
    text: 'card.sorterMultiple.text',
  },
  {
    // Hub satellite (docs/objets/satellite.md): unlocked for good, placed without limit.
    id: 'satellite',
    drawable: true,
    effect: { kind: 'unlock', building: 'satellite' },
    requires: [{ building: 'multiplier' }],
    minLevel: 12,
    maxPicks: 1,
    weight: flat(5),
    pity: 4,
    tip: 'satellite',
    icon: 'building:satellite',
    title: 'card.satellite.title',
    text: 'card.satellite.text',
  },
  {
    // Brûleur (docs/objets/burner.md): unlocked for good with the ÷, whose remainders or
    // quotients often have nowhere to go.
    id: 'burner',
    drawable: true,
    effect: { kind: 'unlock', building: 'burner' },
    requires: [{ building: 'divider' }],
    minLevel: 18,
    maxPicks: 1,
    weight: flat(5),
    pity: 4,
    tip: 'burner',
    icon: 'building:burner',
    title: 'card.burner.title',
    text: 'card.burner.text',
  },
  {
    // Téléporteur (docs/objets/teleporter.md): one pair per pick, five at most, rare.
    id: 'teleporter',
    drawable: true,
    effect: { kind: 'teleporter' },
    minLevel: 18,
    maxPicks: 5,
    weight: [
      { level: 18, w: 3 },
      { level: 26, w: 4 },
      { level: 40, w: 4 },
    ],
    pity: 6,
    tip: 'teleporter',
    icon: 'teleporter:pair',
    title: 'card.teleporter.title',
    text: 'card.teleporter.text',
  },
  {
    // Petite balise (docs/objets/beacon.md): one numbered balise per pick, five balises at
    // most with the Grandes (`isAvailable`).
    id: 'beacon',
    drawable: true,
    effect: { kind: 'beacon' },
    exclusiveGroup: 'beacon',
    requires: [{ building: 'subtractor' }],
    minLevel: 14,
    maxPicks: MAX_BEACONS,
    weight: [
      { level: 14, w: 3 },
      { level: 18, w: 5 },
      { level: 30, w: 5 },
      { level: 40, w: 4 },
    ],
    pity: 6,
    tip: 'beacon',
    icon: 'beacon:beacon',
    title: 'card.beacon.title',
    text: 'card.beacon.text',
  },
  {
    // Grande balise (docs/objets/big-beacon.md): a 3×3 with a wider circle, two at most, in
    // the same five balises as the Petites. Never in the same offer as the Petite.
    id: 'big-beacon',
    drawable: true,
    effect: { kind: 'beacon', size: 'big' },
    exclusiveGroup: 'beacon',
    requires: [{ card: 'beacon' }],
    minLevel: 20,
    maxPicks: MAX_BIG_BEACONS,
    weight: [
      { level: 20, w: 3 },
      { level: 24, w: 6 },
      { level: 30, w: 6 },
      { level: 40, w: 4.5 },
    ],
    tip: 'big-beacon',
    icon: 'beacon:big-beacon',
    title: 'card.bigBeacon.title',
    text: 'card.beacon.text',
  },
  {
    // Filon éphémère (docs/objets/ephemeral-vein.md): one vein per pick, no limit, but the card
    // is not offered while two are held (`isAvailable`).
    id: 'ephemeral-vein',
    drawable: true,
    effect: { kind: 'vein' },
    // Before level 16, two minutes of an extractor finish a level alone.
    minLevel: 16,
    // High: it helps one level at a time, so it has to come back.
    weight: flat(10),
    tip: 'vein',
    icon: 'vein:vein',
    title: 'card.vein.title',
    text: 'card.vein.text',
  },
  {
    // Nombres livrés (docs/objets/delivered.md): the delivered numbers panel (∑, N). Of
    // little use while the factory is small; forced before long, the obsolete lines pile up.
    // From the 1st magasin (level 6): the lines of levels 1 to 5 are already obsolete.
    id: 'delivered',
    drawable: true,
    effect: { kind: 'feature', feature: 'delivered' },
    minLevel: 6,
    maxPicks: 1,
    weight: flat(5),
    pity: 3,
    icon: 'feature:delivered',
    title: 'card.delivered.title',
    text: 'card.delivered.text',
  },
  {
    // Origine des nombres (docs/objets/sources.md): a number of the panel leads to the
    // buildings that make it. Read on the feature, so a panel given by `grant` counts too.
    id: 'sources',
    drawable: true,
    effect: { kind: 'feature', feature: 'sources' },
    requires: [{ feature: 'delivered' }],
    minLevel: 13,
    maxPicks: 1,
    weight: flat(4),
    pity: 5,
    icon: 'feature:sources',
    title: 'card.sources.title',
    text: 'card.sources.text',
  },
  {
    // Marqueurs (docs/objets/markers.md): the marker tool (⚑, B). Of little use while the
    // whole factory fits on screen; offered when the first outposts come (satellites, veins).
    id: 'markers',
    drawable: true,
    effect: { kind: 'feature', feature: 'markers' },
    minLevel: 12,
    maxPicks: 1,
    weight: flat(4),
    pity: 5,
    icon: 'feature:markers',
    title: 'card.markers.title',
    text: 'card.markers.text',
  },
  {
    // Loupe (docs/objets/magnifier.md): find the deposits of one value. Of little use while
    // the new values fit on a readable screen; from level 20 on, the 13 and up never do.
    id: 'magnifier',
    drawable: true,
    effect: { kind: 'feature', feature: 'magnifier' },
    minLevel: 20,
    maxPicks: 1,
    weight: flat(4),
    pity: 5,
    icon: 'feature:magnifier',
    title: 'card.magnifier.title',
    text: 'card.magnifier.text',
  },
  {
    // Copier-coller (docs/objets/clipboard.md): copy, cut, paste and the shared plans. A big
    // comfort, so it comes early (from the 1st magasin, in place of the Trieur) and is forced
    // after 3 offers.
    id: 'clipboard',
    drawable: true,
    effect: { kind: 'feature', feature: 'clipboard' },
    minLevel: 6,
    maxPicks: 1,
    weight: flat(5),
    pity: 3,
    icon: 'feature:clipboard',
    title: 'card.clipboard.title',
    text: 'card.clipboard.text',
  },
  {
    // Tampon (docs/objets/eraser.md): the clear tool (C). Of little use early, when stray
    // numbers all end in the hub; from the ÷ on, outputs can jam (then the storage, level 23).
    id: 'eraser',
    drawable: true,
    effect: { kind: 'feature', feature: 'eraser' },
    minLevel: 18,
    maxPicks: 1,
    weight: flat(4),
    pity: 5,
    icon: 'feature:eraser',
    title: 'card.eraser.title',
    text: 'card.eraser.text',
  },
  {
    // Éventail I and II (PLAN-paliers §3.5): 3 then 4 cards per offer. From the 3rd magasin
    // (level 8, issue 115): the player has seen a few cards, and the pile can fill 3 cards.
    id: 'eventail',
    drawable: true,
    effect: { kind: 'meta', id: 'eventail' },
    minLevel: 8,
    maxPicks: 1,
    weight: flat(8),
    pity: 4,
    tip: 'eventail',
    icon: 'meta:eventail',
    title: 'card.eventail.title',
    text: 'card.eventail.text',
  },
  {
    id: 'eventail-2',
    drawable: true,
    effect: { kind: 'meta', id: 'eventail' },
    requires: [{ card: 'eventail' }],
    minLevel: 12,
    maxPicks: 1,
    weight: flat(6),
    pity: 4,
    tip: 'eventail',
    icon: 'meta:eventail',
    title: 'card.eventail2.title',
    text: 'card.eventail.text',
  },
];
