import type { Ghost } from '../build/tools';
import { TICK_DT } from '../config/balance';
import { COLORS } from '../config/colors';
import { currentBeltSpeed } from '../sim/upgrades';
import type { World } from '../sim/world';
import { type Belt, type Building, buildingSize } from '../sim/entities';
import type { SpecialEdition } from '../config/cards';
import { BoardMarks } from './boardMarks';
import { RegionCache, type TileRect } from './cache';
import type { Camera } from './camera';
import { LOD } from './lod';
import { clearPictures } from './pictures';
import { drawBelts, type InputsOf, straightInputs } from './layers/belts';
import { beltInputs, type BeltLinks, beltLinks, NO_BELT_LINKS } from './beltLinks';
import { drawBridges, drawPriorities } from './layers/bridges';
import { priorityTiles } from '../sim/priority';
import { drawBuildings } from './layers/buildings';
import { drawDepositHighlight, drawDeposits } from './layers/deposits';
import { Effects } from './layers/effects';
import { drawGhosts } from './layers/ghosts';
import { drawTeleporterLink } from './layers/teleporter';
import { drawBuildingEdition, drawGrading } from './gradeMark';
import { addBeaconMarks, drawBeaconWaves, drawBeaconZone } from './layers/beacon';
import { BEACON, BIG_BEACON } from '../config/beacon';
import { isBeaconType } from '../config/buildings';
import { drawGrid } from './layers/grid';
import { clearItemSprites, drawItems } from './layers/items';
import { DustBatch, pixelRatio } from './dustBatch';
import { drawMarkers } from './layers/markers';
import { drawWave } from './layers/wave';
import { drawSourceMark, type SourceMark } from './layers/sourceMark';
import { drawObstacles, drawObstacleTraces } from './layers/obstacles';
import {
  coverKey,
  drawTunnelGround,
  drawTunnelShade,
  drawTunnelXray,
  tunnelEnds,
} from './layers/tunnels';

/** Maximum device pixel ratio honoured by the canvas (PLAN §10.4). */
const MAX_DPR = 2;
/**
 * Frames the zoom must stay unchanged before caches are used: while zooming, every frame
 * has a new scale and cached bitmaps would be thrown away at once.
 */
const STABLE_FRAMES = 3;

