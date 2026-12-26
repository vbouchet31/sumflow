import { applyBeltPlan, computeLPath, planBeltPath } from '../build/beltPath';
import { applyBuildingPlan, planExtractor, planOperator } from '../build/placement';
import { ToolController, type ToolEvents, type ToolId } from '../build/tools';
import { TICK_RATE } from '../config/balance';
import { type MessageKey, t as tr } from '../i18n';
import { purchase } from '../sim/progression';
import { createInitialState } from '../sim/state';
import { runTicks } from '../sim/tick';
import { syncUpgradeRequirements } from '../sim/upgrades';
import { World } from '../sim/world';
import { DepositMap } from '../world/chunks';
import { type Deposit, depositContains } from '../world/deposits';
import { makeObstacle, ObstacleMap } from '../world/obstacles';
import {
  type DemoAction,
  type DemoScene,
  type Pt,
  type SceneObstacle,
  UI_POINTS,
  UI_STAGE,
  type UiTarget,
} from './scenes';

/** Pointer speed of the virtual player, in tiles per second. */
const MOVE_SPEED = 7;
/** Belt drags are slower, so the ghost can be read as it grows. */
const DRAG_SPEED = 5;
const MIN_MOVE_MS = 250;
const PRESS_MS = 220;
const PAUSE_MS = 350;
const AIM_MS = 250;
/** Pointer speed over the interface of a `ui` scene, in its own units per second. */
const UI_SPEED = 300;
/** Upgrade levels of the demo factory: quick results, belts slow enough to follow. */
const DEMO_UPGRADES = { belt: 3, extractor: 2, adder: 8, multiplier: 8, subdiv: 8, exponent: 8 };
/** Simulated time used for the still picture shown when animations are reduced. */
const STILL_SECONDS = 6;

/** Deposits and objects of a scene only: no generated map around them. */
export class SceneDeposits extends DepositMap {
  constructor(
    private readonly list: readonly Deposit[],
    obstacles: readonly SceneObstacle[] = [],
  ) {
    super(0);
    this.obstacles = new ObstacleMap(
      0,
      () => [],
      obstacles.map((o, i) => makeObstacle(i + 1, o.kind, o.x, o.y, o.angle)),
    );
  }

  override getChunk(): readonly Deposit[] {
    return this.list;
  }

  override depositAt(x: number, y: number): Deposit | null {
    return this.list.find((d) => depositContains(d, x, y)) ?? null;
  }

  override findNearest(value: number): Deposit | null {
    return this.list.find((d) => d.value === value) ?? null;
  }
}

/** A world holding the scene's deposits and prebuilt objects, at time 0. */
export function sceneWorld(scene: DemoScene): World {
  const state = createInitialState(1);
  state.maxExtraction = Math.max(...scene.deposits.map((d) => d.value));
  state.unlockedBuildings.push(...scene.unlock);
  Object.assign(state.upgrades, DEMO_UPGRADES, scene.upgrades);
  state.unlockedFeatures.push(...(scene.features ?? []));
  if (scene.ui === 'upgrades') {
    // The real upgrades of the game: the belt one is ready, the extractor one is not.
    state.unlockedFeatures.push('upgrades');
    syncUpgradeRequirements(state);
    for (const r of state.upgradeReqs.belt) r.delivered = r.required;
  }
  // The hub asks for the scene's result, with a quantity that is never reached.
  state.levelRequirement = { value: scene.target, required: 50, delivered: 0 };
  const world = new World(state, new SceneDeposits(scene.deposits, scene.obstacles));
  for (const p of scene.prebuilt) {
    if (p.kind === 'extractor') applyBuildingPlan(world, planExtractor(world, p.at.x, p.at.y));
    else if (p.kind === 'building')
      applyBuildingPlan(world, planOperator(world, p.type, p.at.x, p.at.y, p.rot));
    else
      applyBeltPlan(
        world,
        planBeltPath(world, computeLPath(p.from.x, p.from.y, p.to.x, p.to.y, false)),
      );
  }
  // The factory already runs: items on its belts, numbers delivered over the last seconds.
  if (scene.warmup) {
    runTicks(world, Math.round(scene.warmup * TICK_RATE));
    if (state.levelRequirement) state.levelRequirement.delivered = 0;
  }
  return world;
}

