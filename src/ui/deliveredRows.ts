import { type Track, TRACKS } from '../config/balance';
import type { GameState } from '../sim/state';
import type { DeliveryStats } from '../sim/stats';

/** What a delivered number is for: the level, upgrades, or nothing any more (greyed). */
export type DeliveredRank = 'target' | 'upgrade' | 'other';

/** One row of the delivered numbers panel. */
export interface DeliveredRow {
  value: number;
  rank: DeliveredRank;
  /** Upgrade tracks asking for it (rank `upgrade`). */
  tracks: Track[];
  /** Items per second over the last minute. */
  rate: number;
  /** Buildings whose items of this value reached the hub (the sources navigator). */
  sources: number;
}

const ORDER: Readonly<Record<DeliveredRank, number>> = { target: 0, upgrade: 1, other: 2 };

/**
 * Rows of the delivered numbers panel (PLAN §9.2): the values delivered over the last minute
 * and the ones asked for. The level target first, then upgrade numbers, then the others; by
 * rate, then by value. Pure: the panel and its tutorial demo draw the same rows.
 */
export function deliveredRows(state: GameState, stats: DeliveryStats): DeliveredRow[] {
  const target = state.levelRequirement?.value ?? null;
  const usedBy = new Map<number, Track[]>();
  for (const track of TRACKS) {
    for (const r of state.upgradeReqs[track]) {
      const list = usedBy.get(r.value) ?? [];
      if (!list.includes(track)) list.push(track);
      usedBy.set(r.value, list);
    }
  }
  const rates = stats.rates();
  const values = new Set<number>(rates.keys());
  if (target !== null) values.add(target);
  for (const v of usedBy.keys()) values.add(v);
  const rows = [...values].map((value): DeliveredRow => ({
    value,
    rank: value === target ? 'target' : usedBy.has(value) ? 'upgrade' : 'other',
    tracks: usedBy.get(value) ?? [],
    rate: rates.get(value) ?? 0,
    sources: stats.sources(value).length,
  }));
  return rows.sort((a, b) => ORDER[a.rank] - ORDER[b.rank] || b.rate - a.rate || a.value - b.value);
}
