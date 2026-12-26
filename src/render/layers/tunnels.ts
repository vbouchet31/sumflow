import { BELT_COLORS, BELT_SHAPE, COLORS } from '../../config/colors';
import { type Dir, DX, DY, key, opposite } from '../../core/grid';
import type { Belt } from '../../sim/entities';
import { singleOutput, type World } from '../../sim/world';
import type { BeltLinks } from '../beltLinks';
import type { Camera } from '../camera';
import { chalkLine, tileSeed } from '../chalk';
import { LOD } from '../lod';
import { drawBelts, type InputsOf } from './belts';
import { drawItems } from './items';

/**
 * Tunnels (docs/obstacles/tunnel-visuels.html, style B "rampe"): the belt tile before an
 * object or a building goes down a ramp, the one after it comes up. Under it nothing shows,
 * except when the player looks through (X-ray: hovering it, a ramp, or a tunnel being drawn).
 */

/** A ramp: the belt tile `(x, y)`, sloping down toward the object on side `d`. */
export interface TunnelEnd {
  x: number;
  y: number;
  d: Dir;
}

/** Where rails meet the dark of the slope, from the tile centre (tiles). */
const RAIL_IN = 0.24;

/** The ramps of the tunnels whose underground belts are in `under`. */
export function tunnelEnds(world: World, under: readonly Belt[]): TunnelEnd[] {
  const ends = new Map<string, TunnelEnd>();
  for (const u of under) {
    const d = singleOutput(u);
    if (d === null) continue;
    const back = opposite(d);
    const ix = u.x + DX[back];
    const iy = u.y + DY[back];
    if (!world.isCovered(ix, iy) && world.laneAt(ix, iy, d % 2 === 1 ? 0 : 1))
      ends.set(`${ix},${iy}`, { x: ix, y: iy, d });
    const ox = u.x + DX[d];
    const oy = u.y + DY[d];
    if (!world.isCovered(ox, oy) && world.laneAt(ox, oy, d % 2 === 1 ? 0 : 1))
      ends.set(`${ox},${oy}`, { x: ox, y: oy, d: back });
  }
  return [...ends.values()];
}

/**
 * What covers tile `(x, y)`, as a key of `Renderer.xray`: the object of the board lying
 * there (`o12`) or the building standing there (`b7`). Null on bare ground.
 */
export function coverKey(world: World, x: number, y: number): string | null {
  const o = world.obstacleAt(x, y);
  if (o) return `o${o.id}`;
  const id = world.occupancy.get(key(x, y));
  return id === undefined ? null : `b${id}`;
}

/**
 * What is looked through from tile `(x, y)` (a `coverKey`): the object or building there,
 * or, from a ramp, the one its tunnel goes under. Null for anything else.
 */
export function objectSeenFrom(world: World, x: number, y: number): string | null {
  const here = coverKey(world, x, y);
  if (here) return here;
  for (let d = 0; d < 4; d++) {
    const nx = x + DX[d as Dir];
    const ny = y + DY[d as Dir];
    const b = world.beltAt(nx, ny);
    if (!b || !world.isUnderground(b)) continue;
    const out = singleOutput(b);
    // The tunnel comes from this tile, or leads to it.
    if (out === d || out === opposite(d as Dir)) return coverKey(world, nx, ny);
  }
  return null;
}

/** Set the transform of a ramp: origin at the tile centre, +x toward the object, 1 = a tile. */
function rampFrame(ctx: CanvasRenderingContext2D, cam: Camera, e: TunnelEnd): void {
  const p = cam.worldToScreen(e.x + 0.5, e.y + 0.5);
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(DY[e.d], DX[e.d]));
}

/**
 * Under the items: the dark trench along the tiles under the objects (it shows where an
 * object leaves gaps), and on each ramp the rails closing in toward the slope.
 */
