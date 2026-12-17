import {
  BUILDINGS,
  type BuildingType,
  isBeaconType,
  isSpecial,
  isTeleporter,
  operationOf,
} from '../config/buildings';
import { isUnary } from '../config/operations';
import type { SorterFilter } from '../config/sorter';
import { clampTotalSize, TOTALIZER_SIZE } from '../config/totalizer';
import {
  EDITION_RULES,
  type EditionRules,
  SPECIAL_EDITIONS,
  type SpecialEdition,
} from '../config/cards';
import { TUNNEL } from '../config/obstacles';
import {
  CHUNK_SIZE,
  chunkOf,
  type Dir,
  DX,
  DY,
  key,
  opposite,
  type Rot,
  unkey,
} from '../core/grid';
import { EventBus } from '../core/events';
import type { DepositMap } from '../world/chunks';
import type { Obstacle } from '../world/obstacles';
import {
  type Axis,
  axisOf,
  type Belt,
  type Bridge,
  type Building,
  dirMask,
  laneNode,
  buildingSize,
  footprintTiles,
  isOperator,
  localPortFaces,
  OUTPUT_BUFFER,
  type PortFace,
  portFaces,
  portKey,
} from './entities';
import { type BuildingSnap, type Change, sameSnap, type TileSnap } from './journal';
import { DEFAULT_SORTER_FILTER } from './sorter';
import { canRestorePiece, partnerOf } from './teleporter';
import { canRestoreBeacon } from './beacon';
import {
  appliedEdition,
  freeEditionCards,
  freeSpecials,
  snapNative,
  specialKey,
} from './inventory';
import { computeNetwork, type BeltNetwork } from './network';
import type { Merge, SimLists } from './order';
import type { OutputGroup } from './outputs';
import type { Emit, ProgressionEvents } from './progression';
import type { GameState } from './state';
import { DeliveryStats } from './stats';

export type SimEvents = ProgressionEvents & {
  networkChanged: Record<string, never>;
  /** A belt was added, changed or removed on this tile (for render caches). */
  beltChanged: { x: number; y: number };
  /**
   * A building or bridge appeared or went away over these tiles (inclusive): belts next to
   * them may now be drawn joined to them, or not.
   */
  tilesChanged: { x0: number; y0: number; x1: number; y1: number };
  /** A filon éphémère faded at its time (docs/objets/ephemeral-vein.md). */
  veinSpent: { value: number; x: number; y: number; made: number };
};

export interface PortRef {
  building: Building;
  port: PortFace;
}

const chunkId = (cx: number, cy: number): string => `${cx},${cy}`;

function newBelt(x: number, y: number, outputs: number): Belt {
  return {
    x,
    y,
    outputs,
    item: null,
    rr: 0,
    rrIn: 0,
    priority: null,
    vacatedTick: -1,
    vacatedCarry: 0,
  };
}

/** Direction mask of both directions of an axis (0: east and west, 1: north and south). */
function axisDirs(axis: Axis): number {
  return axis === 0 ? 0b1010 : 0b0101;
}

/** The only output direction of a belt, or null if it has zero or several. */
export function singleOutput(b: Belt): Dir | null {
  for (let d = 0; d < 4; d++) if (b.outputs === 1 << d) return d as Dir;
  return null;
}

/**
 * Simulation world: the saved `state` plus derived indexes (occupancy, ports, chunk
 * buckets, belt order). All mutations go through this class so indexes stay in sync.
 * No DOM, no rendering (PLAN §13.2).
 */
/** What a new building carries besides its type and place. */
export interface PlaceExtra {
  extractValue?: number;
  mirror?: boolean;
  /** Native edition of a special building. */
  native?: SpecialEdition;
  /** Filter of a Trieur (docs/objets/sorter.md); absent = `DEFAULT_SORTER_FILTER`. */
  filter?: SorterFilter;
  /** N of a Totaliseur (docs/objets/totalizer.md); absent = `TOTALIZER_SIZE.default`. */
  totalSize?: number;
  /** Téléporteur pair number (docs/objets/teleporter.md). */
  pair?: number;
  /** Balise index (docs/objets/beacon.md). */
  beacon?: number;
  /** Filon éphémère index (docs/objets/ephemeral-vein.md). */
  vein?: number;
}

