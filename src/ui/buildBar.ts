import type { ToolController, ToolId } from '../build/tools';
import {
  type BaseOperatorType,
  isSpecial,
  operationOf,
  SPECIAL_TYPES,
  type SpecialType,
} from '../config/buildings';
import { SPECIAL_EDITIONS } from '../config/cards';
import { TOOL_CODES } from '../config/keymap';
import { isVeinTool, VEIN_TOOLS, type VeinTool } from '../config/vein';
import { drawVeinShape } from '../render/layers/vein';
import { formatFull } from '../core/format';
import type { Rot } from '../core/grid';
import { drawCardArt } from '../render/cardArt';
import type { Clip } from '../sim/clip';
import type { OwnedBeacon } from '../sim/beacon';
import { getLocale, type MessageKey, t } from '../i18n';
import { veinGoalLabel } from './labels';
import { addChoiceButton, ChoiceStrip, type StripItem } from './choiceStrip';
import { drawPulsar } from '../render/layers/beacon';
import {
  FAMILIES,
  type Family,
  familyOf,
  FIT_STEPS,
  type Fold,
  isFolded,
  shownTool,
} from './buildFamilies';
import {
  drawIconGrade,
  drawToolIcon,
  iconAnimated,
  iconRotates,
  type IconTool,
  isIconTool,
} from '../render/toolIcons';

interface ToolButton {
  tool: ToolId;
  label: MessageKey;
  /** Keyboard shortcut, shown on the button and in its title. */
  key?: string;
  /** Glyph: the button face of editing tools, and the tutorial's tool chip. */
  icon: string;
  /** Compact key label shown on the button (defaults to `key`). */
  short?: string;
}

/** Digit of a tool in TOOL_CODES (`Digit0` gives `0`), if it has one. */
function digitOf(tool: ToolId): string | undefined {
  const code = Object.entries(TOOL_CODES).find(([, t]) => t === tool)?.[0];
  return code?.replace(/^(Digit|Key)/, '');
}

/** An ordinary operator's tool, with the symbol of its operation as glyph. */
function operatorButton(tool: BaseOperatorType, label: MessageKey, key?: string): ToolButton {
  const def: ToolButton = { tool, label, icon: operationOf(tool).symbol };
  if (key !== undefined) def.key = key;
  return def;
}

/** One tool per special building type, after the ordinary buildings (PLAN-recompenses §4.5). */
const SPECIAL_BUTTONS: readonly ToolButton[] = SPECIAL_TYPES.map((type) => {
  const key = digitOf(type);
  const def: ToolButton = { tool: type, label: `tool.${type}` as MessageKey, icon: '✧' };
  if (key !== undefined) def.key = key;
  return def;
});

const BUTTONS: readonly ToolButton[] = [
  { tool: 'belt', label: 'tool.belt', key: '1', icon: '»' },
  { tool: 'extractor', label: 'tool.extractor', key: '2', icon: '▣' },
  operatorButton('adder', 'tool.adder', '3'),
  operatorButton('multiplier', 'tool.multiplier', '4'),
  operatorButton('subtractor', 'tool.subtractor', '5'),
  operatorButton('divider', 'tool.divider', '6'),
  operatorButton('exponent', 'tool.exponent', '7'),
  operatorButton('square', 'tool.square'),
  operatorButton('negate', 'tool.negate'),
  operatorButton('reverse', 'tool.reverse', 'I'),
  operatorButton('reducer', 'tool.reducer', 'M'),
  { tool: 'storage', label: 'tool.storage', key: '8', icon: '▦' },
  { tool: 'bridge', label: 'tool.bridge', key: '9', icon: '≡' },
  { tool: 'sorter', label: 'tool.sorter', key: 'T', icon: '⑂' },
  { tool: 'satellite', label: 'tool.satellite', key: 'J', icon: '◎' },
  { tool: 'burner', label: 'tool.burner', key: 'V', icon: '△' },
  { tool: 'teleporter', label: 'tool.teleporter', key: 'K', icon: '◉' },
  { tool: 'beacon', label: 'tool.beacon', key: 'O', icon: '◎' },
  // Filons éphémères held (docs/objets/ephemeral-vein.md): one button each.
  ...VEIN_TOOLS.map((tool): ToolButton => ({ tool, label: 'tool.vein', icon: '✦' })),
  ...SPECIAL_BUTTONS,
  { tool: 'priority', label: 'tool.priority', key: 'P', icon: '◆' },
  { tool: 'edition', label: 'tool.edition', key: 'G', icon: 'A+' },
  { tool: 'marker', label: 'tool.marker', key: 'B', icon: '⚑' },
  { tool: 'select', label: 'tool.select', icon: '⬚' },
  { tool: 'demolish', label: 'tool.demolish', key: 'X', icon: '🗑' },
  { tool: 'clear', label: 'tool.clear', key: 'C', icon: '▱' },
];

type TrayAction = 'copy' | 'cut' | 'savePlan' | 'paste' | 'plans';

/** Copy, cut and paste: only in the selection tray, shown when they can act. */
const TRAY: readonly (Omit<ToolButton, 'tool'> & { tool: TrayAction })[] = [
  { tool: 'copy', label: 'tool.copy', key: 'Ctrl+C', short: '^C', icon: '⧉' },
  { tool: 'cut', label: 'tool.cut', key: 'Ctrl+X', short: '^X', icon: '✂︎' },
  { tool: 'savePlan', label: 'tool.savePlan', icon: '▦' },
  { tool: 'paste', label: 'tool.paste', key: 'Ctrl+V', short: '^V', icon: '⎘' },
  { tool: 'plans', label: 'tool.plans', icon: '▤' },
];

/** Tray buttons that show their name: the shared plans (docs/plans.md). */
const LABELLED: readonly TrayAction[] = ['savePlan', 'plans'];

/** The face of a tool without a picture, as on its button: an SVG or a text glyph. */
export function toolGlyph(tool: ToolId): Element {
  if (tool === 'select') return selectIcon();
  if (tool === 'demolish') return demolishIcon();
  return glyphIcon(toolFace(tool)?.icon ?? '');
}

/** Icon and name of a tool, as on its build bar button. */
export function toolFace(tool: ToolId): { icon: string; label: MessageKey } | null {
  const def = BUTTONS.find((b) => b.tool === tool) ?? TRAY.find((b) => b.tool === tool);
  return def ? { icon: def.icon, label: def.label } : null;
}

