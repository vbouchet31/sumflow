/**
 * Pictures of the reward cards (PLAN-recompenses §4.2): the front of a card shows the object
 * in its edition. Buildings are drawn as in the build bar, a value is its number circled in
 * its item chalk, an edition card is a stick of pearly or golden chalk, and the other cards
 * get a chalk icon of their own.
 */
import type { Edition } from '../config/cards';
import { drawCopy } from './copyArt';
import { BUILDINGS, isSpecial } from '../config/buildings';
import {
  BUILDING_COLORS,
  CHALK,
  COLORS,
  EDITION_COLORS,
  FONT_NUM,
  HUB_COLORS,
  MARKER_COLORS,
} from '../config/colors';
import { formatCompact } from '../core/format';
import { chalkLine, chalkStroke, sketchCircle, sketchRect } from './chalk';
import { drawEditionSparkle, drawEditionStar, editionGradient } from './editions';
import { itemColor } from './itemColor';
import { drawToolIcon, type IconTool, isIconTool } from './toolIcons';
import { drawPulsar } from './layers/beacon';
import { drawVeinShape } from './layers/vein';
import { VEIN_CHALK } from '../config/vein';

/** What the front of a card shows. */
export type CardArt =
  | { kind: 'building'; tool: IconTool; edition: Edition }
  | { kind: 'value'; value: number }
  | { kind: 'edition'; edition: Exclude<Edition, 'base'> }
  | { kind: 'upgrades' }
  /** Nombres livrés (docs/objets/delivered.md): a ∑ over three rows of the panel. */
  | { kind: 'delivered' }
  /** Origine des nombres (docs/objets/sources.md): a ∑ pointing at a circled building. */
  | { kind: 'sources' }
  /** Marqueurs (docs/objets/markers.md): the game's pin, its note in a pill above. */
  | { kind: 'markers' }
  /** Loupe (docs/objets/magnifier.md): a magnifying glass over a deposit circled in yellow. */
  | { kind: 'magnifier' }
  /** Copier-coller (docs/objets/clipboard.md): a piece of factory and its copy. */
  | { kind: 'clipboard' }
  | { kind: 'passive' }
  | { kind: 'eventail' }
  /** A balise (docs/objets/beacon.md): its pulsar, in its edition, with the number it burns. */
  | { kind: 'beacon'; edition: Edition; value?: number; big?: boolean }
  /** A filter card of the Trieur (docs/objets/sorter.md): its filters written in a funnel. */
  | { kind: 'filter'; glyph: string }
  /**
   * A filon éphémère (docs/objets/ephemeral-vein.md): the golden vein with its number, and the
   * goal it serves on a ribbon.
   */
  | { kind: 'vein'; value?: number; caption?: string }
  | { kind: 'unknown' };

/** What a filter card shows, by its icon name. */
const FILTER_GLYPHS: Readonly<Record<string, string>> = { gt: '> <', mul: '÷' };

/** Feature cards drawn as the tool they bring. */
const FEATURE_TOOL: Readonly<Record<string, IconTool>> = {
  priorities: 'priority',
  eraser: 'clear',
};

/**
 * The picture of a card from its icon id (`kind:name`, see `CardDef.icon`), its edition and,
 * for a value card, the value it gives.
 */