export class World {
  readonly events = new EventBus<SimEvents>();
  /** Tile key → building id. */
  readonly occupancy = new Map<number, number>();
  /** Port key (tile key × 4 + face) → port. */
  readonly ports = new Map<number, PortRef>();
  /** Port faces per building id, in deterministic order. */
  readonly buildingPorts = new Map<number, PortFace[]>();
  /** Chunk id → belt keys, for culling. */
  readonly beltChunks = new Map<string, Set<number>>();
  /** Chunk id → bridge keys, for culling. */
  readonly bridgeChunks = new Map<string, Set<number>>();
  /** Chunk id (of origin) → building ids, for culling. */
  readonly buildingChunks = new Map<string, Set<number>>();
  /** Port key → tick of the last direct building-to-building transfer (runtime only). */
  readonly directTransfers = new Map<number, number>();
  /** Hub deliveries over the last minute (runtime only). */
  readonly stats = new DeliveryStats();
  /** Output faces and their targets per building and port kind (see `outputGroup`). */
  readonly outputGroups = new Map<number, OutputGroup>();
  /** How applied editions behave (a setting, see `EDITION_RULES`; tests try both). */
  editionRules: Readonly<EditionRules> = EDITION_RULES;
  private network: BeltNetwork | null = null;
  /** Slots touched by the open change, with their state before it (undo journal). */
  private journal: {
    tiles: Map<number, TileSnap | null>;
    buildings: Map<number, BuildingSnap | null>;
    markers: Map<number, string | null>;
    lost: Record<SpecialEdition, number>;
  } | null = null;
  private journalDepth = 0;
  /** Undo / redo is putting slots back: removals are not demolitions (no card is lost). */
  private replaying = false;
  /**
   * Undo / redo is putting buildings back: the belts under them stay (tunnels), the change
   * itself puts every tile it touched back.
   */
  private restoring = false;
  /** A téléporteur is handing an item over: another one cannot chain (runtime only). */
  teleporting = false;
  /**
   * Balises covering each accelerable building, by building id (`sim/beacon.ts`); recomputed
   * lazily after any layout change (runtime only).
   */
  beaconCover: Map<number, Building[]> | null = null;
  /** Buildings by type in id order (`sim/order.ts`); rebuilt lazily after any layout change. */
  simLists: SimLists | null = null;
  /** Belt nodes with several sources (`sim/order.ts`); rebuilt lazily likewise. */
  merges: Map<number, Merge> | null = null;

  constructor(
    readonly state: GameState,
    readonly deposits: DepositMap,
  ) {
    for (const b of state.buildings.values()) this.indexBuilding(b);
    for (const [k, belt] of state.belts) this.indexTile(this.beltChunks, k, belt.x, belt.y);
    for (const [k, br] of state.bridges) this.indexTile(this.bridgeChunks, k, br.x, br.y);
    this.stats.advance(state.tick);
    this.events.on('delivered', ({ value, src }) => this.stats.record(value, src));
  }

  /** Belt order and merge inputs, recomputed lazily after network changes. */
  getNetwork(): BeltNetwork {
    this.network ??= computeNetwork(this);
    return this.network;
  }

  /** Emitter handed to progression code (narrower event set). */
  readonly emit: Emit = (type, payload) =>
    this.events.emit(type, payload as SimEvents[typeof type]);

  private invalidate(): void {
    this.network = null;
    this.beaconCover = null;
    this.simLists = null;
    this.merges = null;
    this.outputGroups.clear();
    this.events.emit('networkChanged', {});
  }

  buildingAt(x: number, y: number): Building | null {
    const id = this.occupancy.get(key(x, y));
    return id === undefined ? null : (this.state.buildings.get(id) ?? null);
  }

  // ---- objects of the board (docs/obstacles) -------------------------------

  /** The object blocking tile `(x, y)`, if any (hidden ones never appear). */
  obstacleAt(x: number, y: number): Obstacle | null {
    const o = this.deposits.obstacles.at(x, y);
    return o && !this.state.hiddenObstacles.includes(o.id) ? o : null;
  }

  /** Nothing can be built on this tile: an object lies on it (a tunnel may pass under). */
  isObstacle(x: number, y: number): boolean {
    return this.obstacleAt(x, y) !== null;
  }

  /**
   * A tunnel can pass under this tile (docs/obstacles/tunnel-visuels.html): a building or an
   * object of the board covers it. A belt on such a tile is underground.
   */
  isCovered(x: number, y: number): boolean {
    return this.occupancy.has(key(x, y)) || this.isObstacle(x, y);
  }

  /**
   * The port face `face` of building tile `(x, y)` is cut by a tunnel passing under it along
   * the same axis: the building neither gives to nor takes from the tunnel's ramps.
   */
  isPortCut(x: number, y: number, face: Dir): boolean {
    const k = key(x, y);
    if (!this.occupancy.has(k)) return false;
    const belt = this.state.belts.get(k);
    return belt !== undefined && (belt.outputs & axisDirs(axisOf(face))) !== 0;
  }

  /** Objects whose chunk overlaps the tile rectangle (inclusive). */
  obstaclesInRect(x0: number, y0: number, x1: number, y1: number): Obstacle[] {
    const hidden = this.state.hiddenObstacles;
    return this.deposits.obstacles
      .inRect(x0, y0, x1, y1)
      .filter((o) => hidden.length === 0 || !hidden.includes(o.id));
  }

  /**
   * A belt under an object of the board or a building: a stretch of tunnel
   * (docs/obstacles/tunnel-visuels.html).
   */
  isUnderground(belt: Belt): boolean {
    return this.isCovered(belt.x, belt.y);
  }

