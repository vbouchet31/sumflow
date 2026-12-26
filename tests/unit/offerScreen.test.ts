import { afterEach, describe, expect, it } from 'vitest';
import { CARDS, EDITION_EFFECTS } from '../../src/config/cards';
import { setLocale, t } from '../../src/i18n';
import { formatFull } from '../../src/core/format';
import { cardArt } from '../../src/render/cardArt';
import { veinCandidates } from '../../src/sim/vein';
import type { OfferCard } from '../../src/sim/offers';
import { ensureOffer, setLevel } from '../../src/sim/progression';
import { createInitialState, type GameState, type StoredOffer } from '../../src/sim/state';
import { markSeen } from '../../src/ui/help';
import {
  canOpenOffer,
  editionEffectLines,
  copiesOf,
  OFFER_INTRO_ID,
  type OfferGate,
  OfferSeries,
  offerView,
  genreLabel,
} from '../../src/ui/offerInfo';

/** A game whose level 3 is complete: its offer waits. */
/** Level 6 with its palier offer waiting. */
function withOffer(): GameState {
  const s = createInitialState(42);
  setLevel(s, 6);
  s.pendingOffers.push({ level: 6, palier: 1 });
  return s;
}

afterEach(() => setLocale('fr'));

describe('when the choice screen opens by itself (PLAN-recompenses §4.4)', () => {
  const open: OfferGate = {
    newest: 3,
    minimized: null,
    modal: false,
    gesture: false,
    catchingUp: false,
    tipPending: false,
  };

  it('opens with an offer waiting and nothing in the way', () => {
    expect(canOpenOffer(open)).toBe(true);
  });

  it('waits for dialogs, gestures, the catch-up and tutorial cards', () => {
    expect(canOpenOffer({ ...open, newest: null })).toBe(false);
    expect(canOpenOffer({ ...open, modal: true })).toBe(false);
    expect(canOpenOffer({ ...open, gesture: true })).toBe(false);
    expect(canOpenOffer({ ...open, catchingUp: true })).toBe(false);
    expect(canOpenOffer({ ...open, tipPending: true })).toBe(false);
  });

  it('a minimized offer does not come back by itself, a level completed afterwards does', () => {
    expect(canOpenOffer({ ...open, minimized: 3 })).toBe(false);
    expect(canOpenOffer({ ...open, newest: 4, minimized: 3 })).toBe(true);
  });
});

describe('position of the offer ("1 / 2")', () => {
  it('keeps its total while the offers are chosen, and restarts after the last', () => {
    const series = new OfferSeries();
    expect(series.position(3, 2)).toEqual({ index: 1, total: 2 });
    expect(series.position(3, 2)).toEqual({ index: 1, total: 2 }); // shown again
    expect(series.position(4, 1)).toEqual({ index: 2, total: 2 });
    // A level completed meanwhile joins the series.
    expect(series.position(4, 2)).toEqual({ index: 2, total: 3 });
    series.reset();
    expect(series.position(9, 1)).toEqual({ index: 1, total: 1 });
  });
});