export function cardArt(icon: string, edition: Edition, value?: number, caption?: string): CardArt {
  const [kind, name = ''] = icon.split(':');
  switch (kind) {
    case 'value':
      return { kind: 'value', value: value ?? 0 };
    case 'building':
      return isIconTool(name) ? { kind: 'building', tool: name, edition } : { kind: 'unknown' };
    case 'special':
      // Its own picture: its footprint and operation symbol, with the ornament of a special one.
      return isSpecial(name) ? { kind: 'building', tool: name, edition } : { kind: 'unknown' };
    case 'edition':
      return name === 'brillante' || name === 'legendaire'
        ? { kind: 'edition', edition: name }
        : { kind: 'unknown' };
    case 'feature': {
      const tool = FEATURE_TOOL[name];
      if (tool) return { kind: 'building', tool, edition: 'base' };
      if (
        name === 'upgrades' ||
        name === 'delivered' ||
        name === 'sources' ||
        name === 'markers' ||
        name === 'magnifier' ||
        name === 'clipboard'
      ) {
        return { kind: name };
      }
      return { kind: 'unknown' };
    }
    case 'beacon':
      return {
        kind: 'beacon',
        edition,
        ...(value === undefined ? {} : { value }),
        ...(name === 'big-beacon' ? { big: true } : {}),
      };
    case 'vein':
      return {
        kind: 'vein',
        ...(value === undefined ? {} : { value }),
        ...(caption ? { caption } : {}),
      };
    case 'teleporter':
      // The pair, as on the build bar.
      return { kind: 'building', tool: 'teleporter', edition: 'base' };
    case 'passive':
      return { kind: 'passive' };
    case 'meta':
      return name === 'eventail' ? { kind: 'eventail' } : { kind: 'unknown' };
    case 'filter': {
      const glyph = FILTER_GLYPHS[name];
      return glyph === undefined ? { kind: 'unknown' } : { kind: 'filter', glyph };
    }
    default:
      return { kind: 'unknown' };
  }
}

/**
 * A filon éphémère card (docs/objets/ephemeral-vein.md): the vein in the middle and, with a
 * caption, the goal on a ribbon under it.
 */
function drawVeinCard(
  ctx: CanvasRenderingContext2D,
  value: number | undefined,
  caption: string | undefined,
  w: number,
  h: number,
): void {
  const ribbon = caption ? Math.min(26, h * 0.22) : 0;
  const side = Math.min(w, h - ribbon) * 0.9;
  const top = (h - ribbon - side) / 2;
  drawVeinShape(ctx, (w - side) / 2, top, side, { value });
  if (!caption) return;
  ctx.save();
  ctx.font = `700 ${ribbon * 0.62}px ${FONT_NUM}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = Math.min(w - 4, ctx.measureText(caption).width + ribbon * 0.8);
  const ry = h - ribbon / 2 - 1;
  ctx.fillStyle = 'rgba(242, 198, 90, 0.16)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - tw / 2, ry - ribbon / 2 + 1, tw, ribbon - 2, ribbon * 0.25);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(w / 2 - tw / 2, ry - ribbon / 2 + 1, tw, ribbon - 2, ribbon * 0.25);
  chalkStroke(ctx, VEIN_CHALK.ribbon, 1.4);
  ctx.fillStyle = VEIN_CHALK.text;
  ctx.fillText(caption, w / 2, ry + 1, w - 8);
  ctx.restore();
}

/**
 * Draw `art` in a `w` × `h` rectangle at the origin of `ctx` (CSS pixels; square by default).
 * A building fills the rectangle as far as its footprint allows (a long multiplier uses the
 * whole width); every other picture is drawn in the centred square.
 */
export function drawCardArt(
  ctx: CanvasRenderingContext2D,
  art: CardArt,
  w: number,
  h: number = w,
): void {
  ctx.clearRect(0, 0, w, h);
  if (art.kind === 'building') {
    drawBuilding(ctx, art.tool, art.edition, w, h);
    return;
  }
  if (art.kind === 'vein') {
    drawVeinCard(ctx, art.value, art.caption, w, h);
    return;
  }
  const size = Math.min(w, h);
  ctx.save();
  ctx.translate((w - size) / 2, (h - size) / 2);
  switch (art.kind) {
    case 'value':
      drawValue(ctx, art.value, size);
      break;
    case 'edition':
      drawChalkStick(ctx, art.edition, size);
      break;
    case 'upgrades':
      drawUpgrades(ctx, size);
      break;
    case 'delivered':
      drawDelivered(ctx, size);
      break;
    case 'sources':
      drawSources(ctx, size);
      break;
    case 'markers':
      drawMarkerCard(ctx, size);
      break;
    case 'magnifier':
      drawMagnifierCard(ctx, size);
      break;
    case 'clipboard':
      drawCopy(ctx, size);
      break;
    case 'passive':
      drawPassive(ctx, size);
      break;
    case 'eventail':
      drawFan(ctx, size);
      break;
    case 'filter':
      drawFilter(ctx, art.glyph, size);
      break;
    case 'beacon':
      drawPulsar(ctx, size * 0.06, size * 0.06, size * 0.88, {
        lit: true,
        edition: art.edition === 'base' ? undefined : art.edition,
        fuel: art.value,
        ...(art.big ? { big: true } : {}),
      });
      break;
    case 'unknown':
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${size * 0.5}px ${FONT_NUM}`;
      ctx.fillText('?', size / 2, size / 2);
      break;
  }
  ctx.restore();
}

