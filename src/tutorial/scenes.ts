import type { ToolId } from '../build/tools';
import type { Feature, PlaceableType, Track } from '../config/balance';
import type { Rot } from '../core/grid';
import type { OperatorType } from '../config/buildings';
import type { MessageKey } from '../i18n';
import type { ObstacleKind } from '../config/obstacles';
import type { Deposit } from '../world/deposits';

/** A tile position. */
export interface Pt {
  x: number;
  y: number;
}

/**
 * One action of the virtual player. Taps and drags go through the real `ToolController`,
 * so the demo shows the same ghosts and builds exactly what a player would.
 */
export type DemoAction =
  | { kind: 'tool'; tool: ToolId }
  /** `aim`: how long the ghost stays in view before it is built (ms), when it is worth a look. */
  | { kind: 'tap'; at: Pt; aim?: number }
  /** Press at `from`, follow the L-shaped belt path to `to`, release. */
  | { kind: 'drag'; from: Pt; to: Pt }
  | { kind: 'wait'; ms: number }
  /** Copy the selected zone, as the Copy button does; a `tap` then pastes it. */
  | { kind: 'copy' }
  /**
   * Click a piece of the game's interface (scenes with `ui`): the pointer glides to it,
   * presses, releases, and the interface reacts as in the game. `still` marks the moment
   * the still picture (reduced motion) shows: the pointer resting on the target.
   */
  | { kind: 'click'; target: UiTarget; still?: boolean }
  /**
   * Glide the view by `by` tiles from where the scene frames it, in `ms` (the sources demo:
   * the game takes the view to the building a number comes from).
   */
  | { kind: 'look'; by: Pt; ms: number }
  /**
   * Write `text` on the marker of tile `at`, letter by letter (the marker demo: the game
   * types it in its marker editor, the demo shows it straight on the board).
   */
  | { kind: 'write'; at: Pt; text: MessageKey }
  /**
   * Zoom the view to `scale` times the zoom that frames the scene, in `ms`, gliding by `by`
   * tiles on the way (the marker demo: from afar, only the markers stay readable).
   */
  | { kind: 'zoom'; scale: number; by: Pt; ms: number };

/**
 * Interface elements a demo can click: the upgrades button, its Upgrade button and the
 * close button of the panel (either panel), the ∑ button, the row of the scene's `locate`
 * number in the ∑ panel, and the close button of the sources pill.
 */
export type UiTarget = 'upgrades' | 'buy' | 'close' | 'delivered' | 'row' | 'pillClose';

/**
 * Size of the picture of the interface drawn over a `ui` scene, and where its targets are
 * in it, in the same unit (an 18 px tile of the scene, see `view`). The overlay is laid out
 * with these exact numbers (src/ui/styles.css, `.tut-ui`), so the pointer lands on them.
 */
export const UI_STAGE = { w: 522, h: 252 } as const;
export const UI_POINTS: Record<UiTarget, Pt> = {
  upgrades: { x: 474, y: 20 },
  buy: { x: 409, y: 134 },
  close: { x: 491, y: 58 },
  delivered: { x: 418, y: 20 },
  row: { x: 333, y: 138 },
  pillClose: { x: 347, y: 229 },
};

/** A group of actions shown under one caption. */
export interface DemoStep {
  caption: MessageKey;
  params?: Record<string, string | number>;
  actions: DemoAction[];
}

/** Something built before the script starts (the player already knows how). */
export type Prebuilt =
  | { kind: 'extractor'; at: Pt }
  | { kind: 'belt'; from: Pt; to: Pt }
  /** An operator, origin `at` (its top left tile) and turn `rot`. */
  | { kind: 'building'; type: OperatorType; at: Pt; rot: Rot };

/** Which picture of the game's interface a `ui` scene draws over the factory. */
export type DemoUiKind = 'upgrades' | 'delivered';

/** An object of the board placed by hand in a scene (docs/obstacles): centre and turn. */
export interface SceneObstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  angle: number;
}