  /**
   * Remove the tunnels the open change has cut (docs/obstacles/tunnel-visuels.html): a run
   * of belts under an object needs a way in and a way out, otherwise its items would be
   * stuck where nobody sees them. Called at the end of each player action.
   */
  pruneTunnels(): void {
    const j = this.journal;
    if (!j) return;
    const around = new Set<number>();
    const near = (x: number, y: number): void => {
      around.add(key(x, y));
      for (let d = 0; d < 4; d++) around.add(key(x + DX[d as Dir], y + DY[d as Dir]));
    };
    for (const k of j.tiles.keys()) {
      const { x, y } = unkey(k);
      near(x, y);
    }
    for (const [id, before] of j.buildings) {
      const shapes = [before, this.buildingSnap(id)];
      for (const s of shapes) {
        if (!s) continue;
        for (const t of footprintTiles(s.type, s.x, s.y, s.rot, s.mirror)) near(t.x, t.y);
      }
    }
    this.pruneTunnelsAt(around);
  }

  /** Remove the tunnels without a way in or out among the belts at tiles `keys`. */
  private pruneTunnelsAt(keys: Iterable<number>): void {
    const seen = new Set<number>();
    for (const k of keys) {
      if (seen.has(k)) continue;
      const belt = this.state.belts.get(k);
      if (!belt || !this.isUnderground(belt)) continue;
      const run = this.tunnelRun(belt);
      for (const b of run.belts) seen.add(key(b.x, b.y));
      if (!run.ok) for (const b of run.belts) this.removeBelt(b.x, b.y);
    }
  }

  /**
   * The straight run of belts under an object that `belt` belongs to, and whether it works:
   * items come in at one end and can leave at the other, within `TUNNEL.maxLength` tiles.
   */
  tunnelRun(belt: Belt): { belts: Belt[]; ok: boolean; dir: Dir | null } {
    const d = singleOutput(belt);
    if (d === null) return { belts: [belt], ok: false, dir: null };
    const under = (x: number, y: number): Belt | null => {
      const b = this.state.belts.get(key(x, y));
      return b && b.outputs === dirMask(d) && this.isCovered(x, y) ? b : null;
    };
    let first = belt;
    for (let b = under(first.x - DX[d], first.y - DY[d]); b; b = under(b.x - DX[d], b.y - DY[d]))
      first = b;
    const belts: Belt[] = [];
    for (let b: Belt | null = first; b; b = under(b.x + DX[d], b.y + DY[d])) belts.push(b);
    const last = belts[belts.length - 1] ?? belt;
    const ix = first.x - DX[d];
    const iy = first.y - DY[d];
    const ox = last.x + DX[d];
    const oy = last.y + DY[d];
    const feeder = this.laneAt(ix, iy, axisOf(d));
    const fed =
      (feeder !== null && (feeder.belt.outputs & dirMask(d)) !== 0) ||
      this.portAt(ix, iy, d) !== null;
    const out =
      this.laneAt(ox, oy, axisOf(d)) !== null || this.portAt(ox, oy, opposite(d)) !== null;
    const ok =
      fed &&
      out &&
      belts.length <= TUNNEL.maxLength &&
      !this.isObstacle(ix, iy) &&
      !this.isObstacle(ox, oy);
    return { belts, ok, dir: d };
  }

  /** Plain belt at a tile (not a bridge lane). */
  beltAt(x: number, y: number): Belt | null {
    return this.state.belts.get(key(x, y)) ?? null;
  }

  bridgeAt(x: number, y: number): Bridge | null {
    return this.state.bridges.get(key(x, y)) ?? null;
  }

  /**
   * The belt-like node an item moving along `axis` meets at `(x, y)`: the plain belt there,
   * or the bridge lane of that axis. Returns its network key too.
   */
  laneAt(x: number, y: number, axis: Axis): { belt: Belt; node: number } | null {
    const k = key(x, y);
    const belt = this.state.belts.get(k);
    if (belt) {
      // A tunnel is only entered along its axis: from the side, what is there is the
      // building's face (or nothing, under an object of the board).
      if ((belt.outputs & axisDirs(axis)) !== 0 || !this.isCovered(x, y)) return { belt, node: k };
      return null;
    }
    const br = this.state.bridges.get(k);
    const lane = br ? (axis === 0 ? br.h : br.v) : null;
    return lane ? { belt: lane, node: laneNode(k, axis) } : null;
  }

  /** Belt (or lane) for a network node key. */
  nodeBelt(node: number): Belt | null {
    if (node >= 0) return this.state.belts.get(node) ?? null;
    const m = -node - 1;
    const br = this.state.bridges.get(Math.floor(m / 2));
    if (!br) return null;
    return m % 2 === 0 ? br.h : br.v;
  }

  /** Every belt and bridge lane with its node key. */
  *nodes(): Generator<[number, Belt]> {
    yield* this.state.belts;
    for (const [k, br] of this.state.bridges) {
      if (br.h) yield [laneNode(k, 0), br.h];
      if (br.v) yield [laneNode(k, 1), br.v];
    }
  }

  /** The port face of a building at `(x, y)`, unless a tunnel under it cuts that face. */
  portAt(x: number, y: number, face: Dir): PortRef | null {
    const ref = this.ports.get(portKey(key(x, y), face));
    return ref && !this.isPortCut(x, y, face) ? ref : null;
  }

