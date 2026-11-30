import { formatFull } from '../core/format';
import { getLocale, t } from '../i18n';
import { trackValue } from '../sim/upgrades';
import type { DemoScript } from '../tutorial/script';
import { UI_STAGE } from '../tutorial/scenes';
import { el } from './dom';

const SVG = 'http://www.w3.org/2000/svg';

/** Glyphs of the game's top bar, in order; the upgrades button is the sixth. */
const BAR_GLYPHS = ['❚❚', '⌂', '⚑', '∑', '☰', '⇧', '⋮'] as const;
const UPGRADES_BUTTON = 5;

/** The chalk circle drawn around the upgrades button (hand made, slightly off). */
const RING_PATH =
  'M 490 9 C 497 20, 488 36, 474 36 C 458 36, 451 22, 458 12 C 464 4, 482 2, 491 11 C 493 14, 493 17, 492 20';

/** Sparks around the bought button, one per direction. */
const SPARKS = 8;

function svg(name: string, attrs: Record<string, string>): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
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
export class UpgradesOverlay {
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

    const ring = svg('svg', { class: 'tut-ui-ring', viewBox: `0 0 ${UI_STAGE.w} ${UI_STAGE.h}` });
    ring.append(svg('path', { d: RING_PATH, pathLength: '100' }));

    const chip = el(
      'div',
      'tut-ui-chip',
      el('span', 'tut-ui-chip-icon', '⇧'),
      el('span', undefined, t('upg.title')),
    );

    const bar = el('div', 'tut-ui-bar');
    BAR_GLYPHS.forEach((glyph, i) => {
      const button = i === UPGRADES_BUTTON ? this.upgradesButton : el('span', 'tut-ui-btn');
      button.textContent = glyph;
      if (i === UPGRADES_BUTTON) button.append(el('span', 'tut-ui-dot'));
      bar.append(button);
    });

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

    this.pointer.replaceChildren(el('span', 'tut-ui-finger'), el('span', 'tut-ui-click'));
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
    this.pointer.append(arrow);

    this.element.replaceChildren(ring, chip, bar, this.speedBoard, panel, this.toast, this.pointer);
    this.update(script, 0);
  }

  /** Size and place the picture in a stage of `w` × `h` pixels. */
  fit(w: number, h: number): void {
    const scale = Math.min(w / UI_STAGE.w, h / UI_STAGE.h);
    const style = this.element.style;
    style.width = `${UI_STAGE.w}px`;
    style.height = `${UI_STAGE.h}px`;
    style.left = `${(w - UI_STAGE.w * scale) / 2}px`;
    style.top = `${(h - UI_STAGE.h * scale) / 2}px`;
    style.transform = `scale(${scale})`;
  }

  /** Show the state of `script`; `fade` is the share of the loop's fade to the background. */
  update(script: DemoScript, fade: number): void {
    const { ui, pointer } = script;
    const state = script.world.state;
    const list = this.element.classList;
    list.toggle('has-badge', ui.badge);
    list.toggle('is-open', ui.panel);
    list.toggle('is-result', ui.result);
    list.toggle('is-down', pointer.pressed);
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
    this.pointer.style.opacity = pointer.visible ? '1' : '0';
    this.pointer.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
    this.element.style.opacity = String(1 - Math.min(1, Math.max(0, fade)));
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
