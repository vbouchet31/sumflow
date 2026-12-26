import type { ToolController } from '../build/tools';
import { type MessageKey, t } from '../i18n';
import type { Camera } from '../render/camera';
import { el } from './dom';
import { TOTALIZER_SIZE } from '../config/totalizer';
import { totalSizeOf } from '../sim/totalizer';

type BubbleAction =
  | 'rotate'
  | 'filter'
  | 'teleGo'
  | 'copy'
  | 'pick'
  | 'infos'
  | 'editionBrillante'
  | 'editionLegendaire'
  | 'removeEdition'
  | 'delete';

interface BubbleDef {
  id: BubbleAction;
  label: MessageKey;
  /** SVG path data, drawn as a 24 × 24 chalk stroke. */
  icon: readonly string[];
  run: (tools: ToolController) => void;
  shown: (tools: ToolController) => boolean;
  /** Only when the bubble stands in for the other blocks (`solo`). */
  soloOnly?: boolean;
  danger?: boolean;
  /** Extra class (the chalk colour of an edition). */
  className?: string;
}

/** The grades of the editions, as on their cards: A+ (brillante), A++ underlined (légendaire). */
const GRADE_A_PLUS = ['M3 19L8.5 5 14 19', 'M5 14.2h7', 'M18.5 7.5v7M15 11h7'];
const GRADE_A_PLUS_PLUS = [
  'M2 16L6 5l4 11',
  'M3.4 12.3h5.2',
  'M14 7.5v5.5M11.3 10.2h5.4',
  'M20 7.5v5.5M17.3 10.2h5.4',
  'M5 20.5q7-2 14-1',
];

