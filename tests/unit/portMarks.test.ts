import { describe, expect, it } from 'vitest';
import { BUILDINGS, OPERATOR_BUILDINGS, SPECIAL_TYPES } from '../../src/config/buildings';
import { DX, DY, type Rot, transformLocal } from '../../src/core/grid';
import { buildingSize, portFaces } from '../../src/sim/entities';
import {
  type DrawnOperator,
  PORT_MARK_SHAPE,
  type PortMark,
  portLetter,
  portMarks,
  symbolAnchor,
  symbolOnOutput,
} from '../../src/render/portMarks';

const TYPES: DrawnOperator[] = [
  ...(Object.keys(OPERATOR_BUILDINGS) as DrawnOperator[]),
  ...SPECIAL_TYPES,
  'sorter',
];
const ROTS: Rot[] = [0, 1, 2, 3];
const EPS = 1e-9;

function tip(m: PortMark): { x: number; y: number } {
  const s = PORT_MARK_SHAPE[m.size];
  return { x: m.x + Math.cos(m.angle) * s.r * s.tip, y: m.y + Math.sin(m.angle) * s.r * s.tip };
}

/** Every case: each drawn building, each rotation, with and without mirror. */
const CASES = TYPES.flatMap((type) =>
  ROTS.flatMap((rot) => [false, true].map((mirror) => ({ type, rot, mirror }))),
);

describe('port marks', () => {
  it.each(CASES)(
    '$type rot $rot mirror $mirror: one drop per port tile, or per face under the symbol',
    ({ type, rot, mirror }) => {
      const def = BUILDINGS[type];
      const anchor = symbolAnchor(type, rot, mirror);
      const faces = portFaces(type, 0, 0, rot, mirror);
      let expected = 0;
      for (const t of def.tiles) {
        if (t.role === 'body') continue;
        const p = transformLocal(t.x, t.y, def.w, def.h, rot, mirror);
        const onSymbol = Math.hypot(p.x + 0.5 - anchor.x, p.y + 0.5 - anchor.y) < 0.1;
        expected += onSymbol ? faces.filter((f) => f.x === p.x && f.y === p.y).length : 1;
      }
      expect(portMarks(type, rot, mirror)).toHaveLength(expected);
    },
  );

  it.each(CASES)(
    '$type rot $rot mirror $mirror: inputs point at the symbol, outputs away',
    ({ type, rot, mirror }) => {
      const anchor = symbolAnchor(type, rot, mirror);
      for (const m of portMarks(type, rot, mirror)) {
        const dot = (anchor.x - m.x) * Math.cos(m.angle) + (anchor.y - m.y) * Math.sin(m.angle);
        if (m.input) expect(dot).toBeGreaterThan(0);
        else expect(dot).toBeLessThan(0);
      }
    },
  );

  it.each(CASES)(
    '$type rot $rot mirror $mirror: a drop under the symbol points out of a port face',
    ({ type, rot, mirror }) => {
      const faces = portFaces(type, 0, 0, rot, mirror);
      for (const m of portMarks(type, rot, mirror).filter((k) => k.size === 'symbol')) {
        const tx = Math.floor(m.x);
        const ty = Math.floor(m.y);
        const face = faces.find(
          (f) =>
            f.x === tx &&
            f.y === ty &&
            Math.abs(Math.cos(m.angle) - DX[f.face]) < EPS &&
            Math.abs(Math.sin(m.angle) - DY[f.face]) < EPS,
        );
        expect(face).toBeDefined();
      }
    },
  );

  it.each(CASES)(
    '$type rot $rot mirror $mirror: every tip stays inside the building',
    ({ type, rot, mirror }) => {
      const size = buildingSize(type, rot);
      for (const m of portMarks(type, rot, mirror)) {
        const t = tip(m);
        if (m.size === 'symbol') {
          // At the edge of the symbol's own tile: past it by the frame's inset at most.
          const tx = Math.floor(m.x);
          const ty = Math.floor(m.y);
          const slack = PORT_MARK_SHAPE.symbol.overshoot;
          expect(t.x).toBeGreaterThanOrEqual(tx - slack);
          expect(t.x).toBeLessThanOrEqual(tx + 1 + slack);
          expect(t.y).toBeGreaterThanOrEqual(ty - slack);
          expect(t.y).toBeLessThanOrEqual(ty + 1 + slack);
        } else {
          expect(t.x).toBeGreaterThan(0);
          expect(t.x).toBeLessThan(size.w);
          expect(t.y).toBeGreaterThan(0);
          expect(t.y).toBeLessThan(size.h);
        }
      }
    },
  );

  it.each(CASES)(
    '$type rot $rot mirror $mirror: letters are those of the port roles',
    ({ type, rot, mirror }) => {
      const def = BUILDINGS[type];
      const letters = def.tiles
        .filter((t) => t.role !== 'body')
        .map((t) => portLetter(type, t.role))
        .filter((l) => l !== null)
        .sort();
      const drawn = portMarks(type, rot, mirror)
        .map((m) => m.letter)
        .filter((l) => l !== null)
        .sort();
      expect(drawn).toEqual(letters);
    },
  );

  it('adder: A and B point down at the symbol, the two outputs point away', () => {
    const marks = portMarks('adder', 0);
    const deg = (m: PortMark): number => Math.round((m.angle * 180) / Math.PI);
    expect(marks.map((m) => [m.letter, m.input, deg(m)])).toEqual([
      ['A', true, 45],
      ['B', true, 135],
      [null, false, 135],
      [null, false, 45],
    ]);
  });

  it('the symbol sits on an output tile only for the ×, the − and the ^', () => {
    const on = TYPES.filter((t) => symbolOnOutput(t, 0));
    expect(on.sort()).toEqual(['exponent', 'multiplier', 'subtractor']);
    // The × gives out up and down: two drops under its symbol.
    expect(portMarks('multiplier', 0).filter((m) => m.size === 'symbol')).toHaveLength(2);
  });
});