/** Share of the rectangle a building picture fills, leaving room for the chalk wobble. */
const BUILDING_FILL = 0.92;

/**
 * The build-bar picture, as large as its footprint allows in `w` × `h`, in its edition (its
 * own colours, the edition frame, glint and mark). The bar draws a building with its longest side across a square: that square is
 * scaled so the drawn tiles reach the rectangle's width or height, whichever comes first.
 */
function drawBuilding(
  ctx: CanvasRenderingContext2D,
  tool: IconTool,
  edition: Edition,
  w: number,
  h: number,
): void {
  const def = (BUILDINGS as Partial<Record<string, { w: number; h: number }>>)[tool];
  const bw = def?.w ?? 1;
  const bh = def?.h ?? 1;
  const long = Math.max(bw, bh);
  const square = BUILDING_FILL * Math.min((w * long) / bw, (h * long) / bh);
  ctx.save();
  ctx.translate((w - square) / 2, (h - square) / 2);
  drawToolIcon(ctx, tool, 0, square, 0, edition === 'base' ? undefined : edition);
  ctx.restore();
}

/** The value written large in its item chalk, circled by hand. */
function drawValue(ctx: CanvasRenderingContext2D, value: number, size: number): void {
  const c = size / 2;
  const r = size * 0.38;
  const color = itemColor(value);
  ctx.fillStyle = CHALK.smudge;
  ctx.beginPath();
  ctx.arc(c, c, r * 1.12, 0, Math.PI * 2);
  ctx.fill();
  sketchCircle(ctx, c, c, r, value * 31 + 7, color, Math.max(2, size * 0.04));
  const text = formatCompact(value);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fit = text.length <= 1 ? 0.5 : text.length === 2 ? 0.42 : 0.3;
  ctx.font = `700 ${size * fit}px ${FONT_NUM}`;
  ctx.fillText(text, c, c + size * 0.02);
}

/**
 * A stick of edition chalk lying across the square, its tip worn round, with the line it
 * has just drawn on the board. Légendaire adds its star, brillante its sparkle.
 */
