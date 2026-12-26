import { BUILDINGS, type BuildingType, isTeleporter, SPECIAL_TYPES } from '../config/buildings';
import { E, S, W } from '../core/grid';
import { type Building, dirMask } from '../sim/entities';
import type { World } from '../sim/world';

/**
 * Dense factory to measure the drawing (the reference scenario measures the simulation: its
 * buildings are far apart). Strips of buildings side by side between full belts, a third of
 * them in an edition. Nothing is simulated: `animateDense` moves everything by itself, so
 * every run draws the same frames.
 */
export const DENSE = { x: 20, y: 20, w: 168, strips: 28, pitch: 4 } as const;

/** Kinds a factory holds few of: one strip in `RARE_EVERY`. A new kind lands here by itself. */
const RARE_EVERY = 7;
const COMMON: readonly BuildingType[] = [
  'extractor',
  'adder',
  'multiplier',
  'storage',
  'subtractor',
  'divider',
  'exponent',
  'reverse',
  'sorter',
  'square',
];
const RARE = (Object.keys(BUILDINGS) as BuildingType[]).filter(
  // The hub is there already; a vein needs its card.
  (t) => t !== 'hub' && t !== 'vein' && !COMMON.includes(t),
);

/** Build the dense factory in `world` (expected to be a fresh game, paused). */
export function buildDenseScene(world: World): void {
  let n = 0;
  for (let strip = 0; strip < DENSE.strips; strip++) {
    const y = DENSE.y + strip * DENSE.pitch;
    for (let x = DENSE.x; x < DENSE.x + DENSE.w; x++)
      world.setBelt(x, y, dirMask(strip % 2 ? W : E));
    const kinds = strip % RARE_EVERY === RARE_EVERY - 1 ? RARE : COMMON;
    let x = DENSE.x;
    for (let i = strip * 3; ; i++) {
      const type = kinds[i % kinds.length] as BuildingType;
      const { w } = BUILDINGS[type];
      if (x + w + 1 > DENSE.x + DENSE.w) break;
      const b = world.addBuilding(type, x, y + 1, 0, extraOf(type, n));
      if (n % 3 === 0 && !isTeleporter(type) && type !== 'burner' && type !== 'satellite')
        b.edition = n % 2 ? 'brillante' : 'legendaire';
      n++;
      x += w;
      if (i % 4 === 0) {
        for (let dy = 1; dy < DENSE.pitch; dy++) world.setBelt(x, y + dy, dirMask(S));
        x++;
      }
    }
  }
  animateDense(world, 0);
}

function extraOf(type: BuildingType, n: number) {
  if (type === 'extractor') return { extractValue: 1 + (n % 12) };
  if (isTeleporter(type)) return { pair: n % 4 };
  return {};
}

/** Put the scene at `tick`: items along the belts, cycles and flashes of every building. */
export function animateDense(world: World, tick: number): void {
  const { state } = world;
  state.tick = tick;
  for (const b of state.belts.values()) {
    const value = 1 + ((b.x * 7 + b.y * 13) % 40);
    b.item = { value, progress: (tick / 15) % 1, from: null, stamp: 0, src: -1 };
  }
  for (const b of state.buildings.values()) animateBuilding(b, tick);
}

function animateBuilding(b: Building, tick: number): void {
  if (b.type === 'hub') return;
  if (b.type === 'beacon' || b.type === 'big-beacon') {
    b.beacon = 0;
    b.fuel = 1e6;
  }
  if (b.type === 'storage') {
    b.storeValue = 1 + (b.id % 30);
    b.storeCount = 1000 + ((b.id * 700 + tick) % 8000);
  }
  // Slow cycles, 1 to 3 s: the disc moves (it stands still from 4 operations per second).
  const length = 60 + (b.id % 6) * 24;
  const phase = (tick + b.id * 17) % length;
  b.cycleLen = length / 60;
  b.cycle = (length - phase) / 60;
  b.flashTick = tick - phase;
  if (SPECIAL_TYPES.some((t) => t === b.type)) b.totalCount = Math.floor(phase / 30) % 2;
}
