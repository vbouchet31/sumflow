import { TUNNEL } from '../config/obstacles';
import { DIRS, type Dir, DX, DY, E, isInBounds, key, N, opposite, S, W } from '../core/grid';
import { axisOf, type Belt, hasOutput } from '../sim/entities';
import { isBuildingUnlocked } from '../sim/state';
import { singleOutput } from '../sim/world';
import { dirMask } from '../sim/entities';
import type { World } from '../sim/world';

export interface PathTile {
  x: number;
  y: number;
  /** Output direction toward the next tile (or of the last segment for the last tile). */
  dir: Dir;
}

/**
 * L-shaped path from `(x1, y1)` to `(x2, y2)` (PLAN §6.5): first along the axis with the
 * larger gap (horizontal on ties), then the other. `swapElbow` (Ctrl) inverts the order.
 * Returns an empty list when start and end are the same tile.
 */
export function computeLPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  swapElbow: boolean,
): PathTile[] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return [];
  let horizontalFirst = Math.abs(dx) >= Math.abs(dy);
  if (swapElbow) horizontalFirst = !horizontalFirst;
  const hDir: Dir = dx >= 0 ? E : W;
  const vDir: Dir = dy >= 0 ? S : N;
  const legs: { dir: Dir; len: number }[] = horizontalFirst
    ? [
        { dir: hDir, len: Math.abs(dx) },
        { dir: vDir, len: Math.abs(dy) },
      ]
    : [
        { dir: vDir, len: Math.abs(dy) },
        { dir: hDir, len: Math.abs(dx) },
      ];
  const tiles: PathTile[] = [];
  let x = x1;
  let y = y1;
  let lastDir: Dir = hDir;
  for (const leg of legs) {
    if (leg.len === 0) continue;
    lastDir = leg.dir;
    for (let i = 0; i < leg.len; i++) {
      tiles.push({ x, y, dir: leg.dir });
      if (leg.dir === E) x++;
      else if (leg.dir === W) x--;
      else if (leg.dir === S) y++;
      else y--;
    }
  }
  tiles.push({ x, y, dir: lastDir });
  return tiles;
}

/** A tile of a freehand trail. */
export interface Cell {
  x: number;
  y: number;
}

/**
 * Freehand drawing (option "follows the pointer"): extend `trail` to the tile `(x, y)` one
 * neighbouring tile at a time, so a fast move skipping tiles still gives a continuous line.
 * On a diagonal jump, the larger gap goes first (ties keep the current heading). Coming back
 * onto a tile of the trail cuts the trail back to it: retracing erases, and the jitter of a
 * finger on a tile border never leaves zigzags behind.
 */
export function extendTrail(trail: Cell[], x: number, y: number): void {
  const tail = trail[trail.length - 1];
  if (!tail) {
    trail.push({ x, y });
    return;
  }
  let last: Cell = tail;
  while (last.x !== x || last.y !== y) {
    const dx = x - last.x;
    const dy = y - last.y;
    let horizontal: boolean;
    if (Math.abs(dx) !== Math.abs(dy)) horizontal = Math.abs(dx) > Math.abs(dy);
    else {
      const prev = trail[trail.length - 2];
      horizontal = prev ? prev.y === last.y : true;
    }
    const next: Cell = horizontal
      ? { x: last.x + Math.sign(dx), y: last.y }
      : { x: last.x, y: last.y + Math.sign(dy) };
    const seen = trail.findIndex((c) => c.x === next.x && c.y === next.y);
    if (seen >= 0) trail.length = seen + 1;
    else trail.push(next);
    last = next;
  }
}

/** Belt path along a trail: each tile outputs toward the next one. Empty under 2 tiles. */
export function trailToPath(trail: readonly Cell[]): PathTile[] {
  if (trail.length < 2) return [];
  const step = (a: Cell, b: Cell): Dir => (b.x > a.x ? E : b.x < a.x ? W : b.y > a.y ? S : N);
  let dir: Dir = E;
  return trail.map((c, i) => {
    const next = trail[i + 1];
    if (next) dir = step(c, next);
    return { x: c.x, y: c.y, dir };
  });
}

/**
 * Ghost colours: new = green, replace = orange, bridge = blue, tunnel = lilac (a belt under an
 * object, docs/obstacles/tunnel-visuels.html), blocked = red.
 */
export type PlanStatus = 'new' | 'replace' | 'addOutput' | 'bridge' | 'tunnel' | 'blocked';

