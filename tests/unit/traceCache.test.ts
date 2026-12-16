import { describe, expect, it } from 'vitest';
import {
  bitmapBytes,
  type TraceBitmap,
  TraceCache,
  type TraceLoader,
} from '../../src/render/traceCache';
import { traceResolutionFor } from '../../src/render/obstacleArt';

/** A bitmap of `w` × `h` pixels, 4 bytes each. */
function bitmap(w: number, h: number): TraceBitmap {
  return { img: { w, h } as unknown as CanvasImageSource, width: w, height: h };
}

/** Each trace is 10 × 10 pixels: 400 bytes. */
const TRACE = 400;

/** Loads at once, counting the pictures made. */
function syncLoader(): { load: TraceLoader; made: string[] } {
  const made: string[] = [];
  return {
    made,
    load: (svg, done) => {
      made.push(svg);
      done(bitmap(10, 10));
    },
  };
}

describe('trace cache (issue #138)', () => {
  it('makes a trace once, then serves the same bitmap', () => {
    const { load, made } = syncLoader();
    const cache = new TraceCache(10 * TRACE, load);
    cache.beginFrame();
    const a = cache.get('1:8', () => 'svg 1');
    cache.beginFrame();
    expect(cache.get('1:8', () => 'svg 1')).toBe(a);
    expect(made).toEqual(['svg 1']);
    expect(cache.stats).toEqual({ traces: 1, bytes: TRACE });
  });

  it('releases the traces drawn longest ago once past the budget', () => {
    const { load } = syncLoader();
    const cache = new TraceCache(3 * TRACE, load);
    for (let i = 0; i < 6; i++) {
      cache.beginFrame();
      cache.get(`${i}`, () => `svg ${i}`);
    }
    expect(cache.stats).toEqual({ traces: 3, bytes: 3 * TRACE });
    // The three most recent are kept: drawing them again makes nothing.
    const again = syncLoader();
    const kept = new TraceCache(3 * TRACE, again.load);
    for (let i = 0; i < 6; i++) {
      kept.beginFrame();
      kept.get(`${i}`, () => `svg ${i}`);
    }
    kept.beginFrame();
    for (const i of [3, 4, 5]) kept.get(`${i}`, () => `svg ${i}`);
    expect(again.made).toHaveLength(6);
  });

  it('a trace drawn again moves to the most recent end', () => {
    const { load, made } = syncLoader();
    const cache = new TraceCache(2 * TRACE, load);
    cache.beginFrame();
    cache.get('a', () => 'a');
    cache.beginFrame();
    cache.get('b', () => 'b');
    cache.beginFrame();
    cache.get('a', () => 'a'); // a is now the most recent
    cache.beginFrame();
    cache.get('c', () => 'c'); // b goes, not a
    cache.beginFrame();
    cache.get('a', () => 'a');
    expect(made).toEqual(['a', 'b', 'c']);
  });

  it('never releases a trace drawn in the current frame, even past the budget', () => {
    const { load, made } = syncLoader();
    const cache = new TraceCache(2 * TRACE, load);
    // 5 traces on screen at once: none is dropped, none is made twice.
    for (let frame = 0; frame < 3; frame++) {
      cache.beginFrame();
      for (let i = 0; i < 5; i++) expect(cache.get(`${i}`, () => `svg ${i}`)).not.toBeNull();
    }
    expect(made).toHaveLength(5);
    expect(cache.stats.traces).toBe(5);
    // Once they leave the screen, the next trace loaded brings the cache back to its budget.
    cache.beginFrame();
    cache.get('new', () => 'new');
    expect(cache.stats.bytes).toBeLessThanOrEqual(2 * TRACE);
  });

  it('keeps a trace that is still loading, then counts it once loaded', () => {
    const pending: (() => void)[] = [];
    const cache = new TraceCache(TRACE, (_svg, done) => pending.push(() => done(bitmap(10, 10))));
    cache.beginFrame();
    expect(cache.get('a', () => 'a')).toBeNull();
    expect(cache.get('a', () => 'a')).toBeNull(); // asked again while loading: one load only
    expect(pending).toHaveLength(1);
    pending[0]?.();
    expect(cache.get('a', () => 'a')).not.toBeNull();
    expect(cache.stats).toEqual({ traces: 1, bytes: TRACE });
  });

  it('drops a trace that finishes loading after a clear', () => {
    const pending: (() => void)[] = [];
    const cache = new TraceCache(TRACE, (_svg, done) => pending.push(() => done(bitmap(10, 10))));
    cache.beginFrame();
    cache.get('a', () => 'a');
    cache.clear();
    pending[0]?.();
    expect(cache.stats).toEqual({ traces: 0, bytes: 0 });
  });

  it('counts 4 bytes per pixel', () => {
    expect(bitmapBytes(bitmap(88, 45))).toBe(88 * 45 * 4);
  });

  it('draws far traces from a coarse picture', () => {
    expect(traceResolutionFor(1.6)).toBe(8); // zoom 0.05
    expect(traceResolutionFor(8)).toBe(8);
    expect(traceResolutionFor(9.6)).toBe(24);
    expect(traceResolutionFor(32)).toBe(48);
    expect(traceResolutionFor(128)).toBe(48);
  });
});
