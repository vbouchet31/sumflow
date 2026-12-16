/**
 * Pictures of the objects of the board (docs/obstacles/obstacles-visuels.html): yellow
 * painted wood chipped on its edges, sticks of chalk, an eraser and the wipe it left. Each
 * picture is an SVG drawn once into a bitmap (like the slate grain of `boardMarks.ts`), at a
 * few resolutions, then blitted turned on the map. Its shadow is a separate image, cast
 * after the turn so it always falls down and to the right.
 */
import type { ChalkTint, ObstacleKind } from '../config/obstacles';
import { OBSTACLE_EDGE, OBSTACLE_INK } from '../config/colors';
import { OBSTACLE_SHAPES, type Obstacle, type ObstacleShape } from '../world/obstacles';
import { TraceCache } from './traceCache';

/** SVG units per tile. */
const U = 100;
/** Margin around a shadow picture, in tiles (room for the blur). */
export const SHADOW_PAD = 0.35;
/** Chipped variants per kind: two rulers rarely look alike, and few pictures are kept. */
const VARIANTS = 4;

/** Stable pseudo-random generator (same picture on every load). */
function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (v: number): string => v.toFixed(1);

function ticksLine(
  x0: number,
  y0: number,
  dir: [number, number],
  count: number,
  step: number,
  inward: [number, number],
): string {
  let s = '';
  for (let i = 0; i <= count; i++) {
    const l = i % 10 === 0 ? 22 : i % 5 === 0 ? 15 : 9;
    const x = x0 + dir[0] * i * step;
    const y = y0 + dir[1] * i * step;
    s += `M${f1(x)},${f1(y)}l${f1(inward[0] * l)},${f1(inward[1] * l)}`;
  }
  return `<path d="${s}" stroke="${OBSTACLE_INK}" stroke-width="2.2" opacity=".75" fill="none"/>`;
}

function dust(
  seed: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n: number,
  color = '#f2efe6',
): string {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    s += `<circle cx="${f1(cx + Math.cos(a) * rx * d)}" cy="${f1(cy + Math.sin(a) * ry * d)}" r="${f1(1.5 + r() * 3)}" fill="${color}" opacity="${(0.15 + r() * 0.35).toFixed(2)}"/>`;
  }
  return s;
}

/** An irregular flake of paint gone, centred on (x, y). */
function flake(r: () => number, x: number, y: number, size: number): string {
  const n = 6 + Math.floor(r() * 3);
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5;
    const k = size * (0.45 + r() * 0.6);
    d += `${i ? 'L' : 'M'}${f1(x + Math.cos(a) * k)},${f1(y + Math.sin(a) * k * 0.8)}`;
  }
  return (
    `<path d="${d}Z" fill="#c69a64" stroke="#f6dc84" stroke-width="1.6" stroke-opacity=".8"/>` +
    `<path d="${d}Z" fill="#9c6b3b" opacity=".45" transform="translate(${f1(x)} ${f1(y)}) scale(.55) translate(${f1(-x)} ${f1(-y)})"/>`
  );
}

/**
 * Wood painted yellow: the paint, the grain showing through, brush streaks, chipped flakes
 * (mostly on edges and corners) and the worn wooden edge.
 */