  // ---- undo journal ------------------------------------------------------

  /** Start recording structural changes. Nested calls join the outer change. */
  beginChange(): void {
    if (this.journalDepth++ === 0) {
      this.journal = {
        tiles: new Map(),
        buildings: new Map(),
        markers: new Map(),
        lost: { ...this.state.editionsLost },
      };
    }
  }

  /**
   * Stop recording. The outermost call returns the change (null when nothing structural
   * changed, or for a nested call).
   */
  endChange(): Change | null {
    if (this.journalDepth === 0) return null;
    if (--this.journalDepth > 0) return null;
    const j = this.journal;
    this.journal = null;
    if (!j) return null;
    const change: Change = { tiles: new Map(), buildings: new Map(), markers: new Map() };
    for (const [k, before] of j.tiles) {
      const after = this.tileSnap(k);
      if (!sameSnap(before, after)) change.tiles.set(k, { before, after });
    }
    for (const [id, before] of j.buildings) {
      const after = this.buildingSnap(id);
      if (!sameSnap(before, after)) change.buildings.set(id, { before, after });
    }
    for (const [k, before] of j.markers) {
      const after = this.state.markers.get(k)?.text ?? null;
      if (before !== after) change.markers.set(k, { before, after });
    }
    let lost = false;
    const delta: Record<SpecialEdition, number> = { brillante: 0, legendaire: 0 };
    for (const e of SPECIAL_EDITIONS) {
      delta[e] = this.state.editionsLost[e] - j.lost[e];
      if (delta[e] !== 0) lost = true;
    }
    if (lost) change.lost = delta;
    const empty = change.tiles.size + change.buildings.size + change.markers.size === 0;
    return empty && !lost ? null : change;
  }

  private noteTile(k: number): void {
    if (this.journal && !this.journal.tiles.has(k)) this.journal.tiles.set(k, this.tileSnap(k));
  }

  private noteBuilding(id: number): void {
    if (this.journal && !this.journal.buildings.has(id)) {
      this.journal.buildings.set(id, this.buildingSnap(id));
    }
  }

  private noteMarker(k: number): void {
    if (this.journal && !this.journal.markers.has(k)) {
      this.journal.markers.set(k, this.state.markers.get(k)?.text ?? null);
    }
  }

  /** Layout of the belt or bridge at a tile key. */
  tileSnap(k: number): TileSnap | null {
    const belt = this.state.belts.get(k);
    if (belt) return { kind: 'belt', outputs: belt.outputs, priority: belt.priority };
    const br = this.state.bridges.get(k);
    if (br) {
      return {
        kind: 'bridge',
        h: br.h ? singleOutput(br.h) : null,
        v: br.v ? singleOutput(br.v) : null,
      };
    }
    return null;
  }

  buildingSnap(id: number): BuildingSnap | null {
    const b = this.state.buildings.get(id);
    if (!b) return null;
    return {
      type: b.type,
      x: b.x,
      y: b.y,
      rot: b.rot,
      mirror: b.mirror === true,
      priority: b.priority,
      extractValue: b.extractValue ?? null,
      edition: b.edition ?? null,
      editionApplied: b.editionApplied === true,
      ...(b.filter ? { filter: { ...b.filter } } : {}),
      ...(b.totalSize !== undefined ? { totalSize: b.totalSize } : {}),
      ...(b.pair !== undefined ? { pair: b.pair } : {}),
      ...(b.beacon !== undefined ? { beacon: b.beacon } : {}),
      ...(b.vein !== undefined ? { vein: b.vein } : {}),
    };
  }