/** One timed piece of the script. `update` receives the progress, 0 to 1. */
interface Segment {
  ms: number;
  start?: () => void;
  update?: (t: number) => void;
  end?: () => void;
}

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** What the interface drawn over a `ui` scene shows; the view reads it after each `advance`. */
export interface DemoUi {
  /** The green dot of the upgrades button: an upgrade is ready. */
  badge: boolean;
  /** The upgrades panel is open. */
  panel: boolean;
  /** The element the pointer is pressing, if any. */
  pressed: UiTarget | null;
  /** The belt upgrade was bought. */
  bought: boolean;
  /** The panel was closed after the purchase: the result is on show. */
  result: boolean;
  /** The ∑ panel is open. */
  delivered: boolean;
  /** Number whose sources the pill shows (the view went to its building), or null. */
  located: number | null;
  /** How far the view has glided from where the scene frames it, in tiles. */
  look: Pt;
  /** Zoom of the view, as a multiple of the zoom that frames the scene. */
  zoom: number;
}

/** Time to write one letter of a marker's note (`write`). */
const LETTER_MS = 110;

/**
 * Plays a scene (PLAN §7.5): a virtual pointer selects tools, taps and drags through a
 * real `ToolController`, while the simulation runs. No DOM: the view reads `pointer`,
 * `tool`, `caption` and the world after each `advance`.
 */
export class DemoScript {
  readonly world: World;
  readonly tools: ToolController;
  /** Interface state of a `ui` scene. */
  readonly ui: DemoUi = {
    badge: true,
    panel: false,
    pressed: null,
    bought: false,
    result: false,
    delivered: false,
    located: null,
    look: { x: 0, y: 0 },
    zoom: 1,
  };
  /** Pointer position in tiles (centre of a tile = `x + 0.5`), or in `UI_STAGE` units. */
  readonly pointer = { x: 0, y: 0, pressed: false, visible: false };
  caption: { key: MessageKey; params?: Record<string, string | number> } | null = null;
  /** Hub deliveries by value since the start. */
  readonly delivered = new Map<number, number>();
  private readonly segments: Segment[] = [];
  private index = 0;
  private elapsed = 0;
  private started = false;
  /** Index of the first segment after the still picture's moment (`click` with `still`). */
  private stillIndex = -1;
  private tickCarry = 0;
  /** Where the next move starts from, while the script is being compiled. */
  private cursor: Pt;

  constructor(
    readonly scene: DemoScene,
    /** Touch: the finger only shows ghosts while it is down, as in the game. */
    private readonly touch = false,
    /** What the demo's tools report (the view plays the chalk effects with them). */
    events: ToolEvents = {},
  ) {
    this.world = sceneWorld(scene);
    this.tools = new ToolController(this.world, events);
    this.world.events.on('delivered', ({ value }) => {
      this.delivered.set(value, (this.delivered.get(value) ?? 0) + 1);
    });
    const { view } = scene;
    // The pointer comes in from the bottom right corner of the view.
    this.cursor = { x: view.x1, y: view.y1 };
    this.pointer.x = scene.ui ? UI_STAGE.w - 17 : view.x1 + 0.5;
    this.pointer.y = scene.ui ? UI_STAGE.h - 14 : view.y1 + 0.5;
    for (const step of scene.steps) {
      this.segments.push({
        ms: 0,
        start: () => {
          this.caption = step.params
            ? { key: step.caption, params: step.params }
            : { key: step.caption };
        },
      });
      for (const action of step.actions) this.compile(action);
    }
  }

  get tool(): ToolId {
    return this.tools.tool;
  }

  get done(): boolean {
    return this.index >= this.segments.length;
  }

  /** Total length of the script, in milliseconds. */
  get duration(): number {
    return this.segments.reduce((n, s) => n + s.ms, 0);
  }