function drawChalkStick(
  ctx: CanvasRenderingContext2D,
  edition: Exclude<Edition, 'base'>,
  size: number,
): void {
  const colors = EDITION_COLORS[edition];
  // The stroke left on the board, under the stick.
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  // It ends under the worn tip of the stick.
  ctx.moveTo(size * 0.1, size * 0.84);
  ctx.quadraticCurveTo(size * 0.15, size * 0.64, size * 0.28, size * 0.66);
  chalkStroke(ctx, colors.stops[1], Math.max(2, size * 0.045));
  ctx.restore();

  const len = size * 0.66;
  const thick = size * 0.17;
  ctx.save();
  ctx.translate(size * 0.55, size * 0.44);
  ctx.rotate(-Math.PI / 5);
  const x0 = -len / 2;
  const y0 = -thick / 2;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = size * 0.04;
  ctx.shadowOffsetY = size * 0.02;
  ctx.fillStyle = editionGradient(ctx, edition, x0, y0, len, thick);
  ctx.beginPath();
  // Square back end, rounded (worn) writing end on the left.
  ctx.roundRect(x0, y0, len, thick, [thick / 2, thick * 0.12, thick * 0.12, thick / 2]);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Shading along the lower edge and a light along the top: a round stick.
  ctx.fillStyle = colors.deep;
  ctx.globalAlpha = 0.45;
  ctx.fillRect(x0 + thick * 0.4, y0 + thick * 0.68, len - thick * 0.5, thick * 0.22);
  ctx.fillStyle = colors.glint;
  ctx.globalAlpha = 0.8;
  ctx.fillRect(x0 + thick * 0.5, y0 + thick * 0.16, len - thick * 0.8, thick * 0.16);
  ctx.globalAlpha = 1;
  // The back end, seen from the side.
  ctx.fillStyle = colors.deep;
  ctx.beginPath();
  ctx.ellipse(-x0 - thick * 0.06, 0, thick * 0.12, thick / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const r = size * 0.1;
  if (edition === 'legendaire') drawEditionStar(ctx, size * 0.8, size * 0.18, r);
  else drawEditionSparkle(ctx, size * 0.8, size * 0.18, r * 1.2);
}

/** Upgrades: a chalk arrow going up a flight of steps. */
function drawUpgrades(ctx: CanvasRenderingContext2D, size: number): void {
  const lw = Math.max(2, size * 0.045);
  const s = size;
  // Steps.
  const steps: [number, number][] = [
    [0.16, 0.84],
    [0.38, 0.84],
    [0.38, 0.66],
    [0.6, 0.66],
    [0.6, 0.48],
    [0.84, 0.48],
  ];
  for (let i = 0; i + 1 < steps.length; i++) {
    const a = steps[i] as [number, number];
    const b = steps[i + 1] as [number, number];
    chalkLine(ctx, a[0] * s, a[1] * s, b[0] * s, b[1] * s, 70 + i, CHALK.markFaint, lw * 0.8);
  }
  // Arrow.
  const tip = { x: 0.62 * s, y: 0.14 * s };
  chalkLine(ctx, 0.24 * s, 0.62 * s, tip.x, tip.y + 0.02 * s, 81, CHALK.yellow, lw * 1.3);
  chalkLine(ctx, tip.x, tip.y, tip.x - 0.2 * s, tip.y + 0.04 * s, 82, CHALK.yellow, lw * 1.3);
  chalkLine(ctx, tip.x, tip.y, tip.x + 0.02 * s, tip.y + 0.2 * s, 83, CHALK.yellow, lw * 1.3);
}

/** A chalk ∑ centred on (x, y), `h` high. */
function drawSigma(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${h}px ${FONT_NUM}`;
  ctx.fillText('∑', x, y);
}

/**
 * Nombres livrés: a ∑ over the rows of the panel, the level's number in yellow, a useful one
 * in white, an obsolete one faint (as the panel greys it).
 */
function drawDelivered(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size;
  const lw = Math.max(2, s * 0.04);
  drawSigma(ctx, s * 0.5, s * 0.22, s * 0.3);
  sketchRect(ctx, s * 0.14, s * 0.42, s * 0.72, s * 0.46, 61, CHALK.markFaint, lw * 0.7);
  const rows: [string, number][] = [
    [CHALK.yellow, 0.54],
    [COLORS.text, 0.66],
    [CHALK.markFaint, 0.78],
  ];
  rows.forEach(([color, y], i) => {
    chalkLine(ctx, 0.22 * s, y * s, 0.4 * s, y * s, 62 + i, color, lw);
    chalkLine(ctx, 0.56 * s, y * s, 0.78 * s, y * s, 66 + i, color, lw * 0.8);
  });
}

/** Origine des nombres: a ∑ whose arrow leads to a building circled in chalk. */
function drawSources(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size;
  const lw = Math.max(2, s * 0.045);
  drawSigma(ctx, s * 0.24, s * 0.26, s * 0.3);
  // The building: a tile in the adder's chalk, circled like the mark of the game.
  ctx.save();
  ctx.fillStyle = BUILDING_COLORS.adder;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(s * 0.56, s * 0.56, s * 0.24, s * 0.24);
  ctx.restore();
  sketchRect(ctx, s * 0.56, s * 0.56, s * 0.24, s * 0.24, 71, COLORS.text, lw * 0.8);
  sketchCircle(ctx, s * 0.68, s * 0.68, s * 0.24, 72, CHALK.yellow, lw);
  // The arrow, from the ∑ to the building.
  const tip = { x: 0.5 * s, y: 0.5 * s };
  chalkLine(ctx, 0.34 * s, 0.36 * s, tip.x, tip.y, 73, CHALK.yellow, lw * 1.2);
  chalkLine(ctx, tip.x, tip.y, tip.x - 0.13 * s, tip.y - 0.01 * s, 74, CHALK.yellow, lw * 1.2);
  chalkLine(ctx, tip.x, tip.y, tip.x - 0.01 * s, tip.y - 0.13 * s, 75, CHALK.yellow, lw * 1.2);
}

/**
 * Marqueurs: the pin of the game (a pink diamond) on a far tile, its note "47" in a pill
 * above, and a dotted chalk path from the corner, the way back to it.
 */
function drawMarkerCard(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size;
  const lw = Math.max(2, s * 0.04);
  // The way there: short dashes from the bottom left corner.
  for (let i = 0; i < 4; i++) {
    const t0 = 0.12 + i * 0.1;
    chalkLine(
      ctx,
      t0 * s,
      (1.02 - t0) * s,
      (t0 + 0.05) * s,
      (0.97 - t0) * s,
      91 + i,
      CHALK.markFaint,
      lw * 0.8,
    );
  }
  const c = { x: 0.64 * s, y: 0.62 * s };
  const r = 0.09 * s;
  ctx.save();
  ctx.fillStyle = MARKER_COLORS.pin;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - r);
  ctx.lineTo(c.x + r, c.y);
  ctx.lineTo(c.x, c.y + r);
  ctx.lineTo(c.x - r, c.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // The note: a pill above the pin, as on the board.
  const w = 0.44 * s;
  const h = 0.2 * s;
  const ly = c.y - r - 0.06 * s - h / 2;
  sketchRect(ctx, c.x - w / 2, ly - h / 2, w, h, 95, MARKER_COLORS.pin, lw * 0.8);
  ctx.fillStyle = MARKER_COLORS.labelText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${h * 0.7}px ${FONT_NUM}`;
  ctx.fillText('47', c.x, ly + 1);
}

/** Loupe (docs/objets/magnifier.md): a chalk magnifying glass over a deposit of 19. */
function drawMagnifierCard(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size;
  const lw = Math.max(2, s * 0.04);
  // Faint deposits around, the one found in the lens.
  sketchRect(ctx, 0.08 * s, 0.1 * s, 0.18 * s, 0.18 * s, 120, CHALK.markFaint, lw * 0.7);
  sketchRect(ctx, 0.72 * s, 0.08 * s, 0.18 * s, 0.18 * s, 121, CHALK.markFaint, lw * 0.7);
  sketchRect(ctx, 0.08 * s, 0.74 * s, 0.18 * s, 0.18 * s, 122, CHALK.markFaint, lw * 0.7);
  const c = { x: 0.44 * s, y: 0.44 * s };
  const r = 0.25 * s;
  const d = 0.26 * s;
  sketchRect(ctx, c.x - d / 2, c.y - d / 2, d, d, 123, CHALK.outline, lw * 0.8);
  ctx.fillStyle = CHALK.yellow;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${d * 0.55}px ${FONT_NUM}`;
  ctx.fillText('19', c.x, c.y + 1);
  sketchCircle(ctx, c.x, c.y, r, 124, CHALK.yellow, lw * 1.2);
  // The handle, down to the right.
  const k = Math.SQRT1_2;
  chalkLine(
    ctx,
    c.x + r * k,
    c.y + r * k,
    c.x + (r + 0.2 * s) * k,
    c.y + (r + 0.2 * s) * k,
    125,
    CHALK.yellow,
    lw * 2,
  );
}

/** A filter card: a chalk funnel, its filters written in its mouth, two drops below (✓, ✗). */
function drawFilter(ctx: CanvasRenderingContext2D, glyph: string, size: number): void {
  const s = size;
  const lw = Math.max(2, s * 0.045);
  const color = BUILDING_COLORS.sorter;
  // The funnel: a wide mouth narrowing to a spout.
  const pts: [number, number][] = [
    [0.12, 0.16],
    [0.88, 0.16],
    [0.58, 0.6],
    [0.58, 0.74],
    [0.42, 0.74],
    [0.42, 0.6],
  ];
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * s, y * s) : ctx.lineTo(x * s, y * s)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  chalkStroke(ctx, COLORS.text, lw);
  ctx.restore();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${s * (glyph.length > 1 ? 0.22 : 0.28)}px ${FONT_NUM}`;
  ctx.fillText(glyph, s / 2, s * 0.32);
  // Two outlets: what passes on the left, the rest on the right.
  ctx.font = `700 ${s * 0.16}px ${FONT_NUM}`;
  ctx.fillStyle = CHALK.yellow;
  ctx.fillText('✓', s * 0.3, s * 0.86);
  ctx.fillText('✗', s * 0.7, s * 0.86);
  chalkLine(ctx, 0.46 * s, 0.76 * s, 0.34 * s, 0.8 * s, 95, CHALK.markFaint, lw * 0.7);
  chalkLine(ctx, 0.54 * s, 0.76 * s, 0.66 * s, 0.8 * s, 96, CHALK.markFaint, lw * 0.7);
}

/** A passive rule: a chalk lightning bolt (everything runs faster). */
function drawPassive(ctx: CanvasRenderingContext2D, size: number): void {
  const s = size;
  const pts: [number, number][] = [
    [0.58, 0.1],
    [0.26, 0.54],
    [0.48, 0.54],
    [0.38, 0.9],
    [0.76, 0.42],
    [0.53, 0.42],
  ];
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * s, y * s) : ctx.lineTo(x * s, y * s)));
  ctx.closePath();
  ctx.fillStyle = CHALK.yellow;
  ctx.globalAlpha = 0.28;
  ctx.fill();
  ctx.globalAlpha = 1;
  chalkStroke(ctx, CHALK.yellow, Math.max(2, s * 0.045));
  ctx.restore();
  // Speed lines.
  for (let i = 0; i < 3; i++) {
    const y = (0.36 + i * 0.14) * s;
    chalkLine(ctx, 0.08 * s, y, (0.2 - i * 0.03) * s, y, 90 + i, CHALK.markFaint, s * 0.03);
  }
}