export interface PlannedBelt extends PathTile {
  status: PlanStatus;
  /** The belt is the way in or out of a tunnel (lilac ghost). */
  mouth?: boolean;
  /** Moving a building: the belt line it belongs to (each line has its own tint). */
  line?: number;
  /** Resulting output mask (meaningless when blocked). */
  outputs: number;
}

/**
 * A straight belt: one output, and nothing feeding it except from straight behind
 * (PLAN §6.5: "une seule entrée, une sortie opposée").
 */
export function isStraightBelt(world: World, b: Belt): Dir | null {
  const d = singleOutput(b);
  if (d === null) return null;
  for (const side of DIRS) {
    if (side === d || side === opposite(d)) continue;
    const n = world.laneAt(b.x + DX[side], b.y + DY[side], axisOf(opposite(side)));
    if (n && hasOutput(n.belt, opposite(side))) return null;
  }
  return d;
}

/**
 * The belt ends in the void: its only output points at a tile with nothing on it (no belt,
 * no bridge, no building). Drawing from it continues the line rather than splitting it.
 */
export function isDeadEnd(world: World, b: Belt): boolean {
  const d = singleOutput(b);
  if (d === null) return false;
  const x = b.x + DX[d];
  const y = b.y + DY[d];
  const k = key(x, y);
  return !world.state.belts.has(k) && !world.state.bridges.has(k) && !world.occupancy.has(k);
}

/**
 * Tunnels of a path (docs/obstacles/tunnel-visuels.html): each run of path tiles under an
 * object of the board or a building, and whether the line can pass under it. It can once
 * tunnels are unlocked, if the run is at most `TUNNEL.maxLength` tiles, goes straight on from
 * the tile before it (the way in) and has a tile after it on the path (the way out), and
 * crosses no other tunnel. A path that ends on a building stops there, as it always did: it
 * feeds the building (only the objects of the board before it are passed under).
 */
function pathTunnels(
  world: World,
  path: readonly PathTile[],
): { from: number; to: number; ok: boolean }[] {
  const unlocked = isBuildingUnlocked(world.state, 'tunnel');
  const covered = (i: number): boolean => {
    const t = path[i];
    return t !== undefined && world.isCovered(t.x, t.y);
  };
  const check = (i: number, j: number): boolean => {
    const before = path[i - 1];
    const after = path[j + 1];
    let ok = unlocked && before !== undefined && after !== undefined;
    ok &&= j - i + 1 <= TUNNEL.maxLength;
    for (let k = i; ok && k <= j; k++) {
      const u = path[k];
      if (!u || u.dir !== before?.dir) ok = false;
      // Another tunnel under the same object, across this one.
      const there = u ? world.beltAt(u.x, u.y) : null;
      if (u && there && there.outputs !== dirMask(u.dir)) ok = false;
    }
    return ok;
  };
  const runs: { from: number; to: number; ok: boolean }[] = [];
  for (let i = 0; i < path.length; i++) {
    if (!covered(i)) continue;
    let j = i;
    while (covered(j + 1)) j++;
    if (j === path.length - 1) {
      // No way out: the line ends against what it meets. Up to the first building, an object
      // of the board may still be passed under, the building being the way out.
      let k = i;
      while (k <= j && !world.occupancy.has(key(path[k]?.x ?? 0, path[k]?.y ?? 0))) k++;
      if (k > i && k <= j) runs.push({ from: i, to: k - 1, ok: check(i, k - 1) });
      runs.push({ from: k > j ? i : k, to: j, ok: false });
    } else {
      runs.push({ from: i, to: j, ok: check(i, j) });
    }
    i = j;
  }
  return runs;
}

/**
 * Decide what each tile of a path does (PLAN §6.5). The first tile adds an output to an
 * existing belt (split) instead of replacing it, unless that belt is a dead end: then the
 * line just goes on (a turn, not a T). Buildings and the hub are skipped. Once
 * bridges are unlocked, crossing a straight perpendicular belt (or a bridge) straight on
 * makes a bridge.
 */