function paintedWood(o: ObstacleShape, d: string, seed: number, flakes: number): string {
  const r = rng(seed);
  const W = o.w * U;
  const H = o.h * U;
  let inner = '';
  const along = W >= H;
  for (let i = 0; i < (along ? H : W) / 14; i++) {
    const k = i * 14 + r() * 8;
    const w1 = r() * 10 - 5;
    const w2 = r() * 10 - 5;
    inner += along
      ? `<path d="M0,${f1(k)} C${W * 0.3},${f1(k + w1)} ${W * 0.7},${f1(k + w2)} ${W},${f1(k + r() * 4)}" stroke="#8a6020" stroke-width="1.6" opacity=".14" fill="none"/>`
      : `<path d="M${f1(k)},0 C${f1(k + w1)},${H * 0.3} ${f1(k + w2)},${H * 0.7} ${f1(k + r() * 4)},${H}" stroke="#8a6020" stroke-width="1.6" opacity=".14" fill="none"/>`;
  }
  for (let i = 0; i < 6; i++) {
    const k = r() * (along ? H : W);
    inner += along
      ? `<path d="M${f1(r() * W * 0.3)},${f1(k)} H${f1(W * (0.6 + r() * 0.4))}" stroke="#fff6cf" stroke-width="${f1(2 + r() * 3)}" opacity=".16" stroke-linecap="round"/>`
      : `<path d="M${f1(k)},${f1(r() * H * 0.3)} V${f1(H * (0.6 + r() * 0.4))}" stroke="#fff6cf" stroke-width="${f1(2 + r() * 3)}" opacity=".16" stroke-linecap="round"/>`;
  }
  let placed = 0;
  for (let tries = 0; placed < flakes && tries < 4000; tries++) {
    const x = r() * o.w;
    const y = r() * o.h;
    if (!o.inside(x, y)) continue;
    const e = 0.09;
    const edge =
      !o.inside(x + e, y) || !o.inside(x - e, y) || !o.inside(x, y + e) || !o.inside(x, y - e);
    if (!edge && r() > 0.12) continue;
    inner += flake(r, x * U, y * U, edge ? 8 + r() * 12 : 4 + r() * 5);
    placed++;
  }
  return (
    `<clipPath id="clip"><path d="${d}" clip-rule="evenodd"/></clipPath>` +
    `<path d="${d}" fill="url(#paint)" fill-rule="evenodd"/>` +
    `<g clip-path="url(#clip)">${inner}</g>` +
    `<path d="${d}" fill="none" stroke="${OBSTACLE_EDGE}" stroke-width="4" stroke-linejoin="round"/>`
  );
}

const CHALK_GRADIENT: Record<ChalkTint, string> = {
  white: 'chalk-white',
  pink: 'chalk-pink',
  yellow: 'chalk-yellow',
};

function chalkStick(tint: ChalkTint, seed: number): string {
  let s = dust(seed, 30, 50, 30, 38, 22);
  s += `<path d="M30,26 H174 A24,24 0 0 1 174,74 H30 Q12,66 12,50 Q12,34 30,26 Z" fill="url(#${CHALK_GRADIENT[tint]})" stroke="rgba(0,0,0,.25)" stroke-width="2"/>`;
  s += `<path d="M32,34 H168" stroke="#fff" stroke-width="5" opacity=".45" stroke-linecap="round"/>`;
  s += `<ellipse cx="176" cy="50" rx="9" ry="23" fill="rgba(0,0,0,.08)"/>`;
  return s;
}

