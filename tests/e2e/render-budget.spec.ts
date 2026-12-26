import { expect, test, type Page } from '@playwright/test';
import { gameUrl } from './helpers';

/**
 * Drawing budgets (DECISIONS "Budgets de dessin"): what one frame of a dense factory costs,
 * counted rather than timed, so that it is the same on every machine. Over a budget, first
 * look for something drawn again on every frame that could come from a picture
 * (`render/pictures.ts`); raise the budget only on purpose, and say why in the PR.
 */
interface Cost {
  /** Paths and texts drawn: hand-drawn chalk costs dozens of these per building. */
  strokes: number;
  /** Pictures and plain rectangles: cheap, but not free. */
  pictures: number;
  /** Bitmaps created: none once everything on screen has been drawn. */
  bitmaps: number;
}

async function costOf(page: Page, zoom: number, zooming = false): Promise<Cost> {
  return page.evaluate(
    ([z, moving]) => {
      const api = window.__chalkflow;
      if (!api) throw new Error('debug API missing');
      api.loadDense();
      api.lookAt(100, 75, z);
      // A whole turn of the longest cycles: every image of the films has been drawn once.
      api.drawDense(moving ? 60 : 190, { zooming: moving });

      const count = { strokes: 0, pictures: 0, bitmaps: 0 };
      const undo: (() => void)[] = [];
      const watch = (on: object, name: string, kind: keyof typeof count): void => {
        const target = on as Record<string, (...args: unknown[]) => unknown>;
        const real = target[name] as (...args: unknown[]) => unknown;
        target[name] = function (this: unknown, ...args: unknown[]) {
          if (name !== 'createElement' || args[0] === 'canvas') count[kind]++;
          return real.apply(this, args);
        };
        undo.push(() => (target[name] = real));
      };
      const ctx = CanvasRenderingContext2D.prototype;
      for (const name of ['stroke', 'fill', 'fillText', 'clip']) watch(ctx, name, 'strokes');
      for (const name of ['drawImage', 'fillRect']) watch(ctx, name, 'pictures');
      watch(document, 'createElement', 'bitmaps');
      const frames = 20;
      api.drawDense(frames, { from: 200, zooming: moving });
      for (const f of undo) f();
      return {
        strokes: Math.round(count.strokes / frames),
        pictures: Math.round(count.pictures / frames),
        bitmaps: Math.round(count.bitmaps / frames),
      };
    },
    [zoom, zooming] as const,
  );
}

test.use({ viewport: { width: 1280, height: 720 } });

/** About 20 % above what a frame costs today. */
const BUDGETS: { name: string; zoom: number; dpr: number; zooming?: boolean; max: Cost }[] = [
  { name: 'far', zoom: 0.35, dpr: 1, max: { strokes: 3000, pictures: 6700, bitmaps: 0 } },
  { name: 'normal', zoom: 0.8, dpr: 1, max: { strokes: 470, pictures: 2300, bitmaps: 0 } },
  { name: 'dense screen', zoom: 1, dpr: 2, max: { strokes: 370, pictures: 1650, bitmaps: 0 } },
  {
    name: 'zooming',
    zoom: 0.8,
    dpr: 1,
    zooming: true,
    max: { strokes: 850, pictures: 2000, bitmaps: 2 },
  },
];

for (const { name, zoom, dpr, zooming, max } of BUDGETS) {
  test.describe(name, () => {
    test.use({ deviceScaleFactor: dpr });
    test('a frame of a dense factory stays within its drawing budget', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(gameUrl());
      const cost = await costOf(page, zoom, zooming);
      expect(cost.strokes, 'paths and texts').toBeLessThanOrEqual(max.strokes);
      expect(cost.pictures, 'pictures and rectangles').toBeLessThanOrEqual(max.pictures);
      expect(cost.bitmaps, 'bitmaps created').toBeLessThanOrEqual(max.bitmaps);
      expect(errors).toEqual([]);
    });
  });
}