describe('the back of a card', () => {
  it('counts the copies of limited buildings only', () => {
    const label = (card: string): string | undefined => copiesOf({ card, edition: 'base' })?.label;
    expect(copiesOf({ card: 'totalizer', edition: 'base' })).toEqual({
      n: 2,
      label: '2 exemplaires',
    });
    expect(label('concat')).toBe('1 exemplaire');
    expect(label('copier')).toBe('1 exemplaire');
    expect(label('teleporter')).toBe('1 exemplaire');
    expect(label('beacon')).toBe('1 exemplaire');
    expect(label('big-beacon')).toBe('1 exemplaire');
    expect(label('ephemeral-vein')).toBe('1 exemplaire');
    // Placed without limit, or not a building.
    for (const id of ['burner', 'sorter', 'eraser', 'sorter-compare', 'eventail'])
      expect(copiesOf({ card: id, edition: 'base' }), id).toBeNull();
    expect(copiesOf({ card: 'edition-brillante', edition: 'brillante' })).toBeNull();
    setLocale('en');
    expect(label('totalizer')).toBe('2 copies');
  });

  it('lists the effect of a native edition on a special building only', () => {
    expect(editionEffectLines({ card: 'concat', edition: 'brillante' })).toEqual([
      'Vitesse × 1,25',
    ]);
    expect(editionEffectLines({ card: 'concat', edition: 'base' })).toEqual([]);
    expect(editionEffectLines({ card: 'mult', edition: 'base' })).toEqual([]);
    expect(editionEffectLines({ card: 'edition-legendaire', edition: 'legendaire' })).toEqual([]);
    expect(editionEffectLines({ card: 'beacon', edition: 'legendaire', value: 112 })).toEqual([]);
    setLocale('en');
    expect(editionEffectLines({ card: 'concat', edition: 'legendaire' })).toEqual(['Speed × 1.5']);
  });

  it('every shop card has something in bold, and no keyboard shortcut (issue 170)', () => {
    for (const locale of ['fr', 'en'] as const) {
      setLocale(locale);
      for (const def of CARDS.filter((c) => c.drawable)) {
        const text = t(def.text);
        expect(text.split('**').length, def.id).toBeGreaterThanOrEqual(3);
        expect(text.split('**').length % 2, def.id).toBe(1); // every ** is closed
        expect(text, def.id).not.toMatch(/\btouche\b|\bkey\b/i);
      }
    }
  });

  it('says editions, balises and veins in one sentence, their numbers read from the config', () => {
    const s = withOffer();
    const text = (card: OfferCard, level = 6): string =>
      (
        offerView(s, { level, palier: 1, cards: [card] }, { index: 1, total: 1 }).cards[0]?.text ??
        ''
      ).replaceAll(/\s/g, ' ');
    expect(text({ card: 'edition-brillante', edition: 'brillante' })).toBe(
      'Applique une accélération **× 1,25** à un opérateur ou un extracteur.',
    );
    expect(text({ card: 'edition-legendaire', edition: 'legendaire' })).toContain('**× 1,5**');
    // One factor in the sentence: every operator and the extractor share it.
    for (const edition of ['brillante', 'legendaire'] as const) {
      const rate = EDITION_EFFECTS.extractor?.[edition].rate;
      for (const byEdition of Object.values(EDITION_EFFECTS)) {
        const speed = byEdition[edition].speed;
        if (speed !== undefined) expect(speed).toBe(rate);
      }
    }
    expect(text({ card: 'beacon', edition: 'base', value: 112 })).toBe(
      'Applique une accélération **× 1,5** aux opérateurs et extracteurs dans un rayon de **5 cases** tant qu’elle reçoit des **112**.',
    );
    // The Grande balise reaches further, a native edition is stronger.
    expect(text({ card: 'big-beacon', edition: 'legendaire', value: 745 })).toBe(
      'Applique une accélération **× 2** aux opérateurs et extracteurs dans un rayon de **7,5 cases** tant qu’elle reçoit des **745**.',
    );
    // The two kinds of goals of a vein, among those the game can offer.
    setLevel(s, 18);
    const seen = new Set<string>();
    for (const { value, goal } of veinCandidates(s)) {
      const about =
        goal.kind === 'level'
          ? `niveau ${goal.level}`
          : `l’amélioration ${t(`track.${goal.track}`)}`;
      const n = formatFull(value, 'fr').replaceAll(/\s/g, ' ');
      const of = goal.kind === 'level' ? 'du' : 'de';
      expect(text({ card: 'ephemeral-vein', edition: 'base', value }, 18)).toBe(
        `Génère des **${n}** (objectif ${of} ${about}) pendant **2 minutes**.`,
      );
      seen.add(goal.kind);
    }
    expect([...seen].sort()).toEqual(['level', 'upgrade']);
    // A number nothing asks for: no goal in the sentence.
    expect(text({ card: 'ephemeral-vein', edition: 'base', value: 1_000_003 }, 17)).toBe(
      'Génère des **1 000 003** pendant **2 minutes**.',
    );
  });

  it('names the genre of the card', () => {
    // Every building says so, limited or not: the pill of copies tells them apart (issue 170).
    for (const card of ['concat', 'teleporter', 'beacon', 'big-beacon', 'sorter'])
      expect(genreLabel({ card, edition: 'base' }), card).toBe('Bâtiment');
    expect(genreLabel({ card: 'edition-brillante', edition: 'brillante' })).toBe('Édition');
    expect(genreLabel({ card: 'eventail-2', edition: 'base' })).toBe('Magasin');
    setLocale('en');
    expect(genreLabel({ card: 'concat', edition: 'base' })).toBe('Building');
  });
});

