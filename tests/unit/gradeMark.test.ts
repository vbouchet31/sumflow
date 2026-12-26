import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/config/buildings';
import { GRADING } from '../../src/config/effects';
import { Effects } from '../../src/render/layers/effects';
import { outlineCorners } from '../../src/render/buildingOutline';
import { gradeCentre, gradingAt } from '../../src/render/gradeMark';

const at = { x: 0, y: 0 } as const;

describe('grade of an edition: where it stands on a picture', () => {
  it('is just outside the top-left corner', () => {
    const c = gradeCentre({ ...at, type: 'adder', rot: 0 });
    expect(c.x).toBeLessThan(0);
    expect(c.y).toBeLessThan(0);
    expect(gradeCentre({ ...at, type: 'extractor', rot: 0 })).toEqual(c);
  });

  it('goes to the right of an L whose notch is at the top left, whatever the turn', () => {
    const right = ([0, 1, 2, 3] as const).flatMap((rot) =>
      [false, true].map(
        (mirror) =>
          gradeCentre({ ...at, type: 'subtractor', rot, mirror }).x > BUILDINGS.subtractor.w,
      ),
    );
    // One turn out of four, mirrored or not.
    expect(right.filter(Boolean)).toHaveLength(2);
  });

  it('leaves the number of a balise alone', () => {
    expect(gradeCentre({ ...at, type: 'beacon', rot: 0 }).x).toBeGreaterThan(2);
    expect(gradeCentre({ ...at, type: 'big-beacon', rot: 0 }).x).toBeGreaterThan(3);
  });
});

describe('grade of an edition: the outline', () => {
  it('goes round a square and comes back to its start', () => {
    const square = [0, 1].flatMap((y) => [0, 1].map((x) => ({ x, y })));
    expect(outlineCorners(square, 0.5)).toEqual([
      [-0.5, -0.5],
      [2.5, -0.5],
      [2.5, 2.5],
      [-0.5, 2.5],
      [-0.5, -0.5],
    ]);
  });

  it('follows the notch of an L', () => {
    const l = [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ];
    expect(outlineCorners(l, 0.1)).toEqual([
      [-0.1, -0.1],
      [1.1, -0.1],
      [1.1, 0.9],
      [2.1, 0.9],
      [2.1, 2.1],
      [-0.1, 2.1],
      [-0.1, -0.1],
    ]);
  });
});

describe('grade of an edition: being written', () => {
  it('starts from nothing and ends with every part done', () => {
    expect(Object.values(gradingAt(0)).every((v) => v === 0)).toBe(true);
    expect(Object.values(gradingAt(GRADING.lifeMs)).every((v) => v === 1)).toBe(true);
  });

  it('is played once, for the edition applied only', () => {
    const fx = new Effects();
    expect(fx.gradingAge(7, 'brillante', 0)).toBeNull();
    fx.grade(7, 'brillante', 1000);
    expect(fx.gradingAge(7, 'brillante', 1500)).toBe(500);
    expect(fx.gradingAge(8, 'brillante', 1500)).toBeNull();
    expect(fx.gradingAge(7, 'legendaire', 1500)).toBeNull(); // swapped since
    expect(fx.gradingAge(7, 'brillante', 1000 + GRADING.lifeMs)).toBeNull();
  });

  it('is not played with reduced motion', () => {
    const fx = new Effects();
    fx.reducedMotion = true;
    fx.grade(7, 'brillante', 0);
    expect(fx.gradingAge(7, 'brillante', 10)).toBeNull();
    fx.reducedMotion = false;
    fx.grade(7, 'brillante', 0);
    fx.reducedMotion = true;
    expect(fx.gradingAge(7, 'brillante', 10)).toBeNull();
  });
});