  /**
   * Put every slot of `change` back to its `side` state (undo = 'before', redo = 'after').
   * Buildings first (removals, then additions), then tiles, then markers. Live items on
   * objects that survive are kept; destroyed items never come back.
   */
  applyChange(change: Change, side: 'before' | 'after'): void {
    if (this.journal) throw new Error('applyChange inside an open change');
    const same = (b: Building, s: BuildingSnap): boolean =>
      b.type === s.type &&
      b.x === s.x &&
      b.y === s.y &&
      b.rot === s.rot &&
      (b.mirror === true) === s.mirror;
    // A building that only moved (same type and mirror) is moved back, with its contents.
    const moved = (b: Building, s: BuildingSnap): boolean =>
      b.type === s.type && (b.mirror === true) === s.mirror && !same(b, s);
    this.replaying = true;
    try {
      for (const [id, c] of change.buildings) {
        const target = c[side];
        const cur = this.state.buildings.get(id);
        if (cur && (!target || (!same(cur, target) && !moved(cur, target))))
          this.removeBuilding(id);
      }
    } finally {
      this.replaying = false;
    }
    this.restoring = true;
    try {
      for (const [id, c] of change.buildings) {
        const target = c[side];
        if (!target) continue;
        const cur = this.state.buildings.get(id);
        // A filon éphémère is never undone (docs/objets/ephemeral-vein.md): nothing goes under it.
        if (cur && moved(cur, target) && !this.overlapsVein(target, id))
          this.moveBuilding(id, target.x, target.y, target.rot);
        if (cur) {
          cur.priority = target.priority;
          if (target.extractValue !== null) cur.extractValue = target.extractValue;
          if (target.filter) cur.filter = { ...target.filter };
          if (target.totalSize !== undefined) cur.totalSize = target.totalSize;
        } else if (this.canRestore(target) && !this.overlapsVein(target, id)) {
          this.insertBuilding(this.makeBuilding(id, target), target.priority);
        }
      }
    } finally {
      this.restoring = false;
    }
    if (change.lost) {
      const sign = side === 'after' ? 1 : -1;
      for (const e of SPECIAL_EDITIONS) {
        this.state.editionsLost[e] = Math.max(
          0,
          this.state.editionsLost[e] + sign * change.lost[e],
        );
      }
    }
    this.restoreEditions(change, side);
    /** Belts put back under a filon éphémère: kept only as working tunnels. */
    const underVein: number[] = [];
    for (const [k, c] of change.tiles) {
      const target = c[side];
      const { x, y } = unkey(k);
      if (target && this.buildingAt(x, y)?.type === 'vein') {
        // The vein came after this change (it is outside the journal): a tunnel under it may
        // come back, nothing else.
        if (target.kind !== 'belt') continue;
        underVein.push(k);
      }
      if (!target) {
        this.removeBelt(x, y);
        this.removeBridge(x, y);
      } else if (target.kind === 'belt') {
        const belt = this.setBelt(x, y, target.outputs);
        belt.priority = target.priority;
      } else {
        this.setBridge(x, y, target.h, target.v);
      }
    }
    for (const [k, c] of change.markers) {
      const { x, y } = unkey(k);
      this.setMarker(x, y, c[side]);
    }
    this.pruneTunnelsAt(underVein);
    this.invalidate();
  }

  /**
   * A building undo or redo puts back: always, but a special building only while a copy of
   * it is free (PLAN-recompenses §3.5, edge cases). Otherwise it stays away, as a building
   * that cannot be placed; the rest of the change still applies.
   */
  private canRestore(s: BuildingSnap): boolean {
    if (isTeleporter(s.type))
      return s.pair !== undefined && canRestorePiece(this.state, s.type, s.pair);
    if (isBeaconType(s.type))
      return s.beacon !== undefined && canRestoreBeacon(this.state, s.beacon);
    // A filon éphémère is spent once placed: no undo or redo brings one back.
    if (s.type === 'vein') return false;
    if (!isSpecial(s.type)) return true;
    return (
      freeSpecials(this.state, specialKey(s.type, snapNative(s.edition, s.editionApplied))) > 0
    );
  }

  /**
   * Would building `s` (id `self`) cover a filon éphémère? Veins are placed and fade outside
   * the undo journal (docs/objets/ephemeral-vein.md), so an undo or a redo must never put a
   * building, belt or bridge under one.
   */
  private overlapsVein(s: BuildingSnap, self: number): boolean {
    return footprintTiles(s.type, s.x, s.y, s.rot, s.mirror).some((t) => {
      const b = this.buildingAt(t.x, t.y);
      return b !== null && b.id !== self && b.type === 'vein';
    });
  }

  /**
   * Editions of the buildings a change puts back (PLAN-recompenses §3.5, edge cases). First
   * the cards that go back to the player, then those taken: an applied edition comes back
   * only while a card of it is free, otherwise the building stays base (its card was applied
   * elsewhere in the meantime). Native editions always follow their building.
   */
  private restoreEditions(change: Change, side: 'before' | 'after'): void {
    const wanted: [Building, SpecialEdition][] = [];
    for (const [id, c] of change.buildings) {
      const target = c[side];
      const cur = this.state.buildings.get(id);
      if (!target || !cur) continue;
      if (target.edition !== null && target.editionApplied) {
        if (appliedEdition(cur) === target.edition) continue;
        // Its current card goes back first: another building of the change may need it.
        if (cur.edition !== undefined) this.setBuildingEdition(cur, null, false);
        wanted.push([cur, target.edition]);
      } else if (cur.edition !== (target.edition ?? undefined) || cur.editionApplied) {
        this.setBuildingEdition(cur, target.edition, false);
      }
    }
    for (const [b, edition] of wanted) {
      if (freeEditionCards(this.state, edition) > 0) this.setBuildingEdition(b, edition, true);
    }
  }

  // ---- priorities and markers ---------------------------------------------

  /** Set a belt's (or lane's) prioritised output (PLAN §6.6). */
  setBeltPriority(belt: Belt, dir: Dir | null): void {
    this.noteTile(key(belt.x, belt.y));
    belt.priority = dir;
  }

  /**
   * Set (or clear, with null) a building's edition. `applied`: it comes from an edition card.
   * Inventory rules (free cards, swaps) are in `sim/inventory.ts`.
   */
  setBuildingEdition(b: Building, edition: SpecialEdition | null, applied: boolean): void {
    this.noteBuilding(b.id);
    if (edition === null) {
      delete b.edition;
      delete b.editionApplied;
    } else {
      b.edition = edition;
      if (applied) b.editionApplied = true;
      else delete b.editionApplied;
    }
  }

