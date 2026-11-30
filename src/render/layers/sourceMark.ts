import type { Camera } from '../camera';

/** A building pointed out on the map (the source of a delivered number). */
export interface SourceMark {
  x: number;
  y: number;
  w: number;
  h: number;
  /** When it was pointed out (same clock as `draw`'s `nowMs`). */
  since: number;
}

/** Duration of the shrinking rings that catch the eye. */
const CALL_MS = 900;
/** Number of rings. */
const CALLS = 2;

/**
 * Yellow chalk frame around the pointed building. Rings shrink onto it first, then the frame
 * breathes gently while it stays pointed. Without motion: the frame alone, still.
 */
export function drawSourceMark(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  m: SourceMark,
  nowMs: number,
  reduced: boolean,
): void {
  const p = cam.worldToScreen(m.x, m.y);
  const w = m.w * cam.scale;
  const h = m.h * cam.scale;
  const pad = Math.max(3, 0.15 * cam.scale);
  const age = nowMs - m.since;
  ctx.save();
  ctx.lineJoin = 'round';
  if (!reduced && age >= 0 && age < CALL_MS * CALLS) {
    const k = (age % CALL_MS) / CALL_MS;
    const grow = (1 - k) * Math.max(40, 2 * cam.scale);
    ctx.strokeStyle = `rgba(243, 224, 138, ${0.8 * k})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(p.x - pad - grow, p.y - pad - grow, w + 2 * (pad + grow), h + 2 * (pad + grow));
  }
  const breathe = reduced ? 1 : 0.75 + 0.25 * Math.cos(age / 300);
  ctx.strokeStyle = `rgba(243, 224, 138, ${breathe})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([]);
  ctx.strokeRect(p.x - pad, p.y - pad, w + 2 * pad, h + 2 * pad);
  ctx.restore();
}
