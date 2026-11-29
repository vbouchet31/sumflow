import { HUB } from '../../config/balance';
import { operationOf } from '../../config/buildings';
import { BUILDING_COLORS, COLORS, FONT_NUM, FONT_UI, HUB_COLORS } from '../../config/colors';
import { formatCompact } from '../../core/format';
import { t } from '../../i18n';
import { naturalAt, type NaturalStep } from '../../sim/offers';
import { levelPaliers } from '../../sim/progression';
import { isOperator } from '../../sim/entities';
import { cardDef, offerContext } from '../../sim/rewards';
import type { GameState } from '../../sim/state';
import type { Camera } from '../camera';
import { LOD } from '../lod';
import { roundRect } from '../shapes';

/** Glyph and colour of the icon of a fixed reward (levels 1 and 2) drawn on the hub. */
export function rewardIcon(step: NaturalStep): { glyph: string; color: string } {
  const e = cardDef(step.card)?.effect;
  switch (e?.kind) {
    case 'unlock':
      return {
        glyph: isOperator(e.building)
          ? operationOf(e.building).symbol
          : e.building.charAt(0).toUpperCase(),
        color: BUILDING_COLORS[e.building],
      };
    case 'value':
      return { glyph: String(step.value ?? ''), color: HUB_COLORS.rewardExtraction };
    case 'feature':
      return { glyph: e.feature === 'upgrades' ? '↑' : '◆', color: HUB_COLORS.rewardFeature };
    default:
      return { glyph: '?', color: HUB_COLORS.rewardFeature };
  }
}

/**
 * Tag on the top edge of the frame while offers wait to be chosen ("Récompense à choisir",
 * with their count): from far away, a yellow dot.
 */
function drawPendingTag(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  x: number,
  y: number,
  w: number,
  pending: number,
): void {
  const s = cam.scale;
  ctx.fillStyle = HUB_COLORS.pending;
  if (cam.zoom < LOD.buildingText) {
    const r = Math.max(3, 0.6 * s);
    ctx.beginPath();
    ctx.arc(x + w, y, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const text = pending > 1 ? t('hub.pendingCount', { n: pending }) : t('hub.pending');
  ctx.font = `700 ${0.42 * s}px ${FONT_UI}`;
  const tw = ctx.measureText(text).width + 0.7 * s;
  const th = 0.72 * s;
  const tx = x + w / 2 - tw / 2;
  roundRect(ctx, tx, y - th / 2, tw, th, th / 2);
  ctx.fill();
  ctx.fillStyle = HUB_COLORS.pendingText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + 0.03 * s);
}

/**
 * The ruled double frame of the hub (and of its satellites), `w` pixels wide, its corners
 * and lines scaled by the tile size `s`.
 */
function drawFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  s: number,
): void {
  ctx.fillStyle = HUB_COLORS.fill;
  roundRect(ctx, x, y, w, w, Math.max(2, 0.4 * s));
  ctx.fill();
  ctx.strokeStyle = HUB_COLORS.frame;
  ctx.lineWidth = Math.max(2, 0.12 * s);
  ctx.stroke();
  roundRect(ctx, x + 0.22 * s, y + 0.22 * s, w - 0.44 * s, w - 0.44 * s, Math.max(2, 0.3 * s));
  ctx.strokeStyle = HUB_COLORS.innerFrame;
  ctx.lineWidth = Math.max(1, 0.05 * s);
  ctx.stroke();
}

/** Progress bar of the level's requirement, with its palier marks (PLAN-paliers §4.3). */
function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  barX: number,
  barY: number,
  barW: number,
  barH: number,
  s: number,
): void {
  const req = state.levelRequirement;
  if (!req) return;
  const ratio = req.required > 0 ? Math.min(1, req.delivered / req.required) : 1;
  ctx.fillStyle = HUB_COLORS.barTrack;
  roundRect(ctx, barX, barY, barW, barH, barH / 2);
  ctx.fill();
  if (ratio > 0) {
    ctx.fillStyle = HUB_COLORS.barFill;
    roundRect(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2);
    ctx.fill();
  }
  // Palier marks: pink ahead, dark once passed.
  const tickW = Math.max(1, 0.06 * s);
  for (const at of levelPaliers(state)) {
    ctx.fillStyle = at <= req.delivered ? HUB_COLORS.palierTickReached : HUB_COLORS.palierTick;
    const tx = barX + (barW * at) / Math.max(1, req.required);
    ctx.fillRect(tx - tickW / 2, barY - 0.08 * s, tickW, barH + 0.16 * s);
  }
}

