import { BUILDINGS, type BuildingType, isBeaconType, isSpecial } from '../config/buildings';
import type { SpecialEdition } from '../config/cards';
import {
  BELT_COLORS,
  BUILDING_COLORS,
  CHALK,
  COLORS,
  FONT_NUM,
  HUB_COLORS,
  OBSTACLE_EDGE,
  OBSTACLE_INK,
  OBSTACLE_PAINT,
  SPECIAL_ORNAMENT,
} from '../config/colors';
import type { Rot } from '../core/grid';
import { buildingSize, OPERATOR_TYPES, type OperatorType } from '../sim/entities';
import type { Camera } from './camera';
import { chalkLine, chalkSquare, hatchRect, shade } from './chalk';
import { drawGradeMark, GRADE_OUT, GRADE_RADIUS, gradeCentre } from './gradeMark';
import { drawEraser } from './eraserArt';
import { teleporterColor } from '../config/teleporter';
import { drawTeleporterPiece } from './layers/teleporter';
import { drawPulsar } from './layers/beacon';
import { drawBurnerTile } from './layers/burner';
import { centreSymbol, type DrawnOperator, drawOperator, drawPortDrop } from './layers/operators';
import { portMarks, symbolAnchor } from './portMarks';

/** Tools drawn as a picture of what they build in the build bar (special buildings too). */
export type IconTool =
  | 'belt'
  | 'extractor'
  | OperatorType
  | 'storage'
  | 'bridge'
  | 'tunnel'
  | 'priority'
  | 'sorter'
  | 'satellite'
  | 'burner'
  | 'teleporter'
  | 'beacon'
  | 'clear';

/** Drawn like an operator (chalk tiles, port letters, symbol): the Trieur too. */
const OPERATORS: readonly string[] = [...OPERATOR_TYPES, 'sorter'];

export function isIconTool(tool: string): tool is IconTool {
  return (
    OPERATORS.includes(tool) ||
    tool === 'belt' ||
    tool === 'extractor' ||
    tool === 'storage' ||
    tool === 'satellite' ||
    tool === 'burner' ||
    tool === 'teleporter' ||
    tool === 'beacon' ||
    tool === 'bridge' ||
    tool === 'tunnel' ||
    tool === 'priority' ||
    tool === 'clear'
  );
}

/** The picture turns with the build rotation. */
export function iconRotates(tool: IconTool): boolean {
  return OPERATORS.includes(tool) || tool === 'belt' || tool === 'bridge' || tool === 'tunnel';
}

/** The picture moves (belt chevrons): redraw it every frame. */
export function iconAnimated(tool: IconTool): boolean {
  return tool === 'belt' || tool === 'bridge' || tool === 'tunnel';
}

/** Seconds for a chevron to move one step along a belt icon. */
const CHEVRON_PERIOD_S = 0.7;

/**
 * Draw `tool` as it will be built, facing `rot`, in a `size` × `size` square at the origin
 * of `ctx` (CSS pixels). The square never changes with the rotation: a 3 × 1 multiplier
 * turned upright stays in the same slot. `time` (seconds) moves the belt chevrons. A
 * building in an `edition` keeps its colours and gets its grade, as on the map.
 */
export function drawToolIcon(
  ctx: CanvasRenderingContext2D,
  tool: IconTool,
  rot: Rot,
  size: number,
  time = 0,
  edition?: SpecialEdition,
  /** Balise: a Grande (docs/objets/big-beacon.md). */
  big = false,
): void {
  ctx.clearRect(0, 0, size, size);
  const phase = (time / CHEVRON_PERIOD_S) % 1;
  if (tool === 'belt') drawBelt(ctx, rot, size, phase);
  else if (tool === 'bridge') drawBridge(ctx, rot, size, phase);
  else if (tool === 'tunnel') drawTunnel(ctx, rot, size, phase);
  else if (tool === 'extractor') drawExtractor(ctx, size);
  else if (tool === 'storage') drawStorage(ctx, size);
  else if (tool === 'priority') drawPriority(ctx, size);
  // Tampon (docs/objets/eraser.md).
  else if (tool === 'clear') drawEraser(ctx, size);
  else if (tool === 'satellite') drawSatellite(ctx, size);
  // Brûleur (docs/objets/burner.md): its flame, still.
  else if (tool === 'burner') drawBurnerTile(ctx, 1, 1, size - 2);
  else if (tool === 'teleporter') drawTeleporterIcon(ctx, size);
  // Balise (docs/objets/beacon.md): its pulsar, lit, with fixed rings.
  else if (tool === 'beacon')
    drawPulsar(ctx, 1, 1, size - 2, { lit: true, edition, text: false, big });
  else drawOperatorIcon(ctx, tool, rot, size);
  if (edition) drawIconGrade(ctx, tool as BuildingType, rot, size, edition);
}