/** Belts within `margin` tiles of a rectangle (the world finds them by whole chunks). */
function beltsAround(world: World, r: TileRect, margin: number): Belt[] {
  const x0 = r.x0 - margin;
  const y0 = r.y0 - margin;
  const x1 = r.x1 + margin;
  const y1 = r.y1 + margin;
  const out: Belt[] = [];
  for (const b of world.beltsInRect(x0, y0, x1, y1)) {
    if (b.x >= x0 && b.x <= x1 && b.y >= y0 && b.y <= y1) out.push(b);
  }
  return out;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Time (ms, same clock as `draw`'s `nowMs`) of the last level-complete wave. */
  waveStart: number | null = null;
  /** Sponge and dust of the player's actions (same clock as `draw`'s `nowMs`). */
  readonly effects = new Effects();
  /** Options (PLAN §9.4). */
  showGrid = true;
  itemValuesAlways = false;
  /** Tile rectangle outlined on the map: the object inspected by a tap (touch screens). */
  selection: { x: number; y: number; w: number; h: number } | null = null;
  /** The selected téléporteur pair, to draw its dotted line (docs/objets/teleporter.md). */
  teleporterLink: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    pair: number;
  } | null = null;
  /**
   * Objects of the board and buildings seen through (docs/obstacles/tunnel-visuels.html), as
   * `coverKey`s: the hovered one. Those a tunnel being drawn goes under are added each frame.
   */
  xray: ReadonlySet<string> = new Set();
  /** The selected balise, to draw its exact zone (docs/objets/beacon.md). */
  beaconZone: { x: number; y: number; radius: number; chalk: string } | null = null;
  /** Building pointed out by the delivered panel: where a number comes from. */
  sourceMark: SourceMark | null = null;
  /** Value whose deposits the Loupe highlights (docs/objets/magnifier.md). */
  depositHighlight: number | null = null;
  private dpr = 1;
  private reduced = false;
  private readonly depositCache = new RegionCache();
  private readonly beltCache = new RegionCache();
  /** Grains of the frame's chalk dust (balises, editions), drawn at once. */
  private readonly dust = new DustBatch();
  private world: World | null = null;
  private unwatch: (() => void) | null = null;
  private inputsOf: InputsOf = straightInputs;
  private links: BeltLinks = NO_BELT_LINKS;
  private lastZoom = 0;
  /** Frames since the zoom last changed. */
  private stableFrames = 0;
  /** Dust and old sponge marks of the slate, on their own canvas over the map. */
  private readonly marks: BoardMarks | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    marksCanvas?: HTMLCanvasElement,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.marks = marksCanvas ? new BoardMarks(marksCanvas) : null;
  }

  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    const dpr = Math.min(MAX_DPR, Math.max(1, devicePixelRatio));
    this.dpr = dpr;
    this.camera.setViewport(cssWidth, cssHeight);
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.marks?.resize(cssWidth, cssHeight, dpr);
  }

  /** "Reduce motion" (PLAN §9.4): no wave, flash nor chalk effect. */
  get reducedMotion(): boolean {
    return this.reduced;
  }

  set reducedMotion(on: boolean) {
    this.reduced = on;
    this.effects.reducedMotion = on;
  }

  /**
   * The fonts have changed (the handwriting font finished loading): drop the cached
   * pictures that hold text drawn with the fallback font.
   */
  refreshText(): void {
    this.depositCache.clear();
    clearItemSprites();
    clearPictures();
  }

  /**
   * Draw one frame in layer order (PLAN §10.2). Reads the world, never mutates it.
   * Deposits and belts come from off-screen caches once the zoom has settled.
   */
  draw(world: World, ghost: Ghost, nowMs: number): void {
    const { ctx, camera, dpr } = this;
    const { state } = world;
    this.watch(world);
    this.stableFrames = camera.zoom === this.lastZoom ? this.stableFrames + 1 : 0;
    this.lastZoom = camera.zoom;
    const settled = this.stableFrames >= STABLE_FRAMES;

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, camera.viewW, camera.viewH);
    if (this.showGrid) drawGrid(ctx, camera);
    if (settled) {
      this.depositCache.draw(ctx, camera, dpr, `${state.maxExtraction}`, (c, cam) =>
        drawDeposits(c, cam, world.deposits, state),
      );
    } else {
      drawDeposits(ctx, camera, world.deposits, state);
    }
    // Sponge traces are on the board: what is drawn on it (belts, buildings) stays crisp.
    this.effects.drawUnder(ctx, camera, nowMs);

    const v = camera.visibleTiles(1);
    // Objects of the board (docs/obstacles): an eraser's wipe reaches beyond its chunk.
    const reachTrace = 16;
    drawObstacleTraces(
      ctx,
      camera,
      world
        .obstaclesInRect(v.x0 - reachTrace, v.y0 - reachTrace, v.x1 + reachTrace, v.y1 + reachTrace)
        .filter((o) => o.trace),
    );
    const obstacles = world.obstaclesInRect(v.x0, v.y0, v.x1, v.y1);
    const isUnder = (b: Belt): boolean => world.isUnderground(b);
    // From zoom 0.6 chevrons move: only the tile bases are cached, chevrons are drawn live.
    const liveChevrons = camera.zoom >= LOD.full;
    // Below zoom 0.12 items and priorities are hidden: cached belts need no belt list at all.
    const needBelts = !settled || camera.zoom >= LOD.depositText;
    // Belts under an object or a building (tunnels) are hidden by it: drawn apart, through
    // an X-ray.
    const all = needBelts ? beltsAround(world, v, 3) : [];
    const under = all.filter(isUnder);
    const belts = under.length > 0 ? all.filter((b) => !isUnder(b)) : all;
    // Chevrons follow simulation time, so they stop when the game is paused.
    const phase = (state.tick * TICK_DT * currentBeltSpeed(state)) % 1;
    if (settled) {
      this.beltCache.draw(ctx, camera, dpr, '', (c, cam, r) =>
        drawBelts(
          c,
          cam,
          // A margin: belt chains (chalk rails) run on across region edges.
          beltsAround(world, r, 3).filter((b) => !isUnder(b)),
          0,
          liveChevrons ? 'base' : 'all',
          this.inputsOf,
          this.links,
        ),
      );
      if (liveChevrons) drawBelts(ctx, camera, belts, phase, 'chevrons', this.inputsOf, this.links);
    } else {
      drawBelts(ctx, camera, belts, phase, 'all', this.inputsOf, this.links);
    }
    const ends = under.length > 0 ? tunnelEnds(world, under) : [];
    drawTunnelGround(ctx, camera, under, ends);
    const bridges = [...world.bridgesInRect(v.x0, v.y0, v.x1, v.y1)];
    drawBridges(ctx, camera, bridges, phase, this.itemValuesAlways, settled);
    const buildings = [...world.buildingsInRect(v.x0, v.y0, v.x1, v.y1)].filter((b) => {
      const { w, h } = buildingSize(b.type, b.rot);
      return b.x <= v.x1 && b.y <= v.y1 && b.x + w > v.x0 && b.y + h > v.y0;
    });
    // Balises (docs/objets/beacon.md): their zone under the buildings, the smoke over them.
    // Sim time: the waves stop with the game, as the belt chevrons do.
    const simTime = this.reducedMotion ? undefined : state.tick * TICK_DT;
    const reach = Math.max(BEACON.radius, BIG_BEACON.radius) + 2;
    const beacons = [
      ...world.buildingsInRect(v.x0 - reach, v.y0 - reach, v.x1 + reach, v.y1 + reach),
    ].filter((b) => isBeaconType(b.type));
    if (this.beaconZone) {
      const z = this.beaconZone;
      drawBeaconZone(ctx, camera, z.x, z.y, z.chalk, z.radius);
    }
    if (beacons.length > 0) drawBeaconWaves(ctx, camera, beacons, simTime);
    drawBuildings(ctx, camera, buildings, state, this.reducedMotion, settled);
    if (beacons.length > 0) addBeaconMarks(this.dust, camera, world, buildings, simTime);
    // Editions: their outline, over every building (it stands across the edges).
    const grading: { b: Building; edition: SpecialEdition; age: number }[] = [];
    for (const b of buildings) {
      if (b.edition === undefined || b.id === ghost.preview?.id) continue;
      const age = this.effects.gradingAge(b.id, b.edition, nowMs);
      if (age === null) drawBuildingEdition(ctx, camera, b, b.edition, simTime, settled, this.dust);
      else grading.push({ b, edition: b.edition, age });
    }
    // The smoke of the balises and the dust of the editions, all at once (render/dustBatch.ts).
    this.dust.flush(ctx, camera.scale, pixelRatio(ctx));
    drawItems(ctx, camera, belts, this.itemValuesAlways, settled);
    // A grade being written passes in front of the numbers: it is there for a moment only.
    for (const g of grading) drawGrading(ctx, camera, g.b, g.edition, g.age, simTime);
    drawTunnelShade(ctx, camera, ends);
    drawObstacles(ctx, camera, obstacles);
    const seen = this.seenThrough(world, ghost);
    if (seen.size > 0 && under.length > 0) {
      drawTunnelXray(
        ctx,
        camera,
        under.filter((b) => seen.has(coverKey(world, b.x, b.y) ?? '')),
        phase,
        this.inputsOf,
        this.links,
        this.itemValuesAlways,
        settled,
      );
    }
    if (camera.zoom >= LOD.depositText) {
      const lanes: Belt[] = [];
      for (const b of bridges) {
        if (b.h) lanes.push(b.h);
        if (b.v) lanes.push(b.v);
      }
      drawPriorities(ctx, camera, priorityTiles(world, belts.concat(lanes), buildings));
    }
    drawGhosts(ctx, camera, ghost, state);
    if (this.selection) {
      const sel = this.selection;
      const p = camera.worldToScreen(sel.x, sel.y);
      ctx.strokeStyle = COLORS.text;
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x + 1, p.y + 1, sel.w * camera.scale - 2, sel.h * camera.scale - 2);
    }
    if (this.teleporterLink) {
      const l = this.teleporterLink;
      drawTeleporterLink(ctx, camera, l.from, l.to, l.pair, {
        ...(this.reducedMotion ? {} : { nowMs }),
      });
    }
    if (this.depositHighlight !== null)
      drawDepositHighlight(ctx, camera, world.deposits, this.depositHighlight);
    if (this.sourceMark) drawSourceMark(ctx, camera, this.sourceMark, nowMs, this.reducedMotion);
    this.effects.drawOver(ctx, camera, nowMs);
    drawMarkers(ctx, camera, state.markers.values());
    if (this.waveStart !== null && !this.reducedMotion)
      drawWave(ctx, camera, nowMs - this.waveStart);
    this.marks?.draw(camera);
  }

  /** Objects to see through: the hovered one, and those a tunnel being drawn goes under. */
  private seenThrough(world: World, ghost: Ghost): ReadonlySet<string> {
    const tunnelling = ghost.belts.filter((b) => b.status === 'tunnel');
    if (tunnelling.length === 0) return this.xray;
    const ids = new Set(this.xray);
    for (const b of tunnelling) {
      const k = coverKey(world, b.x, b.y);
      if (k) ids.add(k);
    }
    return ids;
  }

  /** Keep the belt cache in sync with the world being drawn. */
  private watch(world: World): void {
    if (world === this.world) return;
    this.unwatch?.();
    this.world = world;
    this.beltCache.clear();
    this.depositCache.clear();
    this.inputsOf = beltInputs(world);
    this.links = beltLinks(world);
    // A belt is drawn joined to its neighbours: a change also redraws the tiles around it.
    const offBelt = world.events.on('beltChanged', ({ x, y }) =>
      this.beltCache.invalidateRect(x - 1, y - 1, x + 1, y + 1),
    );
    const offTiles = world.events.on('tilesChanged', ({ x0, y0, x1, y1 }) =>
      this.beltCache.invalidateRect(x0 - 1, y0 - 1, x1 + 1, y1 + 1),
    );
    this.unwatch = () => {
      offBelt();
      offTiles();
    };
  }
}
