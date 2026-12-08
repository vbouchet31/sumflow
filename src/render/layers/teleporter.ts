/**
 * Téléporteur drawing (docs/objets/teleporter.md): a chalk spiral in a round, pastel chalk per
 * pair. Both ends are the same spiral turned the other way; which one takes in and which gives
 * out is read from the belts that reach it or leave it. The dotted line joins the two ends of
 * a selected pair.
 */
import type { TeleporterType } from '../../config/buildings';
import { BELT_COLORS, COLORS, FONT_NUM, PORT_MARK } from '../../config/colors';
import { TELEPORTER_TILE_RADIUS, teleporterColor } from '../../config/teleporter';
import type { Camera } from '../camera';
import { dropPath } from '../chalk';
import { LOD } from '../lod';

const TAU = Math.PI * 2;

/** Chalk of the spiral: that of the belt chevrons, whatever the pair. */
const SPIRAL_CHALK = BELT_COLORS.chevron;
/** The brighter dashes that run along the spiral, and the pulse when an item goes through. */
const STREAK_CHALK = 'rgba(242, 239, 230, 0.95)';

export interface PieceOptions {
  /** Opacity of the whole piece (ghosts). */
  alpha?: number;
  /** Draw the pair number (the map does it from the first level of detail). */
  digit?: boolean;
  /**
   * Draw the four port drops on the ring (issue 97): dark and pointing in on a start, light
   * and pointing out on an arrival. Default true; the map leaves them out far zoomed out.
   */
  marks?: boolean;
  /** Wash over the piece, for a ghost that cannot be placed. */
  tint?: string;
  /**
   * Time in seconds: the spiral then shows chalk drawn in toward its heart (start) or out of
   * it (arrival), as if the numbers were sucked in. Absent = still (ghosts, reduced motion).
   */
  time?: number;
  /** 1 just after an item went through, down to 0: a ring closes in (start) or opens (arrival). */
  flash?: number;
}

