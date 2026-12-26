import { START_MAX_EXTRACTION, TRACKS } from '../config/balance';
import { minedValue } from '../config/rules';
import { TUNNEL } from '../config/obstacles';
import type { Edition, SpecialEdition } from '../config/cards';
import type { MessageKey } from '../i18n';
import { type CardArt, cardArt } from '../render/cardArt';
import { offerSize } from '../sim/offers';
import { offerContext } from '../sim/rewards';
import { ownedFilterModes } from '../sim/sorter';
import { isBuildingUnlocked, isFeatureUnlocked, type GameState } from '../sim/state';
import { ownedPairs } from '../sim/teleporter';
import { ownedBeacons } from '../sim/beacon';
import { ownedVeins } from '../sim/vein';
import type { DemoId } from '../tutorial/scenes';

export interface HelpTip {
  id: string;
  title: MessageKey;
  text: MessageKey;
  /** Animated demo of the card; tips without one show `icon` instead. */
  demo?: DemoId;
  icon: string;
  /** Reward card picture shown on the card instead of `icon` (render/cardArt.ts). */
  art?: (s: GameState) => CardArt;
  /** Parameters of `text`, read when the card opens. */
  params?: (s: GameState) => Record<string, string | number>;
  /** The tip is relevant once this holds. */
  when: (s: GameState) => boolean;
}

/** Special buildings obtained, as `[type, edition]` (keys `"type:edition"` of `specials`). */
function ownedSpecials(s: GameState): [string, Edition][] {
  return Object.entries(s.specials).flatMap(([key, n]) => {
    const [type = '', edition = 'base'] = key.split(':');
    return n > 0 ? [[type, edition as Edition] as [string, Edition]] : [];
  });
}

/** An edition card of `edition` obtained, or a special building of that native edition. */
export function ownsEdition(s: GameState, edition: SpecialEdition): boolean {
  return s.editionCards[edition] > 0 || ownedSpecials(s).some(([, e]) => e === edition);
}

/** Tip of an edition: icon only for now (a demo of the Edition tool may come with it). */
function editionTip(edition: SpecialEdition, icon: string): HelpTip {
  return {
    id: `edition.${edition}`,
    title: edition === 'brillante' ? 'card.editionBrillante.title' : 'card.editionLegendaire.title',
    text: edition === 'brillante' ? 'help.edition.brillante' : 'help.edition.legendaire',
    icon,
    art: () => cardArt(`edition:${edition}`, edition),
    when: (s) => ownsEdition(s, edition),
  };
}

