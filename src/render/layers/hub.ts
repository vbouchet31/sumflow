import { HUB } from '../../config/balance';
import { COLORS, FONT_NUM, FONT_TITLE, FONT_UI, HUB_COLORS } from '../../config/colors';
import { formatCompact } from '../../core/format';
import { t } from '../../i18n';
import { levelPaliers } from '../../sim/progression';
import type { GameState } from '../../sim/state';
import type { Camera } from '../camera';
import { chalkStroke, hatchRect } from '../chalk';
import { LOD } from '../lod';

/** A straight chalk line, ruled: no wobble, only the grain of the board breaking it. */
function ruledLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  w: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  chalkStroke(ctx, color, w);
}

/**
 * The frame of the hub (and of its satellites), `w` pixels wide, its lines scaled by `k`
 * (the tile size for the hub). Ruled in chalk (docs/hub/hub-iteration-2.html): sharp corners,
 * the outer lines running a little past them like construction lines, a yellow inner line.
 * Returns the inset of the inner line.
 */
function drawFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  k: number,
): number {
  ctx.fillStyle = HUB_COLORS.fill;
  ctx.fillRect(x, y, w, w);
  const o = 0.3 * k;
  const lw = Math.max(1.2, 0.11 * k);
  ruledLine(ctx, x - o, y, x + w + o, y, HUB_COLORS.frame, lw);
  ruledLine(ctx, x - o, y + w, x + w + o, y + w, HUB_COLORS.frame, lw);
  ruledLine(ctx, x, y - o, x, y + w + o, HUB_COLORS.frame, lw);
  ruledLine(ctx, x + w, y - o, x + w, y + w + o, HUB_COLORS.frame, lw);
  const inset = 0.24 * k;
  ctx.beginPath();
  ctx.rect(x + inset, y + inset, w - 2 * inset, w - 2 * inset);
  chalkStroke(ctx, HUB_COLORS.innerFrame, Math.max(0.8, 0.05 * k));
  return inset;
}

/**
 * Progress bar of the level's requirement (PLAN-paliers §4.3): a ruled chalk outline, filled
 * with yellow hatching, crossed by its palier marks (pink ahead, pale once passed). The
 * hatching is drawn for the whole bar and clipped to the progress, so it does not move as the
 * bar grows.
 */
function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  barX: number,
  barY: number,
  barW: number,
  barH: number,
  k: number,
): void {
  const req = state.levelRequirement;
  if (!req) return;
  const ratio = req.required > 0 ? Math.min(1, req.delivered / req.required) : 1;
  if (ratio > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(barX, barY, barW * ratio, barH);
    ctx.clip();
    hatchRect(ctx, barX, barY, barW, barH, 0x4855, HUB_COLORS.barFill, Math.max(1, 0.06 * k));
    ctx.restore();
  }
  ctx.beginPath();
  ctx.rect(barX, barY, barW, barH);
  chalkStroke(ctx, HUB_COLORS.barLine, Math.max(1, 0.05 * k));
  const over = 0.14 * k;
  for (const at of levelPaliers(state)) {
    const tx = barX + (barW * at) / Math.max(1, req.required);
    const color = at <= req.delivered ? HUB_COLORS.palierTickReached : HUB_COLORS.palierTick;
    ruledLine(ctx, tx, barY - over, tx, barY + barH + over, color, Math.max(1.2, 0.08 * k));
  }
}

/**
 * Far away, below the text threshold: a yellow line along the bottom of the frame shows the
 * level's progress, where the bar can no longer be read.
 */
function drawFarProgress(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  x: number,
  y: number,
  w: number,
  inset: number,
  s: number,
): void {
  const req = state.levelRequirement;
  if (!req || req.delivered <= 0) return;
  const ratio = req.required > 0 ? Math.min(1, req.delivered / req.required) : 1;
  const ly = y + w - inset * 2.2;
  ruledLine(
    ctx,
    x + inset,
    ly,
    x + inset + (w - 2 * inset) * ratio,
    ly,
    HUB_COLORS.barFill,
    Math.max(2, 0.16 * s),
  );
}

/** Font size of the target, in tiles: smaller once it takes five characters ("12.3k"). */
function targetSize(text: string, big: number, small: number): number {
  return text.length >= 5 ? small : big;
}

/**
 * Hub satellite (docs/objets/satellite.md): the hub's ruled frame on 2×2 tiles, with the
 * level's target, its count and progress bar (no level number: no room). From far away, the
 * frame alone; once the game is finished, a tick.
 */
