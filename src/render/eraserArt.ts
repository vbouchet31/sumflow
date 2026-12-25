/**
 * Tampon (docs/objets/eraser.md): a blackboard eraser in white chalk, tilted over the line it
 * wipes. One drawing for the build bar, the reward card and the tutorial's tool chip.
 */
import { CHALK } from '../config/colors';
import { chalkLine, chalkStroke } from './chalk';

/** Strips of the felt, drawn as short strokes between its edges. */
const FELT_STRIPS = 5;

/** Draw the eraser in a `size` × `size` square at the origin of `ctx` (CSS pixels). */
export function drawEraser(ctx: CanvasRenderingContext2D, size: number): void {
  const lw = Math.max(1.5, size * 0.042);
  const w = size * 0.76;
  const h = size * 0.42;
  // Height of the wooden back; the felt takes the rest.
  const wood = h * 0.52;
  const x = -w / 2;
  const y = -h / 2;
  ctx.save();
  ctx.translate(size * 0.5, size * 0.44);
  ctx.rotate(-0.22);
  ctx.beginPath();
  ctx.roundRect(x, y, w, wood, [h * 0.28, h * 0.28, h * 0.06, h * 0.06]);
  chalkStroke(ctx, CHALK.white, lw);
  const feltX = x + w * 0.04;
  const feltW = w * 0.92;
  ctx.beginPath();
  ctx.roundRect(feltX, y + wood, feltW, h - wood, [0, 0, h * 0.12, h * 0.12]);
  chalkStroke(ctx, CHALK.white, lw);
  for (let i = 1; i < FELT_STRIPS; i++) {
    const sx = feltX + (feltW * i) / FELT_STRIPS;
    chalkLine(ctx, sx, y + wood + h * 0.1, sx, y + h * 0.92, 30 + i, CHALK.white, lw * 0.7);
  }
  ctx.restore();
  // The line under the felt.
  chalkLine(ctx, size * 0.2, size * 0.88, size * 0.72, size * 0.82, 7, CHALK.white, lw);
}
