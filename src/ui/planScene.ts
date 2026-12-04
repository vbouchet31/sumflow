import type { Ghost } from '../build/tools';
import { TILE_PX } from '../config/keymap';
import { key } from '../core/grid';
import { Camera } from '../render/camera';
import { Renderer } from '../render/renderer';
import type { Clip } from '../sim/clip';
import { createInitialState } from '../sim/state';
import { World } from '../sim/world';
import { SceneDeposits } from '../tutorial/script';

/** Where a plan is laid in its own little world: far from the hub, which is not drawn. */
export const PLAN_ORIGIN = { x: 1000, y: 1000 } as const;

/** Nothing being built over a plan. */
export const NO_GHOST: Ghost = { belts: [], buildings: [], demolish: null, area: null };

/**
 * A world holding only the plan (docs/plans.md), drawn by the game's own renderer: belts,
 * bridges and buildings as they would look once pasted, without deposits nor items.
 */
export function planWorld(clip: Clip): World {
  const state = createInitialState(1);
  const world = new World(state, new SceneDeposits([]));
  const ox = PLAN_ORIGIN.x;
  const oy = PLAN_ORIGIN.y;
  for (const b of clip.buildings) {
    const placed = world.addBuilding(b.type, ox + b.x, oy + b.y, b.rot, {
      mirror: b.mirror,
      ...(b.edition ? { native: b.edition } : {}),
      ...(b.filter ? { filter: { ...b.filter } } : {}),
    });
    if (b.priority) {
      world.setBuildingPriority(
        placed,
        key(ox + b.priority.x, oy + b.priority.y) * 4 + b.priority.face,
      );
    }
  }
  // A belt on a building's tile is a tunnel under it (docs/obstacles): it stays.
  for (const b of clip.belts) {
    world.setBeltPriority(world.setBelt(ox + b.x, oy + b.y, b.outputs), b.priority);
  }
  for (const b of clip.bridges) {
    if (world.occupancy.has(key(ox + b.x, oy + b.y))) continue;
    world.setBridge(ox + b.x, oy + b.y, b.h, b.v);
  }
  return world;
}

/** Zoom that shows the whole plan in a `w` × `h` CSS pixel view, with a margin in tiles. */
export function fitZoom(clip: Clip, w: number, h: number, margin = 1): number {
  return Math.min(w / ((clip.w + margin * 2) * TILE_PX), h / ((clip.h + margin * 2) * TILE_PX));
}

/** Centre of the plan in its world, in tiles. */
export function planCentre(clip: Clip): { x: number; y: number } {
  return { x: PLAN_ORIGIN.x + clip.w / 2, y: PLAN_ORIGIN.y + clip.h / 2 };
}

/**
 * Small still picture of a plan for the list (docs/plans.md), drawn once by the game's
 * renderer in a canvas of `w` × `h` CSS pixels.
 */
export function planThumbnail(clip: Clip, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'plan-thumb-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  try {
    const camera = new Camera();
    const renderer = new Renderer(canvas, camera);
    renderer.reducedMotion = true;
    renderer.resize(w, h, window.devicePixelRatio || 1);
    camera.zoom = fitZoom(clip, w, h, 0.6);
    const c = planCentre(clip);
    camera.centerOn(c.x, c.y);
    renderer.draw(planWorld(clip), NO_GHOST, 0);
  } catch {
    // No 2D canvas (tests without a browser): an empty picture.
  }
  return canvas;
}
