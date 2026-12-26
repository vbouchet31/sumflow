import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawnHand, DRAWN_HANDS } from '../../src/render/layers/operators';
import { PictureCache, pictureScale } from '../../src/render/pictures';

describe('pictureScale', () => {
  it('is the scale of the screen once the zoom has settled', () => {
    expect(pictureScale(23.7, true)).toBe(23.7);
  });

  it('while zooming, takes few values, never below the screen', () => {
    const seen = new Set<number>();
    for (let s = 16; s <= 32; s += 0.1) {
      const p = pictureScale(s, false);
      expect(p).toBeGreaterThanOrEqual(s - 1e-9);
      expect(p).toBeLessThan(s * 1.2);
      seen.add(p);
    }
    expect(seen.size).toBeLessThanOrEqual(6);
  });
});

describe('drawnHand', () => {
  it('is stable for a place, and every hand is used', () => {
    expect(drawnHand(-12, 40)).toBe(drawnHand(-12, 40));
    const used = new Set<number>();
    for (let x = -20; x < 20; x++) used.add(drawnHand(x * 3, 7));
    expect(used.size).toBe(DRAWN_HANDS);
  });
});

describe('PictureCache', () => {
  let now = 0;
  beforeEach(() => {
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ({}) }),
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws a picture once', () => {
    const cache = new PictureCache(1000);
    const paint = vi.fn();
    const a = cache.get('a', 10, 10, paint);
    expect(cache.get('a', 10, 10, paint)).toBe(a);
    expect(paint).toHaveBeenCalledTimes(1);
  });

  it('over its budget, drops the least recently used, never one on screen', () => {
    const cache = new PictureCache(250);
    const a = cache.get('a', 10, 10, () => {});
    now = 100;
    const b = cache.get('b', 10, 10, () => {});
    now = 1050;
    // 300 pixels: `a` goes, `b` was used less than a second ago.
    cache.get('c', 10, 10, () => {});
    expect(cache.get('b', 10, 10, () => {})).toBe(b);
    expect(a.width).toBe(0);
    // All just used: over the budget, but everything stays.
    cache.get('d', 10, 10, () => {});
    expect(cache.get('b', 10, 10, () => {})).toBe(b);
  });
});