/**
 * The grade of an edition at the corner of a building's picture, kept inside the picture. On
 * the left for a balise too, unless the picture shows its `numbered` badge there.
 */
export function drawIconGrade(
  ctx: CanvasRenderingContext2D,
  type: BuildingType,
  rot: Rot,
  size: number,
  edition: SpecialEdition,
  numbered = false,
): void {
  const box = buildingSize(type, rot);
  const s = (size - 2) / Math.max(box.w, box.h);
  const r = Math.max(GRADE_RADIUS * s, size * 0.2);
  const c =
    isBeaconType(type) && !numbered
      ? { x: -GRADE_OUT, y: -GRADE_OUT }
      : gradeCentre({ type, x: 0, y: 0, rot });
  const inside = (v: number): number => Math.min(size - r * 1.1, Math.max(r * 1.1, v));
  drawGradeMark(
    ctx,
    edition,
    inside((size - box.w * s) / 2 + c.x * s),
    inside((size - box.h * s) / 2 + c.y * s),
    r,
  );
}

/** A camera that maps tile `(0, 0)` to `(ox, oy)` with `s` pixels per tile. */
function iconCamera(s: number, ox: number, oy: number): Camera {
  return {
    scale: s,
    // Below every level of detail: the operator layer draws its chalk tiles only.
    zoom: 0,
    viewW: Infinity,
    viewH: Infinity,
    worldToScreen: (x: number, y: number) => ({ x: ox + x * s, y: oy + y * s }),
  } as unknown as Camera;
}

/**
 * Operator: its chalk tiles as on the map, then port drops, letters and symbol sized for the
 * bar (the map sizes would be unreadable at a few pixels per tile). Letters stay upright.
 */
/** Where the Copieur's band of light stands on its pictures (card, build bar). */
const COPIER_ICON_SCAN = 0.42;

