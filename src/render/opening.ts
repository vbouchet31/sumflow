import { HUB } from '../config/balance';
import { OPENING, TILE_PX } from '../config/keymap';

/** Screen rectangle, in CSS pixels. */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface OpeningView {
  x: number;
  y: number;
  zoom: number;
}

/** Screen seen by the first view of a game. */
export interface OpeningScreen {
  width: number;
  height: number;
  /** Part of the screen clear of the bars at the top and bottom. */
  free: ScreenRect;
  /** The level panel: it covers a corner of the map. */
  hud: ScreenRect | null;
}

/** Tiles from a deposit's centre to its edges (3 × 3). */
const DEPOSIT_HALF = 1.5;

/**
 * First view of a new game: the hub and at least one deposit of the first number, clear of the
 * interface. The usual view (hub in the middle, zoom 1) when it already shows one, as on most
 * large screens; otherwise the closest one that holds the hub and a deposit, whichever deposit
 * allows the largest tiles. `deposits`: centre tiles, any order.
 */
export function openingView(
  screen: OpeningScreen,
  deposits: readonly { x: number; y: number }[],
): OpeningView {
  const { width, height, hud } = screen;
  const usual: OpeningView = { x: 0, y: 0, zoom: 1 };
  const free = {
    left: screen.free.left + OPENING.marginPx,
    top: screen.free.top + OPENING.marginPx,
    right: screen.free.right - OPENING.marginPx,
    bottom: screen.free.bottom - OPENING.marginPx,
  };
  const shown = (d: { x: number; y: number }): boolean => {
    const left = width / 2 + (d.x + 0.5 - DEPOSIT_HALF) * TILE_PX;
    const top = height / 2 + (d.y + 0.5 - DEPOSIT_HALF) * TILE_PX;
    const right = left + 2 * DEPOSIT_HALF * TILE_PX;
    const bottom = top + 2 * DEPOSIT_HALF * TILE_PX;
    if (left < free.left || right > free.right || top < free.top || bottom > free.bottom)
      return false;
    return !hud || left > hud.right || right < hud.left || top > hud.bottom || bottom < hud.top;
  };
  if (deposits.some(shown)) return usual;

  // Under the level panel, so that it hides neither the hub nor the deposit.
  const top = Math.max(free.top, hud ? hud.bottom + OPENING.marginPx : 0);
  const w = free.right - free.left;
  const h = free.bottom - top;
  if (w <= 0 || h <= 0) return usual;
  let best: OpeningView | null = null;
  for (const d of deposits) {
    const x0 = Math.min(HUB.x, d.x + 0.5 - DEPOSIT_HALF);
    const x1 = Math.max(HUB.x + HUB.size, d.x + 0.5 + DEPOSIT_HALF);
    const y0 = Math.min(HUB.y, d.y + 0.5 - DEPOSIT_HALF);
    const y1 = Math.max(HUB.y + HUB.size, d.y + 0.5 + DEPOSIT_HALF);
    const zoom = Math.min(1, w / ((x1 - x0) * TILE_PX), h / ((y1 - y0) * TILE_PX));
    if (zoom < OPENING.minZoom || (best && zoom <= best.zoom)) continue;
    const scale = TILE_PX * zoom;
    best = {
      // The camera aims at the middle of the screen, the box goes in the middle of the free part.
      x: (x0 + x1) / 2 - ((free.left + free.right) / 2 - width / 2) / scale,
      y: (y0 + y1) / 2 - ((top + free.bottom) / 2 - height / 2) / scale,
      zoom,
    };
  }
  return best ?? usual;
}