describe('offer view', () => {
  it('shows the cards of the stored offer, the intro line until it was seen', () => {
    const s = withOffer();
    const offer = ensureOffer(s) as StoredOffer;
    const view = offerView(s, offer, { index: 1, total: 1 });
    expect(view).toMatchObject({ level: 6, palier: 1, paliers: 1 });
    expect(view.intro).toBe(true);
    expect(view.cards.map((c) => c.card)).toEqual(offer.cards);
    const legendary = offerView(
      s,
      { ...offer, cards: [{ card: 'edition-legendaire', edition: 'legendaire' }] },
      { index: 1, total: 1 },
    ).cards[0];
    expect(legendary?.name).toBe('Édition légendaire');
    expect(legendary?.genre).toBe('Édition');
    markSeen(s, OFFER_INTRO_ID);
    expect(offerView(s, offer, { index: 1, total: 1 }).intro).toBe(false);
  });

  it('the back keeps the genre, the name and the text only', () => {
    const s = withOffer();
    const offer = ensureOffer(s) as StoredOffer;
    const [eraser] = offerView(
      s,
      { ...offer, cards: [{ card: 'eraser', edition: 'base' }] },
      { index: 1, total: 1 },
    ).cards;
    expect(eraser).toMatchObject({
      genre: 'Fonction',
      fullName: 'Tampon',
      backName: 'Tampon',
      text: 'Efface **tous les nombres** d’une zone, sans rien démolir.',
      effects: [],
    });
  });

  it('an Édition card does not repeat its genre in its name on the back (issue 170)', () => {
    const s = withOffer();
    const card: OfferCard = { card: 'edition-brillante', edition: 'brillante' };
    const view = (): unknown =>
      offerView(s, { level: 6, palier: 1, cards: [card] }, { index: 1, total: 1 }).cards[0];
    expect(view()).toMatchObject({
      name: 'Édition brillante',
      genre: 'Édition',
      backName: 'Brillante',
    });
    setLocale('en');
    expect(view()).toMatchObject({ name: 'Shiny edition', genre: 'Edition', backName: 'Shiny' });
  });

  it('a sorting card does not repeat its genre on the back (issue 170)', () => {
    const s = withOffer();
    const cards = ['sorter-compare', 'sorter-multiple'].map((card) => ({
      card,
      edition: 'base' as const,
    }));
    const view = offerView(s, { level: 6, palier: 1, cards }, { index: 1, total: 1 });
    expect(view.cards.map((c) => [c.name, c.genre, c.backName])).toEqual([
      ['Tri : comparer', 'Tri', 'Comparer'],
      ['Tri : multiples', 'Tri', 'Multiples'],
    ]);
  });

  it('no card says its limit or its lack of one on its back (issue 170)', () => {
    const s = withOffer();
    const offer = ensureOffer(s) as StoredOffer;
    for (const locale of ['fr', 'en'] as const) {
      setLocale(locale);
      const { cards } = offerView(
        s,
        { ...offer, cards: CARDS.map((c) => ({ card: c.id, edition: 'base' as const })) },
        { index: 1, total: 1 },
      );
      for (const c of cards) {
        expect(c.text, c.card.card).not.toMatch(
          /sans limite(?! de distance)|dans la partie|without limit|no limit/,
        );
      }
    }
  });

  it('the front of a special building shows its name, the back its edition', () => {
    const s = withOffer();
    const offer: StoredOffer = {
      level: 3,
      palier: 1,
      cards: [{ card: 'concat', edition: 'legendaire' }],
    };
    const [card] = offerView(s, offer, { index: 1, total: 1 }).cards;
    expect(card?.name).toBe('Concaténateur');
    expect(card?.fullName).toBe('Concaténateur (légendaire)');
  });
});

describe('card pictures', () => {
  it('every card of the catalogue has a picture', () => {
    for (const def of CARDS) expect(cardArt(def.icon, 'base', 2).kind).not.toBe('unknown');
  });

  it('buildings in their edition, values, chalk sticks and icons', () => {
    expect(cardArt('building:multiplier', 'base')).toEqual({
      kind: 'building',
      tool: 'multiplier',
      edition: 'base',
    });
    expect(cardArt('special:concat', 'legendaire')).toEqual({
      kind: 'building',
      tool: 'concat',
      edition: 'legendaire',
    });
    expect(cardArt('value', 'base', 11)).toEqual({ kind: 'value', value: 11 });
    expect(cardArt('edition:brillante', 'brillante')).toEqual({
      kind: 'edition',
      edition: 'brillante',
    });
    expect(cardArt('feature:priorities', 'base').kind).toBe('building');
    expect(cardArt('feature:upgrades', 'base').kind).toBe('upgrades');
    expect(cardArt('meta:eventail', 'base').kind).toBe('eventail');
    expect(cardArt('building:nope', 'base').kind).toBe('unknown');
  });
});