const ACTIONS: readonly BubbleDef[] = [
  {
    id: 'rotate',
    label: 'act.rotate',
    icon: ['M20 11a8 8 0 1 1-2.6-5.9', 'M20 4v5h-5'],
    run: (tools) => tools.rotate(1),
    shown: (tools) => tools.canRotate,
  },
  {
    // Trieur (docs/objets/sorter.md): opens the filter dialog (`SelectionBubble.onFilter`).
    id: 'filter',
    label: 'act.filter',
    icon: ['M4 5h16l-6 7v6l-4 2v-8z'],
    run: () => undefined,
    shown: (tools) => tools.canFilterSelection,
  },
  {
    // Téléporteur (docs/objets/teleporter.md): centres the view on the other end of the pair
    // (`SelectionBubble.onGoToPartner`).
    id: 'teleGo',
    label: 'act.teleGo',
    icon: ['M4 12h13', 'M12 6l6 6-6 6', 'M20 5v14'],
    run: () => undefined,
    shown: (tools) => tools.selectedLink !== null,
  },
  {
    id: 'copy',
    label: 'act.copy',
    icon: [
      'M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
      'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
    ],
    run: (tools) => tools.copySelection(),
    shown: (tools) => tools.canCopySelection,
  },
  {
    id: 'pick',
    label: 'act.pick',
    icon: [
      'M13 5l6 6',
      'M15 3a2.8 2.8 0 0 1 4 0l2 2a2.8 2.8 0 0 1 0 4l-3 3-6-6z',
      'M13 8l-9 9v4h4l9-9',
    ],
    run: (tools) => tools.pickSelection(),
    shown: (tools) => tools.canPickSelection,
    soloOnly: true,
  },
  {
    // Shows or hides the tooltip (`SelectionBubble.infos`).
    id: 'infos',
    label: 'act.infos',
    icon: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v6', 'M12 7.2v.1'],
    run: () => undefined,
    shown: () => true,
    soloOnly: true,
  },
  // Edition cards (PLAN-recompenses §3.5): one button per edition with a free card that the
  // building can take (swapping its own), and taking an applied edition back.
  {
    id: 'editionBrillante',
    label: 'act.editionBrillante',
    icon: GRADE_A_PLUS,
    run: (tools) => tools.editionSelection('brillante'),
    shown: (tools) => tools.canEditionSelection('brillante'),
    className: 'sel-bubble-brillante',
  },
  {
    id: 'editionLegendaire',
    label: 'act.editionLegendaire',
    icon: GRADE_A_PLUS_PLUS,
    run: (tools) => tools.editionSelection('legendaire'),
    shown: (tools) => tools.canEditionSelection('legendaire'),
    className: 'sel-bubble-legendaire',
  },
  {
    id: 'removeEdition',
    label: 'act.removeEdition',
    icon: [...GRADE_A_PLUS, 'M3 3l18 18'],
    run: (tools) => tools.removeSelectionEdition(),
    shown: (tools) => tools.canRemoveSelectionEdition,
  },
  {
    id: 'delete',
    label: 'act.delete',
    icon: ['M4 7h16', 'M10 11v6M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
    run: (tools) => tools.deleteSelection(),
    shown: (tools) => tools.canDeleteSelection,
    danger: true,
  },
];

const SVG = 'http://www.w3.org/2000/svg';

function icon(paths: readonly string[]): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Space kept between the bubble and the building, and from the screen edges. */
const GAP = 12;
const MARGIN = 8;

/**
 * Floating bubble next to the selected building: rotate, copy, editions, delete. Drawn above the
 * building, or below it when there is no room; kept inside the screen and clear of the
 * bars at the bottom. It follows the camera every frame. Belts and bridges have none:
 * their actions stay in the action bar.
 */
export class SelectionBubble {
  /**
   * On a phone, the bubble is the only block a selected building opens: it takes the pipette
   * of the action bar and a button for the tooltip, which stay away with the selection tray.
   */
  solo = false;
  /** `solo`: the player asked for the tooltip. Kept from one building to the next. */
  infos = false;
  private readonly box = el('div', 'sel-bubble');
  private readonly buttons = new Map<BubbleAction, HTMLButtonElement>();
  /**
   * Totaliseur (docs/objets/totalizer.md): « − N = 5 + », after Rotate. The value reads
   * like the tooltip; − and + stop at 2 and 9.
   */
  private readonly stepper = el('div', 'sel-stepper');
  private readonly stepValue = el('span', 'sel-stepper-value');
  private readonly stepDown = el('button', 'sel-stepper-btn', '−');
  private readonly stepUp = el('button', 'sel-stepper-btn', '+');
  private last = '';
  private size = { w: 0, h: 0 };
  /** The bars at the bottom (build bar, action bar), measured on show. */
  private blocks: { left: number; right: number; top: number }[] = [];
  /** The level panel, at the top left: the bubble goes below the building rather than over it. */
  private hud: { right: number; bottom: number } | null = null;
  private pos = '';
  /** The Filter button was pressed on the selected Trieur (its building id). */
  onFilter: ((id: number) => void) | null = null;
  /** The « go to the other point » button was pressed on a selected téléporteur piece. */
  onGoToPartner: ((x: number, y: number) => void) | null = null;

  constructor(
    root: HTMLElement,
    private readonly tools: ToolController,
    private readonly camera: Camera,
  ) {
    this.box.setAttribute('role', 'toolbar');
    this.box.setAttribute('aria-label', t('act.bubble'));
    for (const def of ACTIONS) {
      if (def.id === 'delete') this.box.append(el('span', 'sel-bubble-sep'));
      const btn = el(
        'button',
        'sel-bubble-btn',
        icon(def.icon),
        el('span', undefined, t(def.label)),
      );
      btn.type = 'button';
      btn.dataset['action'] = def.id;
      if (def.danger) btn.classList.add('sel-bubble-danger');
      if (def.className) btn.classList.add(def.className);
      btn.title = t(`${def.label}Title` as MessageKey);
      btn.addEventListener('click', (e) => {
        const selected = tools.selectedBuilding;
        if (def.id === 'infos') this.infos = !this.infos;
        else if (def.id === 'filter' && selected) this.onFilter?.(selected.id);
        else if (def.id === 'teleGo') {
          // The other end of the pair from the selected piece.
          const link = tools.selectedLink;
          if (link && selected) {
            const other = link.from.id === selected.id ? link.to : link.from;
            this.onGoToPartner?.(other.x + 0.5, other.y + 0.5);
          }
        } else def.run(tools);
        // Mouse clicks give the keyboard back to the game; keyboard users keep their place.
        if (e.detail > 0) btn.blur();
      });
      this.box.append(btn);
      this.buttons.set(def.id, btn);
      if (def.id === 'rotate') this.box.append(this.buildStepper());
    }
    this.box.hidden = true;
    root.append(this.box);
    window.addEventListener('resize', () => (this.last = ''));
  }

  private buildStepper(): HTMLElement {
    const caption = el('span', 'sel-stepper-caption', t('act.totalCaption'));
    const mid = el('span', 'sel-stepper-mid', this.stepValue, caption);
    for (const [btn, delta, label] of [
      [this.stepDown, -1, 'act.totalLess'],
      [this.stepUp, 1, 'act.totalMore'],
    ] as const) {
      btn.type = 'button';
      btn.dataset['action'] = delta < 0 ? 'totalLess' : 'totalMore';
      btn.title = t(label);
      btn.setAttribute('aria-label', t(label));
      btn.addEventListener('click', (e) => {
        this.tools.stepSelectionSize(delta);
        if (e.detail > 0) btn.blur();
      });
    }
    this.stepper.dataset['action'] = 'totalSize';
    this.stepper.setAttribute('role', 'group');
    this.stepper.setAttribute('aria-label', t('act.totalSizeTitle'));
    this.stepper.title = t('act.totalSizeTitle');
    this.stepper.append(this.stepDown, mid, this.stepUp);
    return this.stepper;
  }

  /** Buttons for the selected building, in the order of `ACTIONS`. */
  private shown(): boolean[] {
    const { tools, solo } = this;
    if (tools.tool !== 'none' || !tools.selectedBuilding) return ACTIONS.map(() => false);
    const own = ACTIONS.map((def) => !def.soloOnly && def.shown(tools));
    // The hub has no action of its own: no bubble, the usual blocks.
    if (!solo || !own.some(Boolean)) return own;
    return ACTIONS.map((def) => def.shown(tools));
  }

  /** The bubble stands in for the action bar, the selection tray and the tooltip. */
  get standsAlone(): boolean {
    return this.solo && this.shown().some(Boolean);
  }

  private hide(): void {
    if (!this.box.hidden) this.box.hidden = true;
    this.last = '';
  }

  /** Cheap: call every frame. Measures only when the content changes. */
  update(): void {
    const { tools, camera } = this;
    const b = tools.tool === 'none' && !tools.isMoving ? tools.selectedBuilding : null;
    const rect = b ? tools.selectionRect : null;
    if (!b || !rect) return this.hide();
    const shown = this.shown();
    if (!shown.some(Boolean)) return this.hide();

    const size = tools.canSizeSelection ? totalSizeOf(b) : null;
    const key = `${b.id}|${shown.join()}|${size}`;
    if (key !== this.last) {
      this.last = key;
      ACTIONS.forEach((def, i) => {
        const btn = this.buttons.get(def.id);
        if (btn) btn.hidden = !shown[i];
      });
      this.stepper.hidden = size === null;
      if (size !== null) {
        this.stepValue.textContent = t('act.totalSize', { n: size });
        this.stepDown.disabled = size <= TOTALIZER_SIZE.min;
        this.stepUp.disabled = size >= TOTALIZER_SIZE.max;
      }
      this.box.hidden = false;
      // Replay the entrance when another building is selected.
      this.box.classList.remove('sel-bubble-in');
      void this.box.offsetWidth;
      this.box.classList.add('sel-bubble-in');
      this.size = { w: this.box.offsetWidth, h: this.box.offsetHeight };
      this.blocks = this.measureBlocks();
      this.hud = document.querySelector('.hud')?.getBoundingClientRect() ?? null;
      this.pos = '';
    }

    this.buttons.get('infos')?.setAttribute('aria-pressed', String(this.infos));

    const a = camera.worldToScreen(rect.x0, rect.y0);
    const z = camera.worldToScreen(rect.x1 + 1, rect.y1 + 1);
    const { w, h } = this.size;
    const viewW = camera.viewW;
    // The building left the screen, or went under a bar: nothing to point at. A bar beside
    // it does not count (the action bar may sit high, lifted over the selection tray).
    if (z.x < 0 || a.x > viewW || z.y < 0 || a.y > this.floorUnder(a.x, z.x)) {
      this.box.style.visibility = 'hidden';
      this.pos = '';
      return;
    }
    const cx = (a.x + z.x) / 2;
    const left = Math.max(MARGIN, Math.min(viewW - MARGIN - w, cx - w / 2));
    const overHud = this.hud !== null && left < this.hud.right && a.y - GAP - h < this.hud.bottom;
    const fitsAbove = a.y - GAP - h >= MARGIN && !overHud;
    const fitsBelow = z.y + GAP + h <= this.floorUnder(left, left + w);
    const above = fitsAbove || !fitsBelow;
    const top = above ? Math.max(MARGIN, a.y - GAP - h) : z.y + GAP;
    const arrow = Math.max(14, Math.min(w - 14, cx - left));
    const pos = `${Math.round(left)}|${Math.round(top)}|${Math.round(arrow)}|${above}`;
    if (pos === this.pos) return;
    this.pos = pos;
    this.box.style.visibility = '';
    this.box.style.left = `${Math.round(left)}px`;
    this.box.style.top = `${Math.round(top)}px`;
    this.box.style.setProperty('--arrow-x', `${Math.round(arrow)}px`);
    this.box.classList.toggle('sel-bubble-below', !above);
  }

  /** Whatever sits at the bottom of the screen (build bar, action bar). */
  private measureBlocks(): { left: number; right: number; top: number }[] {
    const blocks: { left: number; right: number; top: number }[] = [];
    for (const sel of ['.build-bar', '.tool-hint']) {
      const node = document.querySelector(sel);
      if (!(node instanceof HTMLElement) || node.hidden) continue;
      const r = node.getBoundingClientRect();
      if (r.height > 0) blocks.push({ left: r.left, right: r.right, top: r.top });
    }
    return blocks;
  }

  /** Lowest y the bubble may reach between x0 and x1: the top of the bars under that span. */
  private floorUnder(x0: number, x1: number): number {
    let floor = this.camera.viewH - MARGIN;
    for (const b of this.blocks) {
      if (b.right > x0 && b.left < x1) floor = Math.min(floor, b.top - MARGIN);
    }
    return floor;
  }
}