export function planBeltPath(world: World, path: readonly PathTile[]): PlannedBelt[] {
  const bridges = isBuildingUnlocked(world.state, 'bridge');
  const under = new Map<number, boolean>();
  const mouths = new Set<number>();
  for (const run of pathTunnels(world, path)) {
    for (let i = run.from; i <= run.to; i++) under.set(i, run.ok);
    if (run.ok) {
      mouths.add(run.from - 1);
      mouths.add(run.to + 1);
    }
  }
  const plan = path.map((t, i): PlannedBelt => {
    const tunnel = under.get(i);
    if (tunnel !== undefined) {
      return tunnel
        ? { ...t, status: 'tunnel', outputs: dirMask(t.dir) }
        : { ...t, status: 'blocked', outputs: 0 };
    }
    if (!isInBounds(t.x, t.y) || world.occupancy.has(key(t.x, t.y))) {
      return { ...t, status: 'blocked', outputs: 0 };
    }
    const prev = path[i - 1];
    const straightThrough = i > 0 && prev?.dir === t.dir;
    if (world.bridgeAt(t.x, t.y)) {
      return straightThrough && bridges
        ? { ...t, status: 'bridge', outputs: dirMask(t.dir) }
        : { ...t, status: 'replace', outputs: dirMask(t.dir) };
    }
    const existing = world.beltAt(t.x, t.y);
    if (existing && bridges && straightThrough) {
      const d = isStraightBelt(world, existing);
      if (d !== null && axisOf(d) !== axisOf(t.dir)) {
        return { ...t, status: 'bridge', outputs: dirMask(t.dir) };
      }
    }
    if (!existing) return { ...t, status: 'new', outputs: dirMask(t.dir) };
    if (i === 0 && path.length > 1 && !isDeadEnd(world, existing)) {
      return { ...t, status: 'addOutput', outputs: existing.outputs | dirMask(t.dir) };
    }
    return { ...t, status: 'replace', outputs: dirMask(t.dir) };
  });
  for (const i of mouths) {
    const p = plan[i];
    if (p && p.status !== 'blocked') p.mouth = true;
  }
  return plan;
}

/** Plan for a simple click: one belt facing `dir`, replacing any belt there. */
export function planSingleBelt(world: World, x: number, y: number, dir: Dir): PlannedBelt[] {
  if (!isInBounds(x, y) || world.occupancy.has(key(x, y)) || world.isObstacle(x, y)) {
    return [{ x, y, dir, status: 'blocked', outputs: 0 }];
  }
  const existing = world.beltAt(x, y);
  return [{ x, y, dir, status: existing ? 'replace' : 'new', outputs: dirMask(dir) }];
}

/** Apply a plan in one go. Returns the number of belts written. */
export function applyBeltPlan(world: World, plan: readonly PlannedBelt[]): number {
  let n = 0;
  for (const t of plan) {
    if (t.status === 'blocked') continue;
    if (t.status === 'bridge') {
      const horizontal = axisOf(t.dir) === 0;
      world.setBridge(t.x, t.y, horizontal ? t.dir : undefined, horizontal ? undefined : t.dir);
      n++;
      continue;
    }
    const existing = world.beltAt(t.x, t.y);
    if (existing && existing.outputs === t.outputs) continue;
    world.setBelt(t.x, t.y, t.outputs);
    n++;
  }
  return n;
}

/**
 * Manual bridge (PLAN §6.7, tool 9): lane directions come from neighbouring belts feeding
 * the tile, then from the rotation (`dir`) for its axis, then East / South. A straight belt
 * already on the tile keeps its lane. Returns null when impossible.
 */
export function planManualBridge(
  world: World,
  x: number,
  y: number,
  dir: Dir,
): { h: Dir; v: Dir } | null {
  if (
    !isInBounds(x, y) ||
    world.occupancy.has(key(x, y)) ||
    world.isObstacle(x, y) ||
    world.bridgeAt(x, y)
  )
    return null;
  const fed = (axis: 0 | 1): Dir | null => {
    for (const side of DIRS) {
      const push = opposite(side);
      if (axisOf(push) !== axis) continue;
      const n = world.laneAt(x + DX[side], y + DY[side], axis);
      if (n && hasOutput(n.belt, push)) return push;
    }
    return null;
  };
  const existing = world.beltAt(x, y);
  const keep = existing ? isStraightBelt(world, existing) : null;
  if (existing && keep === null) return null;
  const h = keep !== null && axisOf(keep) === 0 ? keep : (fed(0) ?? (axisOf(dir) === 0 ? dir : E));
  const v = keep !== null && axisOf(keep) === 1 ? keep : (fed(1) ?? (axisOf(dir) === 1 ? dir : S));
  return { h, v };
}