export interface DemoScene {
  deposits: Deposit[];
  /** Objects lying on the board (none by default: a scene has no generated map). */
  obstacles?: SceneObstacle[];
  /** Buildings the scene needs unlocked, besides the extractor. */
  unlock: PlaceableType[];
  prebuilt: Prebuilt[];
  steps: DemoStep[];
  /** Value the hub asks for, and that the finished factory delivers. */
  target: number;
  /** Tiles to keep in view (inclusive), hub included. */
  view: { x0: number; y0: number; x1: number; y1: number };
  /**
   * The scene draws the game's interface (top bar, upgrades or ∑ panel) over the factory,
   * and its pointer moves in `UI_STAGE` units. `view` is then 29 × 14 tiles including the
   * margin, so that tiles and interface line up.
   */
  ui?: DemoUiKind;
  /** Upgrade levels of the scene, instead of the quick ones of the other demos. */
  upgrades?: Partial<Record<Track, number>>;
  /** Features the scene has unlocked (the ∑ panel, clickable numbers). */
  features?: Feature[];
  /** Seconds the prebuilt factory runs before the script starts: it is already delivering. */
  warmup?: number;
  /** The number the `row` target of the ∑ panel stands for. */
  locate?: number;
}

export type DemoId =
  | 'start'
  | 'adder'
  | 'multiplier'
  | 'subtractor'
  | 'divider'
  | 'exponent'
  | 'storage'
  | 'bridge'
  | 'tunnel'
  | 'upgrades'
  | 'delivered'
  | 'sources'
  | 'markers'
  | 'eraser'
  | 'clipboard';

const tool = (t: ToolId): DemoAction => ({ kind: 'tool', tool: t });
const tap = (x: number, y: number): DemoAction => ({ kind: 'tap', at: { x, y } });
const drag = (x1: number, y1: number, x2: number, y2: number): DemoAction => ({
  kind: 'drag',
  from: { x: x1, y: y1 },
  to: { x: x2, y: y2 },
});
const wait = (ms: number): DemoAction => ({ kind: 'wait', ms });
const click = (target: UiTarget, still = false): DemoAction => ({ kind: 'click', target, still });
const look = (dx: number, dy: number, ms: number): DemoAction => ({
  kind: 'look',
  by: { x: dx, y: dy },
  ms,
});
const write = (x: number, y: number, text: MessageKey): DemoAction => ({
  kind: 'write',
  at: { x, y },
  text,
});
const zoom = (scale: number, ms: number, dx = 0, dy = 0): DemoAction => ({
  kind: 'zoom',
  scale,
  by: { x: dx, y: dy },
  ms,
});
const extractor = (x: number, y: number): Prebuilt => ({ kind: 'extractor', at: { x, y } });
const belt = (x1: number, y1: number, x2: number, y2: number): Prebuilt => ({
  kind: 'belt',
  from: { x: x1, y: y1 },
  to: { x: x2, y: y2 },
});
const adder = (x: number, y: number): Prebuilt => ({
  kind: 'building',
  type: 'adder',
  at: { x, y },
  rot: 0,
});

/**
 * The factory of the ∑ demos, already running. On the left of the hub, 1 + 2 = 3 for the
 * level. Further left, out of view, an old line still makes 1 + 1 = 2, which nothing needs
 * any more: only its long belt along the bottom shows that it exists.
 */
const SUM_FACTORY: Pick<DemoScene, 'deposits' | 'unlock' | 'prebuilt' | 'target' | 'warmup'> = {
  deposits: [
    { x: -12, y: -1, value: 1 },
    { x: -7, y: -5, value: 2 },
    { x: -20, y: -4, value: 1 },
  ],
  unlock: ['adder'],
  prebuilt: [
    // The level: 1 into A from the left, 2 into B from above, 3 out to the right.
    extractor(-12, -1),
    extractor(-7, -5),
    adder(-8, -1),
    belt(-10, -1, -9, -1),
    belt(-7, -3, -7, -2),
    belt(-6, 0, -4, 0),
    // The old line: one extractor feeds A and B, the sum goes down then right to the hub.
    extractor(-20, -4),
    adder(-21, 0),
    belt(-21, -2, -21, -1),
    belt(-20, -2, -20, -1),
    belt(-20, 2, -4, 2),
  ],
  target: 3,
  warmup: 12,
};

/**
 * Scripted mini factories (PLAN §7.5). The hub covers tiles -3..2 on both axes. Drags end
 * on the tile just before a building: the last belt points into it, and the ghost never
 * shows the red tile a drag onto the building itself would. Every scene is played to its
 * end by a unit test, which checks that the hub receives `target`.
 */
