/**
 * Balise (docs/objets/beacon.md), drawn in chalk:
 * - the balise is a pulsar: a disc with the number it burns and, while lit, three rings that
 *   grow from the disc to its edge and fade, in the chalk of its edition;
 * - its zone shows as a big faint wave leaving it every few seconds, fading at the radius;
 *   placing or selecting one shows the exact tiles (hatched) and the compass circle;
 * - a building it speeds up carries an "echo" (a small pulsar) in its bottom-left corner and
 *   lights up a moment when the wave goes over it.
 */
import { BEACON, BEACON_CHALK, BEACON_WAVE_SECONDS } from '../../config/beacon';
import { BUILDINGS, isBeaconType } from '../../config/buildings';
import type { SpecialEdition } from '../../config/cards';
import { CHALK, COLORS, FONT_NUM } from '../../config/colors';
import { formatCompact } from '../../core/format';
import {
  beaconCentre,
  beaconCoverage,
  beaconRadius,
  bestBeacon,
  buildingDistance,
  inZone,
  isLit,
} from '../../sim/beacon';
import { buildingSize, type Building } from '../../sim/entities';
import type { World } from '../../sim/world';
import type { Camera } from '../camera';
import { sketchCircle, sketchRect, tileSeed } from '../chalk';
import { LOD } from '../lod';
import { drawPicture } from '../pictures';

/** Seconds for one ring of the pulsar to go from the disc to the edge. */
const PULSE_SECONDS = 2.4;
/** Rings of the pulsar. */
const RINGS = 3;

/** Chalk of a balise: its edition's, or grey when unlit. */
export function beaconChalk(edition: SpecialEdition | undefined, lit: boolean): string {
  if (!lit) return BEACON_CHALK.off;
  return BEACON_CHALK[edition ?? 'base'];
}

export interface PulsarOptions {
  lit: boolean;
  edition?: SpecialEdition | undefined;
  /** The number it burns; absent: no number (the help picture). */
  fuel?: number | undefined;
  /** Its index (0-based): the badge shows index + 1. Absent: no badge. */
  index?: number | undefined;
  /** Seconds: the rings move. Absent (reduced motion, pictures): fixed rings. */
  time?: number | undefined;
  /** Draw the number and the badge (false when zoomed out). */
  text?: boolean;
  alpha?: number;
  /** A colour washed over the picture (a blocked ghost). */
  tint?: string;
  /** A Grande balise (docs/objets/big-beacon.md): a second ring around the disc. */
  big?: boolean;
}

/**
 * A balise as a pulsar in a square of side `side` at `(x, y)` (screen pixels): a slate
 * square, the disc, its rings in the chalk of its edition, its number and its badge.
 */