/** Spiral of a piece centred on the origin, turning inward (start) or outward (arrival). */
function spiralPath(ctx: CanvasRenderingContext2D, r: number, role: TeleporterType): void {
  const turns = 2.1;
  const steps = 56;
  const dir = role === 'tele-in' ? 1 : -1;
  const r0 = r * 0.1;
  const r1 = r * 0.78;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // The start's spiral winds in toward the centre, the arrival's winds out from it.
    const rad = role === 'tele-in' ? r1 - (r1 - r0) * t : r0 + (r1 - r0) * t;
    const a = dir * t * turns * TAU - Math.PI / 2;
    const x = rad * Math.cos(a);
    const y = rad * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

/**
 * One piece centred on `(cx, cy)`, `r` pixels of radius: a dark disc, an outer ring, the
 * spiral, and a filled (start) or hollow (arrival) heart. `pair` is 0-based.
 */
export function drawTeleporterPiece(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  role: TeleporterType,
  pair: number,
  opts: PieceOptions = {},
): void {
  const color = teleporterColor(pair);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, TAU);
  ctx.fill();
  // The pair's chalk is the ring and the badge; the spiral itself is plain white chalk, so a
  // piece is never taken for a coloured item.
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = SPIRAL_CHALK;
  ctx.lineWidth = Math.max(1.5, r * 0.1);
  spiralPath(ctx, r * 0.95, role);
  ctx.stroke();
  if (opts.time !== undefined) {
    // Brighter dashes run along the same line: toward the heart for the start, away from it
    // for the arrival (the path is drawn in that direction), which sucks the numbers in.
    ctx.strokeStyle = STREAK_CHALK;
    ctx.setLineDash([r * 0.8, r * 1.9]);
    ctx.lineDashOffset = -opts.time * r * 1.8;
    spiralPath(ctx, r * 0.95, role);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // The heart: solid for the start, an open ring for the arrival.
  const flash = opts.flash ?? 0;
  const heart = r * (0.17 + 0.1 * flash);
  ctx.beginPath();
  ctx.arc(0, 0, heart, 0, TAU);
  if (role === 'tele-in') {
    ctx.fillStyle = flash > 0 ? STREAK_CHALK : SPIRAL_CHALK;
    ctx.fill();
  } else {
    ctx.fillStyle = COLORS.background;
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    ctx.strokeStyle = flash > 0 ? STREAK_CHALK : SPIRAL_CHALK;
    ctx.stroke();
  }
  if (flash > 0) {
    // An item just went through: a ring closes in on the start, opens out from the arrival.
    ctx.globalAlpha = (opts.alpha ?? 1) * flash;
    ctx.strokeStyle = STREAK_CHALK;
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath();
    ctx.arc(0, 0, r * (role === 'tele-in' ? 0.45 + 0.75 * flash : 1.25 - 0.75 * flash), 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = opts.alpha ?? 1;
  }
  if (opts.marks !== false) drawPortDrops(ctx, r, role);
  if (opts.digit) {
    // The pair number on a small pastel badge, so the colour is never the only cue.
    const br = r * 0.32;
    const bx = r * 0.62;
    const by = r * 0.62;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1f2a24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${br * 1.5}px ${FONT_NUM}`;
    ctx.fillText(String(pair + 1), bx, by + br * 0.08);
  }
  if (opts.tint) {
    ctx.fillStyle = opts.tint;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Port drops of a piece, in units of its radius `r`: one per face, on the ring. A start's
 * drops sit on the ring and point at the heart; an arrival's sit just inside it and point
 * out, their tips at the tile's edge.
 */
const PIECE_DROP = { r: 0.22, tip: 1.75, inAt: 0.9, outAt: 0.78 } as const;

/** The four drops of a piece centred on the origin (the context is already translated). */
function drawPortDrops(ctx: CanvasRenderingContext2D, r: number, role: TeleporterType): void {
  const input = role === 'tele-in';
  const at = (input ? PIECE_DROP.inAt : PIECE_DROP.outAt) * r;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    dropPath(
      ctx,
      Math.cos(a) * at,
      Math.sin(a) * at,
      PIECE_DROP.r * r,
      input ? a + Math.PI : a,
      PIECE_DROP.tip,
    );
    ctx.fillStyle = input ? PORT_MARK.inFill : PORT_MARK.outFill;
    ctx.fill();
    ctx.strokeStyle = input ? PORT_MARK.inRim : PORT_MARK.outRim;
    ctx.lineWidth = Math.max(0.8, r * 0.05);
    ctx.stroke();
  }
}

/** A téléporteur piece of the map, one tile wide, at tile `(x, y)`. */
export function drawTeleporterTile(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  type: TeleporterType,
  x: number,
  y: number,
  pair: number,
  opts: PieceOptions = {},
): void {
  const s = cam.scale;
  const p = cam.worldToScreen(x, y);
  drawTeleporterPiece(ctx, p.x + s / 2, p.y + s / 2, s * TELEPORTER_TILE_RADIUS, type, pair, {
    ...opts,
    digit: opts.digit ?? cam.zoom >= LOD.buildingText,
    marks: opts.marks ?? cam.zoom >= LOD.depositText,
  });
}

/** Part of the segment `a`→`b` inside `[x0, x1] × [y0, y1]` (Liang–Barsky), or null. */
function clipSegment(
  a: { x: number; y: number },
  b: { x: number; y: number },
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { from: { x: number; y: number }; to: { x: number; y: number }; tTo: number } | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        t0 = Math.max(t0, r);
      } else {
        if (r < t0) return null;
        t1 = Math.min(t1, r);
      }
    }
  }
  return {
    from: { x: a.x + dx * t0, y: a.y + dy * t0 },
    to: { x: a.x + dx * t1, y: a.y + dy * t1 },
    tTo: t1,
  };
}

export interface LinkOptions {
  /** Opacity of the line. */
  alpha?: number;
  /** Time in ms, for the dots that run from the start to the arrival; absent = still. */
  nowMs?: number;
}

/**
 * Dotted line from the start to the arrival, in the pair's chalk: round dots running from the
 * start toward the arrival (still with reduced motion), small chevrons that show the way. When
 * the arrival is off screen, a marker with its pair number sits where the line leaves the view
 * and tells where to look.
 */
export function drawTeleporterLink(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  from: { x: number; y: number },
  to: { x: number; y: number },
  pair: number,
  opts: LinkOptions = {},
): void {
  const s = cam.scale;
  const color = teleporterColor(pair);
  const a = cam.worldToScreen(from.x, from.y);
  const b = cam.worldToScreen(to.x, to.y);
  const pa = { x: a.x + s / 2, y: a.y + s / 2 };
  const pb = { x: b.x + s / 2, y: b.y + s / 2 };
  const len = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  if (len < 1) return;
  const ux = (pb.x - pa.x) / len;
  const uy = (pb.y - pa.y) / len;
  // Start and end on the rim of the two pieces.
  const rim = Math.min(s * 0.55, len / 2);
  const sa = { x: pa.x + ux * rim, y: pa.y + uy * rim };
  const sb = { x: pb.x - ux * rim, y: pb.y - uy * rim };
  // Only what is on screen is drawn: a far arrival would otherwise mean thousands of dots.
  const pad = 40;
  const seg = clipSegment(sa, sb, -pad, -pad, cam.viewW + pad, cam.viewH + pad);
  if (!seg) return;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 0.95;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const dot = Math.max(2.2, s * 0.085);
  const gap = Math.max(8, s * 0.34);
  ctx.lineWidth = dot;
  ctx.setLineDash([0.01, gap]);
  // The dots move along the line, from the start toward the arrival.
  const run = opts.nowMs === undefined ? 0 : (opts.nowMs / 1000) * gap * 1.4;
  // The pattern starts at the visible end: keep it tied to the real start so it does not slide
  // when the view clips the line differently.
  const clipped = Math.hypot(seg.from.x - sa.x, seg.from.y - sa.y);
  ctx.lineDashOffset = -(run - clipped);
  ctx.beginPath();
  ctx.moveTo(seg.from.x, seg.from.y);
  ctx.lineTo(seg.to.x, seg.to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Chevrons that show the way, evenly spread along the whole line.
  const total = Math.hypot(sb.x - sa.x, sb.y - sa.y);
  const count = Math.max(1, Math.min(8, Math.floor(total / 150)));
  const ch = Math.max(4, s * 0.16);
  ctx.lineWidth = Math.max(2, s * 0.075);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const px = sa.x + (sb.x - sa.x) * t;
    const py = sa.y + (sb.y - sa.y) * t;
    if (px < 0 || py < 0 || px > cam.viewW || py > cam.viewH) continue;
    ctx.beginPath();
    ctx.moveTo(px - ux * ch - uy * ch * 0.8, py - uy * ch + ux * ch * 0.8);
    ctx.lineTo(px + ux * ch * 0.6, py + uy * ch * 0.6);
    ctx.lineTo(px - ux * ch + uy * ch * 0.8, py - uy * ch - ux * ch * 0.8);
    ctx.stroke();
  }
  // The arrival is off screen: a marker at the edge, pointing to it.
  if (seg.tTo < 0.999) {
    const m = 26;
    const edge = clipSegment(sa, sb, m, m, cam.viewW - m, cam.viewH - m);
    const e = edge?.to ?? seg.to;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#26332b';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 15, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15px ${FONT_NUM}`;
    ctx.fillText(String(pair + 1), e.x, e.y + 1);
    // A little arrowhead on the rim, toward the arrival.
    const tipX = e.x + ux * 22;
    const tipY = e.y + uy * 22;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - ux * 8 - uy * 6, tipY - uy * 8 + ux * 6);
    ctx.lineTo(tipX - ux * 8 + uy * 6, tipY - uy * 8 - ux * 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