/** Tutorial cards, in unlock order (PLAN §7.5). */
export const HELP_TIPS: readonly HelpTip[] = [
  {
    id: 'start',
    title: 'help.title.start',
    text: 'help.start',
    demo: 'start',
    icon: '▣',
    when: () => true,
  },
  {
    id: 'adder',
    title: 'tool.adder',
    text: 'help.adder',
    demo: 'adder',
    icon: '+',
    when: (s) => isBuildingUnlocked(s, 'adder'),
  },
  {
    id: 'upgrades',
    title: 'reward.upgrades',
    text: 'help.upgrades',
    demo: 'upgrades',
    icon: '⇧',
    when: (s) => isFeatureUnlocked(s, 'upgrades'),
  },
  {
    // A value obtained by a card (PLAN-recompenses §4.3). Shows the highest one: on replay
    // the sentence stays true.
    id: 'value',
    title: 'help.title.value',
    text: 'help.value',
    icon: '#',
    art: (s) => cardArt('value', 'base', s.maxExtraction),
    params: (s) => ({ n: s.maxExtraction }),
    when: (s) => s.maxExtraction > minedValue(s.rules.mine, START_MAX_EXTRACTION),
  },
  {
    id: 'bridge',
    title: 'tool.bridge',
    text: 'help.bridge',
    demo: 'bridge',
    icon: '≡',
    when: (s) => isBuildingUnlocked(s, 'bridge'),
  },
  {
    id: 'tunnel',
    title: 'tool.tunnel',
    text: 'help.tunnel',
    demo: 'tunnel',
    icon: '⌒',
    params: () => ({ n: TUNNEL.maxLength }),
    when: (s) => isBuildingUnlocked(s, 'tunnel'),
  },
  {
    id: 'multiplier',
    title: 'tool.multiplier',
    text: 'help.multiplier',
    demo: 'multiplier',
    icon: '×',
    when: (s) => isBuildingUnlocked(s, 'multiplier'),
  },
  {
    id: 'priorities',
    title: 'reward.priorities',
    text: 'help.priorities',
    icon: '◆',
    when: (s) => isFeatureUnlocked(s, 'priorities'),
  },
  {
    id: 'subtractor',
    title: 'tool.subtractor',
    text: 'help.subtractor',
    demo: 'subtractor',
    icon: '−',
    when: (s) => isBuildingUnlocked(s, 'subtractor'),
  },
  {
    id: 'divider',
    title: 'tool.divider',
    text: 'help.divider',
    demo: 'divider',
    icon: '÷',
    when: (s) => isBuildingUnlocked(s, 'divider'),
  },
  {
    id: 'exponent',
    title: 'tool.exponent',
    text: 'help.exponent',
    demo: 'exponent',
    icon: '^',
    when: (s) => isBuildingUnlocked(s, 'exponent'),
  },
  {
    // Inverseur (docs/objets/reverse.md).
    id: 'reverse',
    title: 'tool.reverse',
    text: 'help.reverse',
    icon: '⇆',
    art: () => cardArt('building:reverse', 'base'),
    when: (s) => isBuildingUnlocked(s, 'reverse'),
  },
  {
    // Réducteur (docs/objets/reducer.md).
    id: 'reducer',
    title: 'tool.reducer',
    text: 'help.reducer',
    icon: 'Σ',
    art: () => cardArt('building:reducer', 'base'),
    when: (s) => isBuildingUnlocked(s, 'reducer'),
  },
  {
    // Carré (docs/objets/square.md).
    id: 'square',
    title: 'tool.square',
    text: 'help.square',
    icon: 'x²',
    art: () => cardArt('building:square', 'base'),
    when: (s) => isBuildingUnlocked(s, 'square'),
  },
  {
    // Opposé (docs/objets/negate.md).
    id: 'negate',
    title: 'tool.negate',
    text: 'help.negate',
    icon: '−x',
    art: () => cardArt('building:negate', 'base'),
    when: (s) => isBuildingUnlocked(s, 'negate'),
  },
  {
    id: 'storage',
    title: 'tool.storage',
    text: 'help.storage',
    demo: 'storage',
    icon: '▦',
    when: (s) => isBuildingUnlocked(s, 'storage'),
  },
  {
    // Trieur (docs/objets/sorter.md), then its filter cards.
    id: 'sorter',
    title: 'tool.sorter',
    text: 'help.sorter',
    icon: '⑂',
    art: () => cardArt('building:sorter', 'base'),
    when: (s) => isBuildingUnlocked(s, 'sorter'),
  },
  {
    // Hub satellite (docs/objets/satellite.md).
    id: 'satellite',
    title: 'tool.satellite',
    text: 'help.satellite',
    icon: '◎',
    art: () => cardArt('building:satellite', 'base'),
    when: (s) => isBuildingUnlocked(s, 'satellite'),
  },
  {
    // Brûleur (docs/objets/burner.md).
    id: 'burner',
    title: 'tool.burner',
    text: 'help.burner',
    icon: '△',
    art: () => cardArt('building:burner', 'base'),
    when: (s) => isBuildingUnlocked(s, 'burner'),
  },
  {
    // Téléporteur (docs/objets/teleporter.md).
    id: 'teleporter',
    title: 'tool.teleporter',
    text: 'help.teleporter',
    icon: '◉',
    art: () => cardArt('teleporter:pair', 'base'),
    when: (s) => ownedPairs(s) > 0,
  },
  {
    // Balise (docs/objets/beacon.md).
    id: 'beacon',
    title: 'tool.beacon',
    text: 'help.beacon',
    icon: '◎',
    art: () => cardArt('beacon:beacon', 'base'),
    when: (s) => ownedBeacons(s).length > 0,
  },
  {
    // Grande balise (docs/objets/big-beacon.md).
    id: 'big-beacon',
    title: 'beacon.name.big',
    text: 'help.bigBeacon',
    icon: '◎',
    art: () => cardArt('beacon:big-beacon', 'base'),
    when: (s) => ownedBeacons(s).some((b) => b.size === 'big'),
  },
  {
    // Filon éphémère (docs/objets/ephemeral-vein.md).
    id: 'vein',
    title: 'card.vein.title',
    text: 'help.vein',
    icon: '✦',
    art: () => cardArt('vein:vein', 'base', 622),
    when: (s) => ownedVeins(s).length > 0,
  },
  {
    // Nombres livrés (docs/objets/delivered.md): the panel, with an obsolete number greyed.
    id: 'delivered',
    title: 'card.delivered.title',
    text: 'help.delivered',
    demo: 'delivered',
    icon: '∑',
    when: (s) => isFeatureUnlocked(s, 'delivered'),
  },
  {
    // Origine des nombres (docs/objets/sources.md): a number leads to its building.
    id: 'sources',
    title: 'card.sources.title',
    text: 'help.sources',
    demo: 'sources',
    icon: '∑',
    when: (s) => isFeatureUnlocked(s, 'sources'),
  },
  {
    // Marqueurs (docs/objets/markers.md): a note beside a faraway line, readable from afar.
    id: 'markers',
    title: 'card.markers.title',
    text: 'help.markers',
    demo: 'markers',
    icon: '⚑',
    when: (s) => isFeatureUnlocked(s, 'markers'),
  },
  {
    // Copier-coller (docs/objets/clipboard.md): a line selected, copied, pasted on another 1.
    id: 'clipboard',
    title: 'card.clipboard.title',
    text: 'help.clipboard',
    demo: 'clipboard',
    icon: '⧉',
    when: (s) => isFeatureUnlocked(s, 'clipboard'),
  },
  {
    // Tampon (docs/objets/eraser.md): old numbers wiped off a belt, for a new line.
    id: 'eraser',
    title: 'card.eraser.title',
    text: 'help.eraser',
    demo: 'eraser',
    icon: '▱',
    when: (s) => isFeatureUnlocked(s, 'eraser'),
  },
  {
    // Loupe (docs/objets/magnifier.md): a value leads to its deposits, readable from afar.
    id: 'magnifier',
    title: 'card.magnifier.title',
    text: 'help.magnifier',
    icon: '⌕',
    art: () => cardArt('feature:magnifier', 'base'),
    when: (s) => isFeatureUnlocked(s, 'magnifier'),
  },
  {
    id: 'sorter.compare',
    title: 'card.sorterCompare.title',
    text: 'help.sorter.compare',
    icon: '>',
    art: () => cardArt('filter:gt', 'base'),
    when: (s) => ownedFilterModes(s).includes('gt'),
  },
  {
    id: 'sorter.multiple',
    title: 'card.sorterMultiple.title',
    text: 'help.sorter.multiple',
    icon: '÷',
    art: () => cardArt('filter:mul', 'base'),
    when: (s) => ownedFilterModes(s).includes('mul'),
  },
  {
    id: 'concat',
    title: 'tool.concat',
    text: 'help.concat',
    icon: '‖',
    art: () => cardArt('special:concat', 'base'),
    when: (s) => ownedSpecials(s).some(([type]) => type === 'concat'),
  },
  {
    // Totaliseur (docs/objets/totalizer.md).
    id: 'totalizer',
    title: 'tool.totalizer',
    text: 'help.totalizer',
    icon: '⊞',
    art: () => cardArt('special:totalizer', 'base'),
    when: (s) => ownedSpecials(s).some(([type]) => type === 'totalizer'),
  },
  {
    // Copieur (docs/objets/copier.md).
    id: 'copier',
    title: 'tool.copier',
    text: 'help.copier',
    icon: '⧉',
    art: () => cardArt('special:copier', 'base'),
    when: (s) => ownedSpecials(s).some(([type]) => type === 'copier'),
  },

  // Reward cards (PLAN-recompenses §4.3): after the buildings they apply to.
  {
    id: 'special',
    title: 'help.title.special',
    text: 'help.special',
    icon: '◈',
    art: (s) => {
      const [type, edition] = ownedSpecials(s)[0] ?? ['concat', 'base'];
      return cardArt(`special:${type}`, edition);
    },
    when: (s) => ownedSpecials(s).length > 0,
  },
  editionTip('brillante', 'A+'),
  editionTip('legendaire', 'A++'),
  {
    id: 'passive',
    title: 'help.title.passive',
    text: 'help.passive',
    icon: '↯',
    art: (s) => cardArt(`passive:${s.passives[0] ?? ''}`, 'base'),
    when: (s) => s.passives.length > 0,
  },
  {
    id: 'eventail',
    title: 'card.eventail.title',
    text: 'help.eventail',
    icon: '❖',
    art: () => cardArt('meta:eventail', 'base'),
    params: (s) => ({ n: offerSize(offerContext(s, s.level)) }),
    when: (s) => s.picks.some((p) => p.card === 'eventail' || p.card === 'eventail-2'),
  },
];