  /** Move the script and the simulation forward by `ms` milliseconds. */
  advance(ms: number): void {
    this.tickCarry += (ms * TICK_RATE) / 1000;
    const ticks = Math.floor(this.tickCarry);
    this.tickCarry -= ticks;
    let left = ms;
    while (!this.done) {
      const seg = this.segments[this.index];
      if (!seg) break;
      if (!this.started) {
        this.started = true;
        this.elapsed = 0;
        seg.start?.();
      }
      const room = seg.ms - this.elapsed;
      const used = Math.min(room, left);
      this.elapsed += used;
      left -= used;
      seg.update?.(seg.ms > 0 ? this.elapsed / seg.ms : 1);
      if (this.elapsed < seg.ms) break;
      seg.end?.();
      this.index++;
      this.started = false;
    }
    runTicks(this.world, ticks);
  }

  /** Play everything at once, then let the factory run: the still picture. */
  finish(): void {
    if (this.stillIndex >= 0) {
      // The pointer resting on its target, the factory already running.
      while (this.index < this.stillIndex) this.advance(50);
      return;
    }
    while (!this.done) this.advance(1000);
    this.advance(STILL_SECONDS * 1000);
    this.pointer.visible = false;
  }

  // ---- compilation -------------------------------------------------------

  private compile(action: DemoAction): void {
    const tools = this.tools;
    const mods = { ctrl: false, shift: false, alt: false, touch: this.touch };
    switch (action.kind) {
      case 'tool':
        this.segments.push({
          ms: PAUSE_MS,
          start: () => {
            if (tools.tool !== action.tool) tools.setTool(action.tool);
            if (action.tool === 'none') {
              this.pointer.visible = false;
              tools.clearHover();
            }
          },
        });
        break;
      case 'wait':
        this.segments.push({ ms: action.ms });
        break;
      case 'copy':
        this.segments.push({ ms: PAUSE_MS, start: () => tools.copyTargetRect(false) });
        break;
      case 'click':
        this.compileClick(action.target, action.still ?? false);
        break;
      case 'look': {
        const { look } = this.ui;
        let x0 = 0;
        let y0 = 0;
        this.segments.push({
          ms: action.ms,
          start: () => {
            x0 = look.x;
            y0 = look.y;
          },
          update: (t) => {
            const e = ease(t);
            look.x = x0 + action.by.x * e;
            look.y = y0 + action.by.y * e;
          },
        });
        break;
      }
      case 'zoom': {
        const { ui } = this;
        let z0 = 1;
        let x0 = 0;
        let y0 = 0;
        this.segments.push({
          ms: action.ms,
          start: () => {
            z0 = ui.zoom;
            x0 = ui.look.x;
            y0 = ui.look.y;
          },
          update: (t) => {
            const e = ease(t);
            // Geometric: the zoom changes at the same pace all the way.
            ui.zoom = z0 * (action.scale / z0) ** e;
            ui.look.x = x0 + action.by.x * e;
            ui.look.y = y0 + action.by.y * e;
          },
        });
        break;
      }
      case 'write': {
        const { at } = action;
        const text = tr(action.text);
        let shown = -1;
        this.segments.push({
          ms: text.length * LETTER_MS,
          update: (t) => {
            const n = Math.min(text.length, Math.floor(t * text.length) + 1);
            if (n === shown) return;
            shown = n;
            this.world.setMarker(at.x, at.y, text.slice(0, n));
          },
        });
        break;
      }
      case 'tap':
        this.moveTo(action.at, this.touch ? undefined : action.aim);
        this.segments.push({
          ms: PRESS_MS,
          start: () => {
            this.pointer.pressed = true;
            tools.pointerMove(action.at.x, action.at.y, mods);
            tools.pointerDown(action.at.x, action.at.y, mods);
          },
          end: () => {
            this.pointer.pressed = false;
            tools.pointerUp(action.at.x, action.at.y, mods);
            tools.clearHover();
          },
        });
        // A finger only puts a paste down: the Paste button then builds it.
        this.segments.push({
          ms: (this.touch && action.aim) || PAUSE_MS,
          end: () => void tools.confirmPaste(),
        });
        break;
      case 'drag': {
        const { from, to } = action;
        this.moveTo(from);
        this.segments.push({
          ms: PRESS_MS,
          start: () => {
            this.pointer.pressed = true;
            tools.pointerMove(from.x, from.y, mods);
            tools.pointerDown(from.x, from.y, mods);
          },
        });
        // The pointer follows the very path the belt tool will lay.
        const lpath = computeLPath(from.x, from.y, to.x, to.y, false);
        const path: Pt[] = lpath.length > 0 ? lpath : [from];
        const ms = Math.max(MIN_MOVE_MS, ((path.length - 1) / DRAG_SPEED) * 1000);
        let last = from;
        this.segments.push({
          ms,
          update: (t) => {
            const pos = (path.length - 1) * ease(t);
            const i = Math.min(path.length - 2, Math.floor(pos));
            const a = path[i] ?? from;
            const b = path[i + 1] ?? a;
            const f = pos - i;
            this.pointer.x = a.x + (b.x - a.x) * f + 0.5;
            this.pointer.y = a.y + (b.y - a.y) * f + 0.5;
            const tile = path[Math.round(pos)] ?? a;
            if (tile !== last) {
              last = tile;
              tools.pointerMove(tile.x, tile.y, mods);
            }
          },
        });
        this.segments.push({
          ms: PRESS_MS,
          end: () => {
            this.pointer.pressed = false;
            tools.pointerMove(to.x, to.y, mods);
            tools.pointerUp(to.x, to.y, mods);
            tools.clearHover();
          },
        });
        this.segments.push({ ms: PAUSE_MS });
        this.cursor = to;
        break;
      }
    }
  }

