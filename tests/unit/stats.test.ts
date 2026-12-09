import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../../src/config/balance';
import { DeliveryStats } from '../../src/sim/stats';

describe('DeliveryStats', () => {
  it('averages over the elapsed time, then over a sliding 60 s window', () => {
    const s = new DeliveryStats();
    for (let tick = 0; tick < 60 * 120; tick++) {
      s.advance(tick);
      if (tick % 30 === 0) s.record(7); // 2 per second
      if (tick < 60 * 30 && tick % 60 === 0) s.record(3); // 1/s during the first 30 s only
    }
    expect(s.rate(7)).toBeCloseTo(2, 1);
    expect(s.rate(3)).toBe(0);
    expect([...s.rates().keys()]).toEqual([7]);
  });

  it('reads completed seconds only: a rate moves once a second', () => {
    const s = new DeliveryStats();
    s.advance(0);
    s.record(5);
    s.record(5);
    expect(s.rate(5)).toBe(0); // the first second is not over yet
    s.advance(TICK_RATE);
    expect(s.rate(5)).toBe(2);
    for (let tick = TICK_RATE; tick < 2 * TICK_RATE; tick++) {
      s.advance(tick);
      if (tick % 10 === 0) s.record(5); // deliveries during the second leave the rate alone
      expect(s.rate(5)).toBe(2);
    }
    s.advance(2 * TICK_RATE);
    expect(s.rate(5)).toBeCloseTo((2 + TICK_RATE / 10) / 2);
  });

  it('keeps a full 60 s window of completed seconds, gaps included', () => {
    const s = new DeliveryStats();
    s.advance(0);
    s.record(4);
    s.advance(TICK_RATE * 60);
    expect(s.rate(4)).toBeCloseTo(1 / 60); // the first second is still in the window
    s.advance(TICK_RATE * 61);
    expect(s.rate(4)).toBe(0);
    s.record(4);
    s.advance(TICK_RATE * 500); // a long gap clears everything but the last second
    expect(s.rate(4)).toBe(0);
  });
});
