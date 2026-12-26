/**
 * Simulator and tuner settings (PLAN-objets §3, §4, §5): every constant of the cost model,
 * the default run, the report bands and the balance criteria, in one place. Game code never
 * reads this file. Changing a value here changes every verdict: note why in docs/DECISIONS.md.
 */

/** Default run of `npm run sim` (overridable from the command line). */
export const RUN_DEFAULTS = {
  /** Games per strategy. */
  seeds: 60,
  /** First seed; seeds are `seedOffset`, `seedOffset + 1`, … */
  seedOffset: 1,
  /** Last level played (the offer of this level is not drawn: it plays no level). */
  maxLevel: 60,
} as const;

/** Tuner settings (§5). */
export const TUNER = {
  /** Seeds of the search (each point plays `none`, `object:<id>` and `once:<id>`). */
  seeds: 60,
  seedOffset: 1,
  /** Seeds of the control run, whole catalogue, disjoint from the search seeds. */
  controlSeeds: 60,
  controlSeedOffset: 100_001,
  /** Points of the coarse grid of a knob, log-spaced between its bounds (plus the current value). */
  gridPoints: 9,
  /** Coordinate descent passes over the knobs (stops earlier when nothing improves). */
  passes: 3,
  /** Refinement steps: each one tries the midpoints (in log) around the best value. */
  refineSteps: 2,
  /** Proposed values are rounded to this many significant digits. */
  digits: 2,
  /**
   * Slack preferred on each criterion among the passing points (share of games or of
   * levels): 5 points away from the bounds when possible, against the noise of the seeds.
   */
  safety: 0.05,
} as const;

/**
 * Cost model (§3.2). The level time is `quantity × item cost`, an item cost being the time
 * one item takes when the factory works on the level target only:
 *
 * - an ordinary operation costs `1 / (opsPerSecond × (G + E))`, where `G` is the generic
 *   capacity (`factory`) plus the edition cards (each free card adds the speed gain of the
 *   best operator edition, e.g. 0.5 building for a légendaire), and `E` the limited
 *   buildings performing the same operation (their copies, in buildings of ordinary speed);
 * - an operation only limited buildings perform costs `1 / (copies × opsPerSecond)` on their
 *   own line (the cap `copies × speed / uses per item` of §3.2), and that line works **in
 *   parallel** with the ordinary factory: the best recipe through it is mixed with the best
 *   ordinary recipe, their throughputs adding up (`mixedCost` in `cost.ts`,
 *   docs/objets/concat.md);
 * - a raw item of value v costs `raw.weight × (1 + raw.valuePenalty × (v − 1)) /
 *   (extractor rate × G)` (higher values lie farther from the hub); the extractor rate is
 *   capacity × belt speed at the scheduled upgrade levels.
 *
 * Speeds come from `config/balance.ts` (`operatorSpeed` per track and upgrade level), the
 * passives (`PASSIVE_EFFECTS`), the editions (`EDITION_EFFECTS`) and the tuned `speed` knob.
 */
export const COST = {
  /**
   * Generic capacity `G(L) = base + perLevel × L`, in ordinary buildings working in parallel
   * at level L. It only matters relative to the limited buildings and the edition cards.
   */
  factory: { base: 6, perLevel: 1 },
  raw: { weight: 1, valuePenalty: 0.02 },
  /**
   * Upgrade schedule, identical for every strategy: from `fromLevel` on, the upgrade level of
   * a track is 1 + the number of its base sequence terms (`UPGRADE_SEQUENCES`, extended by
   * the mean growth) at most `reach × reference target` of level `L − lag`. The reference
   * target is the LEVEL_TABLE base target, then the mean infinite growth.
   */
  upgrades: { fromLevel: 3, lag: 1, reach: 1 },
  /**
   * Balises (docs/objets/beacon.md). The model has no factory, so a balise is assumed to
   * cover `share` of the generic capacity, `maxShare` at most for all of them (they do not
   * stack: the best ones first). It gains `G × share × (factor − 1)` and costs the capacity
   * that makes `1 / burnSeconds` items per second of its number. A balise that would cost more
   * than it gives is left unfed (the player would not feed it). `maxShare` 1: with their five
   * balises the player may cover the whole factory (the worst case, 4 are enough).
   * `bigShare`: a Grande balise (docs/objets/big-beacon.md) covers 12 buildings where a Petite
   * covers 8 in a measured factory, so 0.25 × 12 / 8.
   */
  beacon: { share: 0.25, bigShare: 0.375, maxShare: 1 },
  /** The cost table of a tool set is computed up to `margin × target` (cache reuse only). */
  margin: 1.3,
  /** Cached cost tables are dropped beyond this many numbers in total (memory only). */
  cacheNumbers: 12_000_000,
} as const;