/** Relevant tips not yet dismissed, in order. */
export function pendingTips(state: GameState): HelpTip[] {
  return HELP_TIPS.filter((tip) => tip.when(state) && !state.helpSeen.includes(tip.id));
}

/** The next relevant tip not yet dismissed, or null. */
export function nextTip(state: GameState): HelpTip | null {
  return pendingTips(state)[0] ?? null;
}

/** Tips already relevant (for the Help menu). */
export function knownTips(state: GameState): HelpTip[] {
  return HELP_TIPS.filter((tip) => tip.when(state));
}

/** What the card of `tip` shows from the game: its picture and the parameters of its text. */
export function tipContent(
  tip: HelpTip,
  state: GameState,
): { art?: CardArt; params?: Record<string, string | number> } {
  return {
    ...(tip.art ? { art: tip.art(state) } : {}),
    ...(tip.params ? { params: tip.params(state) } : {}),
  };
}

/** `helpSeen` id: the upgrades panel was opened once. */
export const UPGRADES_OPENED_ID = 'upgrades-opened';

/**
 * Keep an eye on the upgrades button (a pulsing circle and a label) once its tutorial card
 * is closed, until the panel is opened for the first time. Not for a player who already
 * bought an upgrade (a game saved before this hint existed).
 */
export function upgradesHint(state: GameState): boolean {
  return (
    state.helpSeen.includes('upgrades') &&
    !state.helpSeen.includes(UPGRADES_OPENED_ID) &&
    TRACKS.every((track) => state.upgrades[track] <= 1)
  );
}