/**
 * Hub satellite (docs/objets/satellite.md): the hub's ruled frame on 2×2 tiles, with the
 * level's target, its count and progress bar (no level number nor reward: no room). From far
 * away, the frame alone; once the game is finished, a tick.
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
      ctx.font = `700 ${(text.length >= 4 ? 0.5 : 0.68) * s}px ${FONT_NUM}`;
      ctx.fillText(text, cx, y + 0.68 * s);
      ctx.fillStyle = HUB_COLORS.textMuted;
      ctx.font = `600 ${0.24 * s}px ${FONT_NUM}`;
      ctx.fillText(
        `${formatCompact(req.delivered)} / ${formatCompact(req.required)}`,
        cx,
        y + 1.2 * s,
      );
      const barH = 0.14 * s;
      drawProgressBar(ctx, state, x + 0.3 * s, y + 1.44 * s, w - 0.6 * s, barH, s * 0.6);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawHub(ctx: CanvasRenderingContext2D, cam: Camera, state: GameState): void {
  const s = cam.scale;
  const tl = cam.worldToScreen(HUB.x, HUB.y);
  const size = HUB.size * s;
  const inset = Math.max(1, 0.08 * s);
  const x = tl.x + inset;
  const y = tl.y + inset;
  const w = size - 2 * inset;

  drawFrame(ctx, x, y, w, s);
  const pending = state.pendingOffers.length;
  if (pending > 0) drawPendingTag(ctx, cam, x, y, w, pending);

  if (cam.zoom < LOD.buildingText) return;

  const cx = x + w / 2;
  const req = state.levelRequirement;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (!req) {
    // Game finished: free play.
    ctx.fillStyle = COLORS.text;
    ctx.font = `700 ${0.7 * s}px ${FONT_UI}`;
    ctx.fillText(t('hub.finished'), cx, y + 2.3 * s);
    ctx.fillStyle = HUB_COLORS.textMuted;
    ctx.font = `500 ${0.45 * s}px ${FONT_UI}`;
    ctx.fillText(t('hub.freePlay'), cx, y + 3.2 * s);
    return;
  }

  // Level number.
  ctx.fillStyle = HUB_COLORS.textMuted;
  ctx.font = `600 ${0.55 * s}px ${FONT_UI}`;
  ctx.fillText(t('hub.level', { n: state.level }), cx, y + 0.75 * s);

  // Target, large.
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 ${1.9 * s}px ${FONT_NUM}`;
  ctx.fillText(formatCompact(req.value), cx, y + 2.35 * s);

  // Quantity.
  ctx.fillStyle = HUB_COLORS.textMuted;
  ctx.font = `600 ${0.5 * s}px ${FONT_NUM}`;
  ctx.fillText(`${formatCompact(req.delivered)} / ${formatCompact(req.required)}`, cx, y + 3.7 * s);

  // Progress bar.
  const barX = x + 0.6 * s;
  const barW = w - 1.2 * s;
  const barY = y + 4.15 * s;
  const barH = 0.28 * s;
  drawProgressBar(ctx, state, barX, barY, barW, barH, s);

  // Next reward icon: the fil rouge card the level gives (PLAN-paliers §3.1).
  const r = 0.38 * s;
  const iy = y + w - 0.7 * s;
  ctx.fillStyle = HUB_COLORS.textMuted;
  ctx.font = `500 ${0.36 * s}px ${FONT_UI}`;
  ctx.textAlign = 'right';
  ctx.fillText(t('hub.nextReward'), cx + 0.15 * s, iy);
  const ix = cx + 0.25 * s + r;
  const icon = rewardIcon(naturalAt(offerContext(state, state.level)));
  ctx.fillStyle = icon.color;
  roundRect(ctx, ix - r, iy - r, 2 * r, 2 * r, 0.25 * r);
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.font = `700 ${0.55 * s}px ${FONT_NUM}`;
  ctx.fillText(icon.glyph, ix, iy + 0.03 * s);
}
