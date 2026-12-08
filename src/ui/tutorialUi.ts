import { formatFull } from '../core/format';
import { getLocale, type MessageKey, t } from '../i18n';
import { isFeatureUnlocked } from '../sim/state';
import { trackValue } from '../sim/upgrades';
import type { DemoScript } from '../tutorial/script';
import { type Pt, UI_POINTS, UI_STAGE } from '../tutorial/scenes';
import { deliveredRows } from './deliveredRows';
import { el } from './dom';

const SVG = 'http://www.w3.org/2000/svg';

/** Glyphs of the game's top bar, in order (it is aligned on the right). */
const BAR_GLYPHS = ['❚❚', '⌂', '⚑', '∑', '☰', '⇧', '⋮'] as const;
type BarGlyph = (typeof BAR_GLYPHS)[number];

/**
 * The chalk circle drawn around a button of the bar (hand made, slightly off), drawn here
 * around `RING_CENTRE` and moved onto the button it shows.
 */
const RING_PATH =
  'M 490 9 C 497 20, 488 36, 474 36 C 458 36, 451 22, 458 12 C 464 4, 482 2, 491 11 C 493 14, 493 17, 492 20';
const RING_CENTRE: Pt = UI_POINTS.upgrades;

/** Sparks around the bought button, one per direction. */
const SPARKS = 8;

function svg(name: string, attrs: Record<string, string>): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

/** The chalk circle around the button at `at`. */
function ring(at: Pt): SVGElement {
  const node = svg('svg', { class: 'tut-ui-ring', viewBox: `0 0 ${UI_STAGE.w} ${UI_STAGE.h}` });
  const dx = at.x - RING_CENTRE.x;
  const dy = at.y - RING_CENTRE.y;
  node.append(
    svg('path', { d: RING_PATH, pathLength: '100', transform: `translate(${dx} ${dy})` }),
  );
  return node;
}

/** The top bar: `glyphs` in order, `own` the buttons the overlay animates. */
function topBar(
  glyphs: readonly BarGlyph[],
  own: Partial<Record<BarGlyph, HTMLElement>>,
): HTMLElement {
  const bar = el('div', 'tut-ui-bar');
  for (const glyph of glyphs) {
    const button = own[glyph] ?? el('span', 'tut-ui-btn');
    button.prepend(glyph);
    bar.append(button);
  }
  return bar;
}

/** The pointer of the picture: a finger or a mouse arrow (CSS shows one). */
function fillPointer(pointer: HTMLElement): void {
  pointer.replaceChildren(el('span', 'tut-ui-finger'), el('span', 'tut-ui-click'));
  const arrow = svg('svg', { class: 'tut-ui-arrow', viewBox: '0 0 16 24' });
  arrow.append(
    svg('path', {
      d: 'M0 0 L0 18 L4.5 13.5 L8 21 L11 19.5 L7.5 12.5 L13 12.5 Z',
      fill: '#fff',
      stroke: '#26332b',
      'stroke-width': '1.5',
      'stroke-linejoin': 'round',
    }),
  );
  pointer.append(arrow);
}

/** Size and place a picture of `UI_STAGE` units in a stage of `w` × `h` pixels. */
function fitStage(element: HTMLElement, w: number, h: number): void {
  const scale = Math.min(w / UI_STAGE.w, h / UI_STAGE.h);
  const style = element.style;
  style.width = `${UI_STAGE.w}px`;
  style.height = `${UI_STAGE.h}px`;
  style.left = `${(w - UI_STAGE.w * scale) / 2}px`;
  style.top = `${(h - UI_STAGE.h * scale) / 2}px`;
  style.transform = `scale(${scale})`;
}

/** The pointer where the script puts it, and the fade of the loop. */
function showPointer(
  element: HTMLElement,
  pointerEl: HTMLElement,
  script: DemoScript,
  fade: number,
): void {
  const { pointer } = script;
  element.classList.toggle('is-down', pointer.pressed);
  pointerEl.style.opacity = pointer.visible ? '1' : '0';
  pointerEl.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
  element.style.opacity = String(1 - Math.min(1, Math.max(0, fade)));
}

/** What the demo view needs from the picture of the interface drawn over a `ui` scene. */
export interface DemoOverlay {
  readonly element: HTMLElement;
  reset(script: DemoScript, options: { touch: boolean; still: boolean }): void;
  fit(w: number, h: number): void;
  update(script: DemoScript, fade: number): void;
}

