import { describe, expect, it } from 'vitest';
import { beltSpeed } from '../../src/config/balance';
import { DEMOS, type DemoId, UI_POINTS, UI_STAGE } from '../../src/tutorial/scenes';
import { DemoScript } from '../../src/tutorial/script';
import { isFeatureUnlocked } from '../../src/sim/state';
import { deliveredRows } from '../../src/ui/deliveredRows';
import { HELP_TIPS } from '../../src/ui/help';
import { key } from '../../src/core/grid';
import { t } from '../../src/i18n';

const ids = Object.keys(DEMOS) as DemoId[];

/** Play the whole script frame by frame (60 fps), then `extra` more seconds. */
function play(id: DemoId, touch: boolean, extra = 0): DemoScript {
  const script = new DemoScript(DEMOS[id], touch);
  let guard = 0;
  while (!script.done && guard++ < 10_000) script.advance(1000 / 60);
  for (let i = 0; i < extra * 60; i++) script.advance(1000 / 60);
  return script;
}

/** The view of scene `id` once its glides (`look`) are done. */
function glidedView(id: DemoId): { x0: number; y0: number; x1: number; y1: number } {
  const { view, steps } = DEMOS[id];
  let dx = 0;
  let dy = 0;
  for (const step of steps)
    for (const a of step.actions)
      if (a.kind === 'look') {
        dx += a.by.x;
        dy += a.by.y;
      }
  return { x0: view.x0 + dx, y0: view.y0 + dy, x1: view.x1 + dx, y1: view.y1 + dy };
}