/** Éventail: three chalk cards fanned out. */
function drawFan(ctx: CanvasRenderingContext2D, size: number): void {
  drawCardFan(ctx, size / 2, size * 0.54, size * 0.3, 3, 0);
}

/**
 * `n` chalk card outlines fanned out around (x, y), `r` the half height of a card. Also the
 * hub's "offer" icon. `seed` varies the hand-drawn wobble.
 */
export function drawCardFan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  n: number,
  seed: number,
): void {
  const w = 1.36 * r;
  const h = 2 * r;
  const lw = Math.max(1, 0.1 * r);
  for (let i = 0; i < n; i++) {
    const k = i - (n - 1) / 2;
    ctx.save();
    ctx.translate(x + k * 0.62 * r, y + Math.abs(k) * 0.16 * r);
    ctx.rotate(k * 0.28);
    ctx.fillStyle = HUB_COLORS.rewardChoice;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    sketchRect(ctx, -w / 2, -h / 2, w, h, seed + i * 17 + 3, HUB_COLORS.rewardChoiceLine, lw);
    ctx.restore();
  }
  // A mark on the card on top (the last one drawn).
  const k = (n - 1) / 2;
  ctx.fillStyle = CHALK.yellow;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${0.9 * r}px ${FONT_NUM}`;
  ctx.fillText('?', x + k * 0.62 * r, y + k * 0.16 * r + 0.05 * r);
}
