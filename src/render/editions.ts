/**
 * Edition chalks (PLAN-recompenses §3.4): pearly for a brillante, golden for a légendaire. A
 * building in an edition keeps its own look and gets an outline in that chalk (`gradeMark.ts`).
 */
import type { SpecialEdition } from '../config/cards';
import { EDITION_COLORS } from '../config/colors';

/** Diagonal gradient of the edition chalk across the rectangle (x, y, w, h). */
export function editionGradient(
  ctx: CanvasRenderingContext2D,
  edition: SpecialEdition,
  x: number,
  y: number,
  w: number,
  h: number,
): CanvasGradient {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  const stops = EDITION_COLORS[edition].stops;
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}