describe('tutorial demos', () => {
  for (const id of ids) {
    for (const touch of [false, true]) {
      it(`${id} (${touch ? 'finger' : 'mouse'}): the scripted factory delivers its target`, () => {
        const script = play(id, touch);
        expect(script.done).toBe(true);
        expect(script.delivered.get(DEMOS[id].target) ?? 0).toBeGreaterThan(0);
        // The scene's own objects are all in view, or in the view the sources demo glides
        // to for the old line of the ∑ factory (only its belt shows from the hub).
        const views = [DEMOS[id].view];
        if (DEMOS[id].prebuilt === DEMOS.sources.prebuilt) views.push(glidedView('sources'));
        const inView = (x: number, y: number): boolean =>
          views.some((v) => x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1);
        for (const b of script.world.state.buildings.values()) {
          if (b.type === 'hub') continue;
          expect(inView(b.x, b.y), `${b.type} at ${b.x}, ${b.y}`).toBe(true);
        }
        for (const belt of script.world.state.belts.values()) {
          expect(inView(belt.x, belt.y), `belt at ${belt.x}, ${belt.y}`).toBe(true);
        }
      });
    }
  }

  it('the clipboard demo pastes a second line, with the mouse and with a finger', () => {
    for (const touch of [false, true]) {
      const { state } = play('clipboard', touch).world;
      const types = [...state.buildings.values()].map((b) => b.type).sort();
      expect(types).toEqual(['adder', 'adder', 'extractor', 'extractor', 'hub']);
      expect(state.belts.size % 2).toBe(0);
    }
  });

  it('the eraser demo wipes every old number before the new line reaches the hub', () => {
    const script = play('eraser', false, 10);
    expect([...script.delivered.keys()]).toEqual([2]);
    for (const b of script.world.state.belts.values()) if (b.item) expect(b.item.value).toBe(2);
  });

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

  describe('∑ demos (docs/objets/delivered.md, sources.md)', () => {
    it('the factory already runs: the level 3 first, the old 2 greyed, the level never ends', () => {
      for (const id of ['delivered', 'sources'] as const) {
        const script = new DemoScript(DEMOS[id]);
        const { state, stats } = script.world;
        const rows = () => deliveredRows(state, stats).map((r) => [r.value, r.rank]);
        expect(rows()).toEqual([
          [3, 'target'],
          [2, 'other'],
        ]);
        expect(deliveredRows(state, stats).every((r) => r.rate > 0)).toBe(true);
        let guard = 0;
        while (!script.done && guard++ < 10_000) script.advance(1000 / 60);
        for (let i = 0; i < 2 * 60; i++) script.advance(1000 / 60);
        expect(state.level).toBe(1);
        expect(rows()).toEqual([
          [3, 'target'],
          [2, 'other'],
        ]);
      }
    });

    it('delivered: ∑ opens the panel, which closes at the end; numbers are not clickable', () => {
      const script = new DemoScript(DEMOS.delivered);
      expect(isFeatureUnlocked(script.world.state, 'delivered')).toBe(true);
      expect(isFeatureUnlocked(script.world.state, 'sources')).toBe(false);
      let sawPanel = false;
      let guard = 0;
      while (!script.done && guard++ < 10_000) {
        script.advance(1000 / 60);
        if (script.ui.delivered) sawPanel = true;
        expect(script.ui.located).toBeNull();
      }
      expect(sawPanel).toBe(true);
      expect(script.ui.delivered).toBe(false);
      expect(script.pointer.visible).toBe(false);
    });

    it('delivered: its still picture shows the open panel, the pointer on its close button', () => {
      const script = new DemoScript(DEMOS.delivered);
      script.finish();
      expect(script.ui.delivered).toBe(true);
      expect(script.pointer.x).toBeCloseTo(UI_POINTS.close.x, 0);
      expect(script.pointer.y).toBeCloseTo(UI_POINTS.close.y, 0);
    });

    it('sources: a click on the 2 takes the view to the old adder that makes it', () => {
      const script = new DemoScript(DEMOS.sources);
      const { world } = script;
      const source = world.stats.sources(2)[0];
      const adder = source ? world.state.buildings.get(source.id) : undefined;
      expect(adder?.type).toBe('adder');
      if (!adder) return;
      const { view } = DEMOS.sources;
      expect(adder.x).toBeLessThan(view.x0); // out of view at first
      script.finish();
      expect(script.ui).toMatchObject({ delivered: true, located: 2 });
      expect(script.pointer.x).toBeCloseTo(UI_POINTS.pillClose.x, 0);
      const after = glidedView('sources');
      expect(adder.x).toBeGreaterThanOrEqual(after.x0 + 4);
      // Left of the panel, which covers the right of the picture from x 304 (tile 16.9).
      expect(adder.x + 2).toBeLessThanOrEqual(after.x0 + 15);
    });

    it('both share the frame of the upgrades demo, so tiles and interface line up', () => {
      expect(DEMOS.delivered.view).toEqual(DEMOS.upgrades.view);
      expect(DEMOS.sources.view).toEqual(DEMOS.upgrades.view);
    });
  });

  describe('marker demo (docs/objets/markers.md)', () => {
    it('writes the note letter by letter, zooms out, then comes back to the marker', () => {
      const script = new DemoScript(DEMOS.markers);
      const marker = () => script.world.state.markers.get(key(16, -2))?.text;
      const notes = new Set<string>();
      let lowest = 1;
      let guard = 0;
      while (!script.done && guard++ < 10_000) {
        script.advance(1000 / 60);
        const text = marker();
        if (text !== undefined) notes.add(text);
        lowest = Math.min(lowest, script.ui.zoom);
      }
      // Written letter by letter.
      expect(notes.size).toBe(t('tut.mark.note').length);
      expect(marker()).toBe(t('tut.mark.note'));
      // Far enough out that only markers are drawn (LOD below the deposit text).
      expect(lowest).toBeLessThan(0.2);
      // Back in, centred on the marker.
      expect(script.ui.zoom).toBeGreaterThan(1);
      const { view } = DEMOS.markers;
      expect((view.x0 + view.x1 + 1) / 2 + script.ui.look.x).toBeCloseTo(16.5, 0);
      expect((view.y0 + view.y1 + 1) / 2 + script.ui.look.y).toBeCloseTo(-1.5, 0);
    });

    it('its still picture shows the marker and its note', () => {
      const script = new DemoScript(DEMOS.markers);
      script.finish();
      expect(script.world.state.markers.get(key(16, -2))?.text).toBe(t('tut.mark.note'));
    });
  });

  it('every building tip has a demo, and every demo a tip', () => {
    const withDemo = HELP_TIPS.flatMap((tip) => (tip.demo ? [tip.demo] : []));
    expect(new Set(withDemo)).toEqual(new Set(ids));
  });
});