export const DEMOS: Record<DemoId, DemoScene> = {
  // Extractor on a 1, belts to the hub.
  start: {
    deposits: [{ x: 8, y: 0, value: 1 }],
    unlock: [],
    prebuilt: [],
    steps: [
      { caption: 'tut.step.extractor', actions: [tool('extractor'), tap(8, 0)] },
      { caption: 'tut.step.belt', actions: [tool('belt'), drag(6, 0, 3, 0)] },
      { caption: 'tut.step.deliver', actions: [tool('none'), wait(2500)] },
    ],
    target: 1,
    view: { x0: -3, y0: -3, x1: 9, y1: 2 },
  },
  // Only 1s when the adder arrives (level 1): one deposit of 1 feeds two adders in a chain.
  // The first makes 1 + 1, its sum goes into A of the second, which adds another 1.
  adder: {
    deposits: [{ x: 10, y: -4, value: 1 }],
    unlock: ['adder'],
    prebuilt: [extractor(10, -4)],
    steps: [
      { caption: 'tut.step.placeTwo', actions: [tool('adder'), tap(5, -4), tap(5, 0)] },
      {
        caption: 'tut.step.inputs',
        actions: [tool('belt'), drag(9, -6, 5, -5), drag(8, -4, 7, -4)],
      },
      { caption: 'tut.step.chain', actions: [drag(5, -2, 5, -1), drag(8, -3, 7, 0)] },
      { caption: 'tut.step.output', actions: [drag(4, 1, 3, 1)] },
      {
        caption: 'tut.step.formula',
        params: { formula: '1 + 1 = 2, 2 + 1 = 3' },
        actions: [tool('none'), wait(3500)],
      },
    ],
    target: 3,
    view: { x0: -3, y0: -7, x1: 11, y1: 2 },
  },
  // Inputs at both ends, the product leaves from the middle.
  multiplier: {
    deposits: [
      { x: 5, y: -4, value: 2 },
      { x: 11, y: 0, value: 3 },
    ],
    unlock: ['multiplier'],
    prebuilt: [extractor(5, -4), extractor(11, 0)],
    steps: [
      { caption: 'tut.step.place', actions: [tool('multiplier'), tap(6, 0)] },
      { caption: 'tut.step.inputs', actions: [tool('belt'), drag(5, -2, 5, -1), drag(9, 0, 8, 0)] },
      { caption: 'tut.step.output', actions: [drag(6, 1, 3, 1)] },
      {
        caption: 'tut.step.formula',
        params: { formula: '2 × 3 = 6' },
        actions: [tool('none'), wait(3000)],
      },
    ],
    target: 6,
    view: { x0: -3, y0: -5, x1: 12, y1: 2 },
  },
  // A on top, B at the bottom right: 5 − 2.
  subtractor: {
    deposits: [
      { x: 6, y: -5, value: 5 },
      { x: 11, y: 0, value: 2 },
    ],
    unlock: ['subtractor'],
    prebuilt: [extractor(6, -5), extractor(11, 0)],
    steps: [
      { caption: 'tut.step.place', actions: [tool('subtractor'), tap(6, -1)] },
      {
        caption: 'tut.step.inputs',
        actions: [tool('belt'), drag(6, -3, 6, -2), drag(9, 0, 8, 0)],
      },
      { caption: 'tut.step.output', actions: [drag(5, 0, 3, 0)] },
      {
        caption: 'tut.step.formula',
        params: { formula: '5 − 2 = 3' },
        actions: [tool('none'), wait(3000)],
      },
    ],
    target: 3,
    view: { x0: -3, y0: -6, x1: 12, y1: 2 },
  },
  // 7 ÷ 2: the quotient and the remainder leave from two tiles, onto one belt.
  divider: {
    deposits: [
      { x: 5, y: -4, value: 7 },
      { x: 10, y: 0, value: 2 },
    ],
    unlock: ['divider'],
    prebuilt: [extractor(5, -4), extractor(10, 0)],
    steps: [
      { caption: 'tut.step.place', actions: [tool('divider'), tap(5, 0)] },
      { caption: 'tut.step.inputs', actions: [tool('belt'), drag(5, -2, 5, -1), drag(8, 0, 7, 0)] },
      { caption: 'tut.step.outputs', actions: [drag(6, 2, 3, 2)] },
      { caption: 'tut.step.division', actions: [tool('none'), wait(3000)] },
    ],
    target: 3,
    view: { x0: -3, y0: -5, x1: 11, y1: 2 },
  },
  // On the left of the hub: A from the left, B from the top, the power leaves on the right.
  exponent: {
    deposits: [
      { x: -12, y: 1, value: 2 },
      { x: -7, y: -4, value: 3 },
    ],
    unlock: ['exponent'],
    prebuilt: [extractor(-12, 1), extractor(-7, -4)],
    steps: [
      { caption: 'tut.step.place', actions: [tool('exponent'), tap(-8, 0)] },
      {
        caption: 'tut.step.inputs',
        actions: [tool('belt'), drag(-10, 1, -9, 1), drag(-7, -2, -7, -1)],
      },
      { caption: 'tut.step.output', actions: [drag(-6, 1, -4, 1)] },
      {
        caption: 'tut.step.formula',
        params: { formula: '2³ = 8' },
        actions: [tool('none'), wait(3000)],
      },
    ],
    target: 8,
    view: { x0: -13, y0: -5, x1: 2, y1: 2 },
  },
  // Extractor → storage → hub.
  storage: {
    deposits: [{ x: 12, y: 0, value: 1 }],
    unlock: ['storage'],
    prebuilt: [extractor(12, 0)],
    steps: [
      { caption: 'tut.step.place', actions: [tool('storage'), tap(6, 0)] },
      { caption: 'tut.step.fill', actions: [tool('belt'), drag(10, 0, 8, 0)] },
      { caption: 'tut.step.output', actions: [drag(4, 0, 3, 0)] },
      { caption: 'tut.step.store', actions: [tool('none'), wait(3000)] },
    ],
    target: 1,
    view: { x0: -3, y0: -3, x1: 13, y1: 2 },
  },
  // A belt drawn across another one gets a bridge.
  bridge: {
    deposits: [
      { x: 9, y: 0, value: 1 },
      { x: 5, y: -6, value: 2 },
    ],
    unlock: ['bridge'],
    prebuilt: [
      extractor(9, 0),
      extractor(5, -6),
      { kind: 'belt', from: { x: 7, y: 0 }, to: { x: 2, y: 0 } },
    ],
    steps: [
      { caption: 'tut.step.cross', actions: [tool('belt'), drag(5, -4, 3, 2)] },
      { caption: 'tut.step.bridge', actions: [tool('none'), wait(3500)] },
    ],
    target: 2,
    view: { x0: -3, y0: -7, x1: 10, y1: 2 },
  },
  // A belt drawn across a ruler goes under it, then one drawn across an extractor goes
  // under the extractor too (docs/obstacles/tunnel-visuels.html).
  tunnel: {
    deposits: [
      { x: 10, y: 0, value: 1 },
      { x: 14, y: 1, value: 1 },
    ],
    obstacles: [{ kind: 'ruler', x: 6.5, y: -0.6, angle: 86 }],
    unlock: ['tunnel'],
    prebuilt: [extractor(10, 0), extractor(14, 1)],
    steps: [
      { caption: 'tut.step.under', actions: [tool('belt'), drag(8, 0, 3, 0)] },
      { caption: 'tut.step.underBuilding', actions: [drag(12, 1, 3, 1)] },
      { caption: 'tut.step.tunnel', actions: [tool('none'), wait(4000)] },
    ],
    target: 1,
    view: { x0: -3, y0: -5, x1: 16, y1: 4 },
  },
  // The factory on the left of the hub, slow belts: click ⇧, upgrade the belts, they run
  // twice as fast (the real simulation: the belt level goes from 1 to 2).
  upgrades: {
    deposits: [{ x: -11, y: 0, value: 1 }],
    unlock: [],
    prebuilt: [extractor(-11, 0), { kind: 'belt', from: { x: -9, y: 0 }, to: { x: -4, y: 0 } }],
    steps: [
      { caption: 'tut.up.badge', actions: [wait(1500)] },
      { caption: 'tut.up.open', actions: [click('upgrades')] },
      { caption: 'tut.up.buy', actions: [click('buy', true)] },
      { caption: 'tut.up.faster', actions: [click('close'), wait(2800)] },
    ],
    target: 1,
    view: { x0: -13, y0: -7, x1: 14, y1: 5 },
    ui: 'upgrades',
    upgrades: { belt: 1, extractor: 1 },
  },
  // Nombres livrés (docs/objets/delivered.md): the new ∑ button opens the panel, where the
  // level's 3 stands out and the old line's 2 is greyed: it serves nothing any more.
  delivered: {
    ...SUM_FACTORY,
    steps: [
      { caption: 'tut.deliv.button', actions: [wait(1500)] },
      { caption: 'tut.deliv.open', actions: [click('delivered')] },
      { caption: 'tut.deliv.level', actions: [wait(2400)] },
      { caption: 'tut.deliv.obsolete', actions: [wait(2800)] },
      { caption: 'tut.deliv.close', actions: [click('close', true), wait(1200)] },
    ],
    view: { x0: -13, y0: -7, x1: 14, y1: 5 },
    ui: 'delivered',
    features: ['delivered'],
  },
  // Origine des nombres (docs/objets/sources.md): a click on the greyed 2 takes the view to
  // the adder that still makes it, framed in chalk.
  sources: {
    ...SUM_FACTORY,
    steps: [
      { caption: 'tut.src.open', actions: [click('delivered')] },
      { caption: 'tut.src.click', actions: [click('row')] },
      { caption: 'tut.src.view', actions: [look(-13, 0, 1500), wait(600)] },
      { caption: 'tut.src.done', actions: [click('pillClose', true), wait(1200)] },
    ],
    view: { x0: -13, y0: -7, x1: 14, y1: 5 },
    ui: 'delivered',
    features: ['delivered', 'sources'],
    locate: 2,
  },
  // Tampon (docs/objets/eraser.md): a belt full of 1s, stopped short of the hub. Their
  // extractor goes, the 1s stay; wiped off, the belt takes the 2s of the new line to the hub.
  eraser: {
    deposits: [
      { x: 11, y: 0, value: 1 },
      { x: 7, y: -4, value: 2 },
    ],
    unlock: [],
    prebuilt: [extractor(11, 0), extractor(7, -4), belt(9, 0, 5, 0)],
    steps: [
      { caption: 'tut.era.move', actions: [tool('demolish'), tap(11, 0), wait(700)] },
      { caption: 'tut.era.wipe', actions: [tool('clear'), drag(4, -1, 10, 1), wait(1400)] },
      { caption: 'tut.era.line', actions: [tool('belt'), drag(7, -2, 7, -1), drag(4, 0, 3, 0)] },
      { caption: 'tut.era.done', actions: [tool('none'), wait(3500)] },
    ],
    target: 2,
    view: { x0: -3, y0: -6, x1: 13, y1: 2 },
    features: ['eraser'],
    warmup: 12,
  },
  // Copier-coller (docs/objets/clipboard.md): a line that makes 1 + 1 = 2 from one deposit is
  // selected, copied, and pasted on the next deposit of 1. The hub takes both.
  clipboard: {
    deposits: [
      { x: 10, y: -4, value: 1 },
      { x: 10, y: 1, value: 1 },
    ],
    unlock: ['adder'],
    prebuilt: [
      extractor(10, -4),
      adder(5, -4),
      belt(9, -6, 5, -5),
      belt(8, -4, 7, -4),
      belt(4, -3, 3, -3),
    ],
    steps: [
      { caption: 'tut.copy.select', actions: [tool('select'), drag(3, -6, 11, -3), wait(900)] },
      { caption: 'tut.copy.copy', actions: [{ kind: 'copy' }, wait(1100)] },
      {
        caption: 'tut.copy.paste',
        actions: [{ kind: 'tap', at: { x: 7, y: 0 }, aim: 1300 }, wait(700)],
      },
      { caption: 'tut.copy.done', actions: [tool('none'), wait(4500)] },
    ],
    target: 2,
    view: { x0: -3, y0: -6, x1: 12, y1: 3 },
    features: ['clipboard'],
    warmup: 12,
  },
  // Marqueurs (docs/objets/markers.md): an outpost on a 47 far right of the hub. A marker
  // goes beside its line, its note is written, then the view zooms out until only the
  // marker stays readable, and comes back to it.
  markers: {
    // Around it, deposits without a line: zoomed out, they lose their numbers.
    deposits: [
      { x: 20, y: 0, value: 47 },
      { x: -10, y: -5, value: 1 },
      { x: -14, y: 4, value: 2 },
      { x: 7, y: -9, value: 3 },
      { x: 30, y: -7, value: 5 },
      { x: 27, y: 8, value: 2 },
      { x: 9, y: 9, value: 7 },
      { x: -22, y: -2, value: 4 },
    ],
    unlock: [],
    prebuilt: [extractor(20, 0), belt(18, 0, 3, 0)],
    steps: [
      { caption: 'tut.mark.tool', actions: [tool('marker')] },
      { caption: 'tut.mark.place', actions: [tap(16, -2)] },
      { caption: 'tut.mark.write', actions: [write(16, -2, 'tut.mark.note'), wait(600)] },
      { caption: 'tut.mark.far', actions: [tool('none'), zoom(0.16, 1800), wait(1600)] },
      { caption: 'tut.mark.find', actions: [zoom(1.6, 1800, 6.5, -1), wait(1800)] },
    ],
    target: 47,
    view: { x0: -3, y0: -5, x1: 22, y1: 3 },
    features: ['markers'],
    warmup: 6,
  },
};