export function drawTunnelGround(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  under: readonly Belt[],
  ends: readonly TunnelEnd[],
): void {
  if (under.length === 0 && ends.length === 0) return;
  const s = cam.scale;
  const K = BELT_SHAPE.band;
  ctx.save();
  ctx.fillStyle = 'rgba(5, 8, 6, 0.55)';
  for (const u of under) {
    const p = cam.worldToScreen(u.x, u.y);
    const d = singleOutput(u) ?? 1;
    if (d % 2 === 1) ctx.fillRect(p.x, p.y + (0.5 - RAIL_IN) * s, s, 2 * RAIL_IN * s);
    else ctx.fillRect(p.x + (0.5 - RAIL_IN) * s, p.y, 2 * RAIL_IN * s, s);
  }
  ctx.restore();
  if (cam.zoom < LOD.depositText) return;
  const lw = Math.max(1, 0.055 * s);
  for (const e of ends) {
    ctx.save();
    rampFrame(ctx, cam, e);
    // Rub out the straight rails of the far half, then draw them closing in.
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, -(K + 0.08) * s, 0.5 * s + 1, 2 * (K + 0.08) * s);
    const seed = tileSeed(e.x, e.y);
    for (const side of [-1, 1]) {
      chalkLine(
        ctx,
        -0.02 * s,
        side * K * s,
        0.5 * s,
        side * RAIL_IN * s,
        seed + side,
        BELT_COLORS.line,
        lw,
      );
    }
    // Embankment: short strokes outside the rails.
    for (let k = 0; k < 3; k++) {
      const x = (0.08 + k * 0.14) * s;
      for (const side of [-1, 1]) {
        const y = side * (K + 0.03 - k * 0.04) * s;
        chalkLine(
          ctx,
          x,
          y,
          x + 0.07 * s,
          y + side * 0.09 * s,
          seed + 9 + k * 2 + side,
          BELT_COLORS.line,
          lw * 0.6,
        );
      }
    }
    ctx.restore();
  }
}

/**
 * Over the items: the slope darkens toward the object, so items fade into it going down and
 * come out of it going up; chalk steps across the slope.
 */
export function drawTunnelShade(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  ends: readonly TunnelEnd[],
): void {
  if (ends.length === 0) return;
  const s = cam.scale;
  for (const e of ends) {
    ctx.save();
    rampFrame(ctx, cam, e);
    const g = ctx.createLinearGradient(-0.05 * s, 0, 0.5 * s, 0);
    g.addColorStop(0, 'rgba(5, 8, 6, 0)');
    g.addColorStop(0.55, 'rgba(5, 8, 6, 0.55)');
    g.addColorStop(1, 'rgba(5, 8, 6, 0.95)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-0.05 * s, -BELT_SHAPE.band * s);
    ctx.lineTo(0.5 * s + 1, -RAIL_IN * s);
    ctx.lineTo(0.5 * s + 1, RAIL_IN * s);
    ctx.lineTo(-0.05 * s, BELT_SHAPE.band * s);
    ctx.closePath();
    ctx.fill();
    if (cam.zoom >= LOD.buildingText) {
      const seed = tileSeed(e.x, e.y) + 31;
      [0.1, 0.24, 0.35, 0.44].forEach((x, k) => {
        const h = BELT_SHAPE.band - ((x + 0.05) / 0.55) * (BELT_SHAPE.band - RAIL_IN);
        chalkLine(
          ctx,
          x * s,
          -h * s,
          x * s,
          h * s,
          seed + k,
          `rgba(242, 239, 230, ${(0.5 - k * 0.1).toFixed(2)})`,
          Math.max(1, 0.035 * s),
        );
      });
    }
    ctx.restore();
  }
}

/**
 * X-ray (docs/obstacles/tunnel-visuels.html, "rayons X au survol"): a window through the
 * object along each tunnel, with its rails, dashed walls and the items going through.
 */
export function drawTunnelXray(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  under: readonly Belt[],
  phase: number,
  inputsOf: InputsOf,
  links: BeltLinks,
  valuesAlways: boolean,
  settled = true,
): void {
  if (under.length === 0) return;
  const s = cam.scale;
  const W = 0.44;
  ctx.save();
  ctx.fillStyle = COLORS.background;
  ctx.globalAlpha = 0.8;
  for (const u of under) {
    const p = cam.worldToScreen(u.x, u.y);
    const d = singleOutput(u) ?? 1;
    if (d % 2 === 1) ctx.fillRect(p.x - 0.5, p.y + (0.5 - W) * s, s + 1, 2 * W * s);
    else ctx.fillRect(p.x + (0.5 - W) * s, p.y - 0.5, 2 * W * s, s + 1);
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(242, 239, 230, 0.75)';
  ctx.lineWidth = Math.max(1, 0.05 * s);
  ctx.setLineDash([0.16 * s, 0.12 * s]);
  ctx.beginPath();
  for (const u of under) {
    const d = singleOutput(u) ?? 1;
    const c = cam.worldToScreen(u.x + 0.5, u.y + 0.5);
    for (const side of [-1, 1]) {
      if (d % 2 === 1) {
        ctx.moveTo(c.x - 0.5 * s, c.y + side * W * s);
        ctx.lineTo(c.x + 0.5 * s, c.y + side * W * s);
      } else {
        ctx.moveTo(c.x + side * W * s, c.y - 0.5 * s);
        ctx.lineTo(c.x + side * W * s, c.y + 0.5 * s);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
  drawBelts(ctx, cam, under, phase, 'all', inputsOf, links);
  drawItems(ctx, cam, under, valuesAlways, settled);
}