function drawOperatorIcon(
  ctx: CanvasRenderingContext2D,
  type: DrawnOperator,
  rot: Rot,
  size: number,
): void {
  const def = BUILDINGS[type];
  const pad = 1;
  // The longest side fills the slot, whatever the rotation.
  const s = (size - 2 * pad) / Math.max(def.w, def.h);
  const box = buildingSize(type, rot);
  const ox = (size - box.w * s) / 2;
  const oy = (size - box.h * s) / 2;
  drawOperator(ctx, iconCamera(s, ox, oy), type, 0, 0, rot, {
    // Copieur (docs/objets/copier.md): its band of light, still, half-way down.
    ...(type === 'copier' ? { scan: COPIER_ICON_SCAN } : {}),
  });

  const at = (x: number, y: number): { x: number; y: number } => ({ x: ox + x * s, y: oy + y * s });
  // The symbol where the map puts it: box centre, or the output tile of an L shape.
  const anchor = symbolAnchor(type, rot);
  const centre = at(anchor.x, anchor.y);
  const marks = portMarks(type, rot);
  const onOutput = marks.some((m) => m.size === 'symbol');
  // Port drops as on the map, a little larger so they read at the bar's size.
  const drops = (symbol: boolean): void => {
    for (const m of marks) {
      if ((m.size === 'symbol') !== symbol) continue;
      const c = at(m.x, m.y);
      const r = Math.max(ICON_DROP[m.size].min, ICON_DROP[m.size].k * s);
      drawPortDrop(ctx, c.x, c.y, m, r, {
        rim: Math.max(0.8, 0.04 * s),
        font: m.letter === null ? 0 : Math.max(7, 0.4 * s),
      });
    }
  };
  drops(false);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.arc(
    centre.x,
    centre.y,
    onOutput ? Math.max(4.5, 0.3 * s) : Math.max(6, 0.4 * s),
    0,
    Math.PI * 2,
  );
  ctx.fill();
  if (isSpecial(type)) {
    // The ring of a special building's symbol, as on the map.
    ctx.strokeStyle = SPECIAL_ORNAMENT;
    ctx.lineWidth = Math.max(1, 0.06 * s);
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, Math.max(7.5, 0.5 * s), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (onOutput) drops(true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 ${onOutput ? Math.max(9, 0.54 * s) : Math.max(11, 0.66 * s)}px ${FONT_NUM}`;
  ctx.fillText(centreSymbol(type), centre.x, centre.y + 1);
}

/** Port drop radius on a bar picture: `k` × the tile size, `min` pixels at least. */
const ICON_DROP = {
  letter: { k: 0.28, min: 5 },
  plain: { k: 0.2, min: 3.5 },
  symbol: { k: 0.17, min: 2.6 },
} as const;

/** Notches on the 12 outer faces of a 3 × 3 block, as on an extractor. */
function outerNotches(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const inset = 0.1 * s;
  const len = 0.36 * s;
  const th = Math.max(1, 0.1 * s);
  ctx.fillStyle = CHALK.markFaint;
  for (let i = 0; i < 3; i++) {
    const mid = (i + 0.5) * s;
    ctx.fillRect(x + mid - len / 2, y + inset, len, th);
    ctx.fillRect(x + mid - len / 2, y + 3 * s - inset - th, len, th);
    ctx.fillRect(x + inset, y + mid - len / 2, th, len);
    ctx.fillRect(x + 3 * s - inset - th, y + mid - len / 2, th, len);
  }
}

/** Extractor: the plain extractor chalk (no value yet), its notches and an `n`. */
function drawExtractor(ctx: CanvasRenderingContext2D, size: number): void {
  const s = (size - 2) / 3;
  const base = BUILDING_COLORS.extractor;
  const inset = 0.1 * s;
  chalkSquare(
    ctx,
    1 + inset,
    1 + inset,
    3 * s - 2 * inset,
    7,
    { wash: base, hatch: shade(base, 0.35), outline: shade(base, 0.65) },
    { hatch: Math.max(1, 0.09 * s), outline: Math.max(1.5, 0.12 * s) },
  );
  outerNotches(ctx, 1, 1, s);
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${1.2 * s}px ${FONT_NUM}`;
  ctx.fillText('n', size / 2, size / 2 + 1);
}

/** Storage: the grey block with a few items above a half-full bar. */
function drawStorage(ctx: CanvasRenderingContext2D, size: number): void {
  const s = (size - 2) / 3;
  const base = BUILDING_COLORS.storage;
  const inset = 0.1 * s;
  chalkSquare(
    ctx,
    1 + inset,
    1 + inset,
    3 * s - 2 * inset,
    11,
    { wash: base, hatch: shade(base, -0.25), outline: shade(base, 0.5) },
    { hatch: Math.max(1, 0.09 * s), outline: Math.max(1.5, 0.12 * s) },
  );
  ctx.fillStyle = COLORS.text;
  const r = 0.2 * s;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(1 + (0.95 + i * 0.55) * s, 1 + 1.15 * s, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const bx = 1 + 0.55 * s;
  const bw = 1.9 * s;
  const by = 1 + 1.75 * s;
  const bh = 0.3 * s;
  ctx.fillStyle = HUB_COLORS.barTrack;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, bh / 2);
  ctx.fill();
  ctx.fillStyle = HUB_COLORS.barFill;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw * 0.55, bh, bh / 2);
  ctx.fill();
}

/**
 * Téléporteur: a start and an arrival, the first pair's chalk, joined by a dotted line. The
 * start sits low on the left, the arrival high on the right.
 */
function drawTeleporterIcon(ctx: CanvasRenderingContext2D, size: number): void {
  const r = size * 0.27;
  const a = { x: r + 1, y: size - r - 1 };
  const b = { x: size - r - 1, y: r + 1 };
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  ctx.save();
  ctx.strokeStyle = teleporterColor(0);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.4, size * 0.06);
  ctx.setLineDash([0.01, size * 0.12]);
  ctx.beginPath();
  ctx.moveTo(a.x + ux * r * 1.05, a.y + uy * r * 1.05);
  ctx.lineTo(b.x - ux * r * 1.05, b.y - uy * r * 1.05);
  ctx.stroke();
  ctx.restore();
  drawTeleporterPiece(ctx, a.x, a.y, r, 'tele-in', 0);
  drawTeleporterPiece(ctx, b.x, b.y, r, 'tele-out', 0);
}

