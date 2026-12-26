import type { SorterFilter } from '../config/sorter';
import { clearArea, demolishArea, selectionRect } from '../build/area';
import { applyBeltPlan, computeLPath, planBeltPath } from '../build/beltPath';
import { applyPaste, planPaste, transformClip } from '../build/clipboard';
import type { ToolController } from '../build/tools';
import {
  applyBuildingPlan,
  placeBeacon,
  placeTeleporterPair,
  placeVein,
  planBeacon,
  planVein,
  planExtractor,
  planOperator,
} from '../build/placement';
import { freePair } from '../sim/teleporter';
import { feedBeacon, type OwnedBeacon, ownedBeacons } from '../sim/beacon';
import { type OwnedVein, ownedVeins } from '../sim/vein';
import { FEATURES, PLACEABLE_TYPES, TICK_RATE, type Track, TRACKS } from '../config/balance';
import type { Edition, SpecialEdition } from '../config/cards';
import { CHUNK_SIZE, type Dir, normalizeRot, rotateDir } from '../core/grid';
import { traceCacheStats } from '../render/obstacleArt';
import type { Camera } from '../render/camera';
import type { Renderer } from '../render/renderer';
import { dirMask, type FreeBuildingType } from '../sim/entities';
import {
  appliedEditions,
  applyEdition,
  freeEditions,
  removeEdition,
  specialStock,
} from '../sim/inventory';
import { isBeaconType, SPECIAL_TYPES } from '../config/buildings';
import type { SimLoop } from '../sim/loop';
import { minedValue } from '../config/rules';
import { type CardDraw, drawOffer, nextValue, type OfferCard } from '../sim/offers';
import { chooseCard, deliver, ensureOffer, levelPaliers, setLevel } from '../sim/progression';
import {
  cardDef,
  grantCard,
  grantedCard,
  grantedFuel,
  grantedVeinValue,
  offerContext,
} from '../sim/rewards';
import type { StoredOffer } from '../sim/state';
import { runTicks } from '../sim/tick';
import { setUpgradeLevel, syncUpgradeRequirements } from '../sim/upgrades';
import type { World } from '../sim/world';
import { layoutString } from '../sim/layout';
import type { SaveManager } from '../save/manager';
import { stateHash } from '../save/serialize';
import type { Deposit } from '../world/deposits';
import { animateDense, buildDenseScene } from './denseScene';
import type { PerfMeter, PerfStats } from './perfMeter';
import { buildReferenceScenario, countItems, REFERENCE } from './reference';

export interface DebugContext {
  world: World;
  camera: Camera;
  loop: SimLoop;
  tools: ToolController;
  saves: SaveManager;
  perf: PerfMeter;
  renderer: Renderer;
}

export interface DebugSnapshot {
  seed: number;
  tick: number;
  level: number;
  maxExtraction: number;
  levelRequirement: { value: number; required: number; delivered: number } | null;
  /** Delivered counts at which the paliers of the current level are reached. */
  paliers: number[];
  unlockedBuildings: string[];
  unlockedFeatures: string[];
  finished: boolean;
  /** Paliers reached whose offer is not chosen yet (PLAN-paliers §4.2). */
  pendingOffers: { level: number; palier: number }[];
  /** Cards obtained so far (fixed levels, offers, grants). */
  picks: number;
  /** Edition cards: obtained, free, applied on the map and lost (permanent editions). */
  editions: Record<'obtained' | 'free' | 'applied' | 'lost', Record<SpecialEdition, number>>;
  /** Special buildings by `"type:edition"`: copies obtained, placed on the map and free. */
  specials: Record<string, { obtained: number; placed: number; free: number }>;
  upgrades: Record<Track, number>;
  belts: number;
  bridges: number;
  buildings: number;
  items: number;
  markers: { x: number; y: number; text: string }[];
  clipboard: number;
  undo: number;
  redo: boolean;
  tool: string;
  /** Tile the tools consider hovered (null on a touch screen once the finger is up). */
  hover: { x: number; y: number } | null;
  /** Outline of the selected object (no tool), or null. */
  selection: { x0: number; y0: number; x1: number; y1: number } | null;
  totalDelivered: number;
  paused: boolean;
  camera: { x: number; y: number; zoom: number };
}

