import { AREA_COLORS, COLORS, GHOST_COLORS, LINE_TINTS } from '../../config/colors';
import { drawBuilding } from './buildings';
import { editionGradient } from '../editions';
import { drawBuildingEdition } from '../gradeMark';
import { DX, DY } from '../../core/grid';
import type { Ghost } from '../../build/tools';
import { buildingSize, isOperator } from '../../sim/entities';
import { drawOperator } from './operators';
import { BUILDINGS, isBeaconType, isTeleporter } from '../../config/buildings';
import { drawTeleporterLink, drawTeleporterTile } from './teleporter';
import type { Camera } from '../camera';
import type { GameState } from '../../sim/state';
import { beaconCentre, beaconRadius } from '../../sim/beacon';
import { beaconChalk, drawBeaconZone, drawPulsar } from './beacon';
import { drawVeinShape } from './vein';
import { drawBurnerTile } from './burner';

/** Construction ghosts (PLAN §10.2 layer 7): green new, orange replace, red impossible. */
export function drawGhosts(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  ghost: Ghost,
  state?: GameState,
): void {
  const s = cam.scale;
  // What is being moved away is wiped from the board, faintly.
  if (ghost.fade && ghost.fade.length > 0) {
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = COLORS.background;
    for (const r of ghost.fade) {
      const p = cam.worldToScreen(r.x0, r.y0);
      ctx.fillRect(p.x, p.y, (r.x1 - r.x0 + 1) * s, (r.y1 - r.y0 + 1) * s);
    }
    ctx.restore();
  }
  // Moving a building: the belts each line keeps, faintly in the line's tint.
  for (const t of ghost.tints ?? []) {
    const p = cam.worldToScreen(t.x, t.y);
    ctx.fillStyle = lineTint(t.line, 0.3);
    ctx.fillRect(p.x + 1, p.y + 1, s - 2, s - 2);
  }
  for (const t of ghost.belts) {
    const p = cam.worldToScreen(t.x, t.y);
    ctx.fillStyle =
      t.line !== undefined && t.status !== 'blocked'
        ? lineTint(t.line, 0.55)
        : t.status === 'blocked'
          ? GHOST_COLORS.blocked
          : t.status === 'tunnel' || t.mouth
            ? GHOST_COLORS.tunnel
            : t.status === 'new'
              ? GHOST_COLORS.new
              : t.status === 'bridge'
                ? GHOST_COLORS.bridge
                : GHOST_COLORS.replace;
    if (t.status === 'tunnel') {
      // Under an object (docs/obstacles/tunnel-visuels.html): a dashed outline, the object
      // shows through.
      ctx.save();
      ctx.strokeStyle = GHOST_COLORS.tunnelLine;
      ctx.lineWidth = Math.max(1.5, 0.07 * s);
      ctx.setLineDash([0.14 * s, 0.1 * s]);
      ctx.strokeRect(p.x + 0.12 * s, p.y + 0.12 * s, s * 0.76, s * 0.76);
      ctx.restore();
    } else ctx.fillRect(p.x + 1, p.y + 1, s - 2, s - 2);
    if (t.status === 'blocked') continue;
    // Arrow toward the output.
    const cx = p.x + s / 2;
    const cy = p.y + s / 2;
    const fx = DX[t.dir];
    const fy = DY[t.dir];
    ctx.strokeStyle = COLORS.text;
    ctx.lineWidth = Math.max(1, 0.08 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - fx * 0.25 * s, cy - fy * 0.25 * s);
    ctx.lineTo(cx + fx * 0.25 * s, cy + fy * 0.25 * s);
    ctx.moveTo(
      cx + fx * 0.25 * s - fy * 0.15 * s - fx * 0.15 * s,
      cy + fy * 0.25 * s + fx * 0.15 * s - fy * 0.15 * s,
    );
    ctx.lineTo(cx + fx * 0.25 * s, cy + fy * 0.25 * s);
    ctx.lineTo(
      cx + fx * 0.25 * s + fy * 0.15 * s - fx * 0.15 * s,
      cy + fy * 0.25 * s - fx * 0.15 * s - fy * 0.15 * s,
    );
    ctx.stroke();
  }
  // Téléporteur tool: the dotted line from the start put down to the cursor, under the pieces.
  if (ghost.link)
    drawTeleporterLink(ctx, cam, ghost.link.from, ghost.link.to, ghost.link.pair, { alpha: 0.7 });
  for (const g of ghost.buildings) {
    if (isBeaconType(g.type)) {
      // Balise (docs/objets/beacon.md): its exact zone, then the pulsar, number and badge.
      const c = beaconCentre(g);
      if (g.ok) drawBeaconZone(ctx, cam, c.x, c.y, beaconChalk(g.edition, true), beaconRadius(g));
      const p = cam.worldToScreen(g.x, g.y);
      drawPulsar(ctx, p.x, p.y, BUILDINGS[g.type].w * s, {
        big: g.type === 'big-beacon',
        lit: true,
        edition: g.edition,
        fuel: g.fuel,
        index: g.beacon,
        alpha: g.ok ? 0.85 : 0.5,
        ...(g.ok ? {} : { tint: GHOST_COLORS.blocked }),
      });
      continue;
    }
    if (g.type === 'vein') {
      // Filon éphémère (docs/objets/ephemeral-vein.md): the vein and its number, not fading yet.
      const p = cam.worldToScreen(g.x, g.y);
      drawVeinShape(ctx, p.x, p.y, 3 * s, {
        value: g.value,
        alpha: g.ok ? 0.8 : 0.5,
        ...(g.ok ? {} : { tint: GHOST_COLORS.blocked }),
      });
      continue;
    }
    if (g.type === 'burner') {
      // Brûleur (docs/objets/burner.md): its flame, translucent.
      const p = cam.worldToScreen(g.x, g.y);
      drawBurnerTile(ctx, p.x, p.y, s, {
        alpha: g.ok ? 0.85 : 0.5,
        ...(g.ok ? {} : { tint: GHOST_COLORS.blocked }),
      });
      continue;
    }
    if (isTeleporter(g.type)) {
      drawTeleporterTile(ctx, cam, g.type, g.x, g.y, g.pair ?? 0, {
        alpha: g.ok ? 0.85 : 0.5,
        ...(g.ok ? {} : { tint: GHOST_COLORS.blocked }),
      });
      continue;
    }
    if (isOperator(g.type) || g.type === 'sorter') {
      // Real look, translucent, so ports and letters are visible before placing.
      const mirror = g.mirror === true;
      drawOperator(ctx, cam, g.type, g.x, g.y, g.rot, {
        alpha: g.ok ? 0.75 : 0.35,
        mirror,
      });
      if (!g.ok) {
        drawOperator(ctx, cam, g.type, g.x, g.y, g.rot, { tint: GHOST_COLORS.blocked, mirror });
      }
      continue;
    }
    const size = buildingSize(g.type, g.rot);
    const p = cam.worldToScreen(g.x, g.y);
    ctx.fillStyle = g.ok ? GHOST_COLORS.new : GHOST_COLORS.blocked;
    if (g.ok && g.edition) {
      // A storage being moved keeps its edition: its ghost is washed in that chalk.
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = editionGradient(ctx, g.edition, p.x, p.y, size.w * s, size.h * s);
    }
    ctx.beginPath();
    ctx.roundRect(
      p.x + 0.1 * s,
      p.y + 0.1 * s,
      size.w * s - 0.2 * s,
      size.h * s - 0.2 * s,
      0.4 * s,
    );
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // A building in an edition keeps its outline while it is placed or moved.
  ctx.globalAlpha = 0.85;
  for (const g of ghost.buildings) {
    if (g.ok && g.edition) drawBuildingEdition(ctx, cam, g, g.edition);
  }
  ctx.globalAlpha = 1;
  // Edition tool: the hovered building drawn again over itself, with its new outline.
  if (ghost.preview) {
    drawBuilding(ctx, cam, ghost.preview, 0, undefined, state);
    if (ghost.preview.edition) drawBuildingEdition(ctx, cam, ghost.preview, ghost.preview.edition);
  }
  if (ghost.area) {
    const { rect, kind } = ghost.area;
    const p = cam.worldToScreen(rect.x0, rect.y0);
    const w = (rect.x1 - rect.x0 + 1) * s;
    const h = (rect.y1 - rect.y0 + 1) * s;
    const color = AREA_COLORS[kind];
    ctx.fillStyle = color.fill;
    ctx.fillRect(p.x, p.y, w, h);
    ctx.strokeStyle = color.stroke;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(p.x + 1, p.y + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    if (kind === 'select') {
      // Handles: each corner can be dragged (smaller on a zone of a few pixels).
      const r = Math.min(6, w / 4, h / 4);
      ctx.fillStyle = color.stroke;
      for (const [x, y] of [
        [p.x + 1, p.y + 1],
        [p.x + w - 1, p.y + 1],
        [p.x + 1, p.y + h - 1],
        [p.x + w - 1, p.y + h - 1],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (ghost.demolish) {
    const p = cam.worldToScreen(ghost.demolish.x, ghost.demolish.y);
    ctx.fillStyle = GHOST_COLORS.demolish;
    ctx.fillRect(p.x, p.y, s, s);
  }
}

/** Tint of belt line `line` at opacity `alpha`. */
function lineTint(line: number, alpha: number): string {
  const [r, g, b] = LINE_TINTS[line % LINE_TINTS.length] ?? [175, 175, 175];
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