/**
 * Hub satellite: the hub's ruled frame in small (sharp corners, the outer lines running past
 * them, a yellow inner line) with a half-full hatched bar inside.
 */
function drawSatellite(ctx: CanvasRenderingContext2D, size: number): void {
  const o = size * 0.06;
  const x = 1 + o;
  const w = size - 2 * x;
  ctx.fillStyle = HUB_COLORS.fill;
  ctx.fillRect(x, x, w, w);
  ctx.strokeStyle = HUB_COLORS.frame;
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const at of [x, x + w]) {
    ctx.moveTo(x - o, at);
    ctx.lineTo(x + w + o, at);
    ctx.moveTo(at, x - o);
    ctx.lineTo(at, x + w + o);
  }
  ctx.stroke();
  const i = size * 0.08;
  ctx.strokeStyle = HUB_COLORS.innerFrame;
  ctx.lineWidth = Math.max(1, size * 0.025);
  ctx.strokeRect(x + i, x + i, w - 2 * i, w - 2 * i);
  const bx = x + w * 0.2;
  const bw = w * 0.6;
  const bh = Math.max(3, w * 0.16);
  const by = x + w / 2 - bh / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw * 0.55, bh);
  ctx.clip();
  hatchRect(ctx, bx, by, bw, bh, 0x4855, HUB_COLORS.barFill, Math.max(1, size * 0.03));
  ctx.restore();
  ctx.strokeStyle = HUB_COLORS.barLine;
  ctx.lineWidth = Math.max(1, size * 0.025);
  ctx.strokeRect(bx, by, bw, bh);
}

function drawPriority(ctx: CanvasRenderingContext2D, size: number): void {
  const r = size * 0.26;
  const c = size / 2;
  ctx.fillStyle = BELT_COLORS.priority;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.lineTo(c + r, c);
  ctx.lineTo(c, c + r);
  ctx.lineTo(c - r, c);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

const RAIL = 'rgba(242, 239, 230, 0.75)';
const CHEVRON = 'rgba(242, 239, 230, 0.95)';

/**
 * Chevrons along +x from `x0` to `x1`, half-height `h`, `step` apart, shifted by `phase`
 * (0..1 of a step). Clipped to the lane, so they slide in and out at its ends.
 */
function chevrons(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  h: number,
  step: number,
  phase: number,
  lw: number,
  seed: number,
  color = CHEVRON,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, -h * 1.6, x1 - x0, h * 3.2);
  ctx.clip();
  const w = h * 1.05;
  for (let i = -1, x = x0 + phase * step - step; x < x1 + step; i++, x += step) {
    chalkLine(ctx, x, -h, x + w, 0, seed + i * 2, color, lw);
    chalkLine(ctx, x + w, 0, x, h, seed + i * 2 + 1, color, lw);
  }
  ctx.restore();
}

/** Belt: two rails and chevrons moving in the direction the belt will carry items. */
function drawBelt(ctx: CanvasRenderingContext2D, rot: Rot, size: number, phase: number): void {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  // Rotation 0 carries East, then clockwise (as the belt tool).
  ctx.rotate((rot * Math.PI) / 2);
  const half = size / 2;
  const band = size * 0.18;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(-half, -band, size, 2 * band);
  const lw = Math.max(1.5, size * 0.045);
  chalkLine(ctx, -half, -band, half, -band, 3, RAIL, lw);
  chalkLine(ctx, -half, band, half, band, 4, RAIL, lw);
  chevrons(ctx, -half, half, band * 0.62, size * 0.36, phase, Math.max(1.6, size * 0.05), 11);
  ctx.restore();
}

/**
 * Tunnel (docs/obstacles/tunnel-visuels.html): a belt goes down a ramp under a ruler lying
 * across it, and comes up on the other side.
 */
