/**
 * Trieur (docs/objets/sorter.md): each item leaves unchanged through ✓ (`outQ`) when it
 * passes the building's filter, through ✗ (`outR`) otherwise. One item at a time, at the
 * speed of the `sorter` upgrade track; the item at the head waits while its output is full.
 */
import { OUTPUT_BUFFER_SIZE, sorterSpeed, TICK_DT } from '../config/balance';
import { CARDS } from '../config/cards';
import {
  BASE_FILTER_MODES,
  FILTER_MODES,
  type FilterMode,
  passesFilter,
  type SorterFilter,
} from '../config/sorter';
import { beaconSpeed } from './beacon';
import { EPS } from './belts';
import type { Building } from './entities';
import { editionEffect } from './inventory';
import { simLists } from './order';
import type { GameState } from './state';
import type { World } from './world';

/** Filter of a Trieur placed without one (never seen in play: the tool always gives one). */
export const DEFAULT_SORTER_FILTER: Readonly<SorterFilter> = { mode: 'eq', n: 1 };

/** Modes given by each filter card, by card id. */
const FILTER_CARDS = new Map<string, readonly FilterMode[]>(
  CARDS.flatMap((c) => (c.effect.kind === 'filter' ? [[c.id, c.effect.modes] as const] : [])),
);

/** Filters the player can choose: `=` with the Trieur, then those of the filter cards picked. */
export function ownedFilterModes(state: GameState): FilterMode[] {
  const owned = new Set<FilterMode>(BASE_FILTER_MODES);
  for (const p of state.picks) {
    const e = FILTER_CARDS.get(p.card);
    if (e) for (const m of e) owned.add(m);
  }
  return FILTER_MODES.filter((m) => owned.has(m));
}

/**
 * Seconds per item of a Trieur: its track's level, its edition and, for a placed one (`id`),
 * the best lit balise reaching it (docs/objets/beacon.md), the factors multiplied.
 */
export function sorterCycle(
  world: World,
  b: { type: Building['type']; edition?: Building['edition'] | undefined; id?: number },
): number {
  const beacon = b.id === undefined ? 1 : beaconSpeed(world, b.id);
  return 1 / (sorterSpeed(world.state.upgrades.sorter) * (editionEffect(b).speed ?? 1) * beacon);
}

/** Output buffer the head item goes to, or null when there is no item. */
function destination(b: Building): number[] | undefined | null {
  const head = b.inA?.[0];
  if (head === undefined) return null;
  return passesFilter(b.filter ?? DEFAULT_SORTER_FILTER, head) ? b.outQ : b.outR;
}

function canStart(b: Building): boolean {
  const dest = destination(b);
  return dest !== null && dest !== undefined && dest.length < OUTPUT_BUFFER_SIZE;
}

/** Step of the tick after the operators: every Trieur advances its item. */
export function stepSorters(world: World): void {
  for (const b of simLists(world).sorters) {
    let cycle = b.cycle ?? -1;
    if (cycle < 0) {
      if (!canStart(b)) continue;
      cycle = sorterCycle(world, b);
    }
    cycle -= TICK_DT;
    while (cycle <= EPS) {
      const dest = destination(b);
      const v = b.inA?.shift();
      // No flash: at belt speed it would flicker.
      if (v !== undefined && dest) dest.push(v);
      if (!canStart(b)) {
        cycle = -1;
        break;
      }
      cycle += sorterCycle(world, b);
    }
    b.cycle = cycle;
  }
}
