/**
 * Where the port marks of a computing building go (issue 97, docs/ports): one chalk drop per
 * port tile, dark for an input and pointing at the symbol, light for an output and pointing
 * away from it. When the symbol sits on an output tile (×, −, ^), that tile gets one small
 * light drop per output face instead, hanging on the symbol's disc (variant E4).
 *
 * Pure geometry, no canvas: positions are in tiles from the building's top-left corner, after
 * rotation and mirror, so the map, the ghost and the build bar all draw the same thing.
 */
import { BUILDINGS, type PortRole } from '../config/buildings';
import { DX, DY, type Rot, transformLocal } from '../core/grid';
import { buildingSize, type OperatorType, portFaces } from '../sim/entities';

/** Buildings drawn by `drawOperator`: the operators, and the Trieur (docs/objets/sorter.md). */
export type DrawnOperator = OperatorType | 'sorter';

/** Letter written on a port tile, or null for none. The Trieur marks ✓ and ✗ only. */
export function portLetter(type: DrawnOperator, role: PortRole): string | null {
  if (type === 'sorter') return role === 'Q' ? '✓' : role === 'R' ? '✗' : null;
  // Copieur (docs/objets/copier.md): both outputs give the same copy, no letter.
  if (type === 'copier') return role === 'A' || role === 'B' ? role : null;
  return role === 'A' || role === 'B' || role === 'Q' || role === 'R' ? role : null;
}

/**
 * Sizes, in tiles. A drop is a disc of radius `r` drawn out into a tip `tip × r` from its
 * centre. Values validated on the mock-ups of issue 97 (docs/ports).
 */
export const PORT_MARK_SHAPE = {
  /** A drop that carries a letter. */
  letter: { r: 0.21, tip: 1.75 },
  /** A drop without a letter (O, the Trieur's inputs, the Copieur's copies). */
  plain: { r: 0.15, tip: 1.75 },
  /**
   * A drop on the symbol's own output tile: centre `offset` from the symbol, its tip at the
   * tile's edge, past it by `overshoot` at most (the width of the building's frame inset).
   */
  symbol: { r: 0.135, tip: 1.55, offset: 0.35, overshoot: 0.06 },
  /** On a full rectangle, drops are pushed this far from the symbol (as the letters were). */
  push: 0.14,
  /** Disc under the symbol, and its smaller size when output drops hang on it. */
  disc: 0.36,
  discOnOutput: 0.28,
  /** Symbol font size, and its size on a smaller disc. */
  font: 0.62,
  fontOnOutput: 0.5,
} as const;

export type PortMarkSize = 'letter' | 'plain' | 'symbol';

export interface PortMark {
  /** Centre of the drop, in tiles from the building's top-left corner. */
  x: number;
  y: number;
  /** Direction of the tip, in radians, y down (screen convention). */
  angle: number;
  input: boolean;
  letter: string | null;
  size: PortMarkSize;
}

/** Where the symbol sits: the box centre, or the output tile of an L shape. */
export function symbolAnchor(
  type: DrawnOperator,
  rot: Rot,
  mirror = false,
): { x: number; y: number } {
  const def = BUILDINGS[type];
  if (def.tiles.length < def.w * def.h) {
    const o = def.tiles.find((t) => t.role === 'O');
    if (o) {
      const p = transformLocal(o.x, o.y, def.w, def.h, rot, mirror);
      return { x: p.x + 0.5, y: p.y + 0.5 };
    }
  }
  const size = buildingSize(type, rot);
  return { x: size.w / 2, y: size.h / 2 };
}

const isInput = (role: PortRole): boolean => role === 'A' || role === 'B';

/** True when the symbol sits on an output tile, so its disc is drawn smaller. */
export function symbolOnOutput(type: DrawnOperator, rot: Rot, mirror = false): boolean {
  return portMarks(type, rot, mirror).some((m) => m.size === 'symbol');
}

/** Marks by type, rotation and mirror: the map asks for them every frame. */
const cache = new Map<string, readonly PortMark[]>();

/** The drops of a building, in footprint order (computed once per shape, then shared). */
export function portMarks(type: DrawnOperator, rot: Rot, mirror = false): readonly PortMark[] {
  const key = `${type}|${rot}|${mirror ? 1 : 0}`;
  let marks = cache.get(key);
  if (!marks) {
    marks = computeMarks(type, rot, mirror);
    cache.set(key, marks);
  }
  return marks;
}

function computeMarks(type: DrawnOperator, rot: Rot, mirror: boolean): PortMark[] {
  const def = BUILDINGS[type];
  const anchor = symbolAnchor(type, rot, mirror);
  const faces = portFaces(type, 0, 0, rot, mirror);
  const push = def.tiles.length < def.w * def.h ? 0 : PORT_MARK_SHAPE.push;
  const marks: PortMark[] = [];
  for (const t of def.tiles) {
    if (t.role === 'body') continue;
    const p = transformLocal(t.x, t.y, def.w, def.h, rot, mirror);
    const cx = p.x + 0.5;
    const cy = p.y + 0.5;
    const input = isInput(t.role);
    const letter = portLetter(type, t.role);
    const vx = cx - anchor.x;
    const vy = cy - anchor.y;
    const len = Math.hypot(vx, vy);
    if (len < 0.1) {
      // The symbol's own tile: one small drop per face that leads outside.
      const off = PORT_MARK_SHAPE.symbol.offset;
      for (const f of faces) {
        if (f.x !== p.x || f.y !== p.y) continue;
        const out = Math.atan2(DY[f.face], DX[f.face]);
        marks.push({
          x: cx + DX[f.face] * off,
          y: cy + DY[f.face] * off,
          angle: input ? out + Math.PI : out,
          input,
          letter: null,
          size: 'symbol',
        });
      }
      continue;
    }
    const ux = vx / len;
    const uy = vy / len;
    marks.push({
      x: cx + ux * push,
      y: cy + uy * push,
      // Inputs point at the symbol, outputs away from it.
      angle: input ? Math.atan2(-uy, -ux) : Math.atan2(uy, ux),
      input,
      letter,
      size: letter === null ? 'plain' : 'letter',
    });
  }
  return marks;
}
