import { describe, expect, it } from 'vitest';
import { DustBatch, drawGroups, groupGrains } from '../../src/render/dustBatch';

/** A canvas context that records the paths filled: colour, opacity and squares. */
function recorder() {
  const fills: { color: string; alpha: number; rects: number[][] }[] = [];
  let rects: number[][] = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    beginPath: () => (rects = []),
    rect: (...r: number[]) => rects.push(r),
    fill() {
      fills.push({ color: this.fillStyle, alpha: this.globalAlpha, rects });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills, raw: ctx };
}

const grains = [
  { x: 0, y: 0, size: 0.1, alpha: 1, color: 'red' },
  { x: 1, y: 0, size: 0.1, alpha: 0.9, color: 'red' },
  { x: 0, y: 1, size: 0.1, alpha: 0.5, color: 'red' },
  { x: 1, y: 1, size: 0.1, alpha: 0.1, color: 'blue' },
];

describe('chalk dust drawn in bulk', () => {
  it('groups grains by colour and opacity step, rounding the opacity up', () => {
    const groups = groupGrains(grains, 3);
    expect(groups.map((g) => [g.color, g.alpha, g.pts.length / 3])).toEqual([
      ['red', 1, 2],
      ['red', 2 / 3, 1],
      ['blue', 1 / 3, 1],
    ]);
  });

  it('draws a whole frame in one fill per colour and step, then empties', () => {
    const groups = groupGrains(grains, 3);
    const batch = new DustBatch();
    for (let i = 0; i < 50; i++) batch.add(groups, i * 40, 10);
    const { ctx, fills } = recorder();
    batch.flush(ctx, 32, 1);
    expect(fills.map((f) => [f.color, f.alpha, f.rects.length])).toEqual([
      ['red', 1, 100],
      ['red', 2 / 3, 50],
      ['blue', 1 / 3, 50],
    ]);
    expect(ctx.globalAlpha).toBe(1);
    fills.length = 0;
    batch.flush(ctx, 32, 1);
    expect(fills).toEqual([]);
  });

  it('puts each grain on whole device pixels, two at least', () => {
    const groups = groupGrains([{ x: 0.37, y: 0.61, size: 0.01, alpha: 1, color: 'red' }], 3);
    for (const ratio of [1, 2, 1.5]) {
      const { ctx, fills } = recorder();
      drawGroups(ctx, groups, 10.3, 20.7, 33, ratio);
      const [x, y, w, h] = fills[0]?.rects[0] ?? [];
      for (const v of [x, y, w, h])
        expect(Math.abs((v ?? NaN) * ratio - Math.round((v ?? 0) * ratio))).toBeLessThan(1e-9);
      expect((w ?? 0) * ratio).toBe(2);
      expect(h).toBe(w);
      // Where the grain is, give or take a device pixel.
      expect(Math.abs((x ?? 0) + (w ?? 0) / 2 - (10.3 + 0.37 * 33))).toBeLessThanOrEqual(1);
    }
  });

  it('draws with the opacity of the context (a ghost, an edition being applied)', () => {
    const { ctx, fills, raw } = recorder();
    raw.globalAlpha = 0.5;
    drawGroups(ctx, groupGrains(grains, 3), 0, 0, 32, 1);
    expect(fills.map((f) => f.alpha)).toEqual([0.5, 1 / 3, 1 / 6]);
    expect(raw.globalAlpha).toBe(0.5);
  });
});
