import { describe, expect, it } from 'vitest';
import { EDITION_FIZZ } from '../../src/config/effects';
import { shapeOf } from '../../src/render/buildingOutline';
import { dustFrame, dustGrains } from '../../src/render/editionDust';

const { loop, frames, takes } = EDITION_FIZZ;
const adder = shapeOf({ x: 0, y: 0, type: 'adder', rot: 0 });

describe('chalk dust of an edition', () => {
  it('loops: the end of the film is its beginning', () => {
    const b = { x: 12, y: -7 };
    expect(dustFrame(b, 3 + loop)).toEqual(dustFrame(b, 3));
    const [first, last] = [0, 1].map((t) => dustGrains(adder, 'legendaire', 2, t));
    expect(last?.length).toBe(first?.length);
    last?.forEach((g, i) => expect(g.x).toBeCloseTo(first?.[i]?.x ?? NaN, 5));
  });

  it('plays every frame in turn, and stands still when the game is paused', () => {
    const b = { x: 3, y: 4 };
    const seen = new Set<number>();
    for (let i = 0; i < frames; i++) seen.add(dustFrame(b, ((i + 0.5) * loop) / frames).frame);
    expect(seen.size).toBe(frames);
    expect(dustFrame(b, 1)).toEqual(dustFrame(b, 1));
  });

  it('is not the same from one building to the next', () => {
    const looks = new Map<string, number>();
    const seen = new Set<number>();
    for (let y = 0; y < 30; y += 3)
      for (let x = 0; x < 30; x += 3) {
        const d = dustFrame({ x, y }, 5);
        seen.add(d.take);
        const id = `${d.take} ${d.frame}`;
        looks.set(id, (looks.get(id) ?? 0) + 1);
      }
    expect(seen.size).toBe(takes);
    // 100 buildings, at any one moment.
    expect(looks.size).toBeGreaterThan(50);
    expect(Math.max(...looks.values())).toBeLessThan(6);
  });

  it('has its grains elsewhere in each take', () => {
    const places = Array.from({ length: takes }, (_, take) =>
      JSON.stringify(dustGrains(adder, 'brillante', take, 0).map((g) => [g.x, g.y])),
    );
    expect(new Set(places).size).toBe(takes);
  });

  it('never leaves a building without dust, and stays close to it', () => {
    for (let take = 0; take < takes; take++)
      for (let i = 0; i < frames; i++) {
        const grains = dustGrains(adder, 'brillante', take, i / frames);
        expect(grains.length).toBeGreaterThan(3);
        for (const g of grains) {
          expect(Math.min(g.x, g.y)).toBeGreaterThan(-0.45);
          expect(Math.max(g.x, g.y)).toBeLessThan(2.45);
        }
      }
  });

  it('shares its images between buildings of one footprint', () => {
    expect(shapeOf({ x: 9, y: 9, type: 'divider', rot: 1 }).key).toBe(adder.key);
    expect(shapeOf({ x: 0, y: 0, type: 'subtractor', rot: 0 }).key).not.toBe(adder.key);
  });
});
