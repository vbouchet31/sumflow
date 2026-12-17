import { isBeaconType } from '../config/buildings';
import { INPUT_BUFFER_SIZE, STORAGE_CAPACITY, TICK_DT } from '../config/balance';
import { type Dir, DX, DY, key, opposite } from '../core/grid';
import {
  axisOf,
  type Belt,
  type Building,
  hasOutput,
  isInputKind,
  type PortKind,
} from './entities';
import { editionEffect } from './inventory';
import { pushOut } from './outputs';
import { deliver } from './progression';
import { partnerOf } from './teleporter';
import { acceptsFuel, feedBeacon } from './beacon';
import { beltMerges, type Feeder, feederWaiting } from './order';
import { currentBeltSpeed } from './upgrades';
import type { World } from './world';

/** Tolerance for float accumulation (1/60 summed 60 times is not exactly 1). */
export const EPS = 1e-9;

/** What a belt output (or building output face) leads into. */
export type Target =
  | { kind: 'belt'; belt: Belt; node: number; from: Dir }
  | { kind: 'hub' }
  | { kind: 'storage'; building: Building }
  | { kind: 'port'; building: Building; port: PortKind; face: number }
  /** Start of a téléporteur: the item comes out of its arrival at once (docs/objets/teleporter.md). */
  | { kind: 'teleport'; start: Building; arrival: Building }
  /** A balise: it burns its own number only (docs/objets/beacon.md). */
  | { kind: 'beacon'; building: Building }
  /** A brûleur: it takes any number at once and destroys it (docs/objets/burner.md). */
  | { kind: 'burner'; building: Building }
  | { kind: 'none' }
  | { kind: 'blocked' };

/**
 * Resolve the target of something at `(x, y)` pushing in direction `d`.
 * - `none`: nothing accepts on that side (no belt, or a building face without an input).
 * - `blocked`: a belt that points back at us (head-on).
 */
export function resolveTarget(world: World, x: number, y: number, d: Dir): Target {
  const nx = x + DX[d];
  const ny = y + DY[d];
  const lane = world.laneAt(nx, ny, axisOf(d));
  if (lane) {
    return hasOutput(lane.belt, opposite(d))
      ? { kind: 'blocked' }
      : { kind: 'belt', belt: lane.belt, node: lane.node, from: opposite(d) };
  }
  // A bridge without a lane on this axis accepts nothing.
  if (world.bridgeAt(nx, ny)) return { kind: 'none' };
  const ref = world.portAt(nx, ny, opposite(d));
  // Storage faces are inputs for whatever pushes into them (PLAN §6.3).
  if (ref && ref.port.kind === 'dynamic' && ref.building.type === 'storage') {
    return { kind: 'storage', building: ref.building };
  }
  if (ref && isInputKind(ref.port.kind)) {
    // The hub and its satellites take everything (docs/objets/satellite.md).
    if (ref.building.type === 'hub' || ref.building.type === 'satellite') return { kind: 'hub' };
    if (isBeaconType(ref.building.type)) return { kind: 'beacon', building: ref.building };
    if (ref.building.type === 'burner') return { kind: 'burner', building: ref.building };
    if (ref.building.type === 'tele-in') {
      const arrival = partnerOf(world.state, ref.building);
      return arrival ? { kind: 'teleport', start: ref.building, arrival } : { kind: 'none' };
    }
    return {
      kind: 'port',
      building: ref.building,
      port: ref.port.kind,
      face: key(nx, ny) * 4 + opposite(d),
    };
  }
  return { kind: 'none' };
}

/**
 * Items a storage holds at most: `STORAGE_CAPACITY` times its edition (PLAN-recompenses
 * §3.4), rounded down. Removing an edition never destroys items: a storage over its new
 * capacity only stops taking more.
 */
export function storageCapacity(b: {
  type: Building['type'];
  edition?: Building['edition'] | undefined;
}): number {
  if (b.edition === undefined) return STORAGE_CAPACITY;
  return Math.floor(STORAGE_CAPACITY * (editionEffect(b).capacity ?? 1));
}

/**
 * Put one item in a storage: the first value received while empty fixes it, other values
 * are refused (the incoming belt waits), up to its capacity (PLAN §6.3).
 */
export function storeItem(b: Building, value: number): boolean {
  const count = b.storeCount ?? 0;
  if (count >= storageCapacity(b)) return false;
  if (count > 0 && b.storeValue !== value) return false;
  b.storeValue = value;
  b.storeCount = count + 1;
  return true;
}

/** Input buffer of an operator for a port kind. */
export function inputBuffer(b: Building, port: PortKind): number[] | undefined {
  return port === 'A' ? b.inA : port === 'B' ? b.inB : undefined;
}

/** Is `src` holding an item that will want to leave this tick? */
function isReady(src: Belt, tick: number, step: number): boolean {
  if (!src.item) return false;
  const pending = src.item.stamp === tick ? 0 : step;
  return src.item.progress + pending >= 1 - EPS;
}

/**
 * Try to hand an item over to `target`. Merge fairness: a belt with several incoming
 * neighbours (belts, and building faces) accepts them in round-robin among those that have
 * an item ready (PLAN §6.4, issue #132): the belts first, in N, E, S, W order, then the
 * building faces by building id. A belt is ready when its item will reach the end this tick,
 * a building face when its building holds an item waiting (`feederWaiting`).
 * `sourceKey`: node key of the belt handing the item over, null for a building.
 * `src`: id of the building the item comes from (-1 if unknown), carried along to the hub.
 * `port`: port key of the building face handing the item over (-1 for a belt or unknown).
 */