  /** Set a building's prioritised output face (port key), or null. */
  setBuildingPriority(b: Building, portKey: number | null): void {
    this.noteBuilding(b.id);
    b.priority = portKey;
  }

  /** Set the filter of a Trieur (docs/objets/sorter.md), undoable. Items in it are kept. */
  setSorterFilter(b: Building, filter: SorterFilter): void {
    if (b.type !== 'sorter') return;
    this.noteBuilding(b.id);
    b.filter = { ...filter };
  }

  /**
   * Set N of a Totaliseur (docs/objets/totalizer.md), undoable. The sum in progress is kept:
   * a smaller N lets it out at the next number.
   */
  setTotalSize(b: Building, size: number): void {
    if (!isOperator(b.type) || operationOf(b.type).folds !== true) return;
    this.noteBuilding(b.id);
    b.totalSize = clampTotalSize(size);
  }

  /** Create, edit (non-empty text) or delete (null or empty text) the marker of a tile. */
  setMarker(x: number, y: number, text: string | null): void {
    const k = key(x, y);
    this.noteMarker(k);
    if (text === null || text === '') this.state.markers.delete(k);
    else this.state.markers.set(k, { x, y, text });
  }

  // ---- belts -------------------------------------------------------------

  /** Create or overwrite a belt. Keeps the existing item when overwriting. */
  setBelt(x: number, y: number, outputs: number): Belt {
    const k = key(x, y);
    this.noteTile(k);
    const existing = this.state.belts.get(k);
    this.events.emit('beltChanged', { x, y });
    if (existing) {
      existing.outputs = outputs;
      if (existing.priority !== null && (outputs & (1 << existing.priority)) === 0) {
        existing.priority = null;
      }
      this.invalidate();
      return existing;
    }
    this.removeBridge(x, y);
    const belt = newBelt(x, y, outputs);
    this.state.belts.set(k, belt);
    this.indexTile(this.beltChunks, k, x, y);
    this.invalidate();
    return belt;
  }

  /**
   * Create or update a bridge (PLAN §6.7). A lane given `undefined` keeps its current state;
   * `null` removes it; a direction sets it (keeping its item if the axis matches). A plain
   * belt on the tile becomes the lane of its own axis.
   */
  setBridge(x: number, y: number, h: Dir | null | undefined, v: Dir | null | undefined): Bridge {
    const k = key(x, y);
    this.noteTile(k);
    let br = this.state.bridges.get(k);
    if (!br) {
      br = { x, y, h: null, v: null };
      const old = this.removeBelt(x, y);
      if (old) {
        // Keep the straight belt as the lane of its axis, with its item.
        const d = singleOutput(old);
        if (d !== null) {
          const lane = newBelt(x, y, dirMask(d));
          lane.item = old.item;
          if (d % 2 === 1) br.h = lane;
          else br.v = lane;
        }
      }
      this.state.bridges.set(k, br);
      this.indexTile(this.bridgeChunks, k, x, y);
    }
    const apply = (cur: Belt | null, d: Dir | null | undefined): Belt | null => {
      if (d === undefined) return cur;
      if (d === null) return null;
      if (cur) {
        cur.outputs = dirMask(d);
        return cur;
      }
      return newBelt(x, y, dirMask(d));
    };
    br.h = apply(br.h, h);
    br.v = apply(br.v, v);
    this.events.emit('tilesChanged', { x0: x, y0: y, x1: x, y1: y });
    this.invalidate();
    return br;
  }

  /** Remove a bridge and both its lanes (PLAN §6.7). */
  removeBridge(x: number, y: number): Bridge | null {
    const k = key(x, y);
    const br = this.state.bridges.get(k);
    if (!br) return null;
    this.noteTile(k);
    this.state.bridges.delete(k);
    const { cx, cy } = chunkOf(x, y);
    this.bridgeChunks.get(chunkId(cx, cy))?.delete(k);
    this.events.emit('tilesChanged', { x0: x, y0: y, x1: x, y1: y });
    this.invalidate();
    return br;
  }

  removeBelt(x: number, y: number): Belt | null {
    const k = key(x, y);
    const belt = this.state.belts.get(k);
    if (!belt) return null;
    this.noteTile(k);
    this.state.belts.delete(k);
    const { cx, cy } = chunkOf(x, y);
    this.beltChunks.get(chunkId(cx, cy))?.delete(k);
    this.events.emit('beltChanged', { x, y });
    this.invalidate();
    return belt;
  }

  private indexTile(index: Map<string, Set<number>>, k: number, x: number, y: number): void {
    const { cx, cy } = chunkOf(x, y);
    const id = chunkId(cx, cy);
    let set = index.get(id);
    if (!set) {
      set = new Set();
      index.set(id, set);
    }
    set.add(k);
  }

  // ---- buildings ---------------------------------------------------------