function unit(level: number): string {
  const v = trackValue('belt', level);
  return t('upg.unitBelt', { v: v.toLocaleString(getLocale(), { maximumFractionDigits: 3 }) });
}

/**
 * The game's interface as drawn over the upgrades demo: the top bar with its green dot,
 * the upgrades panel with its belt and extractor rows, a chalk circle that shows where to
 * look, and the pointer. It is a small picture, laid out in `UI_STAGE` units (scaled to the
 * stage) with the numbers of `UI_POINTS`; every state comes from the `DemoScript`, which
 * plays the real purchase. Its texts are the game's own.
 */
export class UpgradesOverlay implements DemoOverlay {
  readonly element = el('div', 'tut-ui');
  private readonly pointer = el('div', 'tut-ui-ptr');
  private readonly rowTitle = el('span', 'tut-ui-rt');
  private readonly rowEffect = el('span', 'tut-ui-re');
  private readonly rowReqs = el('div', 'tut-ui-reqs');
  private readonly buyButton = el('div', 'tut-ui-buy', t('upg.buy'));
  private readonly closeButton = el('span', 'tut-ui-x', '×');
  private readonly row = el('div', 'tut-ui-row');
  private readonly toast = el('div', 'tut-ui-toast');
  private readonly speedBoard = el('div', 'tut-ui-speed');
  private rowKey = '';
  private bought = false;
  /** The panel was opened: the chalk circle has done its job. */
  private used = false;
  private readonly upgradesButton = el('span', 'tut-ui-btn');

  constructor() {
    this.element.setAttribute('aria-hidden', 'true');
  }

  /** Start from the beginning for a new loop of `script` (the CSS animations start again). */
  reset(script: DemoScript, options: { touch: boolean; still: boolean }): void {
    this.rowKey = '';
    this.bought = false;
    this.used = false;
    this.row.className = 'tut-ui-row';
    this.toast.className = 'tut-ui-toast';
    this.closeButton.className = 'tut-ui-x';
    this.upgradesButton.className = 'tut-ui-btn';
    this.element.className = 'tut-ui';
    this.element.classList.toggle('is-touch', options.touch);
    this.element.classList.toggle('is-still', options.still);

    const chip = el(
      'div',
      'tut-ui-chip',
      el('span', 'tut-ui-chip-icon', '⇧'),
      el('span', undefined, t('upg.title')),
    );

    // Level 2: the ∑ button comes later, with its card.
    this.upgradesButton.replaceChildren(el('span', 'tut-ui-dot'));
    const bar = topBar(
      BAR_GLYPHS.filter((g) => g !== '∑'),
      { '⇧': this.upgradesButton },
    );

    this.row.replaceChildren(
      el('div', 'tut-ui-rh', this.rowTitle, this.rowEffect),
      this.rowReqs,
      this.buyButton,
      ...Array.from({ length: SPARKS }, (_, i) => {
        const spark = el('span', 'tut-ui-spark');
        spark.style.setProperty('--a', `${(360 / SPARKS) * i + 12}deg`);
        return spark;
      }),
    );
    this.buyButton.className = 'tut-ui-buy';
    const extractor = script.world.state.upgradeReqs.extractor;
    const panel = el(
      'div',
      'tut-ui-panel',
      el('div', 'tut-ui-ph', el('h4', undefined, t('upg.title')), this.closeButton),
      this.row,
      el(
        'div',
        'tut-ui-row',
        el(
          'div',
          'tut-ui-rh',
          el(
            'span',
            'tut-ui-rt',
            `${t('track.extractor')} · ${t('upg.level', { n: script.world.state.upgrades.extractor })}`,
          ),
          el('span', 'tut-ui-re', t('upg.unitExtractor', { v: trackValue('extractor', 1) })),
        ),
        this.requirements(extractor),
        el('div', 'tut-ui-buy is-off', t('upg.buy')),
      ),
    );

    this.toast.textContent = '';
    this.speedBoard.replaceChildren(
      el('small', undefined, t('tut.up.speed')),
      el('div', 'tut-ui-nums', el('s', undefined, unit(1)), ' → ', el('u', undefined, unit(2))),
    );

    fillPointer(this.pointer);
    this.element.replaceChildren(
      ring(UI_POINTS.upgrades),
      chip,
      bar,
      this.speedBoard,
      panel,
      this.toast,
      this.pointer,
    );
    this.update(script, 0);
  }