export function offer(
  world: World,
  target: Target,
  value: number,
  carry: number,
  sourceKey: number | null,
  src: number,
  port = -1,
): boolean {
  const { state } = world;
  switch (target.kind) {
    case 'hub':
      deliver(state, value, world.emit, src);
      return true;
    case 'storage':
      return storeItem(target.building, value);
    case 'beacon':
      // Another number, or a full reserve: refused, it waits on its belt.
      if (!acceptsFuel(state, target.building, value)) return false;
      feedBeacon(target.building);
      return true;
    case 'burner':
      // Destroyed at once, counted nowhere (docs/objets/burner.md); the flame flares.
      target.building.flashTick = state.tick;
      world.emit('burned', { value, src });
      return true;
    case 'teleport': {
      // No buffer: the item leaves the arrival now, or the start refuses it and it waits on
      // its belt. An arrival next to another start cannot chain (the guard refuses it).
      if (world.teleporting) return false;
      world.teleporting = true;
      try {
        // The téléporteur is transparent: the item keeps its origin.
        const moved = pushOut(world, target.arrival, 'out', value, src);
        // Both pieces pulse for a moment (drawing only, never saved).
        if (moved) target.start.flashTick = target.arrival.flashTick = state.tick;
        return moved;
      } finally {
        world.teleporting = false;
      }
    }
    case 'port': {
      const buf = inputBuffer(target.building, target.port);
      if (!buf || buf.length >= INPUT_BUFFER_SIZE) return false;
      buf.push(value);
      return true;
    }
    case 'belt': {
      const t = target.belt;
      if (t.item) return false;
      const merge = beltMerges(world).get(target.node);
      if (merge) {
        const { belts, feeders } = merge;
        const nIn = belts.length;
        const total = nIn + feeders.length;
        // Who hands the item over, as an index in belts-then-faces order (-1: unknown).
        let idx = -1;
        if (sourceKey !== null) idx = belts.indexOf(sourceKey);
        else if (port >= 0) {
          for (let i = 0; i < feeders.length; i++) {
            if ((feeders[i] as Feeder).port === port) {
              idx = nIn + i;
              break;
            }
          }
        }
        if (idx >= 0) {
          const turn = t.rrIn % total;
          if (turn !== idx) {
            if (turn < nIn) {
              const d = world.nodeBelt(belts[turn] as number);
              if (d && isReady(d, state.tick, currentBeltSpeed(state) * TICK_DT)) return false;
            } else if (feederWaiting(world, feeders[turn - nIn] as Feeder)) {
              return false;
            }
          }
          t.rrIn = (idx + 1) % total;
        }
      }
      // Items handed over by a belt already moved this tick. Items from buildings (which run
      // before belts in the tick) still get this tick's belt movement, and start where the
      // previous item would have left them, so a full belt keeps exact spacing.
      let progress = carry;
      let stamp = state.tick;
      if (sourceKey === null) {
        stamp = state.tick - 1;
        if (t.vacatedTick === state.tick - 1) progress = Math.max(progress, t.vacatedCarry);
      }
      t.item = { value, progress: Math.min(progress, 1), from: target.from, stamp, src };
      return true;
    }
    default:
      return false;
  }
}

/** Output directions of a belt in try order: priority first, then round-robin from `rr`. */
function outputOrder(belt: Belt): Dir[] {
  const order: Dir[] = [];
  if (belt.priority !== null && hasOutput(belt, belt.priority)) order.push(belt.priority);
  for (let i = 0; i < 4; i++) {
    const d = ((belt.rr + i) & 3) as Dir;
    if (d !== belt.priority && hasOutput(belt, d)) order.push(d);
  }
  return order;
}

/**
 * Advance every belt, downstream first (PLAN §6.4, §11.2 step 2). Outputs are tried
 * priority first, then round-robin from `rr`; their targets come from the network cache.
 */
export function stepBelts(world: World): void {
  const net = world.getNetwork();
  const { order, belts, targets } = net;
  const tick = world.state.tick;
  const step = currentBeltSpeed(world.state) * TICK_DT;
  for (let n = 0; n < belts.length; n++) {
    const belt = belts[n] as Belt;
    const item = belt.item;
    if (!item) continue;
    if (item.stamp === tick) continue; // already moved this tick (arrived from upstream)
    item.stamp = tick;
    item.progress += step;
    if (item.progress < 1 - EPS) continue;
    const carry = Math.max(0, item.progress - 1);
    const prio = belt.priority !== null && hasOutput(belt, belt.priority) ? belt.priority : -1;
    let moved = false;
    for (let i = -1; i < 4 && !moved; i++) {
      let d: Dir;
      if (i === -1) {
        if (prio < 0) continue;
        d = prio as Dir;
      } else {
        d = ((belt.rr + i) & 3) as Dir;
        if (d === prio || !hasOutput(belt, d)) continue;
      }
      const target = (targets[n * 4 + d] ??= resolveTarget(world, belt.x, belt.y, d));
      if (target.kind === 'none' || target.kind === 'blocked') continue;
      if (!offer(world, target, item.value, carry, order[n] as number, item.src)) continue;
      belt.item = null;
      belt.vacatedTick = tick;
      belt.vacatedCarry = carry;
      if (d !== prio) belt.rr = (d + 1) & 3;
      moved = true;
    }
    if (!moved) item.progress = 1;
  }
}

/** Why a belt's item cannot leave, for the tooltip. */
export function beltStatus(world: World, belt: Belt): 'moving' | 'empty' | 'noInput' | 'waiting' {
  if (!belt.item) return 'empty';
  if (belt.item.progress < 1 - EPS) return 'moving';
  for (const d of outputOrder(belt)) {
    if (resolveTarget(world, belt.x, belt.y, d).kind !== 'none') return 'waiting';
  }
  return 'noInput';
}
