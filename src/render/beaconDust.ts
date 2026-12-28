/**
 * Balise (docs/objets/beacon.md, issue 205): a building a lit balise speeds up gives off a
 * chalk smoke that rises, in the chalk of that balise. The better the balise, the more grains
 * and the faster they go. It is the only mark of the acceleration: no echo, no flash.
 *
 * As the dust of the editions (`render/editionDust.ts`), it is a short film worked out once
 * per footprint and balise, in a few takes, that each building starts at its own moment. Its
 * grains go into the frame's `DustBatch` (`render/dustBatch.ts`), with those of the editions.
 */
import { BEACON_CHALK } from '../config/beacon';
import type { SpecialEdition } from '../config/cards';
import { BEACON_FIZZ, DUST_ALPHA_STEPS } from '../config/effects';
import { type Graded, type Shape, along, outlineCorners, shapeOf } from './buildingOutline';
import type { Camera } from './camera';
import { hash01 } from './chalk';
import { type DustBatch, type DustGrain, type DustGroup, groupGrains } from './dustBatch';

/** A balise by its edition: `base` without one. */
export type BeaconTier = 'base' | SpecialEdition;

export function beaconTier(edition: SpecialEdition | undefined): BeaconTier {
  return edition ?? 'base';
}

/** Which take of the film a building plays, and at which frame: from its place and the balise. */
export function smokeFrame(
  b: { x: number; y: number },
  tier: BeaconTier,
  time: number,
): { take: number; frame: number } {
  const f = BEACON_FIZZ;
  const take = Math.floor(hash01(b.x * 37 + 3, b.y * 53 + 19) * f.takes);
  const t = (time * f.speed[tier]) / f.loop + hash01(b.x * 17 + 5, b.y * 83 + 7);
  return { take, frame: Math.floor((t - Math.floor(t)) * f.frames) % f.frames };
}

export type SmokeGrain = DustGrain;

/** One grain in `keep` drawn at `zoom` (`BEACON_FIZZ.thin`): 1 close up. */
export function keepAt(zoom: number): number {
  return BEACON_FIZZ.thin.find((s) => zoom < s.below)?.keep ?? 1;
}

/**
 * The grains in the air at a moment `t` (0..1) of a take. The film loops: 1 is 0 again.
 * `keep`: only one grain in `keep`, always the same ones (zoomed out).
 */
export function smokeGrains(
  shape: Pick<Shape, 'tiles' | 'w' | 'h'>,
  tier: BeaconTier,
  take: number,
  t: number,
  keep = 1,
): SmokeGrain[] {
  const f = BEACON_FIZZ;
  const chalk = BEACON_CHALK[tier];
  const corners = outlineCorners(shape.tiles, f.out);
  const count = Math.round(2 * (shape.w + shape.h) * f.grainsPerEdgeTile[tier]);
  const grains: SmokeGrain[] = [];
  for (let i = 0; i < count; i += keep) {
    const chance = (what: number): number =>
      hash01(i * 101 + what * 17, take * 57 + what * 71 + 900);
    // Each grain flies once per loop; spread over it, so that the smoke never thins out.
    const start = t + (i + chance(1)) / count;
    const life = f.minLife + (f.maxLife - f.minLife) * chance(2);
    const u = ((start - Math.floor(start)) * f.loop) / life;
    if (u >= 1) continue;
    const at = chance(3);
    const q = along(corners, at);
    const n = along(corners, Math.min(1, at + 0.004));
    const len = Math.hypot(n[0] - q[0], n[1] - q[1]) || 1;
    const dx = (n[0] - q[0]) / len;
    const dy = (n[1] - q[1]) / len;
    // A little outward, then up, swaying.
    const far = f.reach * (1 - (1 - u) * (1 - u));
    const drift = (chance(4) - 0.5) * f.drift * u;
    grains.push({
      x: q[0] + dy * far + dx * drift + (chance(6) - 0.5) * f.sway * u,
      y: q[1] - dx * far + dy * drift - f.rise * u,
      size: (f.minSize + (f.maxSize - f.minSize) * chance(5)) * (1 - 0.4 * u),
      alpha: 1 - u * u,
      color: i % 3 === 2 ? '#ffffff' : chalk,
    });
  }
  return grains;
}

/**
 * The images of the films, grouped. Bounded: 3 balises × footprints × takes × frames × 3
 * thinnings, and a few dozen numbers each. The key never holds a building: buildings of one
 * footprint share it.
 */
const images = new Map<string, readonly DustGroup[]>();

export function smokeImage(
  shape: Shape,
  tier: BeaconTier,
  take: number,
  frame: number,
  keep = 1,
): readonly DustGroup[] {
  const key = `${tier}|${shape.key}|${take}|${frame}|${keep}`;
  let groups = images.get(key);
  if (!groups) {
    const grains = smokeGrains(shape, tier, take, frame / BEACON_FIZZ.frames, keep);
    groups = groupGrains(grains, DUST_ALPHA_STEPS);
    images.set(key, groups);
  }
  return groups;
}

/**
 * Add the smoke of building `b`, sped up by a balise of `tier`, to `batch`. `time` in simulated
 * seconds; without it (reduced motion), one still image: the mark stays, it does not move.
 */
export function addBeaconDust(
  batch: DustBatch,
  cam: Camera,
  b: Graded,
  tier: BeaconTier,
  time: number | undefined,
): void {
  const { take, frame } = smokeFrame(b, tier, time ?? 0);
  const o = cam.worldToScreen(b.x, b.y);
  batch.add(smokeImage(shapeOf(b), tier, take, frame, keepAt(cam.zoom)), o.x, o.y);
}
