import type { ToolId } from '../build/tools';
import type { PlaceableType, Track } from '../config/balance';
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
  | { kind: 'tap'; at: Pt }
  /** Press at `from`, follow the L-shaped belt path to `to`, release. */
  | { kind: 'drag'; from: Pt; to: Pt }
  | { kind: 'wait'; ms: number }
  /**
   * Click a piece of the game's interface (scenes with `ui`): the pointer glides to it,
   * presses, releases, and the interface reacts as in the game. `still` marks the moment
   * the still picture (reduced motion) shows: the pointer resting on the target.
   */
  | { kind: 'click'; target: UiTarget; still?: boolean };

/** Interface elements a demo can click. */
export type UiTarget = 'upgrades' | 'buy' | 'close';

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
};

/** A group of actions shown under one caption. */
export interface DemoStep {
  caption: MessageKey;
  params?: Record<string, string | number>;
  actions: DemoAction[];
}

/** Something built before the script starts (the player already knows how). */
export type Prebuilt = { kind: 'extractor'; at: Pt } | { kind: 'belt'; from: Pt; to: Pt };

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
   * The scene draws the game's interface (top bar, upgrades panel) over the factory, and
   * its pointer moves in `UI_STAGE` units. `view` is then 29 × 14 tiles including the
   * margin, so that tiles and interface line up.
   */
  ui?: boolean;
  /** Upgrade levels of the scene, instead of the quick ones of the other demos. */
  upgrades?: Partial<Record<Track, number>>;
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
  | 'upgrades';

const tool = (t: ToolId): DemoAction => ({ kind: 'tool', tool: t });
const tap = (x: number, y: number): DemoAction => ({ kind: 'tap', at: { x, y } });
const drag = (x1: number, y1: number, x2: number, y2: number): DemoAction => ({
  kind: 'drag',
  from: { x: x1, y: y1 },
  to: { x: x2, y: y2 },
});
const wait = (ms: number): DemoAction => ({ kind: 'wait', ms });
const click = (target: UiTarget, still = false): DemoAction => ({ kind: 'click', target, still });
const extractor = (x: number, y: number): Prebuilt => ({ kind: 'extractor', at: { x, y } });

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
    ui: true,
    upgrades: { belt: 1, extractor: 1 },
  },
};
