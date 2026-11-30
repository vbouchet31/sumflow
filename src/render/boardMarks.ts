import type { Camera } from './camera';
import { rng, tileSeed } from './chalk';

/**
 * Chalk dust and old sponge marks on the slate (DECISIONS "Tableau noir"). They belong to
 * the board, not to the screen: each mark has a place in the world, so it moves and scales
 * with the map when the player pans or zooms.
 *
 * Drawn on a transparent canvas laid over the map (screen blend, low opacity, see
 * `#board-marks` in styles.css): the map canvas keeps its exact colours, and this layer is
 * only redrawn when the camera moves.
 */

/** One old wipe of the sponge: a soft, long ellipse (world tiles, angle in radians). */
export interface Smudge {
  x: number;
  y: number;
  /** Radii of the gradient; the visible mark fades out at 70 % of them. */
  rx: number;
  ry: number;
  angle: number;
  alpha: number;
}

/** Side of the square cells (tiles) that each hold zero to two smudges. */
export const SMUDGE_CELL = 16;
/** Largest smudge radius (tiles): the cells around a rectangle that can reach into it. */
const MAX_RADIUS = 13;
/** Keeps these draws apart from the other users of `tileSeed`. */
const SALT = 0x5bd1e995;

/** Smudges of one cell, always the same for a given cell. */
export function cellSmudges(cx: number, cy: number): Smudge[] {
  const r = rng(tileSeed(cx, cy) ^ SALT);
  const roll = r();
  const count = roll < 0.35 ? 0 : roll < 0.95 ? 1 : 2;
  const out: Smudge[] = [];
  for (let i = 0; i < count; i++) {
    const rx = 7 + r() * 6;
    out.push({
      x: (cx + r()) * SMUDGE_CELL,
      y: (cy + r()) * SMUDGE_CELL,
      rx,
      ry: rx * (0.1 + r() * 0.08),
      angle: (r() - 0.5) * 0.3,
      alpha: 0.3 + r() * 0.18,
    });
  }
  return out;
}

/** Every smudge that can show inside the tile rectangle (inclusive). */
export function smudgesIn(x0: number, y0: number, x1: number, y1: number): Smudge[] {
  const c0x = Math.floor((x0 - MAX_RADIUS) / SMUDGE_CELL);
  const c0y = Math.floor((y0 - MAX_RADIUS) / SMUDGE_CELL);
  const c1x = Math.floor((x1 + MAX_RADIUS) / SMUDGE_CELL);
  const c1y = Math.floor((y1 + MAX_RADIUS) / SMUDGE_CELL);
  const out: Smudge[] = [];
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) out.push(...cellSmudges(cx, cy));
  }
  return out;
}

/**
 * Strength of the smudges at a zoom: full from 0.6, gone at 0.15 and below. Zoomed out, a
 * screen holds many of them and they read as stripes; their number would also cost more
 * than they show.
 */
export function smudgeFade(zoom: number): number {
  return Math.min(1, Math.max(0, (zoom - 0.15) / 0.45));
}

/**
 * Scale of the dust grain at a zoom: it follows the zoom within an octave and starts over at
 * the next one, so the grain stays fine at every zoom (the noise looks the same at any scale,
 * the change of octave does not show). Between 1/√2 and √2.
 */
export function grainScale(zoom: number): number {
  return zoom / 2 ** Math.round(Math.log2(zoom));
}

/** Side of the grain tile, in CSS pixels at scale 1. */
const GRAIN_PX = 220;
/** The grain tile is rasterised at this factor, to stay sharp on high-density screens. */
const GRAIN_RES = 2;
const GRAIN_SVG = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${GRAIN_PX}' height='${GRAIN_PX}'>` +
    `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.55 0'/></filter>` +
    `<rect width='100%' height='100%' filter='url(#n)'/></svg>`,
)}`;

/** Sprite of one smudge: white in the centre, gone at 70 % of the radius. */
function smudgeSprite(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const h = size / 2;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, 'rgb(255 255 255 / 100%)');
    grad.addColorStop(0.7, 'rgb(255 255 255 / 0%)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

/** Positive remainder. */
function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

export class BoardMarks {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly sprite = smudgeSprite();
  private grain: CanvasPattern | null = null;
  private dpr = 1;
  /** Camera and viewport of the last drawing: nothing to do while they stay the same. */
  private drawnKey = '';
  private readonly reducedTransparency = window.matchMedia?.(
    '(prefers-reduced-transparency: reduce)',
  );

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      const tile = document.createElement('canvas');
      tile.width = GRAIN_PX * GRAIN_RES;
      tile.height = GRAIN_PX * GRAIN_RES;
      tile.getContext('2d')?.drawImage(img, 0, 0, tile.width, tile.height);
      this.grain = this.ctx?.createPattern(tile, 'repeat') ?? null;
      this.drawnKey = '';
    };
    img.src = GRAIN_SVG;
  }

  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.dpr = dpr;
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
    this.drawnKey = '';
  }

  draw(cam: Camera): void {
    const { ctx } = this;
    if (!ctx || this.reducedTransparency?.matches) return;
    const key = `${cam.x},${cam.y},${cam.zoom},${cam.viewW},${cam.viewH},${this.grain !== null}`;
    if (key === this.drawnKey) return;
    this.drawnKey = key;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, cam.viewW, cam.viewH);
    const origin = cam.worldToScreen(0, 0);

    if (this.grain) {
      const k = grainScale(cam.zoom);
      const period = GRAIN_PX * k;
      const s = k / GRAIN_RES;
      this.grain.setTransform(
        new DOMMatrix([s, 0, 0, s, mod(origin.x, period), mod(origin.y, period)]),
      );
      ctx.fillStyle = this.grain;
      ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    }

    const fade = smudgeFade(cam.zoom);
    if (fade <= 0) return;
    const v = cam.visibleTiles();
    const scale = cam.scale;
    for (const m of smudgesIn(v.x0, v.y0, v.x1, v.y1)) {
      const p = cam.worldToScreen(m.x, m.y);
      const rx = m.rx * scale;
      const ry = m.ry * scale;
      const cos = Math.cos(m.angle);
      const sin = Math.sin(m.angle);
      ctx.setTransform(
        cos * this.dpr,
        sin * this.dpr,
        -sin * this.dpr,
        cos * this.dpr,
        p.x * this.dpr,
        p.y * this.dpr,
      );
      ctx.globalAlpha = m.alpha * fade;
      ctx.drawImage(this.sprite, -rx, -ry, rx * 2, ry * 2);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
}