/** Quarter turn of the pictures when the rotation changes (ms). */
const TURN_MS = 180;
/** Belt chevrons are redrawn at most this many times a second. */
const ICON_FPS = 30;

const SVG = 'http://www.w3.org/2000/svg';

/** Room kept for the status chips at the bottom right (px); a wider bar lifts them. */
const STATUS_ROOM = 420;
/** A press held this long on a family opens its tools without choosing one (ms). */
const HOLD_MS = 400;
/** A press that moves farther than this is a drag towards the family's tools (px). */
const DRAG_PX = 10;

/**
 * Démolir: a waste bin in white chalk, like the other tools (yellow when taken). The cross
 * is kept for « Ranger » (put the tool away). The body is lightly shaded.
 */
export function demolishIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('build-icon', 'build-icon-svg', 'build-icon-bin');
  const parts: [string, boolean][] = [
    ['M4 6.5h16', false],
    ['M9.5 6.5V4h5v2.5', false],
    ['M6 6.5 7.2 20.5h9.6L18 6.5', true],
    ['M10 10v7M14 10v7', false],
  ];
  for (const [d, shaded] of parts) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    if (shaded) path.classList.add('build-icon-bin-body');
    svg.append(path);
  }
  return svg;
}

/** Dashed rectangle of the selection tool. */
function selectIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('build-icon', 'build-icon-svg');
  const rect = document.createElementNS(SVG, 'rect');
  for (const [k, v] of Object.entries({ x: '4', y: '5', width: '16', height: '14', rx: '1.5' })) {
    rect.setAttribute(k, v);
  }
  svg.append(rect);
  return svg;
}

/** Size a square canvas for `size` CSS pixels and give its context in those pixels. */
function prepareCanvas(canvas: HTMLCanvasElement, size: number): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  const px = Math.round(size * dpr);
  if (canvas.width !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  return ctx;
}

/**
 * A panel too wide for the screen wraps: make its rows even (4 + 4 rather than 6 + 2) by
 * narrowing it to the width of one even row.
 */
function balanceRows(panel: HTMLElement): void {
  const items = [
    ...panel.querySelectorAll<HTMLElement>('.build-btn:not([hidden]):not(.is-replaced)'),
  ];
  // Buttons are aligned on their bottom edge: one bottom per row.
  const rows = new Set(items.map((b) => b.offsetTop + b.offsetHeight)).size;
  if (rows < 2) return;
  const perRow = Math.ceil(items.length / rows);
  const cs = getComputedStyle(panel);
  const px = (v: string): number => parseFloat(v) || 0;
  const row =
    items.slice(0, perRow).reduce((w, b) => w + b.offsetWidth, 0) + px(cs.columnGap) * (perRow - 1);
  const frame =
    px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
  panel.style.width = `${Math.ceil(row + frame) + 1}px`;
}

/** A balise as it will be built: its pulsar with the number it burns, and its edition. */
function drawBalise(ctx: CanvasRenderingContext2D, b: OwnedBeacon, size: number): void {
  drawPulsar(ctx, 1, 1, size - 2, {
    lit: true,
    edition: b.edition === 'base' ? undefined : b.edition,
    fuel: b.fuel,
    index: b.index,
    big: b.size === 'big',
  });
  if (b.edition !== 'base') {
    drawIconGrade(ctx, b.size === 'big' ? 'big-beacon' : 'beacon', 0, size, b.edition, true);
  }
}