  /** Move over `target` of the interface, press and release it: the interface reacts. */
  private compileClick(target: UiTarget, still: boolean): void {
    const to = UI_POINTS[target];
    let x0 = 0;
    let y0 = 0;
    this.segments.push({
      ms: Math.max(
        MIN_MOVE_MS,
        (Math.hypot(to.x - this.pointer.x, to.y - this.pointer.y) / UI_SPEED) * 1000,
      ),
      start: () => {
        this.pointer.visible = true;
        x0 = this.pointer.x;
        y0 = this.pointer.y;
      },
      update: (t) => {
        const e = ease(t);
        this.pointer.x = x0 + (to.x - x0) * e;
        this.pointer.y = y0 + (to.y - y0) * e;
      },
    });
    this.segments.push({ ms: AIM_MS });
    if (still) this.stillIndex = this.segments.length;
    this.segments.push({
      ms: PRESS_MS,
      start: () => {
        this.pointer.pressed = true;
        this.ui.pressed = target;
      },
      end: () => {
        this.pointer.pressed = false;
        this.ui.pressed = null;
        this.pressed(target);
      },
    });
    this.segments.push({ ms: PAUSE_MS });
  }

  /** What the game does when `target` is clicked. */
  private pressed(target: UiTarget): void {
    const { ui } = this;
    switch (target) {
      case 'upgrades':
        ui.panel = true;
        break;
      case 'buy':
        ui.bought = purchase(this.world.state, 'belt');
        ui.badge = false;
        break;
      case 'close':
        ui.panel = false;
        ui.delivered = false;
        ui.result = ui.bought;
        this.pointer.visible = false;
        break;
      case 'delivered':
        ui.delivered = true;
        break;
      case 'row':
        ui.located = this.scene.locate ?? null;
        break;
      case 'pillClose':
        ui.located = null;
        this.pointer.visible = false;
        break;
    }
  }

  /** Glide the pointer from where it is to the centre of `to`. */
  private moveTo(to: Pt, aim = AIM_MS): void {
    const from = this.cursor;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const mods = { ctrl: false, shift: false, alt: false, touch: this.touch };
    let x0 = 0;
    let y0 = 0;
    this.segments.push({
      ms: Math.max(MIN_MOVE_MS, (dist / MOVE_SPEED) * 1000),
      start: () => {
        this.pointer.visible = true;
        x0 = this.pointer.x;
        y0 = this.pointer.y;
      },
      update: (t) => {
        const e = ease(t);
        this.pointer.x = x0 + (to.x + 0.5 - x0) * e;
        this.pointer.y = y0 + (to.y + 0.5 - y0) * e;
        // A mouse shows the ghost once it rests on the target (on the way, it would flash
        // red over every tile it crosses); a finger above the screen shows none.
        if (t >= 1 && !this.touch) this.tools.pointerMove(to.x, to.y, mods);
      },
    });
    // Aim for a moment before pressing.
    this.segments.push({ ms: aim });
    this.cursor = to;
  }
}