function drawTunnel(ctx: CanvasRenderingContext2D, rot: Rot, size: number, phase: number): void {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate((rot * Math.PI) / 2);
  const half = size / 2;
  const band = size * 0.18;
  const bar = size * 0.17;
  const lw = Math.max(1.4, size * 0.04);
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.scale(side, 1);
    // Belt up to the ramp, then rails closing in and the dark of the slope.
    const ramp = bar + size * 0.16;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(-half, -band, half - ramp, 2 * band);
    chalkLine(ctx, -half, -band, -ramp, -band, 3 + side, RAIL, lw);
    chalkLine(ctx, -half, band, -ramp, band, 5 + side, RAIL, lw);
    chalkLine(ctx, -ramp, -band, -bar, -band * 0.65, 7 + side, RAIL, lw);
    chalkLine(ctx, -ramp, band, -bar, band * 0.65, 9 + side, RAIL, lw);
    const g = ctx.createLinearGradient(-ramp, 0, -bar, 0);
    g.addColorStop(0, 'rgba(5, 8, 6, 0)');
    g.addColorStop(1, 'rgba(5, 8, 6, 0.9)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-ramp, -band);
    ctx.lineTo(-bar, -band * 0.65);
    ctx.lineTo(-bar, band * 0.65);
    ctx.lineTo(-ramp, band);
    ctx.fill();
    ctx.restore();
  }
  chevrons(ctx, -half, -bar - size * 0.18, band * 0.62, size * 0.3, phase, lw, 11);
  chevrons(ctx, bar + size * 0.16, half, band * 0.62, size * 0.3, phase, lw, 13);
  // The ruler: painted yellow wood with its graduations, slightly askew.
  ctx.rotate(0.08);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-bar + size * 0.03, -half * 0.95 + size * 0.04, 2 * bar, size * 0.95);
  ctx.fillStyle = OBSTACLE_PAINT;
  ctx.strokeStyle = OBSTACLE_EDGE;
  ctx.lineWidth = Math.max(1, size * 0.025);
  ctx.beginPath();
  ctx.roundRect(-bar, -half * 0.95, 2 * bar, size * 0.95, size * 0.03);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = OBSTACLE_INK;
  ctx.lineWidth = Math.max(0.8, size * 0.015);
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const y = -half * 0.85 + i * size * 0.1;
    const l = i % 2 === 0 ? bar * 0.7 : bar * 0.4;
    ctx.moveTo(-bar, y);
    ctx.lineTo(-bar + l, y);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Bridge: a deck along the build direction with its chevrons, and a second lane crossing
 * underneath, its chevrons showing on both sides of the deck.
 */
function drawBridge(ctx: CanvasRenderingContext2D, rot: Rot, size: number, phase: number): void {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate((rot * Math.PI) / 2);
  const half = size / 2;
  const band = size * 0.17;
  const lw = Math.max(1.4, size * 0.04);

  // Lane underneath, across the deck (drawn as a belt turned a quarter).
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(-half, -band, size, 2 * band);
  chalkLine(ctx, -half, -band, half, -band, 21, CHALK.rail, lw);
  chalkLine(ctx, -half, band, half, band, 22, CHALK.rail, lw);
  // Fainter: this lane runs below.
  chevrons(ctx, -half, half, band * 0.6, size * 0.36, phase, lw, 31, CHALK.markFaint);
  ctx.restore();

  // The deck hides the middle of the lower lane.
  const deck = size * 0.24;
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(-half, -deck, size, 2 * deck);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = BUILDING_COLORS.bridge;
  ctx.fillRect(-half, -deck, size, 2 * deck);
  ctx.globalAlpha = 1;
  for (let i = -2; i <= 2; i++) {
    const x = i * size * 0.2;
    chalkLine(ctx, x, -deck * 0.8, x, deck * 0.8, 41 + i, CHALK.plank, 1);
  }
  chalkLine(ctx, -half, -deck, half, -deck, 51, CHALK.beam, Math.max(1.5, size * 0.045));
  chalkLine(ctx, -half, deck, half, deck, 52, CHALK.beam, Math.max(1.5, size * 0.045));
  chevrons(ctx, -half, half, deck * 0.5, size * 0.36, phase, Math.max(1.6, size * 0.05), 61);
  ctx.restore();
}