export function drawPulsar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  opts: PulsarOptions,
): void {
  const alpha = opts.alpha ?? 1;
  const cx = x + side / 2;
  const cy = y + side / 2;
  const chalk = beaconChalk(opts.edition, opts.lit);
  const core = side * 0.21;
  const edge = side * 0.47;
  const seed = tileSeed(Math.round(x), Math.round(y));
  ctx.save();
  ctx.globalAlpha = alpha;
  // The slate: a darker square, outlined like a belt rail.
  const inset = side * 0.04;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.roundRect(x + inset, y + inset, side - 2 * inset, side - 2 * inset, side * 0.08);
  ctx.fill();
  sketchRect(
    ctx,
    x + inset,
    y + inset,
    side - 2 * inset,
    side - 2 * inset,
    seed,
    CHALK.rail,
    Math.max(1, side * 0.02),
  );
  // The rings: moving from the disc to the edge, or two fixed ones.
  if (opts.lit) {
    ctx.strokeStyle = chalk;
    ctx.lineCap = 'round';
    for (let i = 0; i < RINGS; i++) {
      let f: number;
      let a: number;
      if (opts.time === undefined) {
        if (i === RINGS - 1) continue;
        f = (i + 1) / RINGS;
        a = 0.8 - 0.3 * (i + 1);
      } else {
        f = (opts.time / PULSE_SECONDS + i / RINGS) % 1;
        a = 0.95 * (1 - f);
      }
      ctx.globalAlpha = alpha * Math.max(0, a);
      ctx.lineWidth = Math.max(1, side * 0.03 * (1.3 - 0.8 * f));
      ctx.beginPath();
      ctx.arc(cx, cy, core + (edge - core) * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.16;
    ctx.fillStyle = chalk;
    ctx.beginPath();
    ctx.arc(cx, cy, core, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
  sketchCircle(ctx, cx, cy, core, seed + 3, chalk, Math.max(1.2, side * 0.035));
  // The Grande: a double ring, a second chalk circle just around the disc.
  if (opts.big) sketchCircle(ctx, cx, cy, core * 1.28, seed + 5, chalk, Math.max(1, side * 0.02));
  if (opts.text !== false && opts.fuel !== undefined) {
    const text = formatCompact(opts.fuel);
    ctx.fillStyle = opts.lit ? COLORS.text : BEACON_CHALK.off;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fit = text.length <= 2 ? 0.2 : text.length === 3 ? 0.17 : 0.13;
    ctx.font = `700 ${side * fit}px ${FONT_NUM}`;
    ctx.fillText(text, cx, cy + side * 0.01);
  }
  if (opts.text !== false && opts.index !== undefined) {
    const r = side * 0.075;
    const bx = x + side * 0.13;
    const by = y + side * 0.13;
    ctx.fillStyle = '#1f2a24';
    ctx.strokeStyle = COLORS.text;
    ctx.lineWidth = Math.max(1, side * 0.012);
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${r * 1.35}px ${FONT_NUM}`;
    ctx.fillText(String(opts.index + 1), bx, by + r * 0.08);
  }
  if (opts.tint) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = opts.tint;
    ctx.beginPath();
    ctx.roundRect(x + inset, y + inset, side - 2 * inset, side - 2 * inset, side * 0.08);
    ctx.fill();
  }
  ctx.restore();
}

/** A balise on the map. */
export function drawBeaconBuilding(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Building,
  fuel: number | undefined,
  time?: number,
): void {
  const p = cam.worldToScreen(b.x, b.y);
  const text = cam.zoom >= LOD.buildingText;
  const big = b.type === 'big-beacon';
  drawPulsar(ctx, p.x, p.y, BUILDINGS[big ? 'big-beacon' : 'beacon'].w * cam.scale, {
    big,
    lit: isLit(b),
    edition: b.edition,
    fuel,
    index: b.beacon,
    time: text ? time : undefined,
    text,
  });
}

/**
 * The exact zone of a balise centred at `(cx, cy)` (tiles) of radius `R`: the tiles that
 * count, hatched, and the compass circle, in `chalk`. Shown while placing or selecting one.
 */
export function drawBeaconZone(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  cx: number,
  cy: number,
  chalk: string,
  R: number = BEACON.radius,
): void {
  const s = cam.scale;
  ctx.save();
  ctx.beginPath();
  for (let y = Math.floor(cy - R); y < Math.ceil(cy + R); y++) {
    for (let x = Math.floor(cx - R); x < Math.ceil(cx + R); x++) {
      if (!inZone(cx, cy, x, y, R)) continue;
      const p = cam.worldToScreen(x, y);
      ctx.rect(p.x, p.y, s, s);
    }
  }
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = chalk;
  ctx.fill();
  ctx.clip();
  // Diagonal hatching over the tiles that count.
  const c = cam.worldToScreen(cx, cy);
  const span = (R + 1) * s;
  const step = Math.max(4, s * 0.28);
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = chalk;
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  for (let d = -2 * span; d <= 2 * span; d += step) {
    ctx.moveTo(c.x + d - span, c.y + span);
    ctx.lineTo(c.x + d + span, c.y - span);
  }
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = chalk;
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.setLineDash([s * 0.32, s * 0.22]);
  ctx.beginPath();
  ctx.arc(c.x, c.y, R * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Radius (tiles) of the big wave at `time` for a zone of radius `R`, and its opacity. */
function wave(time: number, R: number = BEACON.radius): { r: number; a: number; f: number } {
  const f = (time % BEACON_WAVE_SECONDS) / BEACON_WAVE_SECONDS;
  const r = 1 + (R - 1) * f;
  const a = f < 0.1 ? f / 0.1 : f > 0.8 ? (1 - f) / 0.2 : 1;
  return { r, a, f };
}

/**
 * The big waves of the lit balises among `beacons` (under the buildings): the zone, shown
 * without a fixed circle. Nothing with reduced motion.
 */
export function drawBeaconWaves(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  beacons: Iterable<Building>,
  time: number | undefined,
): void {
  if (time === undefined || cam.zoom < LOD.depositText) return;
  ctx.save();
  ctx.lineWidth = Math.max(1.2, cam.scale * 0.07);
  for (const b of beacons) {
    if (!isBeaconType(b.type) || !isLit(b)) continue;
    const w = wave(time, beaconRadius(b));
    const c = beaconCentre(b);
    const p = cam.worldToScreen(c.x, c.y);
    ctx.globalAlpha = 0.45 * w.a;
    ctx.strokeStyle = beaconChalk(b.edition, true);
    ctx.beginPath();
    ctx.arc(p.x, p.y, w.r * cam.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** The echo: a dot and two arcs opening to the top right, centred at `(x, y)`. */
export function drawEcho(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  chalk: string,
): void {
  ctx.save();
  ctx.fillStyle = chalk;
  ctx.strokeStyle = chalk;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, unit * 0.05);
  ctx.beginPath();
  ctx.arc(x, y, unit * 0.08, 0, Math.PI * 2);
  ctx.fill();
  for (const [r, a] of [
    [0.2, 1],
    [0.32, 0.6],
  ] as const) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(x, y, unit * r, -Math.PI / 2, 0);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Over the buildings: the echo of every building a lit balise speeds up, in that balise's
 * chalk (the best one: they do not stack), and its flash when the wave goes over it.
 */
export function drawBeaconMarks(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  world: World,
  buildings: readonly Building[],
  time: number | undefined,
  settled = true,
): void {
  if (cam.zoom < LOD.buildingText) return;
  const cover = beaconCoverage(world);
  if (cover.size === 0) return;
  const s = cam.scale;
  for (const b of buildings) {
    if (!cover.has(b.id)) continue;
    const best = bestBeacon(world, b.id);
    if (!best) continue;
    const w = time === undefined ? null : wave(time, beaconRadius(best));
    const chalk = beaconChalk(best.edition, true);
    const size = buildingSize(b.type, b.rot);
    const p = cam.worldToScreen(b.x, b.y);
    if (w) {
      // The wave lights the building up as it passes its closest point.
      const d = buildingDistance(beaconCentre(best), b);
      const glow = Math.max(0, 1 - Math.abs(w.r - d) / 0.9) * w.a;
      if (glow > 0.01) {
        ctx.save();
        ctx.globalAlpha = 0.32 * glow;
        ctx.fillStyle = chalk;
        ctx.fillRect(p.x + 0.08 * s, p.y + 0.08 * s, size.w * s - 0.16 * s, size.h * s - 0.16 * s);
        ctx.restore();
      }
    }
    drawPicture(ctx, cam, settled, {
      key: `echo|${chalk}`,
      x: b.x,
      y: b.y + size.h - 1,
      w: 1,
      h: 1,
      pad: 0,
      paint: (c, local) => {
        const at = local.worldToScreen(0.3, 0.7);
        drawEcho(c, at.x, at.y, local.scale, chalk);
      },
    });
  }
}