/** The drawing of an object in its own frame, `w × h` tiles of `U` units. */
function drawKind(kind: ObstacleKind, seed: number, tint: ChalkTint): string {
  const o = OBSTACLE_SHAPES[kind];
  switch (kind) {
    case 'ruler': {
      const d = 'M11,10 H789 Q797,10 797,18 V82 Q797,90 789,90 H11 Q3,90 3,82 V18 Q3,10 11,10 Z';
      let s = paintedWood(o, d, seed, 12);
      s += ticksLine(20, 88, [1, 0], 76, 10, [0, -1]);
      s += ticksLine(20, 12, [1, 0], 76, 10, [0, 1]);
      for (let i = 0; i <= 7; i++)
        s += `<text x="${20 + i * 100}" y="58" font-size="20" font-family="sans-serif" fill="${OBSTACLE_INK}" text-anchor="middle" opacity=".8">${i}</text>`;
      return s;
    }
    case 'square': {
      const d = 'M4,4 H596 L4,496 Z M74,74 L74,347 L402,74 Z';
      let s = paintedWood(o, d, seed, 16);
      s += ticksLine(24, 6, [1, 0], 50, 10, [0, 1]);
      s += ticksLine(6, 24, [0, 1], 40, 10, [1, 0]);
      for (let i = 1; i <= 4; i++)
        s += `<text x="${24 + i * 100}" y="52" font-size="20" font-family="sans-serif" fill="${OBSTACLE_INK}" text-anchor="middle" opacity=".8">${i}</text>`;
      for (let i = 1; i <= 3; i++)
        s += `<text x="46" y="${24 + i * 100 + 6}" font-size="20" font-family="sans-serif" fill="${OBSTACLE_INK}" text-anchor="middle" opacity=".8">${i}</text>`;
      return s;
    }
    case 'protractor': {
      const d = 'M4,296 A246,246 0 0 1 496,296 Z M125,240 A125,125 0 0 1 375,240 Z';
      let s = paintedWood(o, d, seed, 14);
      let t = '';
      for (let a = 0; a <= 180; a += 5) {
        const rad = Math.PI - (a * Math.PI) / 180;
        const l = a % 30 === 0 ? 26 : a % 10 === 0 ? 17 : 10;
        const c = Math.cos(rad);
        const sn = Math.sin(rad);
        t += `M${f1(250 + c * 242)},${f1(296 - sn * 242)}L${f1(250 + c * (242 - l))},${f1(296 - sn * (242 - l))}`;
      }
      s += `<path d="${t}" stroke="${OBSTACLE_INK}" stroke-width="2.2" opacity=".75"/>`;
      for (let a = 30; a <= 150; a += 30) {
        const rad = Math.PI - (a * Math.PI) / 180;
        const x = 250 + Math.cos(rad) * 202;
        const y = 296 - Math.sin(rad) * 202 + 6;
        s += `<text x="${f1(x)}" y="${f1(y)}" font-size="19" font-family="sans-serif" fill="${OBSTACLE_INK}" text-anchor="middle" opacity=".8" transform="rotate(${90 - a} ${f1(x)} ${f1(y - 6)})">${a}</text>`;
      }
      s += `<rect x="215" y="252" width="70" height="24" rx="6" fill="none" stroke="${OBSTACLE_INK}" stroke-width="2" opacity=".55"/>`;
      s += `<path d="M250,282 V294" stroke="${OBSTACLE_INK}" stroke-width="2.5"/>`;
      return s;
    }
    case 'eraser': {
      let s = `<rect x="10" y="26" width="380" height="166" rx="16" fill="#d8d4c8"/>`;
      s += `<rect x="10" y="150" width="380" height="42" rx="12" fill="#bdb8aa"/>`;
      s += dust(seed + 7, 200, 176, 180, 14, 40, '#ffffff');
      s += `<rect x="20" y="6" width="360" height="160" rx="30" fill="url(#wood)" stroke="#6e4422" stroke-width="3"/>`;
      const r = rng(seed + 11);
      for (let i = 0; i < 7; i++) {
        const y = 26 + i * 20 + r() * 6;
        s += `<path d="M40,${f1(y)} C140,${f1(y - 6 + r() * 12)} 260,${f1(y - 6 + r() * 12)} 360,${f1(y + r() * 4)}" stroke="#4a2a10" stroke-width="2" fill="none" opacity=".22"/>`;
      }
      s += `<rect x="70" y="66" width="260" height="34" rx="17" fill="#3a2210" opacity=".35"/>`;
      s += `<rect x="78" y="70" width="244" height="8" rx="4" fill="#fff" opacity=".18"/>`;
      return s;
    }
    case 'chalk':
      return chalkStick(tint, seed);
    case 'stub': {
      let s = dust(seed + 5, 50, 50, 46, 40, 16);
      s += `<path d="M22,36 H68 L74,44 L66,50 L76,58 L68,66 H22 A15,15 0 0 1 22,36 Z" fill="url(#chalk-yellow)" stroke="#bba94f" stroke-width="2"/>`;
      s += `<path d="M24,41 H62" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/>`;
      return s;
    }
  }
}

const DEFS =
  `<linearGradient id="paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eccb57"/><stop offset=".55" stop-color="#dfb73f"/><stop offset="1" stop-color="#c9a12e"/></linearGradient>` +
  `<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c48d55"/><stop offset="1" stop-color="#9a6436"/></linearGradient>` +
  `<linearGradient id="chalk-white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfaf5"/><stop offset="1" stop-color="#d7d3c6"/></linearGradient>` +
  `<linearGradient id="chalk-pink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8c3d4"/><stop offset="1" stop-color="#d9849f"/></linearGradient>` +
  `<linearGradient id="chalk-yellow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8edb6"/><stop offset="1" stop-color="#d9c56c"/></linearGradient>`;