/**
 * Reward rhythm of the report (PLAN-paliers §5.4): the target interval between two rewards
 * over a band of levels, and the levels whose cumulated time is shown.
 */
export const RHYTHM = {
  target: { minSeconds: 180, maxSeconds: 240, from: 11, to: 30 },
  milestones: [10, 20, 30],
} as const;

/** Level bands of the report (inclusive). The last one ends at the max level. */
export const BAND_SIZE = 10;

/** Thresholds of the three criteria of §4. */
export interface CriteriaThresholds {
  /**
   * 1. Not essential: at least `games` of the games never stay more than `maxRun` levels in
   * a row with an index under `below`.
   */
  essential: { below: number; maxRun: number; games: number };
  /**
   * 2. Not useless: the median over the games of the share of the levels after the first
   * pick with an index under `below` is at least `levels`.
   */
  useful: { below: number; levels: number };
  /**
   * 3. Visible: offered at least once before the benchmark level in `min` to `max` of the
   * games. `max` = 1: a floor only (PLAN-paliers, P6: with frequent offers and a small
   * catalogue, every object is seen early; criterion 4 now guards against too often).
   */
  visible: { min: number; max: number };
  /**
   * 4. Not invasive (PLAN-paliers §5.3): the median over the games of the share of the offers
   * showing it, among those drawn while it was available, is at most `max`.
   */
  invasive: { max: number };
}

export const CRITERIA: CriteriaThresholds = {
  essential: { below: 0.5, maxRun: 3, games: 0.9 },
  useful: { below: 1, levels: 1 / 3 },
  visible: { min: 0.5, max: 1 },
  invasive: { max: 0.4 },
};

/**
 * Effects the cost model cannot see, by card id, with the reason shown in the report: their
 * criterion 2 is "n/a". A new card whose effect changes no item cost goes here, argued in
 * its sheet.
 */
export const UNMODELED: Readonly<Record<string, string>> = {
  bridge: 'un pont ne calcule rien',
  priorities: 'les priorités ne changent aucun coût',
  storage: 'un stockage ne calcule rien',
  eventail: 'la carte d’offre en plus ne change aucun coût',
  'eventail-2': 'la carte d’offre en plus ne change aucun coût',
  sorter: 'le modèle ne simule ni tapis mélangés ni boucles : un Trieur ne change aucun coût',
  'sorter-compare': 'un filtre de Trieur ne change aucun coût dans le modèle',
  'sorter-multiple': 'un filtre de Trieur ne change aucun coût dans le modèle',
  satellite: 'le modèle ne simule ni tapis ni distances : un hub satellite ne change aucun coût',
  teleporter: 'le modèle ne simule ni tapis ni distances : un téléporteur ne change aucun coût',
  burner:
    'le modèle ne simule ni tapis ni sorties bloquées : un Brûleur (qui détruit les nombres inutiles) ne change aucun coût',
  reducer:
    'Σ m = n demande un m bien plus grand que n : le Réducteur recycle des sorties perdues, et le modèle ne simule pas de sorties perdues',
  negate:
    'le modèle ne fait une soustraction qu’en dernière étape, en retirant une valeur extraite : elle n’y sert presque jamais (0 à 1 % des recettes), et l’Opposé (une soustraction plus rapide) n’y change rien. Le modèle est à revoir (docs/objets/negate.md)',
  totalizer:
    'N × v demande N items de v pour un seul n, ce qu’un indice ne sait pas dire : le gain du Totaliseur (une seule ligne d’entrée au lieu de deux) tient au plan de l’usine, que le modèle ne simule pas',
  delivered: 'un panneau d’information : il montre les nombres livrés, il ne change aucun coût',
  sources:
    'une aide pour retrouver une ligne dans l’usine : le modèle ne simule pas d’usine, elle ne change aucun coût',
  markers:
    'une note posée sur une case pour retrouver une ligne : le modèle ne simule pas d’usine, elle ne change aucun coût',
  magnifier:
    'une aide pour trouver un gisement sur la carte : le modèle ne simule pas de carte, elle ne change aucun coût',
  clipboard:
    'un confort de construction (copier, couper, coller) : le modèle ne simule pas d’usine, il ne change aucun coût',
  eraser:
    'un outil qui efface les nombres d’une zone : le modèle ne simule ni tapis ni nombres bloqués, il ne change aucun coût',
};

