import { describe, expect, it } from 'vitest';
import { beltSpeed } from '../../src/config/balance';
import { DEMOS, type DemoId, UI_POINTS, UI_STAGE } from '../../src/tutorial/scenes';
import { DemoScript } from '../../src/tutorial/script';
import { HELP_TIPS } from '../../src/ui/help';

const ids = Object.keys(DEMOS) as DemoId[];

/** Play the whole script frame by frame (60 fps), then `extra` more seconds. */
function play(id: DemoId, touch: boolean, extra = 0): DemoScript {
  const script = new DemoScript(DEMOS[id], touch);
  let guard = 0;
  while (!script.done && guard++ < 10_000) script.advance(1000 / 60);
  for (let i = 0; i < extra * 60; i++) script.advance(1000 / 60);
  return script;
}

describe('tutorial demos', () => {
  for (const id of ids) {
    for (const touch of [false, true]) {
      it(`${id} (${touch ? 'finger' : 'mouse'}): the scripted factory delivers its target`, () => {
        const script = play(id, touch);
        expect(script.done).toBe(true);
        expect(script.delivered.get(DEMOS[id].target) ?? 0).toBeGreaterThan(0);
        // The scene's own objects are all in view.
        const { view } = DEMOS[id];
        for (const b of script.world.state.buildings.values()) {
          if (b.type === 'hub') continue;
          expect(b.x).toBeGreaterThanOrEqual(view.x0);
          expect(b.y).toBeGreaterThanOrEqual(view.y0);
          expect(b.x).toBeLessThanOrEqual(view.x1);
          expect(b.y).toBeLessThanOrEqual(view.y1);
        }
        for (const belt of script.world.state.belts.values()) {
          expect(belt.x).toBeGreaterThanOrEqual(view.x0);
          expect(belt.x).toBeLessThanOrEqual(view.x1);
          expect(belt.y).toBeGreaterThanOrEqual(view.y0);
          expect(belt.y).toBeLessThanOrEqual(view.y1);
        }
      });
    }
  }

  it('the divider demo delivers the quotient and the remainder', () => {
    const script = play('divider', false, 2);
    expect(script.delivered.get(3) ?? 0).toBeGreaterThan(0);
    expect(script.delivered.get(1) ?? 0).toBeGreaterThan(0);
  });

  it('the bridge demo crosses the first belt with a bridge', () => {
    const script = play('bridge', false);
    expect(script.world.state.bridges.size).toBe(1);
    expect(script.delivered.get(1) ?? 0).toBeGreaterThan(0);
  });

  it('the tunnel demo passes under the ruler, then under an extractor', () => {
    const script = play('tunnel', false, 2);
    const { world } = script;
    const under = [...world.state.belts.values()].filter((b) => world.isUnderground(b));
    const below = under.filter((b) => world.buildingAt(b.x, b.y)?.type === 'extractor');
    expect(under.length).toBeGreaterThan(below.length);
    expect(below.map((b) => b.x).sort((a, b) => a - b)).toEqual([9, 10, 11]);
    for (const b of under) expect(world.tunnelRun(b).ok).toBe(true);
    // Both lines reach the hub, with ones only.
    expect([...script.delivered.keys()]).toEqual([1]);
    expect(world.beltAt(3, 0)).not.toBeNull();
    expect(world.beltAt(3, 1)).not.toBeNull();
  });

  it('nothing but the scene result reaches the hub in the operator demos', () => {
    for (const id of ['adder', 'multiplier', 'subtractor', 'exponent'] as const) {
      const script = play(id, false, 2);
      expect([...script.delivered.keys()]).toEqual([DEMOS[id].target]);
    }
  });

  it('a still picture ends with the factory built and running', () => {
    const script = new DemoScript(DEMOS.adder);
    script.finish();
    expect(script.done).toBe(true);
    expect(script.pointer.visible).toBe(false);
    expect(script.world.state.belts.size).toBeGreaterThan(4);
    expect(script.delivered.get(3) ?? 0).toBeGreaterThan(0);
  });

  it('a finger shows no ghost while it is up', () => {
    const script = new DemoScript(DEMOS.start, true);
    // Somewhere in the first move towards the deposit.
    script.advance(500);
    script.advance(100);
    expect(script.tools.ghost().buildings).toEqual([]);
  });

  describe('upgrades demo', () => {
    it('buys the real belt upgrade: level 1 to 2, the panel opens then closes', () => {
      const script = new DemoScript(DEMOS.upgrades);
      const state = script.world.state;
      expect(state.upgrades.belt).toBe(1);
      expect(script.ui).toMatchObject({ badge: true, panel: false, bought: false });
      let sawPanel = false;
      let guard = 0;
      while (!script.done && guard++ < 10_000) {
        script.advance(1000 / 60);
        if (script.ui.panel) sawPanel = true;
      }
      expect(sawPanel).toBe(true);
      expect(state.upgrades.belt).toBe(2);
      expect(beltSpeed(state.upgrades.belt)).toBe(2 * beltSpeed(1));
      expect(script.ui).toMatchObject({ badge: false, panel: false, bought: true, result: true });
      expect(script.pointer.visible).toBe(false);
    });

    it('starts with the belt upgrade ready and the extractor one not', () => {
      const { upgradeReqs } = new DemoScript(DEMOS.upgrades).world.state;
      expect(upgradeReqs.belt.length).toBeGreaterThan(0);
      expect(upgradeReqs.belt.every((r) => r.delivered >= r.required)).toBe(true);
      expect(upgradeReqs.extractor.some((r) => r.delivered < r.required)).toBe(true);
    });

    it('its still picture rests the pointer on the Upgrade button, panel open', () => {
      const script = new DemoScript(DEMOS.upgrades);
      script.finish();
      expect(script.ui).toMatchObject({ panel: true, bought: false, badge: true });
      expect(script.pointer.visible).toBe(true);
      expect(script.pointer.x).toBeCloseTo(UI_POINTS.buy.x, 0);
      expect(script.pointer.y).toBeCloseTo(UI_POINTS.buy.y, 0);
      expect(script.world.state.upgrades.belt).toBe(1);
    });

    it('its click targets lie in the picture of the interface', () => {
      for (const p of Object.values(UI_POINTS)) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(UI_STAGE.w);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(UI_STAGE.h);
      }
    });

    it('its view has the shape of the picture (18 units per tile), so both line up', () => {
      const { view } = DEMOS.upgrades;
      expect((view.x1 - view.x0 + 2) * 18).toBe(UI_STAGE.w);
      expect((view.y1 - view.y0 + 2) * 18).toBe(UI_STAGE.h);
    });
  });

  it('every building tip has a demo, and every demo a tip', () => {
    const withDemo = HELP_TIPS.flatMap((tip) => (tip.demo ? [tip.demo] : []));
    expect(new Set(withDemo)).toEqual(new Set(ids));
  });
});
