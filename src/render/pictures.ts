import { Camera } from './camera';
import { TILE_PX } from '../config/keymap';

interface Picture {
  canvas: HTMLCanvasElement;
  usedAt: number;
}

/** Pictures over the budget go once unused for this long: never one that is on screen. */
const IDLE_MS = 1000;

/**
 * Pictures of any size drawn once and shown many times, bounded by memory: over
 * `maxPixels`, the least recently used go first.
 */
export class PictureCache {
  private readonly pictures = new Map<string, Picture>();
  private pixels = 0;

  constructor(private readonly maxPixels: number) {}

  /** The picture `key`, `w` × `h` device pixels, drawn by `paint` the first time. */
  get(
    key: string,
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): HTMLCanvasElement {
    const now = performance.now();
    const hit = this.pictures.get(key);
    if (hit) {
      hit.usedAt = now;
      return hit.canvas;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    const ctx = canvas.getContext('2d');
    if (ctx) paint(ctx);
    this.pixels += canvas.width * canvas.height;
    this.pictures.set(key, { canvas, usedAt: now });
    if (this.pixels > this.maxPixels) this.trim(now);
    return canvas;
  }

  clear(): void {
    for (const p of this.pictures.values()) p.canvas.width = 0; // release the bitmap now
    this.pictures.clear();
    this.pixels = 0;
  }

  private trim(now: number): void {
    const idle = [...this.pictures]
      .filter(([, p]) => now - p.usedAt > IDLE_MS)
      .sort(([, a], [, b]) => a.usedAt - b.usedAt);
    for (const [key, p] of idle) {
      if (this.pixels <= this.maxPixels) return;
      this.pixels -= p.canvas.width * p.canvas.height;
      p.canvas.width = 0;
      this.pictures.delete(key);
    }
  }
}

/** Pictures of the objects of the map: 64 MB, more only if all are on screen. */
const pictures = new PictureCache(16_000_000);

/** Forget every picture (they hold text, drawn with the font of the time). */
export function clearPictures(): void {
  pictures.clear();
}

/**
 * Pixels per tile a picture is drawn at. Exactly those of the screen once the zoom has
 * settled; while zooming, a step of a quarter octave above, scaled down: a new picture for
 * each frame of the gesture would cost more than it saves.
 */
export function pictureScale(devicePxPerTile: number, settled: boolean): number {
  return settled ? devicePxPerTile : 2 ** (Math.ceil(Math.log2(devicePxPerTile) * 4) / 4);
}

/** A part of the map drawn from a picture: where it is, in tiles, and how to draw it once. */
export interface PictureSpec {
  /** Everything the picture depends on, but its size. */
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Offset from (x, y), in tiles, for a detail that must follow the pixel grid of a building. */
  dx?: number;
  dy?: number;
  /** Room around it, in tiles, for what reaches beyond its tiles. */
  pad: number;
  /** Paint it with its top-left tile at (0, 0) of `cam`. */
  paint: (ctx: CanvasRenderingContext2D, cam: Camera) => void;
}

/** Draw a part of the map from its picture, with the opacity of `ctx`. */
export function drawPicture(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  settled: boolean,
  spec: PictureSpec,
): void {
  const dpr = ctx.getTransform().a;
  const scale = pictureScale(cam.scale * dpr, settled);
  const { pad } = spec;
  // A whole number of pixels, so that the corner tile falls on a pixel as on the screen.
  const margin = Math.ceil(pad * scale);
  const w = Math.ceil(spec.w * scale) + 2 * margin;
  const h = Math.ceil(spec.h * scale) + 2 * margin;
  const picture = pictures.get(`${spec.key}|${scale}`, w, h, (c) => {
    // In CSS pixels, as on the screen: line widths have a minimum in those.
    c.scale(dpr, dpr);
    const local = new Camera();
    local.zoom = scale / dpr / TILE_PX;
    local.setViewport(w / dpr, h / dpr);
    local.x = (w / 2 - margin) / scale;
    local.y = (h / 2 - margin) / scale;
    spec.paint(c, local);
  });
  const p = cam.worldToScreen(spec.x, spec.y);
  const k = (cam.scale * dpr) / scale;
  let x = p.x * dpr;
  let y = p.y * dpr;
  if (settled) {
    // Copied pixel for pixel, never resampled.
    x = Math.round(x);
    y = Math.round(y);
  }
  x += (spec.dx ?? 0) * cam.scale * dpr;
  y += (spec.dy ?? 0) * cam.scale * dpr;
  ctx.drawImage(
    picture,
    (x - margin * k) / dpr,
    (y - margin * k) / dpr,
    (w * k) / dpr,
    (h * k) / dpr,
  );
}