/**
 * Noise margin of the tuner: `max(minPoints, standardErrors × √(p(1 − p) / n))`, n being the
 * games behind a measure.
 * - A criterion of another object that flips from pass to fail is a regression only if its
 *   measure moved by more than the margin (p = mean of the two measures); a smaller flip is
 *   shown "à surveiller" and blocks nothing.
 * - The tuned object passes the control run if every failing criterion misses its threshold
 *   by at most the margin (p = its measure); shown "à surveiller" too.
 */
export const NOISE = { minPoints: 0.07, standardErrors: 2 } as const;

/** Per-object overrides of the thresholds, argued in the object's sheet (`docs/objets/`). */
export const CRITERIA_OVERRIDES: Readonly<
  Record<string, { [K in keyof CriteriaThresholds]?: Partial<CriteriaThresholds[K]> }>
> = {};

/**
 * Consumables, whose criterion 2 is measured on the `object:<id>` run instead of `once:<id>`:
 * one copy helps a single level, so "a third of the levels after the first pick" could only
 * fail. Argued in each sheet.
 */
export const USEFUL_ON_OBJECT_RUN: ReadonlySet<string> = new Set([
  // Filon éphémère (docs/objets/ephemeral-vein.md): one vein gives what an extractor does in 2 minutes.
  'ephemeral-vein',
]);

/**
 * Benchmark level of an object (criterion 3), from its sheet. Without one: the level whose
 * natural reward is the card (LEVEL_TABLE), else `DEFAULT_BENCHMARK`.
 */
export const BENCHMARK_LEVELS: Readonly<Record<string, number>> = {
  // Trieur (docs/objets/sorter.md): seen early, its filters later.
  sorter: 12,
  'sorter-compare': 18,
  'sorter-multiple': 22,
  // Hub satellite (docs/objets/satellite.md).
  satellite: 18,
  // Téléporteur (docs/objets/teleporter.md).
  teleporter: 24,
  // Balise (docs/objets/beacon.md).
  beacon: 20,
  // Grande balise (docs/objets/big-beacon.md): from level 20, after a Petite.
  'big-beacon': 26,
  // Réducteur (docs/objets/reducer.md): offered from level 16.
  reducer: 22,
  // Carré (docs/objets/square.md): offered from level 12.
  square: 18,
  // Opposé (docs/objets/negate.md): offered from level 15, after the subtractor.
  negate: 20,
  // Filon éphémère (docs/objets/ephemeral-vein.md): offered from level 12.
  'ephemeral-vein': 18,
  // Totaliseur (docs/objets/totalizer.md): offered from level 9.
  totalizer: 16,
  // Brûleur (docs/objets/burner.md): offered from level 18, with the ÷.
  burner: 22,
  // Copieur (docs/objets/copier.md): a late limited edition, offered from level 22.
  copier: 30,
  // Nombres livrés (docs/objets/delivered.md): offered from level 8, forced after 3 offers.
  delivered: 12,
  // Origine des nombres (docs/objets/sources.md): after the panel, offered from level 13.
  sources: 18,
  // Marqueurs (docs/objets/markers.md): offered from level 12, forced after 5 offers.
  markers: 16,
  // Loupe (docs/objets/magnifier.md): offered from level 20, forced after 5 offers.
  magnifier: 25,
  // Copier-coller (docs/objets/clipboard.md): offered from level 8, forced after 3 offers.
  clipboard: 14,
  // Tampon (docs/objets/eraser.md): offered from level 18, forced after 5 offers.
  eraser: 24,
};
export const DEFAULT_BENCHMARK = 15;

/** Index comparisons ignore differences below this (floating point noise). */
export const INDEX_EPSILON = 1e-9;

/** Folder of the JSON reports (git-ignored). */
export const REPORT_DIR = 'sim-reports';
