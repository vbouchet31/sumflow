/**
 * Copier-coller (docs/objets/clipboard.md): a little piece of factory in white chalk and, below,
 * its double in yellow inside the dashed frame of a paste. For the reward card.
 */
import { CHALK } from '../config/colors';
import { chalkLine, chalkStroke } from './chalk';

/** Two buildings joined by a belt, in a `side` × `side` square whose corner is at (x, y). */
function piece(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  color: string,
  lw: number,
): void {
  const box = side * 0.36;
  const far = side - box;
  for (const at of [0, far]) {
    ctx.beginPath();
    ctx.roundRect(x + at, y + at, box, box, side * 0.05);
    chalkStroke(ctx, color, lw);
  }
  const mid = box / 2;
  const turn = x + far + mid;
  chalkLine(ctx, x + box * 1.2, y + mid, turn, y + mid, 3, color, lw);
  chalkLine(ctx, turn, y + mid, turn, y + far - box * 0.25, 4, color, lw);
}

/** Draw the piece and its copy in a `size` × `size` square at the origin of `ctx` (CSS pixels). */
export function drawCopy(ctx: CanvasRenderingContext2D, size: number): void {
  const lw = Math.max(1.5, size * 0.036);
  piece(ctx, size * 0.06, size * 0.08, size * 0.34, CHALK.white, lw);
  piece(ctx, size * 0.55, size * 0.53, size * 0.34, CHALK.yellow, lw);
  ctx.save();
  ctx.strokeStyle = CHALK.yellow;
  ctx.lineWidth = lw * 0.8;
  ctx.lineCap = 'round';
  ctx.setLineDash([lw * 2.1, lw * 1.9]);
  ctx.beginPath();
  ctx.roundRect(size * 0.47, size * 0.45, size * 0.5, size * 0.5, size * 0.04);
  ctx.stroke();
  ctx.restore();
}