export function drawSatellite(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  bx: number,
  by: number,
  state: GameState,
  alpha = 1,
): void {
  const s = cam.scale;
  const tl = cam.worldToScreen(bx, by);
  const inset = Math.max(1, 0.08 * s);
  const x = tl.x + inset;
  const y = tl.y + inset;
  const w = 2 * s - 2 * inset;
  ctx.globalAlpha = alpha;
  drawFrame(ctx, x, y, w, s * 0.6);
  if (cam.zoom >= LOD.buildingText) {
    const cx = x + w / 2;
    const req = state.levelRequirement;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!req) {
      ctx.fillStyle = COLORS.text;
      ctx.font = `700 ${0.9 * s}px ${FONT_UI}`;
      ctx.fillText('✓', cx, y + w / 2);
    } else {
      const text = formatCompact(req.value);
      ctx.fillStyle = COLORS.text;
      ctx.font = `700 ${targetSize(text, 0.62, 0.46) * s}px ${FONT_NUM}`;
      ctx.fillText(text, cx, y + 0.7 * s);
      ctx.fillStyle = HUB_COLORS.textMuted;
      ctx.font = `600 ${0.22 * s}px ${FONT_NUM}`;
      ctx.fillText(
        `${formatCompact(req.delivered)} / ${formatCompact(req.required)}`,
        cx,
        y + 1.18 * s,
      );
      drawProgressBar(ctx, state, x + 0.36 * s, y + 1.38 * s, w - 0.72 * s, 0.17 * s, s * 0.6);
    }
  }
  ctx.globalAlpha = 1;
}

/** The level's title in board lettering, underlined twice in yellow chalk. */
function drawTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  s: number,
): void {
  ctx.fillStyle = COLORS.text;
  ctx.font = `400 ${0.5 * s}px ${FONT_TITLE}`;
  ctx.fillText(text, cx, y);
  const half = ctx.measureText(text).width / 2;
  ruledLine(
    ctx,
    cx - half,
    y + 0.4 * s,
    cx + half,
    y + 0.4 * s,
    HUB_COLORS.underline,
    Math.max(1, 0.045 * s),
  );
  ruledLine(
    ctx,
    cx - half + 0.2 * s,
    y + 0.51 * s,
    cx + half - 0.2 * s,
    y + 0.51 * s,
    HUB_COLORS.underline,
    Math.max(1, 0.035 * s),
  );
}

/** The level's target, large, centred on `(cx, cy)`. */
function drawTarget(
  ctx: CanvasRenderingContext2D,
  value: number,
  cx: number,
  cy: number,
  s: number,
): void {
  const text = formatCompact(value);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 ${targetSize(text, 1.8, 1.4) * s}px ${FONT_NUM}`;
  ctx.fillText(text, cx, cy);
}

export function drawHub(ctx: CanvasRenderingContext2D, cam: Camera, state: GameState): void {
  const s = cam.scale;
  const tl = cam.worldToScreen(HUB.x, HUB.y);
  const size = HUB.size * s;
  const inset = Math.max(1, 0.08 * s);
  const x = tl.x + inset;
  const y = tl.y + inset;
  const w = size - 2 * inset;

  const frameInset = drawFrame(ctx, x, y, w, s);
  const cx = x + w / 2;
  const req = state.levelRequirement;
  if (cam.zoom < LOD.buildingText) {
    // The target alone, down to the zoom where the extractors lose their number too (there it
    // is the one of their deposit, seen through the chalk).
    if (req && cam.zoom >= LOD.depositText) drawTarget(ctx, req.value, cx, y + 2.75 * s, s);
    drawFarProgress(ctx, state, x, y, w, frameInset, s);
    return;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (!req) {
    // Game finished: free play.
    ctx.fillStyle = COLORS.text;
    ctx.font = `400 ${0.6 * s}px ${FONT_TITLE}`;
    ctx.fillText(t('hub.finished'), cx, y + 2.4 * s);
    ctx.fillStyle = HUB_COLORS.barFill;
    ctx.font = `500 ${0.46 * s}px ${FONT_UI}`;
    ctx.fillText(t('hub.freePlay'), cx, y + 3.3 * s);
    return;
  }

  // Level number. No reward shown: it stays a surprise until the level is complete.
  drawTitle(ctx, t('hub.level', { n: state.level }), cx, y + 1.2 * s, s);

  drawTarget(ctx, req.value, cx, y + 2.9 * s, s);

  // Quantity.
  ctx.fillStyle = HUB_COLORS.textMuted;
  ctx.font = `600 ${0.46 * s}px ${FONT_NUM}`;
  ctx.fillText(`${formatCompact(req.delivered)} / ${formatCompact(req.required)}`, cx, y + 4.1 * s);

  // Progress bar.
  drawProgressBar(ctx, state, x + 0.85 * s, y + 4.55 * s, w - 1.7 * s, 0.36 * s, s);
}
