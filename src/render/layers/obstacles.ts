import type { Camera } from '../camera';
import {
  beginTraceFrame,
  obstacleImage,
  obstacleShadow,
  resolutionFor,
  SHADOW_PAD,
  traceHeight,
  traceImage,
  traceResolutionFor,
} from '../obstacleArt';
import { OBSTACLE_SHAPES, type Obstacle } from '../../world/obstacles';

/** Shadow of an object on the board, in tiles (down and to the right, whatever its turn). */
const SHADOW_OFFSET = { x: 0.07, y: 0.14 } as const;
/** An eraser's wipe is as wide as the eraser is long, a little less. */
const TRACE_WIDTH = 0.95;

function devicePx(ctx: CanvasRenderingContext2D, cam: Camera): number {
  return cam.scale * ctx.getTransform().a;
}

/**
 * Wipe traces of the erasers (decoration, docs/obstacles): smeared chalk on the board, under
 * the belts and buildings, which are built over them.
 */
export function drawObstacleTraces(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  obstacles: readonly Obstacle[],
): void {
  // Called once per frame: the traces drawn now are on screen and stay cached.
  beginTraceFrame();
  const res = traceResolutionFor(devicePx(ctx, cam));
  const s = cam.scale;
  for (const o of obstacles) {
    const t = o.trace;
    if (!t) continue;
    const width = OBSTACLE_SHAPES.eraser.w * TRACE_WIDTH;
    const img = traceImage(o, width, res);
    if (!img) continue;
    const h = traceHeight(width, t.bend);
    const p = cam.worldToScreen(o.x, o.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(t.dy, t.dx));
    ctx.drawImage(img, 0, (-h / 2) * s, t.length * s, h * s);
    ctx.restore();
  }
}

/**
 * Objects lying on the board (docs/obstacles/obstacles-visuels.html): painted wood and chalk,
 * askew, with a shadow. Drawn over the belts: a tunnel passes under them.
 */
export function drawObstacles(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  obstacles: readonly Obstacle[],
): void {
  const res = resolutionFor(devicePx(ctx, cam));
  const s = cam.scale;
  for (const o of obstacles) {
    const shape = OBSTACLE_SHAPES[o.kind];
    const w = shape.w * s;
    const h = shape.h * s;
    const a = (o.angle * Math.PI) / 180;
    const p = cam.worldToScreen(o.x, o.y);
    const shadow = obstacleShadow(o, res);
    if (shadow) {
      const pad = SHADOW_PAD * s;
      ctx.save();
      ctx.translate(p.x + SHADOW_OFFSET.x * s, p.y + SHADOW_OFFSET.y * s);
      ctx.rotate(a);
      ctx.drawImage(shadow, -w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad);
      ctx.restore();
    }
    const img = obstacleImage(o, res);
    if (!img) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}
