import { TICK_RATE } from '../../config/balance';
import { BUILDING_COLORS, CHALK, COLORS, FONT_NUM } from '../../config/colors';
import { filterLabel } from '../../config/sorter';
import { formatCompact } from '../../core/format';
import { DEFAULT_SORTER_FILTER } from '../../sim/sorter';
import { isBeaconType, isTeleporter } from '../../config/buildings';
import { buildingSize, type Building, isOperator } from '../../sim/entities';
import { totalSizeOf } from '../../sim/totalizer';
import type { GameState } from '../../sim/state';
import type { Camera } from '../camera';
import { cycleProgress, discProgress, extractorFlash, flashStrength } from '../cycleProgress';
import { itemColor } from '../itemColor';
import { LOD } from '../lod';
import { drawPicture } from '../pictures';
import { chalkSquare, shade, tileSeed } from '../chalk';
import { drawHub, drawSatellite } from './hub';
import { drawnHand, drawOperator, drawOperatorPictures } from './operators';
import { drawStorage } from './storage';
import { drawTeleporterTile } from './teleporter';
import { drawBeaconBuilding } from './beacon';
import { BURN_TICKS, drawBurner } from './burner';
import { fuelOf } from '../../sim/beacon';
import { secondsLeft, veinOf } from '../../sim/vein';
import { drawBlockFlash, drawVeinBuilding } from './vein';

/**
 * Chalk colours of an extractor: the colour of its items, a little darker for the hatching.
 * Without a value (never on the map), the plain extractor colour.
 */
function extractorChalk(value: number | undefined): {
  wash: string;
  hatch: string;
  outline: string;
} {
  if (value === undefined) {
    const base = BUILDING_COLORS.extractor;
    return { wash: base, hatch: shade(base, 0.35), outline: shade(base, 0.65) };
  }
  const c = itemColor(value);
  return { wash: c, hatch: shade(c, -0.38), outline: shade(c, -0.12) };
}

/**
 * Extractor: a 3×3 block coloured with the chalk of its value (the colour of its items), its
 * value in white and notches on its 12 output faces.
 */
function drawExtractor(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Building,
  flash: number,
  settled: boolean,
): void {
  const value = b.extractValue;
  const text = cam.zoom >= LOD.buildingText;
  const hand = drawnHand(b.x, b.y);
  drawPicture(ctx, cam, settled, {
    key: `extractor|${value}|${text}|${hand}`,
    x: b.x,
    y: b.y,
    w: 3,
    h: 3,
    pad: 0.25,
    paint: (c, local) => paintExtractor(c, local, value, text, hand),
  });
  drawBlockFlash(ctx, cam, b.x, b.y, flash, settled);
}

/** The still part of an extractor, its top-left tile at (0, 0) of `cam`. */
function paintExtractor(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  value: number | undefined,
  details: boolean,
  hand: number,
): void {
  const s = cam.scale;
  const p = cam.worldToScreen(0, 0);
  const inset = 0.1 * s;
  const side = 3 * s - 2 * inset;
  const seed = tileSeed(hand * 64, 0);
  chalkSquare(ctx, p.x + inset, p.y + inset, side, seed, extractorChalk(value), {
    hatch: Math.max(1, 0.09 * s),
    outline: Math.max(1.5, 0.09 * s),
  });
  if (details) {
    // Output notches: small light bars on each outer face.
    ctx.fillStyle = CHALK.markFaint;
    const len = 0.36 * s;
    const th = 0.08 * s;
    for (let i = 0; i < 3; i++) {
      const mid = (i + 0.5) * s;
      ctx.fillRect(p.x + mid - len / 2, p.y + inset, len, th);
      ctx.fillRect(p.x + mid - len / 2, p.y + 3 * s - inset - th, len, th);
      ctx.fillRect(p.x + inset, p.y + mid - len / 2, th, len);
      ctx.fillRect(p.x + 3 * s - inset - th, p.y + mid - len / 2, th, len);
    }
  }
  if (details && value !== undefined) {
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = String(value);
    ctx.font = `700 ${(text.length >= 3 ? 1.0 : 1.3) * s}px ${FONT_NUM}`;
    ctx.fillText(text, p.x + 1.5 * s, p.y + 1.55 * s);
  }
}

/**
 * One building as on the map (the hub excepted): also used for the ghost of the Edition
 * tool, a copy of the hovered building with its new edition. `settled`: the zoom is not
 * changing (see `pictureScale`).
 */