/** Text glyph of a tool without a picture (marker, demolish, ...). */
function glyphIcon(text: string): HTMLElement {
  const icon = document.createElement('span');
  icon.className = 'build-icon';
  icon.textContent = text;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

/** Counter in the corner of a button (free copies, free cards). */
function addBadge(btn: HTMLElement): HTMLElement {
  const badge = document.createElement('span');
  badge.className = 'build-badge';
  btn.append(badge);
  return badge;
}

function makeButton(def: Omit<ToolButton, 'tool'>, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'build-btn';
  btn.title = def.key ? `${t(def.label)} (${def.key})` : t(def.label);
  btn.setAttribute('aria-label', t(def.label));
  const label = document.createElement('span');
  label.className = 'build-label';
  label.textContent = t(def.label);
  btn.append(label);
  if (def.key) {
    const key = document.createElement('kbd');
    key.textContent = def.short ?? def.key;
    btn.append(key);
  }
  btn.addEventListener('click', (e) => {
    onClick();
    // Mouse clicks give the keyboard back to the game; keyboard users keep their place.
    if (e.detail > 0) btn.blur();
  });
  return btn;
}

/** A building button's picture: a canvas redrawn when the rotation changes. */
interface Picture {
  tool: IconTool;
  canvas: HTMLCanvasElement;
  btn: HTMLButtonElement;
  /** Size and rotation it was last drawn at. */
  drawn: string;
  /** Special building: its counter of free copies, drawn in the native edition chosen. */
  special?: { type: SpecialType; badge: HTMLElement; key: string };
  /** Téléporteur: its counter of free pairs. */
  teleporter?: { badge: HTMLElement; key: string };
  /** Balise (docs/objets/beacon.md): its counter of free balises. */
  beacon?: { badge: HTMLElement; key: string };
}

/**
 * The button of a folded family: a fixed picture (its first tool available, whatever tool
 * is in hand), with that tool's badge, and the family's name as label, always shown. A
 * press opens the family's tools without taking one.
 */
interface Head {
  btn: HTMLButtonElement;
  canvas: HTMLCanvasElement;
  glyph: HTMLElement;
  svg: SVGSVGElement;
  bin: SVGSVGElement;
  badge: HTMLElement;
  /** Tool pictured, and the key of its last drawing. */
  shown: ToolId | null;
  drawn: string;
}

interface FamilyState {
  family: Family;
  group: HTMLElement;
  /** Holds the family's tool buttons, except while they are in the open family panel. */
  box: HTMLElement;
  head: Head;
  /** More than one of its tools is available: a press opens them. */
  many: boolean;
}

/** A press on a family button, followed until it is released. */
interface Press {
  id: number;
  x: number;
  y: number;
  state: FamilyState;
  timer: number;
  /** The family's tools were opened by this press (held or dragged). */
  opened: boolean;
}

/**
 * Bottom-centre build bar (PLAN §9.1). Buildings are pictured as they will be built, in the
 * current rotation, each in a fixed square slot so that turning a piece never moves the
 * buttons. Locked buildings are hidden (later milestones). Copy, cut and paste live in the
 * selection tray above the bar, shown only when they can act.
 */
export class BuildBar {
  private readonly buttons = new Map<ToolId, HTMLButtonElement>();
  private readonly pictures: Picture[] = [];
  private readonly families: FamilyState[] = [];
  private readonly bar = document.createElement('div');
  /** Panel of a folded family's tools, above its button. */
  private readonly fly = document.createElement('div');
  private readonly flyTitle = document.createElement('span');
  /** Choice strip of the balise tool: which free balise to place (docs/objets/big-beacon.md). */
  private readonly strip: ChoiceStrip;
  private open: FamilyState | null = null;
  private press: Press | null = null;
  /** The click that ends a press which opened or chose is not a new press. */
  private skipClickUntil = 0;
  private lastTool: ToolId;
  private readonly tray = document.createElement('div');
  private readonly trayButtons = new Map<TrayAction, HTMLButtonElement>();
  private rot: Rot;
  private frame = -1;
  private fitFrame = 0;
  private trayLift = false;
  private trayKey = '';
  /** Edition tool: its grade picture and its counter of free cards. */
  private edition: { canvas: HTMLCanvasElement; badge: HTMLElement; drawn: string } | null = null;
  private editionKey = '';
  /** Filons éphémères held (docs/objets/ephemeral-vein.md): picture and label of each slot. */
  private readonly veins: {
    tool: VeinTool;
    btn: HTMLButtonElement;
    canvas: HTMLCanvasElement;
    label: HTMLElement | null;
    drawn: string;
  }[] = [];
  /** The selected building has everything in its bubble (phone): no copy and cut for it. */
  bubbleOnly = false;
  /** No turning or moving pictures (reduced motion setting). */
  reducedMotion = false;
  /** "Create a plan" made `fresh`, or "Plans" (null): open the plans window (docs/plans.md). */
  onPlans: ((fresh: Clip | null) => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly tools: ToolController,
  ) {
    this.rot = tools.rot;
    this.lastTool = tools.tool;
    const bar = this.bar;
    bar.className = 'build-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', t('toolbar.label'));
    const defs = new Map(BUTTONS.map((def) => [def.tool, def]));
    for (const family of FAMILIES) {
      const group = document.createElement('div');
      group.className = 'build-group';
      if (family.id === 'edit') group.classList.add('build-group-edit');
      group.dataset['family'] = family.id;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', t(family.label));
      const box = document.createElement('div');
      box.className = 'build-fam-tools';
      const state: FamilyState = {
        family,
        group,
        box,
        head: this.makeHead(family),
        many: false,
      };
      group.append(state.head.btn, box);
      for (const tool of family.tools) {
        const def = defs.get(tool);
        if (!def) continue;
        defs.delete(tool);
        box.append(this.makeToolButton(def));
      }
      bar.append(group);
      this.families.push(state);
    }
    if (defs.size > 0) throw new Error(`Tools without a family: ${[...defs.keys()].join(', ')}`);
    root.append(bar);

    const fly = this.fly;
    fly.className = 'build-fly';
    fly.setAttribute('role', 'group');
    fly.hidden = true;
    this.flyTitle.className = 'build-fly-title';
    this.flyTitle.setAttribute('aria-hidden', 'true');
    fly.append(this.flyTitle);
    root.append(fly);
    this.strip = new ChoiceStrip(root, (id) => tools.chooseBeacon(Number(id)));
    for (const state of this.families) this.bindHead(state);
    // A press anywhere else closes the open family (the press itself goes on: it may build).
    document.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target instanceof Node ? e.target : null;
        if (!this.open || !target) return;
        if (fly.contains(target) || this.open.head.btn.contains(target)) return;
        this.closeFly();
      },
      { capture: true },
    );
    // Escape closes the open family before it quits the tool.
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !this.open) return;
        const head = this.open.head.btn;
        const focused = fly.contains(document.activeElement);
        this.closeFly();
        if (focused) head.focus();
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      { capture: true },
    );

    this.tray.className = 'sel-tray';
    this.tray.setAttribute('role', 'toolbar');
    this.tray.setAttribute('aria-label', t('toolbar.selection'));
    this.tray.hidden = true;
    for (const def of TRAY) {
      const btn = makeButton(def, () => this.runTray(def.tool));
      btn.dataset['action'] = def.tool;
      if (LABELLED.includes(def.tool)) btn.classList.add('tray-labelled');
      const icon = document.createElement('span');
      icon.className = 'build-icon';
      icon.textContent = def.icon;
      icon.setAttribute('aria-hidden', 'true');
      btn.prepend(icon);
      this.tray.append(btn);
      this.trayButtons.set(def.tool, btn);
    }
    root.append(this.tray);

    const sync = (): void => {
      const tool = tools.tool;
      // Another tool (a key, the pipette, a panel button): the open family closes.
      if (tool !== this.lastTool) {
        this.lastTool = tool;
        this.closeFly();
      }
      const family = familyOf(tool);
      for (const [id, btn] of this.buttons) {
        const pressed = tool === id;
        btn.setAttribute('aria-pressed', String(pressed));
        // A tool chosen by a key or the pipette may be scrolled out of the bar.
        if (pressed) btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
      // The family of the tool in hand keeps the yellow frame of a pressed button.
      for (const state of this.families) {
        state.head.btn.setAttribute('aria-pressed', String(state.family === family));
      }
      this.updateHeads();
    };
    tools.onChange(sync);
    sync();
    bar.addEventListener('scroll', () => this.updateOverflow(), { passive: true });
    // A mouse wheel turns vertically: it scrolls the bar sideways when tools are hidden.
    bar.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        if (bar.scrollWidth <= bar.clientWidth + 1) return;
        bar.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        e.preventDefault();
      },
      { passive: false },
    );
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.onResize()).observe(bar);
    }
    // The fit depends on the screen and on the labels' font.
    window.addEventListener('resize', () => this.scheduleFit());
    void document.fonts?.ready.then(() => this.fit());
    this.refresh();
  }

  /** The button of one tool, with its picture or glyph and its badge. */
  private makeToolButton(def: ToolButton): HTMLButtonElement {
    const btn = makeButton(def, () => this.chooseTool(def.tool));
    btn.dataset['tool'] = def.tool;
    if (isIconTool(def.tool)) {
      btn.classList.add('build-btn-piece');
      const canvas = document.createElement('canvas');
      canvas.className = 'build-piece';
      canvas.setAttribute('aria-hidden', 'true');
      btn.prepend(canvas);
      const picture: Picture = { tool: def.tool, canvas, btn, drawn: '' };
      if (isSpecial(def.tool)) {
        picture.special = { type: def.tool, badge: addBadge(btn), key: '' };
      } else if (def.tool === 'teleporter') {
        picture.teleporter = { badge: addBadge(btn), key: '' };
      } else if (def.tool === 'beacon') {
        picture.beacon = { badge: addBadge(btn), key: '' };
      }
      this.pictures.push(picture);
    } else if (isVeinTool(def.tool)) {
      btn.classList.add('build-btn-piece');
      const canvas = document.createElement('canvas');
      canvas.className = 'build-piece';
      canvas.setAttribute('aria-hidden', 'true');
      btn.prepend(canvas);
      const label = btn.querySelector<HTMLElement>('.build-label');
      this.veins.push({ tool: def.tool, btn, canvas, label, drawn: '' });
    } else if (def.tool === 'edition') {
      btn.classList.add('build-btn-piece');
      const canvas = document.createElement('canvas');
      canvas.className = 'build-piece';
      canvas.setAttribute('aria-hidden', 'true');
      btn.prepend(canvas);
      this.edition = { canvas, badge: addBadge(btn), drawn: '' };
    } else if (def.tool === 'select') {
      btn.prepend(selectIcon());
    } else if (def.tool === 'demolish') {
      btn.prepend(demolishIcon());
    } else {
      btn.prepend(glyphIcon(def.icon));
    }
    this.buttons.set(def.tool, btn);
    return btn;
  }

  /** The button of a folded family; its picture follows the tool it would take. */
  private makeHead(family: Family): Head {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'build-btn build-head';
    btn.dataset['family'] = family.id;
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    const canvas = document.createElement('canvas');
    canvas.className = 'build-piece';
    canvas.setAttribute('aria-hidden', 'true');
    const glyph = glyphIcon('');
    const svg = selectIcon();
    const bin = demolishIcon();
    const label = document.createElement('span');
    label.className = 'build-label';
    label.textContent = t(family.label);
    const badge = addBadge(btn);
    btn.prepend(canvas, glyph, svg, bin, label);
    return { btn, canvas, glyph, svg, bin, badge, shown: null, drawn: '' };
  }

  /**
   * A tool button was pressed, in the bar or in a family panel: it takes the tool, or puts
   * it away when it is the one in hand. The panel closes either way (the tool changed).
   */
  private chooseTool(tool: ToolId): void {
    this.tools.setTool(tool);
  }

  /**
   * A family button was pressed: it opens the family's tools above it, without taking one
   * (looking is not choosing). Pressed again, the panel closes. A family of one tool is
   * that tool: the press takes it, or puts it away.
   */
  private pressFamily(state: FamilyState, fromKeyboard: boolean): void {
    const tool = state.head.shown;
    if (!tool) return;
    if (this.open === state) {
      this.closeFly();
      return;
    }
    if (!state.many) {
      this.tools.setTool(tool);
      return;
    }
    this.openFly(state, fromKeyboard);
  }

  /** Listen to a family button: click, hold, drag onto a tool, right click. */
  private bindHead(state: FamilyState): void {
    const btn = state.head.btn;
    btn.addEventListener('click', (e) => {
      if (performance.now() < this.skipClickUntil) return;
      this.pressFamily(state, e.detail === 0);
      if (e.detail > 0) btn.blur();
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (state.many && this.open !== state) this.openFly(state, false);
    });
    btn.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || !state.many) return;
      this.endPress();
      btn.setPointerCapture?.(e.pointerId);
      const timer = window.setTimeout(() => this.holdOpen(), HOLD_MS);
      this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, state, timer, opened: false };
    });
    btn.addEventListener('pointermove', (e) => {
      const press = this.press;
      if (!press || press.id !== e.pointerId) return;
      if (!press.opened && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_PX) {
        this.holdOpen();
      }
      if (press.opened) this.markTarget(this.toolAt(e.clientX, e.clientY));
    });
    btn.addEventListener('pointerup', (e) => {
      const press = this.press;
      if (!press || press.id !== e.pointerId) return;
      const target = press.opened ? this.toolAt(e.clientX, e.clientY) : null;
      const opened = press.opened;
      this.endPress();
      if (!opened) return;
      // Released on a tool of the panel: one gesture from the family to the tool.
      this.skipClickUntil = performance.now() + 400;
      const beacon = target?.dataset['beacon'];
      const tool = target?.dataset['tool'] as ToolId | undefined;
      if (beacon !== undefined) this.pickBeacon(Number(beacon));
      else if (tool) this.chooseTool(tool);
    });
    btn.addEventListener('pointercancel', () => this.endPress());
  }

  /** The press is held or dragged: open the family without taking its tool. */
  private holdOpen(): void {
    const press = this.press;
    if (!press || press.opened) return;
    window.clearTimeout(press.timer);
    press.opened = true;
    if (this.open !== press.state) this.openFly(press.state, false);
  }

  private endPress(): void {
    if (!this.press) return;
    window.clearTimeout(this.press.timer);
    this.press = null;
    this.markTarget(null);
  }

  /** The tool button of the open panel under a point, if any. */
  private toolAt(x: number, y: number): HTMLElement | null {
    const hit = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>('.build-btn[data-tool]:not(.is-replaced), .build-btn[data-beacon]');
    return hit && this.fly.contains(hit) && !hit.hidden ? hit : null;
  }

  private markTarget(target: HTMLElement | null): void {
    for (const b of this.fly.querySelectorAll('.is-target')) {
      if (b !== target) b.classList.remove('is-target');
    }
    target?.classList.add('is-target');
  }

  /** Open a folded family: its tool buttons move into the panel above the bar. */
  private openFly(state: FamilyState, focus: boolean): void {
    this.closeFly();
    const fly = this.fly;
    this.open = state;
    fly.dataset['labels'] = this.bar.dataset['labels'] ?? 'off';
    fly.dataset['family'] = state.family.id;
    fly.setAttribute('aria-label', t(state.family.label));
    this.flyTitle.textContent = t(state.family.label);
    fly.append(...state.box.children);
    fly.hidden = false;
    this.addBeaconChoices(state);
    fly.style.width = '';
    balanceRows(fly);
    state.head.btn.setAttribute('aria-expanded', 'true');
    // Centred over the build bar, like « En main » whose place it takes; inside the screen.
    const bar = this.bar.getBoundingClientRect();
    const margin = 8;
    const width = fly.offsetWidth;
    const centre = bar.left + bar.width / 2;
    const left = Math.max(margin, Math.min(centre - width / 2, window.innerWidth - margin - width));
    fly.style.left = `${Math.round(left)}px`;
    this.drawPictures(true);
    if (focus)
      fly.querySelector<HTMLElement>('.build-btn:not([hidden]):not(.is-replaced)')?.focus();
  }

  private closeFly(): void {
    const state = this.open;
    if (!state) return;
    this.open = null;
    this.markTarget(null);
    for (const b of this.fly.querySelectorAll('[data-beacon]')) b.remove();
    this.buttons.get('beacon')?.classList.remove('is-replaced');
    state.box.append(...this.fly.querySelectorAll('.build-btn[data-tool]'));
    this.fly.hidden = true;
    state.head.btn.setAttribute('aria-expanded', 'false');
  }

  /** Refit once the layout classes of the new screen size are in place. */
  private scheduleFit(): void {
    if (this.fitFrame) return;
    this.fitFrame = requestAnimationFrame(() => {
      this.fitFrame = 0;
      this.fit();
    });
  }

  /**
   * Choose how the bar is drawn from the room it really has (`FIT_STEPS`): every tool in
   * line while they fit, with their names if there is room (never on a phone, where height
   * is short), then one button per family. A step that still overflows scrolls.
   */
  private fit(): void {
    this.closeFly();
    const compact = document.documentElement.classList.contains('ui-compact');
    const bar = this.bar;
    const steps = FIT_STEPS.filter((step) => !(step.labels && compact));
    for (const step of steps) {
      this.setFold(step.fold, step.labels);
      if (bar.scrollWidth <= bar.clientWidth + 1) break;
    }
    this.updateHeads();
    this.updateOverflow();
  }

  private setFold(fold: Fold, labels: boolean): void {
    this.bar.dataset['fold'] = fold;
    this.bar.dataset['labels'] = labels ? 'on' : 'off';
    for (const state of this.families) {
      const folded = isFolded(state.family, fold);
      state.head.btn.hidden = !folded;
      state.box.hidden = folded;
    }
  }

  /** Family buttons: the tool each would take, its picture and badge, its name. */
  private updateHeads(): void {
    const available = (tool: ToolId): boolean => this.buttons.get(tool)?.hidden === false;
    for (const state of this.families) {
      const head = state.head;
      if (head.btn.hidden || state.group.hidden) continue;
      const tool = shownTool(state.family, undefined, available);
      if (tool !== head.shown) {
        head.shown = tool;
        head.drawn = '';
        const pictured =
          tool !== null && (isIconTool(tool) || tool === 'edition' || isVeinTool(tool));
        head.canvas.hidden = !pictured;
        head.svg.style.display = tool === 'select' ? '' : 'none';
        head.bin.style.display = tool === 'demolish' ? '' : 'none';
        head.glyph.hidden = pictured || tool === 'select' || tool === 'demolish';
        head.glyph.textContent = tool ? (toolFace(tool)?.icon ?? '') : '';
        head.btn.classList.toggle('build-btn-piece', pictured);
        const veinLabel = tool && isVeinTool(tool) ? this.buttons.get(tool)?.title : undefined;
        const name = veinLabel ?? (tool ? t(toolFace(tool)?.label ?? 'tool.belt') : '');
        // Several tools: the button opens them, it is named after the family alone.
        const family = t(state.family.label);
        const title = state.many ? family : t('family.title', { family, tool: name });
        head.btn.title = title;
        head.btn.setAttribute('aria-label', title);
      }
      // The badge and the greyed picture of the tool it stands for.
      const btn = tool ? this.buttons.get(tool) : undefined;
      const badge = btn?.querySelector('.build-badge')?.textContent ?? '';
      if (head.badge.textContent !== badge) head.badge.textContent = badge;
      head.btn.classList.toggle('build-btn-empty', !!btn?.classList.contains('build-btn-empty'));
      if (!head.canvas.hidden) this.drawHead(head, false);
    }
  }

  /** Picture of a family button: the tool it would take, drawn as on its own button. */
  private drawHead(head: Head, force: boolean): void {
    const tool = head.shown;
    const size = head.canvas.clientWidth;
    if (!tool || size === 0) return;
    const key = this.pictureKey(tool, size);
    if (key === null || (!force && key === head.drawn)) return;
    head.drawn = key;
    this.paintTool(head.canvas, tool, size);
  }

  /** The name of `tool`, as on its button (a vein slot names its number). */
  toolName(tool: ToolId): string {
    if (isVeinTool(tool)) {
      const value = this.tools.veinOfTool(tool)?.vein.value;
      return value === undefined
        ? t('tool.vein')
        : t('tool.veinValue', { value: formatFull(value, getLocale()) });
    }
    const face = toolFace(tool);
    return face ? t(face.label) : '';
  }

  /**
   * What the picture of `tool` depends on now (size, rotation, edition...): redraw it when
   * this changes. Null: the tool has no picture, only a glyph.
   */
  pictureKey(tool: ToolId, size: number): string | null {
    const dpr = devicePixelRatio;
    if (tool === 'edition') return `${size}|edition|${this.tools.editionVariant}|${dpr}`;
    if (isVeinTool(tool))
      return `${size}|${tool}|${this.tools.veinOfTool(tool)?.vein.value}|${dpr}`;
    if (tool === 'beacon' && this.tools.tool === 'beacon' && this.tools.nextBeacon) {
      const b = this.tools.nextBeacon;
      return `${size}|balise|${b.index}|${b.size}|${b.edition}|${b.fuel}|${dpr}`;
    }
    if (!isIconTool(tool)) return null;
    const rot = iconRotates(tool) ? this.rot : 0;
    const beacon = tool === 'beacon' ? this.tools.nextBeacon : null;
    const variant = isSpecial(tool) ? this.tools.specialVariant(tool) : (beacon?.edition ?? 'base');
    return `${size}|${tool}|${rot}|${variant}|${beacon?.size === 'big'}|${dpr}`;
  }

  /**
   * Draw `tool` on `canvas`, `size` CSS pixels square, as on its button: in the current
   * rotation, edition and balise. False when the tool has no picture (see `toolGlyph`).
   */
  paintTool(canvas: HTMLCanvasElement, tool: ToolId, size: number): boolean {
    if (tool === 'edition') {
      const ctx = prepareCanvas(canvas, size);
      if (ctx) drawCardArt(ctx, { kind: 'edition', edition: this.tools.editionVariant }, size);
      return true;
    }
    if (isVeinTool(tool)) {
      // Filon éphémère (docs/objets/ephemeral-vein.md): the vein of that slot, its number.
      const ctx = prepareCanvas(canvas, size);
      if (ctx) drawVeinShape(ctx, 0, 0, size, { value: this.tools.veinOfTool(tool)?.vein.value });
      return true;
    }
    if (tool === 'beacon' && this.tools.tool === 'beacon' && this.tools.nextBeacon) {
      // The balise in hand: the one it places, with the number it burns (« En main »).
      const ctx = prepareCanvas(canvas, size);
      if (ctx) drawBalise(ctx, this.tools.nextBeacon, size);
      return true;
    }
    if (!isIconTool(tool)) return false;
    const rot = iconRotates(tool) ? this.rot : 0;
    // A balise: the one the tool places next, its edition and size (docs/objets/big-beacon.md).
    const beacon = tool === 'beacon' ? this.tools.nextBeacon : null;
    const variant = isSpecial(tool) ? this.tools.specialVariant(tool) : (beacon?.edition ?? 'base');
    const ctx = prepareCanvas(canvas, size);
    if (!ctx) return true;
    const time = this.reducedMotion ? 0 : performance.now() / 1000;
    const edition = variant === 'base' ? undefined : variant;
    drawToolIcon(ctx, tool, rot, size, time, edition, beacon?.size === 'big');
    return true;
  }

  private runTray(action: TrayAction): void {
    if (action === 'paste') this.tools.setTool('paste');
    else if (action === 'plans') this.onPlans?.(null);
    else if (action === 'savePlan') {
      const clip = this.tools.savePlan();
      if (clip) this.onPlans?.(clip);
    } else this.tools.copyTargetRect(action === 'cut');
  }

  /** Where the bar is on screen. */
  get rect(): DOMRect {
    return this.bar.getBoundingClientRect();
  }

  private onResize(): void {
    this.updateOverflow();
    // What sits above the bar (action bar, selection tray, chips) follows its real size.
    const { offsetWidth: w, offsetHeight: h } = this.bar;
    if (h > 0) {
      this.root.style.setProperty('--bar-h', `${h}px`);
      this.root.style.setProperty('--bar-w', `${w}px`);
      // Near the bottom right corner, the status chips go above the bar.
      const right = this.bar.getBoundingClientRect().right;
      this.root.classList.toggle('bar-wide', right > window.innerWidth - STATUS_ROOM);
    }
    this.drawPictures(true);
  }

  /** Tell the style sheet on which sides more buttons can be scrolled into view. */
  private updateOverflow(): void {
    const { scrollLeft, scrollWidth, clientWidth } = this.bar;
    const left = scrollLeft > 1;
    const right = scrollLeft + clientWidth < scrollWidth - 1;
    this.bar.dataset['more'] = left && right ? 'both' : left ? 'left' : right ? 'right' : 'none';
  }

  /** Hide buildings that are still locked (PLAN §9.1). Call after a reward. */
  refresh(): void {
    for (const [tool, btn] of this.buttons) btn.hidden = !this.tools.isAvailable(tool);
    for (const v of this.veins) v.drawn = '';
    for (const { head } of this.families) {
      head.drawn = '';
      // Its title depends on how many tools the family has: recomputed below.
      head.shown = null;
    }
    for (const state of this.families) {
      const count = state.family.tools.filter((tool) => this.tools.isAvailable(tool)).length;
      state.group.hidden = count === 0;
      state.many = count > 1;
      state.head.btn.toggleAttribute('data-many', state.many);
      state.head.btn.setAttribute('aria-haspopup', String(state.many));
    }
    this.fit();
    this.drawPictures(true);
  }

  /**
   * A pulsing chalk circle on a tool's button, and on its family button for a folded bar:
   * "this is the new tool" (the Marqueurs card, docs/objets/markers.md).
   */
  setHint(tool: ToolId, on: boolean): void {
    const btn = this.buttons.get(tool);
    if (!btn || btn.classList.contains('has-hint') === on) return;
    btn.classList.toggle('has-hint', on);
    for (const state of this.families) {
      if (!state.family.tools.includes(tool)) continue;
      const hinted = state.family.tools.some((id) =>
        this.buttons.get(id)?.classList.contains('has-hint'),
      );
      state.head.btn.classList.toggle('has-hint', hinted);
    }
  }

  /**
   * Every frame: turn the pictures when the rotation changed, move the belt chevrons and
   * show the selection tray when copy, cut or paste can act. Cheap when nothing changes.
   */
  update(now: number): void {
    const rot = this.tools.rot;
    if (rot !== this.rot) {
      const delta = (rot - this.rot + 4) % 4;
      this.rot = rot;
      this.drawPictures(true);
      if (!this.reducedMotion) this.turn(delta);
    }
    if (!this.reducedMotion) {
      const frame = Math.floor((now / 1000) * ICON_FPS);
      if (frame !== this.frame) {
        this.frame = frame;
        for (const p of this.pictures) {
          if (iconAnimated(p.tool) && !p.btn.hidden) this.draw(p, now / 1000);
        }
        for (const { head } of this.families) {
          const tool = head.shown;
          if (tool && isIconTool(tool) && iconAnimated(tool) && !head.btn.hidden) {
            this.drawHead(head, true);
          }
        }
      }
    }
    this.updateEdition();
    this.updateSpecials();
    this.updateTeleporter();
    this.updateBeacon();
    this.updateVeins();
    this.updateHeads();
    this.updateStrip();
    this.updateTray();
  }

  /**
   * The balise tool taken while its own button is in the bar (a wide screen): the free
   * balises in a strip above it, each with the number it burns; the one the tool places is
   * pressed (docs/objets/big-beacon.md). Folded, the balises are in the family panel instead.
   */
  private updateStrip(): void {
    const { tools } = this;
    const own = this.buttons.get('beacon');
    const anchor = this.toolAnchor('beacon');
    const inLine = anchor !== null && anchor === own;
    const items = tools.tool === 'beacon' && !this.open && inLine ? this.beaconItems() : [];
    if (items.length === 0 || !anchor) {
      this.strip.hide();
      return;
    }
    this.strip.show(anchor, t('beacon.choose'), items, true);
  }

  /** The free balises, as choices: picture with the number it burns, short name and number. */
  private beaconItems(): StripItem[] {
    const { tools } = this;
    const next = tools.tool === 'beacon' ? tools.nextBeacon : null;
    return tools.beaconChoices.map((b): StripItem => {
      const fuel = formatFull(b.fuel, getLocale());
      return {
        id: String(b.index),
        label: `${t(`beacon.short.${b.size}`)} ${fuel}`,
        title: t('tip.beacon', { name: t(`beacon.name.${b.size}`), n: b.index + 1, fuel }),
        pressed: b.index === next?.index,
        draw: (ctx, size) => drawBalise(ctx, b, size),
      };
    });
  }

  /**
   * A balise of the family panel: taken with the balise tool, the panel closes and « En
   * main » shows it. The balise in hand, touched again, is put away (like any tool).
   */
  private pickBeacon(index: number): void {
    const { tools } = this;
    if (tools.tool === 'beacon' && tools.nextBeacon?.index === index) {
      tools.setTool('beacon');
      return;
    }
    tools.chooseBeacon(index);
    this.closeFly();
  }

  /**
   * Folded, the balise tool is not one button in its family's panel but one per free balise
   * (docs/objets/big-beacon.md): each is chosen at once. With none free, the tool stays.
   */
  private addBeaconChoices(state: FamilyState): void {
    const btn = this.buttons.get('beacon');
    if (!btn || !state.family.tools.includes('beacon') || btn.hidden) return;
    const items = this.beaconItems();
    if (items.length === 0) return;
    btn.classList.add('is-replaced');
    for (const item of items) {
      const choice = addChoiceButton(this.fly, item, (id) => this.pickBeacon(Number(id)), btn);
      choice.dataset['beacon'] = item.id;
    }
  }

  /** The button `tool` shows on now: its own, or its folded family's. Null if hidden. */
  private toolAnchor(tool: ToolId): HTMLElement | null {
    const own = this.buttons.get(tool);
    if (own && !own.hidden && own.offsetParent !== null) return own;
    const state = this.families.find((f) => f.family.tools.includes(tool));
    const head = state?.head.btn;
    return head && !head.hidden && !state.group.hidden ? head : null;
  }

  /**
   * The action bar (or the open family in its place) goes above the selection tray when they
   * would cross (see the CSS). Call every frame once the action bar is up to date.
   */
  updateTrayLift(): void {
    // An open family takes the place of the action bar (see the CSS): it lifts instead.
    const hint = this.open ? this.fly : this.root.querySelector<HTMLElement>('.tool-hint');
    const shown = hint !== null && !hint.hidden;
    // Only the horizontal extents: the lift itself never changes them.
    const crosses = (el: HTMLElement): boolean => {
      if (!shown || el.hidden) return false;
      const a = el.getBoundingClientRect();
      const b = hint.getBoundingClientRect();
      return b.width > 0 && a.left < b.right && b.left < a.right;
    };
    const lift = crosses(this.tray);
    if (lift !== this.trayLift) {
      this.trayLift = lift;
      this.root.classList.toggle('tray-lift', lift);
    }
    // The choice strip lifts the action bar by its own height (docs/objets/big-beacon.md).
    const strip = crosses(this.strip.el) ? this.strip.el.offsetHeight + 10 : 0;
    const value = strip > 0 ? `${Math.max(strip, lift ? 60 : 0)}px` : '';
    if (this.root.style.getPropertyValue('--tray-lift') !== value) {
      if (value) this.root.style.setProperty('--tray-lift', value);
      else this.root.style.removeProperty('--tray-lift');
    }
  }

  /**
   * Special building tools (PLAN-recompenses §4.5): the free copies of the native edition
   * chosen in the badge (×1), the picture in that edition, greyed when no copy is free.
   */
  private updateSpecials(): void {
    for (const p of this.pictures) {
      const sp = p.special;
      if (!sp || p.btn.hidden) continue;
      const stock = this.tools.specialStock(sp.type);
      const variant = this.tools.specialVariant(sp.type);
      const free = stock.find((s) => s.edition === variant)?.free ?? 0;
      const key = `${variant}|${stock.map((s) => `${s.edition}:${s.free}`).join()}`;
      if (key === sp.key) continue;
      sp.key = key;
      sp.badge.textContent = `×${free}`;
      const name = t(`tool.${sp.type}` as MessageKey);
      const list = stock
        .map(
          (s) =>
            `${s.edition === 'base' ? t('act.specialBase') : t(`edition.${s.edition}`)} ${s.free}`,
        )
        .join(', ');
      const digit = digitOf(sp.type);
      p.btn.title = `${name}${digit ? ` (${digit})` : ''} · ${t('tool.specialFree', { list })}`;
      p.btn.classList.toggle('build-btn-empty', free === 0);
      this.draw(p, performance.now() / 1000);
    }
  }

  /** Téléporteur tool: the free pairs in its badge, the picture greyed when none is free. */
  private updateTeleporter(): void {
    for (const p of this.pictures) {
      const tp = p.teleporter;
      if (!tp || p.btn.hidden) continue;
      const { owned, free } = this.tools.teleporterStock;
      const key = `${owned}|${free}`;
      if (key === tp.key) continue;
      tp.key = key;
      tp.badge.textContent = `×${free}`;
      p.btn.title = `${t('tool.teleporter')} (K) · ${t('tool.teleporterFree', { n: free, total: owned })}`;
      p.btn.classList.toggle('build-btn-empty', free === 0);
    }
  }

  /**
   * Filons éphémères held: each slot shows its vein, its number on the picture and in the
   * label ("Filon 622"), and what it serves in the title.
   */
  private updateVeins(): void {
    for (const v of this.veins) {
      if (v.btn.hidden) continue;
      const held = this.tools.veinOfTool(v.tool);
      if (!held) continue;
      const size = v.canvas.clientWidth;
      const drawn = `${held.vein.index}|${held.open}|${size}|${devicePixelRatio}|${getLocale()}`;
      if (drawn === v.drawn) continue;
      v.drawn = drawn;
      const value = formatFull(held.vein.value, getLocale());
      if (v.label) v.label.textContent = t('tool.veinValue', { value });
      const goal = veinGoalLabel(held.vein.goal, held.open);
      v.btn.title = t('tool.veinTitle', { value, goal });
      v.btn.setAttribute('aria-label', t('tool.veinTitle', { value, goal }));
      if (size === 0) continue;
      const ctx = prepareCanvas(v.canvas, size);
      if (ctx) drawVeinShape(ctx, 0, 0, size, { value: held.vein.value });
    }
  }

  /** Balise tool: the free balises in its badge, the picture greyed when none is free. */
  private updateBeacon(): void {
    for (const p of this.pictures) {
      const bp = p.beacon;
      if (!bp || p.btn.hidden) continue;
      const { owned, free } = this.tools.beaconStock;
      const next = this.tools.nextBeacon;
      const key = `${owned}|${free}|${next?.index}`;
      if (key === bp.key) continue;
      bp.key = key;
      bp.badge.textContent = `×${free}`;
      p.btn.title = `${t('tool.beacon')} (O) · ${t('tool.beaconFree', { n: free, total: owned })}`;
      p.btn.classList.toggle('build-btn-empty', free === 0);
      // The picture follows the balise the tool places next.
      this.draw(p, performance.now() / 1000);
    }
  }

  /** The new pictures arrive with a quarter turn from the old orientation. */
  private turn(delta: number): void {
    const from = delta === 3 ? 90 : -90 * delta;
    const canvases = [
      ...this.pictures.filter((p) => iconRotates(p.tool) && !p.btn.hidden).map((p) => p.canvas),
      ...this.families
        .map((f) => f.head)
        .filter((h) => h.shown && isIconTool(h.shown) && iconRotates(h.shown) && !h.btn.hidden)
        .map((h) => h.canvas),
    ];
    for (const canvas of canvases) {
      canvas.animate?.([{ transform: `rotate(${from}deg)` }, { transform: 'rotate(0deg)' }], {
        duration: TURN_MS,
        easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)',
      });
    }
  }

  private drawPictures(force: boolean): void {
    for (const p of this.pictures) {
      if (p.btn.hidden) continue;
      const size = p.canvas.clientWidth;
      const key = `${size}|${iconRotates(p.tool) ? this.rot : 0}|${devicePixelRatio}`;
      if (force || key !== p.drawn) this.draw(p, performance.now() / 1000);
    }
    if (force && this.edition) this.edition.drawn = '';
    this.updateEdition();
    for (const { head } of this.families) {
      if (!head.btn.hidden && !head.canvas.hidden) this.drawHead(head, force);
    }
  }

  /**
   * Edition tool (PLAN-recompenses §4.5): the grade of its variant and its free cards in
   * its badge (the title counts both editions).
   */
  private updateEdition(): void {
    const e = this.edition;
    const btn = this.buttons.get('edition');
    if (!e || !btn || btn.hidden) return;
    const { tools } = this;
    const free = SPECIAL_EDITIONS.map((ed) => tools.freeEditions(ed));
    const key = `${free.join()}|${tools.editionVariant}`;
    if (key !== this.editionKey) {
      this.editionKey = key;
      e.badge.textContent = `×${tools.freeEditions(tools.editionVariant)}`;
      const [b = 0, l = 0] = free;
      btn.title = `${t('tool.edition')} (G) · ${t('tool.editionFree', { b, l })}`;
      btn.classList.toggle(
        'build-btn-empty',
        free.every((n) => n === 0),
      );
    }
    const size = e.canvas.clientWidth;
    const drawn = `${size}|${tools.editionVariant}|${devicePixelRatio}`;
    if (size === 0 || drawn === e.drawn) return;
    e.drawn = drawn;
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(size * dpr);
    e.canvas.width = px;
    e.canvas.height = px;
    const ctx = e.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCardArt(ctx, { kind: 'edition', edition: tools.editionVariant }, size);
  }

  private draw(p: Picture, time: number): void {
    const size = p.canvas.clientWidth;
    if (size === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(size * dpr);
    if (p.canvas.width !== px) {
      p.canvas.width = px;
      p.canvas.height = px;
    }
    const ctx = p.canvas.getContext('2d');
    if (!ctx) return;
    const rot = iconRotates(p.tool) ? this.rot : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const native = p.special
      ? this.tools.specialVariant(p.special.type)
      : p.beacon
        ? (this.tools.nextBeacon?.edition ?? 'base')
        : 'base';
    const edition = native === 'base' ? undefined : native;
    const big = p.beacon !== undefined && this.tools.nextBeacon?.size === 'big';
    drawToolIcon(ctx, p.tool, rot, size, this.reducedMotion ? 0 : time, edition, big);
    p.drawn = `${size}|${rot}|${devicePixelRatio}`;
  }

  /** Copy and cut when a zone or a building is selected; paste when the clipboard holds one. */
  private updateTray(): void {
    const { tools } = this;
    const target = tools.copyTarget !== null && !this.bubbleOnly;
    const zone = tools.selectedZone !== null;
    const paste = tools.isAvailable('paste');
    const key = `${target}|${zone}|${paste}|${tools.tool === 'paste'}`;
    if (key === this.trayKey) return;
    this.trayKey = key;
    this.trayButtons.get('copy')?.toggleAttribute('hidden', !target);
    this.trayButtons.get('cut')?.toggleAttribute('hidden', !target);
    // A plan is a part of the factory: offered for a zone, not for one selected building.
    this.trayButtons.get('savePlan')?.toggleAttribute('hidden', !zone);
    this.trayButtons.get('plans')?.toggleAttribute('hidden', !paste);
    const pasteBtn = this.trayButtons.get('paste');
    if (pasteBtn) {
      pasteBtn.hidden = !paste;
      pasteBtn.setAttribute('aria-pressed', String(tools.tool === 'paste'));
    }
    this.tray.hidden = !target && !paste;
  }
}
