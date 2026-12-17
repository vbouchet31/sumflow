/**
 * Stable order of the simulation (issue #132, docs/DECISIONS.md): every step of the tick
 * walks the buildings by increasing id, never in the insertion order of the building map
 * (an undo or a redo puts a building back at its end, a reload sorts the map by id). Lists
 * by type are built once after each structural change, so a step only walks its own kind.
 */
import { isBeaconType, operationOf } from '../config/buildings';
import { EPS } from './belts';
import { type Building, isOperator, type PortKind } from './entities';
import { outputGroup } from './outputs';
import { veinOf } from './vein';
import type { World } from './world';

/** Buildings each step of the tick works on, by increasing id. */
export interface SimLists {
  extractors: Building[];
  veins: Building[];
  operators: Building[];
  sorters: Building[];
  /** Operators and Trieurs: the buildings with output buffers. */
  buffered: Building[];
  storages: Building[];
  beacons: Building[];
  /** Buildings that can push items out (see `beltFeeders`). */
  pushers: Building[];
}

/** Lists by type of the world, rebuilt lazily after any structural change. */
export function simLists(world: World): SimLists {
  if (world.simLists) return world.simLists;
  const all = [...world.state.buildings.values()].sort((a, b) => a.id - b.id);
  const lists: SimLists = {
    extractors: [],
    veins: [],
    operators: [],
    sorters: [],
    buffered: [],
    storages: [],
    beacons: [],
    pushers: [],
  };
  for (const b of all) {
    const t = b.type;
    if (t === 'extractor') lists.extractors.push(b);
    else if (t === 'vein') lists.veins.push(b);
    else if (t === 'sorter') lists.sorters.push(b);
    else if (t === 'storage') lists.storages.push(b);
    else if (isBeaconType(t)) lists.beacons.push(b);
    else if (isOperator(t)) lists.operators.push(b);
    if (isOperator(t) || t === 'sorter') lists.buffered.push(b);
    if (outputKinds(b).length > 0) lists.pushers.push(b);
  }
  world.simLists = lists;
  return lists;
}

/** A building output face that leads onto a belt node. */
export interface Feeder {
  building: Building;
  kind: PortKind;
  /** Port key (tile key × 4 + face). */
  port: number;
}

/** Kinds of port a building pushes items out of. */
function outputKinds(b: Building): readonly PortKind[] {
  switch (b.type) {
    case 'extractor':
    case 'vein':
    case 'tele-out':
      return ['out'];
    case 'storage':
      return ['dynamic'];
    case 'sorter':
      return ['Q', 'R'];
    default:
      return isOperator(b.type) ? operationOf(b.type).outputs : [];
  }
}

/** Everything that feeds one belt node, when there is more than one source. */
export interface Merge {
  /** Incoming belt nodes, in N, E, S, W order (the network's `inputs`). */
  belts: readonly number[];
  /** Building faces leading onto the node, by building id then face order. */
  feeders: readonly Feeder[];
}

/**
 * Belt nodes fed by more than one source (belts or building faces), by node key. Their
 * sources take turns (`offer`, PLAN §6.4): the belts first, then the building faces.
 */
export function beltMerges(world: World): ReadonlyMap<number, Merge> {
  if (world.merges) return world.merges;
  const feeders = new Map<number, Feeder[]>();
  for (const b of simLists(world).pushers) {
    for (const kind of outputKinds(b)) {
      const g = outputGroup(world, b, kind);
      for (let i = 0; i < g.targets.length; i++) {
        const t = g.targets[i];
        if (t?.kind !== 'belt') continue;
        const f: Feeder = { building: b, kind, port: g.keys[i] as number };
        const list = feeders.get(t.node);
        if (list) list.push(f);
        else feeders.set(t.node, [f]);
      }
    }
  }
  const { inputs } = world.getNetwork();
  const out = new Map<number, Merge>();
  for (const [node, belts] of inputs) {
    const fs = feeders.get(node) ?? [];
    if (belts.length + fs.length > 1) out.set(node, { belts, feeders: fs });
  }
  for (const [node, fs] of feeders) {
    if (!inputs.has(node) && fs.length > 1) out.set(node, { belts: [], feeders: fs });
  }
  world.merges = out;
  return out;
}

/**
 * The building behind a feeder holds an item waiting to leave by that kind of face, as read
 * from the saved state: an extractor or a filon that could not push, an output buffer that
 * is not empty, a storage that holds items. A téléporteur relays without holding anything:
 * never waiting.
 */
export function feederWaiting(world: World, f: Feeder): boolean {
  const b = f.building;
  switch (b.type) {
    case 'extractor':
      return b.extractValue !== undefined && (b.extractAcc ?? 0) >= 1 - EPS;
    case 'vein': {
      const vein = veinOf(world.state, b);
      return (
        vein !== null &&
        (b.extractAcc ?? 0) >= 1 - EPS &&
        (b.veinMade ?? 0) < vein.amount &&
        world.state.tick < (b.veinEnd ?? 0)
      );
    }
    case 'storage':
      return (b.storeCount ?? 0) > 0 && b.storeValue !== null && b.storeValue !== undefined;
    default: {
      const buf = f.kind === 'O' ? b.out : f.kind === 'Q' ? b.outQ : f.kind === 'R' ? b.outR : null;
      return buf !== null && buf !== undefined && buf.length > 0;
    }
  }
}