export interface DebugApi {
  getState: () => DebugSnapshot;
  findDeposit: (value: number) => Deposit | null;
  depositAt: (x: number, y: number) => Deposit | null;
  /**
   * Objects of the board (docs/obstacles) whose chunk is within `radius` chunks of the hub,
   * nearest first: kind, centre, turn and blocked tiles.
   */
  obstacles: (radius?: number) => {
    id: number;
    kind: string;
    x: number;
    y: number;
    angle: number;
    cells: { x: number; y: number }[];
  }[];
  /**
   * Place a building. `belt`: one belt at (x, y) facing `rot` (0 = East, clockwise, like the
   * belt tool). `extractor`: snaps to the deposit covering (x, y). Operators: (x, y) is the
   * top-left corner, `rot` quarter turns clockwise; must be unlocked. A special building
   * takes a free copy of its native `edition` (base by default).
   */
  place: (
    type: 'belt' | 'extractor' | FreeBuildingType,
    x: number,
    y: number,
    rot?: number,
    edition?: SpecialEdition,
  ) => boolean;
  beltPath: (x1: number, y1: number, x2: number, y2: number, ctrl?: boolean) => number;
  /**
   * Place the next free téléporteur pair, start at (x1, y1) and arrival at (x2, y2), as one
   * undoable action (docs/objets/teleporter.md). False when no pair is free or a tile is taken.
   */
  placeTeleporter: (x1: number, y1: number, x2: number, y2: number) => boolean;
  /**
   * Place a free balise centred on tile (x, y), as one undoable action: the one of `index`
   * if free, else the lowest (docs/objets/beacon.md). False when none is free or the
   * footprint is taken.
   */
  placeBeacon: (x: number, y: number, index?: number) => boolean;
  /** The balises owned: index, number burnt, native edition (docs/objets/beacon.md). */
  beacons: () => OwnedBeacon[];
  /**
   * Feed the balise covering tile (x, y) with `count` of its numbers, as if they came by belt
   * (capped by its reserve). False when there is no balise there.
   */
  feedBeacon: (x: number, y: number, count?: number) => boolean;
  /**
   * Place the vein held in `slot` (0-based) centred on tile (x, y), outside the undo journal
   * (docs/objets/ephemeral-vein.md). False when no vein is held there or the ground is taken.
   */
  placeVein: (slot: number, x: number, y: number) => boolean;
  /** The veins obtained: index, number, goal, and whether each one is placed. */
  veins: () => (OwnedVein & { placed: boolean })[];
  /** Simulate `seconds` immediately (synchronously). */
  step: (seconds: number) => void;
  setTimeScale: (x: number) => void;
  setUpgrade: (track: Track, level: number) => void;
  deliver: (value: number, count: number) => void;
  /** Unlock every building, feature and extraction up to 80. */
  unlockAll: () => void;
  /** Jump to level `n`, granting the natural card of every level before it. */
  setLevel: (n: number) => void;
  /**
   * The offer of the first pending palier (drawn now if needed), the pending paliers, and the
   * weight breakdown of each of its cards as the draw computes it.
   */
  offer: () => {
    current: StoredOffer | null;
    pendingOffers: { level: number; palier: number }[];
    draws: CardDraw[];
  };
  /**
   * Replace the current offer with these cards (special buildings take `edition`). Creates a
   * pending entry (palier 1 of the current level) if none. Use `?pick=none`, or the automatic choice takes it on the next frame.
   */
  forceOffer: (cardIds: string[], edition?: Edition) => boolean;
  /** Take card `index` of the current offer. */
  choose: (index: number) => boolean;
  /** Give a card outside any offer. */
  grant: (cardId: string, edition?: Edition) => boolean;
  undo: () => boolean;
  redo: () => boolean;
  /** Copy the zone (x0, y0)–(x1, y1) into the clipboard (switches to paste mode). */
  copy: (x0: number, y0: number, x1: number, y1: number, cut?: boolean) => boolean;
  /** Paste clipboard entry `index` with its top-left corner at (x, y). Returns objects placed. */
  paste: (x: number, y: number, rot?: number, mirror?: boolean, index?: number) => number;
  demolishArea: (x0: number, y0: number, x1: number, y1: number) => number;
  clearArea: (x0: number, y0: number, x1: number, y1: number) => number;
  setMarker: (x: number, y: number, text: string) => void;
  /** Output mask of the plain belt at (x, y) (bit d = direction d), or null. */
  beltAt: (x: number, y: number) => number | null;
  /** The building covering (x, y): its type, origin and rotation, or null. */
  buildingAt: (x: number, y: number) => { type: string; x: number; y: number; rot: number } | null;
  /** The building covering (x, y): its id and edition (null = base), or null. */
  editionAt: (
    x: number,
    y: number,
  ) => { id: number; edition: SpecialEdition | null; applied: boolean } | null;
  /** Filter of the Trieur covering (x, y), or null (docs/objets/sorter.md). */
  filterAt: (x: number, y: number) => SorterFilter | null;
  /** Apply a free edition card on building `id` (undoable, like the Edition tool). */
  applyEdition: (id: number, edition: SpecialEdition) => boolean;
  /** Take the applied edition of building `id` back (undoable). */
  removeEdition: (id: number) => boolean;
  /** Layout of every building except the hub, sorted (for comparisons in tests). */
  layout: () => string;
  /** Save now (compressed) and report the result. */
  save: () => Promise<string>;
  /** Hash of everything saved: equal before a save and after reloading it. */
  stateHash: () => string;
  /**
   * Build the reference factory of PLAN §10.4 (20 000 belts, 1 000 buildings, ~15 000
   * items) in the current game, warmed up. For a fresh game only.
   */
  loadReference: () => void;
  /**
   * Build the dense factory of the drawing measures and pause the game. For a fresh game only.
   * `drawDense` then draws `frames` frames of it at once, from tick `from`, and returns the
   * mean time of a frame in milliseconds, its pixels included. `zooming`: the zoom changes on
   * every frame, as during a gesture.
   */
  loadDense: () => void;
  drawDense: (frames: number, opts?: { from?: number; zooming?: boolean }) => number;
  /** Frame timings of the last half second (the numbers of the F3 overlay). */
  perf: () => PerfStats;
  /** Move the camera (tiles) and optionally set the zoom. */
  lookAt: (x: number, y: number, zoom?: number) => void;
  /** Chalk effects alive (sponge traces and dust puffs) and their dust grains. */
  effects: () => { effects: number; grains: number };
  /** Eraser wipe traces held in memory and the bytes of their bitmaps (issue #138). */
  traces: () => { traces: number; bytes: number };
}

