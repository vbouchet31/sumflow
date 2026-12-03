/**
 * Filon π (docs/objets/pi-vein.md), drawn in chalk: a deposit square in turquoise chalk with a
 * light wash, a large π in its middle and, under it, the next digits it gives (they scroll as
 * it works). Zoomed out, the π alone.
 */
import type { SpecialEdition } from '../../config/cards';
import { FONT_NUM } from '../../config/colors';
import { PI_CHALK, PI_VEIN } from '../../config/piVein';
import type { Building } from '../../sim/entities';
import { nextPiDigits } from '../../sim/piVein';
import type { GameState } from '../../sim/state';
import type { Camera } from '../camera';
import { chalkStroke, tileSeed } from '../chalk';
import { editionFrame } from '../editions';
import { LOD } from '../lod';

export interface PiVeinDrawOptions {
  /** Next digits, written under the π; absent or empty: none (icon, card, ghost). */
  next?: readonly number[];
  /** Draw the π and the digits (false when zoomed far out). */
  text?: boolean;
  /** Edition applied from a card: its frame, as on every building. */
  edition?: SpecialEdition | undefined;
  alpha?: number;
  /** A colour washed over the picture (a blocked ghost). */
  tint?: string;
}

/** A Filon π in a 3×3 square of side `side` at `(x, y)` (screen pixels). */
export function drawPiVeinShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  opts: PiVeinDrawOptions = {},
): void {
  const s = side / 3;
  const inset = 0.08 * s;
  const size = side - 2 * inset;
  const r = 0.35 * s;
  const x0 = x + inset;
  const y0 = y + inset;
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.fillStyle = PI_CHALK.wash;
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, r);
  ctx.fill();
  if (opts.tint) {
    ctx.fillStyle = opts.tint;
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, r);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, r);
  chalkStroke(ctx, PI_CHALK.line, Math.max(1, 0.08 * s));
  if (opts.edition)
    editionFrame(ctx, opts.edition, [{ x: x0, y: y0, s: size, seed: tileSeed(x, y) }], s);
  if (opts.text !== false) {
    const digits = opts.next ?? [];
    const cx = x0 + size / 2;
    // With digits under it, the π moves up a little to leave them room.
    const glyphY = y0 + size / 2 + (digits.length > 0 ? -0.22 * s : 0.05 * s);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PI_CHALK.glyph;
    ctx.font = `700 ${1.55 * s}px ${FONT_NUM}`;
    ctx.fillText('π', cx, glyphY);
    if (digits.length > 0) {
      ctx.fillStyle = PI_CHALK.digits;
      ctx.font = `700 ${0.5 * s}px ${FONT_NUM}`;
      ctx.fillText(digits.join(' '), cx, y0 + size - 0.42 * s);
    }
  }
  ctx.restore();
}

/** The Filon π on the board, with its next digits once zoomed in enough. */
export function drawPiVeinBuilding(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Building,
  state?: GameState,
): void {
  const p = cam.worldToScreen(b.x, b.y);
  const near = cam.zoom >= LOD.buildingText;
  drawPiVeinShape(ctx, p.x, p.y, 3 * cam.scale, {
    next: near && state ? nextPiDigits(state, PI_VEIN.preview) : [],
    text: cam.zoom >= LOD.depositText,
    edition: b.edition,
  });
}
