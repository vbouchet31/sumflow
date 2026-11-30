import { STATS_WINDOW_SECONDS, TICK_RATE } from '../config/balance';

/** Items delivered in one second: by value, then by source building id (-1 unknown). */
type Bucket = Map<number, Map<number, number>>;

/** One building feeding the hub with a value, and its rate (items/s). */
export interface DeliverySource {
  id: number;
  rate: number;
}

/**
 * Delivery statistics (PLAN §7.1): per-value counts in one-second buckets over a sliding
 * 60 s window, split by the building each item came from. Runtime only, rebuilt after
 * loading.
 */
export class DeliveryStats {
  private readonly buckets: Bucket[] = [];
  private bucket = 0;
  private second = -1;
  private seconds = 0;

  constructor() {
    for (let i = 0; i < STATS_WINDOW_SECONDS; i++) this.buckets.push(new Map());
  }

  /** Move to the bucket of `tick` (clearing buckets that fell out of the window). */
  advance(tick: number): void {
    const second = Math.floor(tick / TICK_RATE);
    if (second === this.second) return;
    const steps = this.second < 0 ? 1 : Math.min(STATS_WINDOW_SECONDS, second - this.second);
    for (let i = 0; i < steps; i++) {
      this.bucket = (this.bucket + 1) % STATS_WINDOW_SECONDS;
      this.buckets[this.bucket]?.clear();
      this.seconds = Math.min(STATS_WINDOW_SECONDS, this.seconds + 1);
    }
    this.second = second;
  }

  /** Count one item of `value` from building `src` (-1 when unknown). */
  record(value: number, src = -1): void {
    const b = this.buckets[this.bucket];
    if (!b) return;
    let bySrc = b.get(value);
    if (!bySrc) b.set(value, (bySrc = new Map()));
    bySrc.set(src, (bySrc.get(src) ?? 0) + 1);
  }

  /** Items of `value` per second, averaged over the window (or the time elapsed so far). */
  rate(value: number): number {
    let sum = 0;
    for (const b of this.buckets) {
      const bySrc = b.get(value);
      if (bySrc) for (const n of bySrc.values()) sum += n;
    }
    return this.seconds > 0 ? sum / this.seconds : 0;
  }

  /** All values delivered in the window with their rate (items/s). */
  rates(): Map<number, number> {
    const totals = new Map<number, number>();
    for (const b of this.buckets) {
      for (const [v, bySrc] of b) {
        let n = 0;
        for (const c of bySrc.values()) n += c;
        totals.set(v, (totals.get(v) ?? 0) + n);
      }
    }
    const out = new Map<number, number>();
    for (const [v, n] of totals) out.set(v, this.seconds > 0 ? n / this.seconds : 0);
    return out;
  }

  /**
   * Buildings whose items of `value` reached the hub in the window, biggest rate first
   * (ties by id). Unknown origins (-1) are left out.
   */
  sources(value: number): DeliverySource[] {
    const totals = new Map<number, number>();
    for (const b of this.buckets) {
      const bySrc = b.get(value);
      if (!bySrc) continue;
      for (const [id, n] of bySrc) if (id >= 0) totals.set(id, (totals.get(id) ?? 0) + n);
    }
    const out: DeliverySource[] = [];
    for (const [id, n] of totals) out.push({ id, rate: this.seconds > 0 ? n / this.seconds : 0 });
    return out.sort((a, b) => b.rate - a.rate || a.id - b.id);
  }
}