  /**
   * True if every tile of the footprint is free of buildings and of objects of the board.
   * Belts do not block.
   */
  isFootprintFree(type: BuildingType, x: number, y: number, rot: number, mirror = false): boolean {
    return footprintTiles(type, x, y, rot, mirror).every(
      (t) => !this.occupancy.has(key(t.x, t.y)) && !this.isObstacle(t.x, t.y),
    );
  }

  /**
   * Add a building. Belts under its footprint are removed (replaced). The caller is
   * responsible for validity (free footprint, deposit for extractors, a free copy of a
   * special building: see `canPlaceType`).
   */
  addBuilding(
    type: BuildingType,
    x: number,
    y: number,
    rot: Rot,
    extra: PlaceExtra = {},
  ): Building {
    const b = this.makeBuilding(this.state.nextBuildingId, {
      type,
      x,
      y,
      rot,
      mirror: extra.mirror === true,
      priority: null,
      extractValue: extra.extractValue ?? null,
      // The native edition of a special building, which never leaves it.
      edition: extra.native ?? null,
      editionApplied: false,
      ...(extra.filter ? { filter: extra.filter } : {}),
      ...(extra.totalSize !== undefined ? { totalSize: extra.totalSize } : {}),
      ...(extra.pair !== undefined ? { pair: extra.pair } : {}),
      ...(extra.beacon !== undefined ? { beacon: extra.beacon } : {}),
      ...(extra.vein !== undefined ? { vein: extra.vein } : {}),
    });
    return this.insertBuilding(b, null);
  }

  /** A fresh building (empty buffers) from a layout snapshot. */
  private makeBuilding(id: number, s: BuildingSnap): Building {
    const def = BUILDINGS[s.type];
    const b: Building = {
      id,
      type: s.type,
      x: s.x,
      y: s.y,
      rot: def.rotatable ? s.rot : 0,
      rrOut: 0,
      priority: null,
    };
    if (def.rotatable && s.mirror) b.mirror = true;
    // Native editions come with the building; applied ones are restored by `restoreEditions`.
    if (s.edition !== null && !s.editionApplied) b.edition = s.edition;
    if (s.extractValue !== null) {
      b.extractValue = s.extractValue;
      b.extractAcc = 0;
    }
    if (s.type === 'storage') {
      b.storeValue = null;
      b.storeCount = 0;
    }
    if (isTeleporter(s.type) && s.pair !== undefined) b.pair = s.pair;
    if (s.type === 'vein' && s.vein !== undefined) b.vein = s.vein;
    if (isBeaconType(s.type) && s.beacon !== undefined) {
      b.beacon = s.beacon;
      b.fuel = 0;
    }
    if (s.type === 'sorter') {
      b.inA = [];
      b.outQ = [];
      b.outR = [];
      b.cycle = -1;
      b.filter = s.filter ? { ...s.filter } : { ...DEFAULT_SORTER_FILTER };
    }
    if (isOperator(s.type)) {
      const op = operationOf(s.type);
      b.inA = [];
      // A unary operation (the Inverseur) has no B port, hence no B buffer.
      if (!isUnary(op)) b.inB = [];
      b.cycle = -1;
      for (const port of op.outputs) b[OUTPUT_BUFFER[port]] = [];
      // Totaliseur: its N and an empty sum (docs/objets/totalizer.md).
      if (op.folds) {
        b.totalSize = clampTotalSize(s.totalSize ?? TOTALIZER_SIZE.default);
        b.totalSum = 0;
        b.totalCount = 0;
      }
    }
    return b;
  }

  private insertBuilding(b: Building, priority: number | null): Building {
    if (!this.restoring) this.clearFootprint(b.type, b.x, b.y, b.rot, b.mirror);
    this.noteBuilding(b.id);
    b.priority = priority;
    this.state.buildings.set(b.id, b);
    this.state.nextBuildingId = Math.max(this.state.nextBuildingId, b.id + 1);
    this.indexBuilding(b);
    this.emitFootprint(b);
    this.invalidate();
    return b;
  }

  removeBuilding(id: number): Building | null {
    const b = this.state.buildings.get(id);
    if (!b || b.type === 'hub') return null;
    this.noteBuilding(id);
    // Permanent editions: a demolished building takes its edition card with it.
    const applied = appliedEdition(b);
    if (applied && !this.replaying && !this.editionRules.returnOnDemolish) {
      this.state.editionsLost[applied] += 1;
    }
    // A téléporteur piece never stays alone: its partner goes with it (undo and redo put
    // both back themselves, the change holds both).
    const partner = this.replaying ? null : partnerOf(this.state, b);
    this.state.buildings.delete(id);
    this.unindexBuilding(b);
    this.emitFootprint(b);
    this.invalidate();
    if (partner) this.removeBuilding(partner.id);
    return b;
  }

