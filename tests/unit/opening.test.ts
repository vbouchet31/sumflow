import { describe, expect, it } from 'vitest';
import { HUB } from '../../src/config/balance';
import { OPENING, TILE_PX } from '../../src/config/keymap';
import { openingView, type OpeningScreen, type OpeningView } from '../../src/render/opening';

const PHONE: OpeningScreen = {
  width: 750,
  height: 342,
  free: { left: 0, top: 52, right: 750, bottom: 266 },
  hud: { left: 8, top: 8, right: 149, bottom: 62 },
};
const USUAL: OpeningView = { x: 0, y: 0, zoom: 1 };

/** Screen rectangle of a tile box. */
function onScreen(s: OpeningScreen, v: OpeningView, x: number, y: number, size: number) {
  const k = TILE_PX * v.zoom;
  const left = (x - v.x) * k + s.width / 2;
  const top = (y - v.y) * k + s.height / 2;
  return { left, top, right: left + size * k, bottom: top + size * k };
}

describe('first view of a new game', () => {
  it('stays the usual one when it already shows a deposit', () => {
    expect(openingView(PHONE, [{ x: 8, y: 0 }])).toEqual(USUAL);
  });

  it('zooms out to the hub and a deposit, clear of the interface', () => {
    const d = { x: -8, y: 10 };
    const v = openingView(PHONE, [d]);
    expect(v.zoom).toBeLessThan(1);
    for (const r of [
      onScreen(PHONE, v, HUB.x, HUB.y, HUB.size),
      onScreen(PHONE, v, d.x - 1, d.y - 1, 3),
    ]) {
      expect(r.left).toBeGreaterThanOrEqual(0);
      expect(r.right).toBeLessThanOrEqual(PHONE.width);
      expect(r.top).toBeGreaterThanOrEqual(62);
      expect(r.bottom).toBeLessThanOrEqual(PHONE.free.bottom);
    }
  });

  it('prefers the deposit that allows the largest tiles, not the nearest', () => {
    const wide = { x: 14, y: 1 };
    const both = openingView(PHONE, [{ x: 0, y: 10 }, wide]);
    expect(both).toEqual(openingView(PHONE, [wide]));
  });

  it('does not count a deposit under the level panel', () => {
    const wide: OpeningScreen = { ...PHONE, height: 800, free: { ...PHONE.free, bottom: 720 } };
    const under = { x: -9, y: -9 };
    expect(openingView({ ...wide, hud: null }, [under])).toEqual(USUAL);
    const hud = { left: 8, top: 8, right: 149, bottom: 160 };
    expect(openingView({ ...wide, hud }, [under])).not.toEqual(USUAL);
  });

  it('falls back to the usual view without a deposit, or when it is too far', () => {
    expect(openingView(PHONE, [])).toEqual(USUAL);
    expect(openingView(PHONE, [{ x: 0, y: 200 }])).toEqual(USUAL);
    expect(OPENING.minZoom).toBeGreaterThan(0);
  });
});
