/**
 * Filon éphémère (docs/objets/ephemeral-vein.md), drawn as an extractor on its deposit: a
 * sketched square hatched in golden chalk, its output notches and its number in white. Once
 * placed, the square fades as its time runs out (the number stays sharp: no clock on the
 * board, the time left is in its details), in red chalk in its last seconds.
 */
import { CHALK, COLORS, FONT_NUM } from '../../config/colors';
import { EPHEMERAL_VEIN, VEIN_CHALK } from '../../config/vein';
import { formatCompact } from '../../core/format';
import type { Camera } from '../camera';
import { chalkSquare, tileSeed } from '../chalk';
import { LOD } from '../lod';
import { drawPicture } from '../pictures';

export interface VeinDrawOptions {
  /** Its number; absent: none (the help picture). */
  value?: number | undefined;
  /** Share of its time left (1 just placed, 0 faded); absent: not fading (held, card, ghost). */
  left?: number | undefined;
  /** In its last seconds: the square in red chalk. */
  warn?: boolean;
  /** Draw the number and the output notches (false when zoomed out). */
  text?: boolean;
  alpha?: number;
  /** A colour washed over the picture (a blocked ghost). */
  tint?: string;
  /** Seed of the chalk sketch (its tile on the board). */
  seed?: number;
}

/** Opacity of the square with `left` of its time left: from 1 down to `VEIN_CHALK.fadeTo`. */
export function veinFade(left: number | undefined): number {
  if (left === undefined) return 1;
  const l = Math.min(1, Math.max(0, left));
  return VEIN_CHALK.fadeTo + (1 - VEIN_CHALK.fadeTo) * l;
}

/** A vein in a 3×3 square of side `side` at `(x, y)` (screen pixels). */
export function drawVeinShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  opts: VeinDrawOptions = {},
): void {
  const s = side / 3;
  // As an extractor (layers/buildings.ts): the same inset, strokes and notches.
  const inset = 0.1 * s;
  const size = side - 2 * inset;
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * veinFade(opts.left);
  chalkSquare(
    ctx,
    x + inset,
    y + inset,
    size,
    opts.seed ?? 0,
    opts.warn ? VEIN_CHALK.warn : VEIN_CHALK.gold,
    { hatch: Math.max(1, 0.09 * s), outline: Math.max(1.5, 0.09 * s) },
  );
  if (opts.tint) {
    ctx.fillStyle = opts.tint;
    ctx.fillRect(x + inset, y + inset, size, size);
  }
  if (opts.text !== false) {
    // Output notches: small light bars on each outer face.
    ctx.fillStyle = CHALK.markFaint;
    const len = 0.36 * s;
    const th = 0.08 * s;
    for (let i = 0; i < 3; i++) {
      const mid = (i + 0.5) * s;
      ctx.fillRect(x + mid - len / 2, y + inset, len, th);
      ctx.fillRect(x + mid - len / 2, y + side - inset - th, len, th);
      ctx.fillRect(x + inset, y + mid - len / 2, th, len);
      ctx.fillRect(x + side - inset - th, y + mid - len / 2, th, len);
    }
  }
  ctx.globalAlpha = base;
  if (opts.value !== undefined && opts.text !== false) {
    const text = formatCompact(opts.value);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fit = text.length >= 4 ? 0.8 : text.length === 3 ? 1.0 : 1.3;
    ctx.font = `700 ${fit * s}px ${FONT_NUM}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(text, x + 1.5 * s, y + 1.55 * s);
  }
  ctx.restore();
}

/**
 * White overlay of an extractor or a vein giving out a number, `flash` ∈ 0..1, as the one of
 * the operators: over the 3×3 square whose top-left tile is `(x, y)`.
 */
export function drawBlockFlash(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  x: number,
  y: number,
  flash: number,
  settled: boolean,
): void {
  if (flash <= 0) return;
  ctx.globalAlpha = flash;
  drawPicture(ctx, cam, settled, {
    key: 'block-flash',
    x,
    y,
    w: 3,
    h: 3,
    pad: 0,
    paint: (c, local) => {
      const s = local.scale;
      const p = local.worldToScreen(0.1, 0.1);
      c.fillStyle = 'rgba(242, 239, 230, 0.35)';
      c.beginPath();
      c.roundRect(p.x, p.y, 2.8 * s, 2.8 * s, 0.18 * s);
      c.fill();
    },
  });
  ctx.globalAlpha = 1;
}

/** A placed vein on the board, fading with its time. */
export function drawVeinBuilding(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  x: number,
  y: number,
  value: number | undefined,
  secondsLeft: number,
  flash = 0,
  settled = true,
): void {
  const p = cam.worldToScreen(x, y);
  drawVeinShape(ctx, p.x, p.y, 3 * cam.scale, {
    value,
    left: secondsLeft / EPHEMERAL_VEIN.seconds,
    warn: secondsLeft <= EPHEMERAL_VEIN.warnSeconds,
    text: cam.zoom >= LOD.buildingText,
    seed: tileSeed(x, y),
  });
  drawBlockFlash(ctx, cam, x, y, flash, settled);
}
