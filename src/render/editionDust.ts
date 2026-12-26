/**
 * Chalk dust fizzing off the outline of a building in an edition, all the time. Drawn once as
 * a short film that loops, then played back as one image per building: a factory may hold
 * hundreds of them. So that they do not sparkle alike, there are a few takes of the film, with
 * the grains elsewhere, and each building starts its own at another moment.
 */
import type { SpecialEdition } from '../config/cards';
import { EDITION_COLORS } from '../config/colors';
import { EDITION_FIZZ, EDITION_OUTLINE } from '../config/effects';
import { type Graded, type Shape, along, outlineCorners, shapeOf } from './buildingOutline';
import type { Camera } from './camera';
import { hash01 } from './chalk';

/** Which take of the film a building plays, and at which frame it is: from its place only. */
export function dustFrame(
  b: { x: number; y: number },
  time: number,
): { take: number; frame: number } {
  const f = EDITION_FIZZ;
  const take = Math.floor(hash01(b.x * 31 + 5, b.y * 57 + 11) * f.takes);
  const t = time / f.loop + hash01(b.x * 13 + 7, b.y * 91 + 3);
  return { take, frame: Math.floor((t - Math.floor(t)) * f.frames) % f.frames };
}

export interface Grain {
  /** Tiles from the building's corner. */
  x: number;
  y: number;
  size: number;
  alpha: number;
  color: string;
}

/** The grains in the air at a moment `t` (0..1) of a take. The film loops: 1 is 0 again. */
export function dustGrains(
  shape: Pick<Shape, 'tiles' | 'w' | 'h'>,
  edition: SpecialEdition,
  take: number,
  t: number,
): Grain[] {
  const f = EDITION_FIZZ;
  const stops = EDITION_COLORS[edition].stops;
  const corners = outlineCorners(shape.tiles, EDITION_OUTLINE.line.out);
  const count = Math.round(2 * (shape.w + shape.h) * f.grainsPerEdgeTile[edition]);
  const grains: Grain[] = [];
  for (let i = 0; i < count; i++) {
    const chance = (what: number): number => hash01(i * 101 + what * 17, take * 57 + what * 71);
    // Each grain flies once per loop; spread over it, so that the dust never thins out.
    const start = t + (i + chance(1)) / count;
    const life = f.minLife + (f.maxLife - f.minLife) * chance(2);
    const u = ((start - Math.floor(start)) * f.loop) / life;
    if (u >= 1) continue;
    const at = chance(3);
    const q = along(corners, at);
    const n = along(corners, Math.min(1, at + 0.004));
    const len = Math.hypot(n[0] - q[0], n[1] - q[1]) || 1;
    const dx = (n[0] - q[0]) / len;
    const dy = (n[1] - q[1]) / len;
    // Outward, slowing down, drifting a little to one side.
    const far = f.reach * (1 - (1 - u) * (1 - u));
    const drift = (chance(4) - 0.5) * f.drift * u;
    grains.push({
      x: q[0] + dy * far + dx * drift,
      y: q[1] - dx * far + dy * drift,
      size: (f.minSize + (f.maxSize - f.minSize) * chance(5)) * (1 - 0.4 * u),
      alpha: 1 - u * u,
      color: i % 3 === 0 ? '#ffffff' : (stops[i % stops.length] as string),
    });
  }
  return grains;
}

/** A take: its frames side by side on one canvas, each drawn the first time it is shown. */
interface Film {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  done: boolean[];
  /** Size of a frame, in pixels of the canvas. */
  w: number;
  h: number;
  usedAt: number;
}
const films = new Map<string, Film>();
let filmPixels = 0;
const COLUMNS = 6;
/** Room round the shape, in tiles: the reach of a grain and its size. */
const PAD = 0.5;
/** Films over the budget go once unused for this long: never one that is on screen. */
const IDLE_MS = 1000;

/** Pixels per tile of the films: a few sizes only, the drawing is scaled in between. */
function filmScale(devicePxPerTile: number): number {
  const sizes = EDITION_FIZZ.filmScales;
  return sizes.find((v) => v >= devicePxPerTile) ?? (sizes[sizes.length - 1] as number);
}

function film(key: string, shape: Shape, scale: number): Film | null {
  const now = performance.now();
  let hit = films.get(key);
  if (hit) {
    hit.usedAt = now;
    return hit;
  }
  const w = Math.ceil((shape.w + 2 * PAD) * scale);
  const h = Math.ceil((shape.h + 2 * PAD) * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w * COLUMNS;
  canvas.height = h * Math.ceil(EDITION_FIZZ.frames / COLUMNS);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  hit = { canvas, ctx, done: [], w, h, usedAt: now };
  films.set(key, hit);
  filmPixels += canvas.width * canvas.height;
  for (const [old, o] of films) {
    if (filmPixels <= EDITION_FIZZ.maxFilmPixels) break;
    if (now - o.usedAt < IDLE_MS) continue;
    filmPixels -= o.canvas.width * o.canvas.height;
    o.canvas.width = 0;
    films.delete(old);
  }
  return hit;
}

/**
 * The dust of a building at `time` (simulated seconds, so that it stops with the game), with
 * the opacity of `ctx`. `ratio`: device pixels per CSS pixel.
 */
export function drawDust(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Graded,
  edition: SpecialEdition,
  time: number,
  ratio: number,
): void {
  if (cam.zoom < EDITION_FIZZ.minZoom) return;
  const shape = shapeOf(b);
  const scale = filmScale(cam.scale * ratio);
  const { take, frame } = dustFrame(b, time);
  const m = film(`${edition}|${shape.key}|${take}|${scale}`, shape, scale);
  if (!m) return;
  const fx = (frame % COLUMNS) * m.w;
  const fy = Math.floor(frame / COLUMNS) * m.h;
  if (!m.done[frame]) {
    m.done[frame] = true;
    for (const g of dustGrains(shape, edition, take, frame / EDITION_FIZZ.frames)) {
      const px = Math.max(1.5, g.size * scale);
      m.ctx.globalAlpha = g.alpha;
      m.ctx.fillStyle = g.color;
      m.ctx.fillRect(fx + (g.x + PAD) * scale - px / 2, fy + (g.y + PAD) * scale - px / 2, px, px);
    }
  }
  const p = cam.worldToScreen(b.x - PAD, b.y - PAD);
  const k = cam.scale / scale;
  ctx.drawImage(m.canvas, fx, fy, m.w, m.h, p.x, p.y, m.w * k, m.h * k);
}
