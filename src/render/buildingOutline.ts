/** The outline of a building's shape: a closed path that follows its tiles, L shapes included. */
import { BUILDINGS, type BuildingType } from '../config/buildings';
import { type Rot, transformLocal } from '../core/grid';
import type { Point } from './chalkPowder';

/** What is needed of a building to grade it. */
export interface Graded {
  type: BuildingType;
  x: number;
  y: number;
  rot: Rot;
  mirror?: boolean | undefined;
}

/** Tiles of a building, from its top-left corner. */
function footprint(b: Graded): { x: number; y: number }[] {
  const def = BUILDINGS[b.type];
  return def.tiles.map((t) => transformLocal(t.x, t.y, def.w, def.h, b.rot, b.mirror === true));
}

/**
 * Corners of the building's outline, clockwise from its top-left one, pushed `out` tiles
 * outward (in tiles from its top-left corner). The first corner is repeated at the end.
 */
export function outlineCorners(tiles: readonly { x: number; y: number }[], out: number): Point[] {
  const has = new Set(tiles.map((t) => `${t.x},${t.y}`));
  const next = new Map<string, Point>();
  for (const { x, y } of tiles) {
    if (!has.has(`${x},${y - 1}`)) next.set(`${x},${y}`, [x + 1, y]);
    if (!has.has(`${x + 1},${y}`)) next.set(`${x + 1},${y}`, [x + 1, y + 1]);
    if (!has.has(`${x},${y + 1}`)) next.set(`${x + 1},${y + 1}`, [x, y + 1]);
    if (!has.has(`${x - 1},${y}`)) next.set(`${x},${y + 1}`, [x, y]);
  }
  const first = [...tiles].sort((a, b) => a.y - b.y || a.x - b.x)[0];
  if (!first) return [];
  const loop: Point[] = [];
  let at: Point = [first.x, first.y];
  do {
    loop.push(at);
    at = next.get(`${at[0]},${at[1]}`) ?? [first.x, first.y];
  } while ((at[0] !== first.x || at[1] !== first.y) && loop.length < 100);
  const corners: Point[] = [];
  loop.forEach((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length] as Point;
    const b = loop[(i + 1) % loop.length] as Point;
    const [ix, iy] = [p[0] - a[0], p[1] - a[1]];
    const [ox, oy] = [b[0] - p[0], b[1] - p[1]];
    if (ix === ox && iy === oy) return;
    // Clockwise with y down: the outside of an edge (dx, dy) is on its left, (dy, -dx).
    corners.push([p[0] + (iy + oy) * out, p[1] - (ix + ox) * out]);
  });
  return corners[0] ? [...corners, corners[0]] : [];
}

/** Point at the share `u` of the way round `corners`. */
export function along(corners: readonly Point[], u: number): Point {
  const lens = corners.slice(1).map((b, i) => {
    const a = corners[i] as Point;
    return Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
  });
  let d = u * lens.reduce((n, l) => n + l, 0);
  for (const [i, len] of lens.entries()) {
    const a = corners[i] as Point;
    const b = corners[i + 1] as Point;
    if (d <= len) return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len];
    d -= len;
  }
  return corners[corners.length - 1] ?? [0, 0];
}

/** What the outline of a building depends on; buildings of one footprint share it. */
export interface Shape {
  /** The same for every building of this footprint, whatever its type. */
  key: string;
  tiles: readonly { x: number; y: number }[];
  w: number;
  h: number;
}
const shapes = new Map<string, Shape>();

export function shapeOf(b: Graded): Shape {
  const id = `${b.type}|${b.rot}|${b.mirror === true}`;
  let shape = shapes.get(id);
  if (!shape) {
    const tiles = footprint(b);
    shape = {
      key: tiles
        .map((t) => `${t.x},${t.y}`)
        .sort()
        .join(' '),
      tiles,
      w: Math.max(...tiles.map((t) => t.x)) + 1,
      h: Math.max(...tiles.map((t) => t.y)) + 1,
    };
    shapes.set(id, shape);
  }
  return shape;
}
