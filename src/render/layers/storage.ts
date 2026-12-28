import { STORAGE_CAPACITY } from '../../config/balance';
import { BUILDING_COLORS, CHALK, COLORS, FONT_NUM, HUB_COLORS } from '../../config/colors';
import { formatCompact } from '../../core/format';
import type { Building } from '../../sim/entities';
import type { Camera } from '../camera';
import { LOD } from '../lod';
import { drawPicture } from '../pictures';
import { drawnHand } from './operators';
import { chalkSquare, shade, tileSeed } from '../chalk';
import { roundRect } from '../shapes';

/** Storage (PLAN §6.3): a grey 3×3 block coloured in chalk, stored value, fill bar and count. */
export function drawStorage(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Building,
  settled = true,
): void {
  const s = cam.scale;
  const p = cam.worldToScreen(b.x, b.y);
  const hand = drawnHand(b.x, b.y);
  drawPicture(ctx, cam, settled, {
    key: `storage|${hand}`,
    x: b.x,
    y: b.y,
    w: 3,
    h: 3,
    pad: 0.25,
    paint: (c, local) => {
      const ls = local.scale;
      const at = local.worldToScreen(0.1, 0.1);
      const base = BUILDING_COLORS.storage;
      chalkSquare(
        c,
        at.x,
        at.y,
        2.8 * ls,
        tileSeed(hand * 64, 0),
        { wash: base, hatch: shade(base, -0.25), outline: shade(base, 0.5) },
        { hatch: Math.max(1, 0.09 * ls), outline: Math.max(1.5, 0.09 * ls) },
      );
    },
  });
  if (cam.zoom < LOD.buildingText) return;
  const capacity = STORAGE_CAPACITY;

  const count = b.storeCount ?? 0;
  const cx = p.x + 1.5 * s;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = count > 0 ? COLORS.text : CHALK.markFaint;
  ctx.font = `700 ${0.85 * s}px ${FONT_NUM}`;
  ctx.fillText(
    count > 0 && b.storeValue != null ? formatCompact(b.storeValue) : '—',
    cx,
    p.y + 1.2 * s,
  );

  // Fill bar and count.
  const barX = p.x + 0.55 * s;
  const barW = 1.9 * s;
  const barY = p.y + 1.95 * s;
  const barH = 0.16 * s;
  ctx.fillStyle = HUB_COLORS.barTrack;
  roundRect(ctx, barX, barY, barW, barH, barH / 2);
  ctx.fill();
  if (count > 0) {
    ctx.fillStyle = HUB_COLORS.barFill;
    roundRect(
      ctx,
      barX,
      barY,
      Math.max(barH, (barW * Math.min(count, capacity)) / capacity),
      barH,
      barH / 2,
    );
    ctx.fill();
  }
  ctx.fillStyle = HUB_COLORS.textMuted;
  ctx.font = `600 ${0.3 * s}px ${FONT_NUM}`;
  ctx.fillText(`${formatCompact(count)} / ${formatCompact(capacity)}`, cx, p.y + 2.4 * s);
}