/** The SVG of an object, `res` pixels per tile; with `shadow`, its blurred dark silhouette. */
export function obstacleSvg(
  kind: ObstacleKind,
  seed: number,
  tint: ChalkTint,
  res: number,
  shadow = false,
): string {
  const o = OBSTACLE_SHAPES[kind];
  const body = drawKind(kind, seed, tint);
  if (!shadow) {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(o.w * res)}" height="${Math.ceil(o.h * res)}" viewBox="0 0 ${o.w * U} ${o.h * U}">` +
      `<defs>${DEFS}</defs>${body}</svg>`
    );
  }
  const p = SHADOW_PAD * U;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil((o.w + 2 * SHADOW_PAD) * res)}" height="${Math.ceil((o.h + 2 * SHADOW_PAD) * res)}" viewBox="${-p} ${-p} ${o.w * U + 2 * p} ${o.h * U + 2 * p}">` +
    `<defs>${DEFS}<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .5 0"/><feGaussianBlur stdDeviation="9"/></filter></defs>` +
    `<g filter="url(#s)">${body}</g></svg>`
  );
}

/**
 * The wipe an eraser left (decoration), in its own frame: from the eraser (x = 0) to the far
 * end (x = `length` tiles), a band `width` tiles wide centred on y = 0, sagging by `bend`.
 * Smeared chalk and streaks of felt, fading toward the far end where the wipe started.
 */