/** Seen once the delivered numbers panel was opened (docs/objets/delivered.md). */
export const DELIVERED_OPENED_ID = 'delivered-opened';

/**
 * Keep an eye on the ∑ button once the Nombres livrés card is won and its tutorial card is
 * closed, until the panel is opened for the first time (as for the upgrades).
 */
export function deliveredHint(state: GameState): boolean {
  return (
    isFeatureUnlocked(state, 'delivered') &&
    state.helpSeen.includes('delivered') &&
    !state.helpSeen.includes(DELIVERED_OPENED_ID)
  );
}

/** Seen once a marker was placed (docs/objets/markers.md). */
export const MARKER_PLACED_ID = 'marker-placed';

/**
 * Keep an eye on the ⚑ button once the Marqueurs card is won and its tutorial card is closed,
 * until the first marker is placed (as for the ∑ panel).
 */
export function markersHint(state: GameState): boolean {
  return (
    isFeatureUnlocked(state, 'markers') &&
    state.helpSeen.includes('markers') &&
    !state.helpSeen.includes(MARKER_PLACED_ID)
  );
}

/** Seen once the Tampon erased a number (docs/objets/eraser.md). */
export const ERASER_USED_ID = 'eraser-used';

/** Keep an eye on the Tampon once its tutorial card is closed, until it is first used. */
export function eraserHint(state: GameState): boolean {
  return (
    isFeatureUnlocked(state, 'eraser') &&
    state.helpSeen.includes('eraser') &&
    !state.helpSeen.includes(ERASER_USED_ID)
  );
}

/** Seen once something was copied or cut (docs/objets/clipboard.md). */
export const CLIPBOARD_USED_ID = 'clipboard-used';

/** Keep an eye on the Sélection tool once the Copier-coller card is closed, until a first copy. */
export function clipboardHint(state: GameState): boolean {
  return (
    isFeatureUnlocked(state, 'clipboard') &&
    state.helpSeen.includes('clipboard') &&
    !state.helpSeen.includes(CLIPBOARD_USED_ID)
  );
}

/** Mark a tip as seen (stored in the game, `helpSeen`). */
export function markSeen(state: GameState, id: string): void {
  if (!state.helpSeen.includes(id)) state.helpSeen.push(id);
}