  /** Size and place the picture in a stage of `w` × `h` pixels. */
  fit(w: number, h: number): void {
    fitStage(this.element, w, h);
  }

  /** Show the state of `script`; `fade` is the share of the loop's fade to the background. */
  update(script: DemoScript, fade: number): void {
    const { ui } = script;
    const state = script.world.state;
    const list = this.element.classList;
    list.toggle('has-badge', ui.badge);
    list.toggle('is-open', ui.panel);
    list.toggle('is-result', ui.result);
    this.upgradesButton.classList.toggle('is-pressed', ui.pressed === 'upgrades');
    this.buyButton.classList.toggle('is-pressed', ui.pressed === 'buy');
    this.closeButton.classList.toggle('is-pressed', ui.pressed === 'close');
    // Sparks and the level toast play once, when the upgrade is bought.
    if (ui.bought && !this.bought) {
      this.bought = true;
      this.toast.textContent = t('tut.up.levelUp', { n: state.upgrades.belt });
      this.row.classList.add('is-bought');
      this.toast.classList.add('is-pop');
    }
    const level = state.upgrades.belt;
    const reqs = state.upgradeReqs.belt;
    if (ui.panel) this.used = true;
    list.toggle('is-used', this.used);
    const key = `${level}|${ui.bought}|${reqs.map((r) => `${r.delivered}/${r.required}`).join()}|${getLocale()}`;
    if (key !== this.rowKey) {
      this.rowKey = key;
      this.rowTitle.textContent = `${t('track.belt')} · ${t('upg.level', { n: level })}`;
      this.rowEffect.textContent = `${unit(level)} → ${unit(level + 1)}`;
      this.rowReqs.replaceChildren(...this.requirements(reqs).childNodes);
      this.buyButton.classList.toggle('is-off', ui.bought);
    }
    showPointer(this.element, this.pointer, script, fade);
  }

  /**
   * The first requirement bar of a track, like the panel's rows. Only one: the picture is
   * small and its rows must keep their places, where the pointer clicks.
   */
  private requirements(
    reqs: readonly { value: number; required: number; delivered: number }[],
  ): HTMLElement {
    const loc = getLocale();
    return el(
      'div',
      'tut-ui-reqs',
      ...reqs.slice(0, 1).map((r) => {
        const fill = el('em', r.delivered >= r.required ? 'is-done' : '');
        fill.style.width = `${Math.min(100, (100 * r.delivered) / r.required)}%`;
        return el(
          'div',
          'tut-ui-req',
          el('b', undefined, formatFull(r.value, loc)),
          el('i', undefined, `${formatFull(r.delivered, loc)} / ${formatFull(r.required, loc)}`),
          el('span', 'tut-ui-bar-track', fill),
        );
      }),
    );
  }
}

/**
 * The game's interface as drawn over the ∑ demos (docs/objets/delivered.md, sources.md): the
 * top bar with the ∑ button and its chalk circle, the delivered numbers panel with the rows
 * of the real panel (`deliveredRows`, read on the demo's own factory), and the pill of the
 * sources navigator. Laid out in `UI_STAGE` units with the numbers of `UI_POINTS`.
 */
export class DeliveredOverlay implements DemoOverlay {
  readonly element = el('div', 'tut-ui tut-dv');
  private readonly pointer = el('div', 'tut-ui-ptr');
  private readonly sumButton = el('span', 'tut-ui-btn');
  private readonly closeButton = el('span', 'tut-ui-x', '×');
  private readonly rows = el('div', 'tut-dv-rows');
  private readonly pill = el('div', 'tut-dv-pill');
  private readonly pillValue = el('strong', 'tut-dv-pill-value');
  private readonly pillName = el('span', 'tut-dv-pill-name');
  private readonly pillClose = el('span', 'tut-dv-pill-x', '✕');
  /** The value of the row the pointer clicks (`locate`), to show it pressed. */
  private readonly values = new Map<number, HTMLElement>();
  private rowsKey = '';
  private pillKey = '';
  /** The panel was opened: the chalk circle has done its job. */
  private used = false;