export function traceSvg(
  seed: number,
  length: number,
  width: number,
  bend: number,
  res: number,
): string {
  const r = rng(seed);
  const L = length * U;
  const Wd = width * U;
  const B = bend * U;
  const H = Wd + Math.abs(B) * 2 + U;
  const y = H / 2;
  const mid = L / 2;
  const at = (t: number, k: number): [number, number] => {
    const u = 1 - t;
    return [
      u * u * 0 + 2 * u * t * mid + t * t * L,
      u * u * (y + k) + 2 * u * t * (y + B + k) + t * t * (y + k * 0.9),
    ];
  };
  let streaks = '';
  for (let i = 0; i < 46; i++) {
    const k = (r() - 0.5) * Wd * 0.92;
    const t0 = r() * 0.15;
    const t1 = Math.min(1, t0 + 0.3 + r() * 0.7);
    const drift = (r() - 0.5) * Wd * 0.08;
    let d = '';
    for (let j = 0; j <= 8; j++) {
      const t = t0 + ((t1 - t0) * j) / 8;
      const p = at(t, k + drift * Math.sin(t * 6 + i));
      d += `${j ? 'L' : 'M'}${f1(p[0])},${f1(p[1])}`;
    }
    const sw = 1.5 + r() * (Wd / 16);
    streaks += `<path d="${d}" stroke="#f2efe6" stroke-width="${f1(sw)}" stroke-opacity="${(0.05 + r() * 0.16).toFixed(2)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil((L / U) * res)}" height="${Math.ceil((H / U) * res)}" viewBox="0 0 ${L} ${H}">` +
    `<defs><linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="${L}" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
    `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${L}" height="${H}"><rect width="${L}" height="${H}" fill="url(#fade)"/></mask>` +
    `<filter id="soft" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="2.8"/></filter>` +
    `<filter id="softer" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="15"/></filter></defs>` +
    `<g mask="url(#m)"><path d="M0,${f1(y)} Q${mid},${f1(y + B)} ${L},${f1(y)}" stroke="#f2efe6" stroke-width="${f1(Wd * 0.9)}" stroke-opacity=".14" fill="none" stroke-linecap="round" filter="url(#softer)"/>` +
    `<g filter="url(#soft)">${streaks}</g></g></svg>`
  );
}

/** Height of a trace picture, in tiles (the band, its sag and a margin). */
export function traceHeight(width: number, bend: number): number {
  return width + Math.abs(bend) * 2 + 1;
}

// ---- sprites -------------------------------------------------------------------

/** A picture being loaded, or ready as a bitmap. */
interface Sprite {
  img: CanvasImageSource | null;
}

const sprites = new Map<string, Sprite>();

/** Resolutions kept, in device pixels per tile: the first one at least as fine as asked. */
const RESOLUTIONS = [24, 64, 160] as const;
/**
 * Resolutions of the traces: they are soft smudges, a coarse picture is enough and keeps them
 * small. The coarsest one serves the zoomed-out map, where dozens of traces are on screen.
 */
const TRACE_RESOLUTIONS = [8, 24, 48] as const;
/** Most bytes of trace bitmaps kept (issue #138): each eraser has its own trace. */
export const TRACE_BUDGET_BYTES = 32 * 1024 * 1024;

export function resolutionFor(devicePxPerTile: number): number {
  return RESOLUTIONS.find((r) => r >= devicePxPerTile) ?? 160;
}

/** Resolution of a trace drawn at `devicePxPerTile`: the first one at least as fine. */
export function traceResolutionFor(devicePxPerTile: number): number {
  return TRACE_RESOLUTIONS.find((r) => r >= devicePxPerTile) ?? 48;
}

/**
 * Copy a loaded SVG picture into a canvas of its own size. Drawing an SVG image makes the
 * browser render it again, blur filters included, on every `drawImage`: on a zoomed-out map
 * that was most of the frame (issue #130). A canvas is drawn as a plain bitmap. Falls back to
 * the image itself if no canvas can be made.
 */
export function rasterize(img: HTMLImageElement): CanvasImageSource {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (typeof document === 'undefined' || w === 0 || h === 0) return img;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

function sprite(id: string, svg: () => string): Sprite | null {
  let s = sprites.get(id);
  if (!s) {
    if (typeof Image === 'undefined') return null;
    const img = new Image();
    const entry: Sprite = { img: null };
    img.onload = () => {
      entry.img = rasterize(img);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg())}`;
    sprites.set(id, entry);
    s = entry;
  }
  return s.img ? s : null;
}

/** Seed of the chips of paint of an object: one of a few variants of its kind. */
function variantSeed(o: Obstacle): number {
  return 101 + o.kind.length * 97 + (o.seed % VARIANTS) * 7919;
}

/** The picture of an object at resolution `res` (null while it loads). */
export function obstacleImage(o: Obstacle, res: number): CanvasImageSource | null {
  const seed = variantSeed(o);
  const tint = o.kind === 'chalk' ? o.tint : 'white';
  return (
    sprite(`${o.kind}:${seed}:${tint}:${res}`, () => obstacleSvg(o.kind, seed, tint, res))?.img ??
    null
  );
}

/** The shadow of an object at resolution `res` (null while it loads). */
export function obstacleShadow(o: Obstacle, res: number): CanvasImageSource | null {
  const seed = variantSeed(o);
  const tint = o.kind === 'chalk' ? o.tint : 'white';
  return (
    sprite(`${o.kind}:${seed}:${tint}:${res}:shadow`, () =>
      obstacleSvg(o.kind, seed, tint, res, true),
    )?.img ?? null
  );
}

const traces = new TraceCache(TRACE_BUDGET_BYTES, (svg, done) => {
  const img = new Image();
  img.onload = () => {
    const bitmap = rasterize(img);
    done({ img: bitmap, width: img.naturalWidth, height: img.naturalHeight });
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});

/** A new frame of traces: those drawn from now on are on screen and are never released. */
export function beginTraceFrame(): void {
  traces.beginFrame();
}

/** Traces held and bytes of their bitmaps (debugging). */
export function traceCacheStats(): { traces: number; bytes: number } {
  return traces.stats;
}

/**
 * The wipe trace of an eraser at trace resolution `res` (see `traceResolutionFor`), or null
 * while it loads or when the eraser has none.
 */
export function traceImage(o: Obstacle, width: number, res: number): CanvasImageSource | null {
  const t = o.trace;
  if (!t || typeof Image === 'undefined') return null;
  return traces.get(`${o.id}:${res}`, () => traceSvg(o.seed, t.length, width, t.bend, res));
}