  /**
   * Move a building to another origin and rotation, keeping it (id, buffers, stored items).
   * Belts and bridges under the new footprint are removed; the prioritised output stays on
   * the same port. The caller is responsible for validity (free footprint). Not the hub.
   */
  moveBuilding(id: number, x: number, y: number, rot: Rot): Building | null {
    const b = this.state.buildings.get(id);
    if (!b || b.type === 'hub') return null;
    this.noteBuilding(id);
    const mirror = b.mirror === true;
    const newRot: Rot = BUILDINGS[b.type].rotatable ? rot : 0;
    let priority: number | null = null;
    if (b.priority !== null) {
      const from = localPortFaces(b.type, b.x, b.y, b.rot, mirror).find(
        (p) => portKey(key(p.x, p.y), p.face) === b.priority,
      );
      const to = from
        ? localPortFaces(b.type, x, y, newRot, mirror).find(
            (p) => p.tile === from.tile && p.local === from.local,
          )
        : undefined;
      priority = to ? portKey(key(to.x, to.y), to.face) : null;
    }
    this.unindexBuilding(b);
    this.emitFootprint(b);
    b.x = x;
    b.y = y;
    b.rot = newRot;
    b.priority = priority;
    if (!this.restoring) this.clearFootprint(b.type, x, y, newRot, mirror);
    this.indexBuilding(b);
    this.emitFootprint(b);
    this.invalidate();
    return b;
  }

  /** Remove the belts and bridges under a footprint (a building placed over them). */
  private clearFootprint(
    type: BuildingType,
    x: number,
    y: number,
    rot: Rot,
    mirror?: boolean,
  ): void {
    for (const t of footprintTiles(type, x, y, rot, mirror)) {
      this.removeBelt(t.x, t.y);
      this.removeBridge(t.x, t.y);
    }
  }

  private unindexBuilding(b: Building): void {
    for (const t of footprintTiles(b.type, b.x, b.y, b.rot, b.mirror))
      this.occupancy.delete(key(t.x, t.y));
    for (const p of this.buildingPorts.get(b.id) ?? [])
      this.ports.delete(portKey(key(p.x, p.y), p.face));
    this.buildingPorts.delete(b.id);
    const { cx, cy } = chunkOf(b.x, b.y);
    this.buildingChunks.get(chunkId(cx, cy))?.delete(b.id);
  }

  private emitFootprint(b: Building): void {
    const { w, h } = buildingSize(b.type, b.rot);
    this.events.emit('tilesChanged', { x0: b.x, y0: b.y, x1: b.x + w - 1, y1: b.y + h - 1 });
  }

  private indexBuilding(b: Building): void {
    for (const t of footprintTiles(b.type, b.x, b.y, b.rot, b.mirror))
      this.occupancy.set(key(t.x, t.y), b.id);
    const faces = portFaces(b.type, b.x, b.y, b.rot, b.mirror);
    this.buildingPorts.set(b.id, faces);
    for (const p of faces) this.ports.set(portKey(key(p.x, p.y), p.face), { building: b, port: p });
    const { cx, cy } = chunkOf(b.x, b.y);
    const id = chunkId(cx, cy);
    let set = this.buildingChunks.get(id);
    if (!set) {
      set = new Set();
      this.buildingChunks.set(id, set);
    }
    set.add(b.id);
  }

  /** Belts in chunks overlapping the tile rectangle (inclusive). */
  *beltsInRect(x0: number, y0: number, x1: number, y1: number): Generator<Belt> {
    for (let cy = Math.floor(y0 / CHUNK_SIZE); cy <= Math.floor(y1 / CHUNK_SIZE); cy++) {
      for (let cx = Math.floor(x0 / CHUNK_SIZE); cx <= Math.floor(x1 / CHUNK_SIZE); cx++) {
        const set = this.beltChunks.get(chunkId(cx, cy));
        if (!set) continue;
        for (const k of set) {
          const b = this.state.belts.get(k);
          if (b) yield b;
        }
      }
    }
  }

  /** Bridges in chunks overlapping the tile rectangle (inclusive). */
  *bridgesInRect(x0: number, y0: number, x1: number, y1: number): Generator<Bridge> {
    for (let cy = Math.floor(y0 / CHUNK_SIZE); cy <= Math.floor(y1 / CHUNK_SIZE); cy++) {
      for (let cx = Math.floor(x0 / CHUNK_SIZE); cx <= Math.floor(x1 / CHUNK_SIZE); cx++) {
        const set = this.bridgeChunks.get(chunkId(cx, cy));
        if (!set) continue;
        for (const k of set) {
          const b = this.state.bridges.get(k);
          if (b) yield b;
        }
      }
    }
  }

  /** Buildings whose origin chunk is within one chunk of the rectangle. */
  *buildingsInRect(x0: number, y0: number, x1: number, y1: number): Generator<Building> {
    for (let cy = Math.floor(y0 / CHUNK_SIZE) - 1; cy <= Math.floor(y1 / CHUNK_SIZE); cy++) {
      for (let cx = Math.floor(x0 / CHUNK_SIZE) - 1; cx <= Math.floor(x1 / CHUNK_SIZE); cx++) {
        const set = this.buildingChunks.get(chunkId(cx, cy));
        if (!set) continue;
        for (const id of set) {
          const b = this.state.buildings.get(id);
          if (b) yield b;
        }
      }
    }
  }
}