  constructor() {
    this.element.setAttribute('aria-hidden', 'true');
  }

  reset(script: DemoScript, options: { touch: boolean; still: boolean }): void {
    this.rowsKey = '';
    this.pillKey = '';
    this.used = false;
    this.element.className = 'tut-ui tut-dv';
    this.element.classList.toggle('is-touch', options.touch);
    this.element.classList.toggle('is-still', options.still);
    this.sumButton.replaceChildren();
    const bar = topBar(BAR_GLYPHS, { '∑': this.sumButton });
    const head = el(
      'div',
      'tut-dv-head',
      el('span', undefined, t('deliv.colValue')),
      el('span', undefined, t('deliv.colUse')),
      el('span', 'num', t('deliv.colRate')),
    );
    const panel = el(
      'div',
      'tut-ui-panel tut-dv-panel',
      el('div', 'tut-ui-ph', el('h4', undefined, t('deliv.title')), this.closeButton),
      el('div', 'tut-dv-tools', el('span', 'tut-dv-unit', t('deliv.unit.s'))),
      head,
      this.rows,
    );
    this.pill.replaceChildren(this.pillValue, this.pillName, this.pillClose);
    fillPointer(this.pointer);
    this.element.replaceChildren(ring(UI_POINTS.delivered), bar, panel, this.pill, this.pointer);
    this.update(script, 0);
  }

  fit(w: number, h: number): void {
    fitStage(this.element, w, h);
  }

  update(script: DemoScript, fade: number): void {
    const { ui } = script;
    const list = this.element.classList;
    if (ui.delivered) this.used = true;
    list.toggle('is-open', ui.delivered);
    list.toggle('is-used', this.used);
    list.toggle('is-located', ui.located !== null);
    this.sumButton.classList.toggle('is-pressed', ui.pressed === 'delivered');
    this.closeButton.classList.toggle('is-pressed', ui.pressed === 'close');
    this.pillClose.classList.toggle('is-pressed', ui.pressed === 'pillClose');
    this.updateRows(script);
    for (const [value, node] of this.values) {
      node.classList.toggle('is-pressed', ui.pressed === 'row' && value === script.scene.locate);
    }
    this.updatePill(script);
    showPointer(this.element, this.pointer, script, fade);
  }

  /** The rows of the real panel, refreshed when a rate moves (two decimals, as in the game). */
  private updateRows(script: DemoScript): void {
    const { state, stats } = script.world;
    const loc = getLocale();
    const locate = isFeatureUnlocked(state, 'sources');
    const rows = deliveredRows(state, stats);
    const rate = (r: number): string => r.toLocaleString(loc, { maximumFractionDigits: 2 });
    const key = `${loc}|${locate}|${rows.map((r) => `${r.value}:${r.rank}:${rate(r.rate)}`).join()}`;
    if (key === this.rowsKey) return;
    this.rowsKey = key;
    this.values.clear();
    this.rows.replaceChildren(
      ...rows.map((r) => {
        const value = el(
          'span',
          locate ? 'tut-dv-val is-locate' : 'tut-dv-val',
          formatFull(r.value, loc),
        );
        this.values.set(r.value, value);
        const use =
          r.rank === 'target'
            ? t('deliv.level')
            : r.tracks.map((tr) => t(`track.${tr}`)).join(', ');
        return el(
          'div',
          `tut-dv-row is-${r.rank}`,
          value,
          el('span', undefined, use),
          el('span', 'num', rate(r.rate)),
        );
      }),
    );
  }

  /** The pill of the sources navigator: the number, its building and its rate. */
  private updatePill(script: DemoScript): void {
    const value = script.ui.located;
    if (value === null) return;
    const { state, stats } = script.world;
    const source = stats.sources(value)[0];
    const building = source ? state.buildings.get(source.id) : undefined;
    if (!source || !building) return;
    const loc = getLocale();
    const key = `${loc}|${value}|${building.type}|${source.rate.toFixed(2)}`;
    if (key === this.pillKey) return;
    this.pillKey = key;
    this.pillValue.textContent = formatFull(value, loc);
    this.pillName.textContent = t('src.from', {
      name: t(`tool.${building.type}` as MessageKey),
      rate: source.rate.toLocaleString(loc, { maximumFractionDigits: 2 }),
    });
  }
}