export function drawBuilding(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  b: Building,
  flash = 0,
  time?: number,
  state?: GameState,
  settled = true,
): void {
  if (b.type === 'extractor') drawExtractor(ctx, cam, b, flash, settled);
  else if (isBeaconType(b.type)) drawBeaconBuilding(ctx, cam, b, state && fuelOf(state, b), time);
  else if (b.type === 'burner') drawBurner(ctx, cam, b.x, b.y, 0, time);
  else if (isTeleporter(b.type)) {
    // Moving chalk only when animations are on and the spiral is big enough to show it.
    const moving = time !== undefined && cam.zoom >= LOD.buildingText;
    drawTeleporterTile(ctx, cam, b.type, b.x, b.y, b.pair ?? 0, {
      ...(moving ? { time, flash } : {}),
    });
  } else if (b.type === 'storage') drawStorage(ctx, cam, b, settled);
  else if (b.type === 'sorter') {
    const label = filterLabel(b.filter ?? DEFAULT_SORTER_FILTER, formatCompact);
    const opts = { flash, mirror: b.mirror === true, label };
    drawOperatorPictures(ctx, cam, 'sorter', b.x, b.y, b.rot, opts, settled);
  } else if (isOperator(b.type)) {
    // Copieur (docs/objets/copier.md): the band of light follows the cycle in progress.
    // Zoomed out, no band: like the letters and the symbol, it would only read as a belt.
    // The other operators fill the disc behind their symbol instead, one turn per operation.
    const shown = time !== undefined && cam.zoom >= LOD.buildingText;
    const look = { flash, mirror: b.mirror === true };
    if (b.type === 'copier') {
      // Its band passes under the letters: drawn live, there are only a few copies.
      const scan = shown ? cycleProgress(b) : undefined;
      drawOperator(ctx, cam, b.type, b.x, b.y, b.rot, {
        ...look,
        ...(scan === undefined ? {} : { scan }),
      });
      return;
    }
    const fill = shown ? discProgress(b, time) : undefined;
    const opts = {
      ...look,
      // Totaliseur (docs/objets/totalizer.md): numbers held so far, out of N.
      ...(b.type === 'totalizer' ? { badge: `${b.totalCount ?? 0}/${totalSizeOf(b)}` } : {}),
      ...(fill === undefined ? {} : { fill }),
    };
    drawOperatorPictures(ctx, cam, b.type, b.x, b.y, b.rot, opts, settled);
  }
}

/** Buildings layer (PLAN §10.2 layer 4). */
export function drawBuildings(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  buildings: Iterable<Building>,
  state: GameState,
  reducedMotion = false,
  settled = true,
): void {
  for (const b of buildings) {
    const size = buildingSize(b.type, b.rot);
    const p = cam.worldToScreen(b.x, b.y);
    if (
      p.x > cam.viewW ||
      p.y > cam.viewH ||
      p.x + size.w * cam.scale < 0 ||
      p.y + size.h * cam.scale < 0
    )
      continue;
    if (b.type === 'hub') {
      drawHub(ctx, cam, state);
      continue;
    }
    if (b.type === 'satellite') {
      drawSatellite(ctx, cam, b.x, b.y, state);
      continue;
    }
    if (b.type === 'burner') {
      // Brûleur (docs/objets/burner.md): its flame flares for a moment after each item.
      const age = b.flashTick === undefined ? Infinity : state.tick - b.flashTick;
      drawBurner(
        ctx,
        cam,
        b.x,
        b.y,
        !reducedMotion && age < BURN_TICKS ? 1 - age / BURN_TICKS : 0,
        reducedMotion ? undefined : state.tick / TICK_RATE,
      );
      continue;
    }
    if (isBeaconType(b.type)) {
      // Balise (docs/objets/beacon.md): its pulsar, with the number it burns.
      drawBeaconBuilding(
        ctx,
        cam,
        b,
        fuelOf(state, b),
        reducedMotion ? undefined : state.tick / TICK_RATE,
      );
      continue;
    }
    if (b.type === 'vein') {
      // Filon éphémère (docs/objets/ephemeral-vein.md): an extractor in golden chalk, fading.
      drawVeinBuilding(
        ctx,
        cam,
        b.x,
        b.y,
        veinOf(state, b)?.value,
        secondsLeft(state, b),
        reducedMotion ? 0 : extractorFlash(b, state.tick),
        settled,
      );
      continue;
    }
    const strength = b.type === 'extractor' ? extractorFlash : flashStrength;
    drawBuilding(
      ctx,
      cam,
      b,
      reducedMotion ? 0 : strength(b, state.tick),
      reducedMotion ? undefined : state.tick / TICK_RATE,
      undefined,
      settled,
    );
  }
}
