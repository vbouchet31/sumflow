import { expect, test } from '@playwright/test';

test('a seeded map is reproducible and shows the seed in the debug panel', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await expect(page.locator('.debug-panel')).toContainText('42');

  const first = await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    return { seed: api.getState().seed, one: api.findDeposit(1), ten: api.findDeposit(10) };
  });
  expect(first.seed).toBe(42);
  expect(first.ten).toBeNull();
  if (!first.one) throw new Error('no deposit of 1');
  expect(Math.hypot(first.one.x, first.one.y)).toBeLessThan(16.5);

  await page.reload();
  const again = await page.evaluate(() => window.__chalkflow?.findDeposit(1) ?? null);
  expect(again).toEqual(first.one);

  const covered = await page.evaluate(([x, y]) => window.__chalkflow?.depositAt(x, y) ?? null, [
    first.one.x - 1,
    first.one.y + 1,
  ] as const);
  expect(covered).toEqual(first.one);
});

test('zoomed out, the hub keeps its target as long as the deposits keep theirs', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await page.waitForFunction(() => window.__chalkflow !== undefined);
  // Texts written in the middle of the view (the hub) during one frame.
  const hubTexts = (zoom: number): Promise<string[]> =>
    page.evaluate((z) => {
      const api = window.__chalkflow;
      if (!api) throw new Error('debug API missing');
      api.setLevel(6);
      api.lookAt(0, 0, z);
      const texts: string[] = [];
      const proto = CanvasRenderingContext2D.prototype;
      const real = proto.fillText;
      proto.fillText = function (text, x, y) {
        const near = 3 * 32 * z;
        if (
          this.canvas.id === 'world' &&
          Math.abs(x - innerWidth / 2) < near &&
          Math.abs(y - innerHeight / 2) < near
        )
          texts.push(text);
        real.call(this, text, x, y);
      };
      api.drawDense(1);
      proto.fillText = real;
      return texts;
    }, zoom);
  const target = await page.evaluate(() => {
    window.__chalkflow?.setLevel(6);
    return String(window.__chalkflow?.getState().levelRequirement?.value);
  });

  expect((await hubTexts(0.31)).length).toBeGreaterThan(2);
  expect(await hubTexts(0.29)).toEqual([target]);
  expect(await hubTexts(0.13)).toEqual([target]);
  expect(await hubTexts(0.11)).toEqual([]);
});