declare global {
  interface Window {
    __chalkflow?: DebugApi;
  }
}

export function isDebugEnabled(search: string): boolean {
  return import.meta.env.DEV || new URLSearchParams(search).get('debug') === '1';
}

/** Expose `window.__chalkflow` (PLAN §13.4). Grows with each milestone. */
export function installDebugApi(ctx: DebugContext): void {
  const { world, camera, loop, tools, saves, perf, renderer } = ctx;
  const { effects } = renderer;
  const { history } = tools;
  const rect = (x0: number, y0: number, x1: number, y1: number) =>
    selectionRect({ x: x0, y: y0 }, { x: x1, y: y1 });
  window.__chalkflow = {
    getState: () => {
      const s = world.state;
      const items = countItems(world);
      return {
        seed: s.seed,
        tick: s.tick,
        level: s.level,
        maxExtraction: s.maxExtraction,
        levelRequirement: s.levelRequirement ? { ...s.levelRequirement } : null,
        paliers: levelPaliers(s),
        unlockedBuildings: [...s.unlockedBuildings],
        unlockedFeatures: [...s.unlockedFeatures],
        finished: s.finishedAtTick !== null,
        pendingOffers: s.pendingOffers.map((p) => ({ ...p })),
        picks: s.picks.length,
        editions: {
          obtained: { ...s.editionCards },
          free: freeEditions(s),
          applied: appliedEditions(s),
          lost: { ...s.editionsLost },
        },
        specials: Object.fromEntries(
          SPECIAL_TYPES.flatMap((type) =>
            specialStock(s, type).map((st) => [
              `${type}:${st.edition}`,
              { obtained: st.obtained, placed: st.placed, free: st.free },
            ]),
          ),
        ),
        upgrades: { ...s.upgrades },
        belts: s.belts.size,
        bridges: s.bridges.size,
        buildings: s.buildings.size,
        items,
        markers: [...s.markers.values()].map((m) => ({ ...m })),
        clipboard: s.clipboard.length,
        undo: history.undoSize,
        redo: history.canRedo,
        tool: tools.tool,
        hover: tools.hovered ? { ...tools.hovered } : null,
        selection: tools.selectionRect,
        totalDelivered: s.totalDelivered,
        paused: loop.paused,
        camera: { x: camera.x, y: camera.y, zoom: camera.zoom },
      };
    },
    findDeposit: (value) => world.deposits.findNearest(value),
    depositAt: (x, y) => world.deposits.depositAt(x, y),
    obstacles: (radius = 3) => {
      const r = radius * CHUNK_SIZE;
      return world
        .obstaclesInRect(-r, -r, r - 1, r - 1)
        .map((o) => ({
          id: o.id,
          kind: o.kind,
          x: o.x,
          y: o.y,
          angle: o.angle,
          cells: o.cells.map((c) => ({ x: c.x, y: c.y })),
        }))
        .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    },
    place: (type, x, y, rot = 0, edition) =>
      history.run(() => {
        if (type === 'belt') {
          const dir: Dir = rotateDir(1, rot);
          world.setBelt(x, y, dirMask(dir));
          return true;
        }
        if (type === 'extractor')
          return applyBuildingPlan(world, planExtractor(world, x, y)) !== null;
        // Operators: (x, y) is the top-left corner after rotation (0 = as defined in PLAN §6.3).
        const plan = planOperator(world, type, x, y, normalizeRot(rot), edition);
        return applyBuildingPlan(world, plan) !== null;
      }),
    placeTeleporter: (x1, y1, x2, y2) => {
      const pair = freePair(world.state);
      return (
        pair !== null &&
        history.run(() => placeTeleporterPair(world, { x: x1, y: y1 }, { x: x2, y: y2 }, pair))
      );
    },
    placeBeacon: (x, y, index) =>
      history.run(() => placeBeacon(world, planBeacon(world, x, y, index ?? null)) !== null),
    beacons: () => ownedBeacons(world.state).map((b) => ({ ...b })),
    placeVein: (slot, x, y) => placeVein(world, planVein(world, slot, x, y)) !== null,
    veins: () =>
      ownedVeins(world.state).map((v) => ({
        ...v,
        placed: world.state.veinsPlaced.includes(v.index),
      })),
    feedBeacon: (x, y, count = 1) => {
      const b = world.buildingAt(x, y);
      if (!b || !isBeaconType(b.type)) return false;
      for (let i = 0; i < count; i++) feedBeacon(b);
      return true;
    },
    beltPath: (x1, y1, x2, y2, ctrl = false) =>
      history.run(() =>
        applyBeltPlan(world, planBeltPath(world, computeLPath(x1, y1, x2, y2, ctrl))),
      ),
    undo: () => tools.undo(),
    redo: () => tools.redo(),
    copy: (x0, y0, x1, y1, cut = false) => tools.copyRect(rect(x0, y0, x1, y1), cut),
    paste: (x, y, rot = 0, mirror = false, index = 0) => {
      const src = world.state.clipboard[index];
      if (!src) return 0;
      const clip = transformClip(src, rot, mirror);
      return history.run(() => applyPaste(world, planPaste(world, clip, x, y)));
    },
    demolishArea: (x0, y0, x1, y1) => history.run(() => demolishArea(world, rect(x0, y0, x1, y1))),
    clearArea: (x0, y0, x1, y1) => clearArea(world, rect(x0, y0, x1, y1)),
    setMarker: (x, y, text) => tools.setMarker(x, y, text),
    beltAt: (x, y) => world.beltAt(x, y)?.outputs ?? null,
    buildingAt: (x, y) => {
      const b = world.buildingAt(x, y);
      return b ? { type: b.type, x: b.x, y: b.y, rot: b.rot } : null;
    },
    editionAt: (x, y) => {
      const b = world.buildingAt(x, y);
      if (!b) return null;
      return { id: b.id, edition: b.edition ?? null, applied: b.editionApplied === true };
    },
    filterAt: (x, y) => {
      const b = world.buildingAt(x, y);
      return b?.type === 'sorter' && b.filter ? { ...b.filter } : null;
    },
    applyEdition: (id, edition) => {
      const b = world.state.buildings.get(id);
      return b !== undefined && history.run(() => applyEdition(world, b, edition));
    },
    removeEdition: (id) => {
      const b = world.state.buildings.get(id);
      return b !== undefined && history.run(() => removeEdition(world, b));
    },
    layout: () => layoutString(world),
    save: () => saves.save(),
    stateHash: () => stateHash(world, camera),
    loadReference: () => {
      buildReferenceScenario(world);
      runTicks(world, REFERENCE.warmupSeconds * TICK_RATE);
    },
    loadDense: () => {
      loop.paused = true;
      buildDenseScene(world);
    },
    drawDense: (frames, { from = 0, zooming = false } = {}) => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas#world');
      const ctx = canvas?.getContext('2d');
      if (!ctx) throw new Error('no map canvas');
      const { zoom } = camera;
      let ms = 0;
      for (let i = 0; i < frames; i++) {
        const tick = from + i;
        animateDense(world, tick);
        if (zooming) camera.zoom = zoom * (1 + 0.2 * Math.sin(tick / 8));
        const start = performance.now();
        renderer.draw(world, tools.ghost(), start);
        // Reading a pixel back waits for the drawing to be done, not only recorded.
        ctx.getImageData(0, 0, 1, 1);
        ms += performance.now() - start;
      }
      camera.zoom = zoom;
      return ms / frames;
    },
    perf: () => ({ ...perf.stats }),
    effects: () => {
      effects.prune(performance.now());
      return { effects: effects.size, grains: effects.grains };
    },
    traces: () => ({ ...traceCacheStats() }),
    lookAt: (x, y, zoom) => {
      camera.centerOn(x, y);
      if (zoom !== undefined) camera.zoomAt(camera.viewW / 2, camera.viewH / 2, zoom / camera.zoom);
    },
    step: (seconds) => runTicks(world, Math.round(seconds * TICK_RATE)),
    setTimeScale: (x) => {
      loop.timeScale = Math.min(50, Math.max(1, x));
    },
    setUpgrade: (track, level) => {
      if (TRACKS.includes(track)) setUpgradeLevel(world.state, track, level);
    },
    unlockAll: () => {
      const st = world.state;
      // Every placeable building and feature, read from their single lists (config/balance).
      for (const building of PLACEABLE_TYPES)
        if (!st.unlockedBuildings.includes(building) && !st.rules.ban.includes(building))
          st.unlockedBuildings.push(building);
      for (const feature of FEATURES)
        if (!st.unlockedFeatures.includes(feature)) st.unlockedFeatures.push(feature);
      st.maxExtraction = Math.max(st.maxExtraction, minedValue(st.rules.mine, 80));
      syncUpgradeRequirements(st);
    },
    offer: () => {
      const st = world.state;
      const current = ensureOffer(st, world.emit);
      const next = st.pendingOffers[0];
      const draws = next ? drawOffer(offerContext(st, next.level, next.palier)).draws : [];
      return {
        current: current && { ...current, cards: current.cards.map((c) => ({ ...c })) },
        pendingOffers: st.pendingOffers.map((p) => ({ ...p })),
        draws,
      };
    },
    forceOffer: (cardIds, edition = 'base') => {
      const st = world.state;
      const cards: OfferCard[] = [];
      for (const id of cardIds) {
        const card = grantedCard(id, edition);
        if (!card) return false;
        if (cardDef(id)?.effect.kind === 'value')
          card.value = nextValue(st.maxExtraction, st.rules);
        if (cardDef(id)?.effect.kind === 'beacon') card.value = grantedFuel(st);
        if (cardDef(id)?.effect.kind === 'vein') {
          const value = grantedVeinValue(st);
          if (value === undefined) return false;
          card.value = value;
        }
        cards.push(card);
      }
      if (cards.length === 0) return false;
      if (st.pendingOffers.length === 0) st.pendingOffers.push({ level: st.level, palier: 1 });
      const next = st.pendingOffers[0] ?? { level: st.level, palier: 1 };
      st.currentOffer = { level: next.level, palier: next.palier, cards };
      return true;
    },
    choose: (index) => chooseCard(world.state, index, world.emit),
    grant: (cardId, edition) => grantCard(world.state, cardId, edition) !== undefined,
    setLevel: (n) => setLevel(world.state, n),
    deliver: (value, count) => {
      for (let i = 0; i < count; i++) deliver(world.state, value, world.emit);
    },
  };
}
