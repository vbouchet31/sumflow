/**
 * Chalk dust fizzing off the outline of a building in an edition, all the time. Worked out once
 * as a short film that loops, then played back: a factory may hold hundreds of them. So that
 * they do not sparkle alike, there are a few takes of the film, with the grains elsewhere, and
 * each building starts its own at another moment.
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

/**
 * The images of the film, as lists of grains: a few squares each, cheaper to draw and far
 * lighter to keep than bitmaps, and sharp at every zoom. Buildings of one footprint share them.
 */
const images = new Map<string, readonly Grain[]>();

function image(shape: Shape, edition: SpecialEdition, take: number, frame: number) {
  const key = `${edition}|${shape.key}|${take}|${frame}`;
  let grains = images.get(key);
  if (!grains) {
    grains = dustGrains(shape, edition, take, frame / EDITION_FIZZ.frames);
    images.set(key, grains);
  }
  return grains;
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
  const s = cam.scale;
  const { take, frame } = dustFrame(b, time);
  const o = cam.worldToScreen(b.x, b.y);
  const alpha = ctx.globalAlpha;
  for (const g of image(shapeOf(b), edition, take, frame)) {
    const px = Math.max(1.5 / ratio, g.size * s);
    ctx.globalAlpha = alpha * g.alpha;
    ctx.fillStyle = g.color;
    ctx.fillRect(o.x + g.x * s - px / 2, o.y + g.y * s - px / 2, px, px);
  }
  ctx.globalAlpha = alpha;
}
