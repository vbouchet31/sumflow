import { expect, test } from '@playwright/test';
import { gameUrl, tileCentre } from './helpers';

/** Hub satellite (docs/objets/satellite.md): unlock, place with J, deliver through it. */
test('Satellite hub: tool, placement, deliveries count for the level', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="satellite"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('satellite'));
  await expect(tool).toBeVisible();

  // Key J picks the tool; a click places it, several times (no limit).
  await page.keyboard.press('j');
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('satellite');
  await page.mouse.click(...tileCentre(page, 8, -6));
  await page.mouse.click(...tileCentre(page, 12, -6));
  const at = (x: number, y: number) =>
    page.evaluate(([x, y]) => window.__chalkflow?.buildingAt(x, y)?.type ?? null, [x, y] as const);
  await expect.poll(() => at(8, -6)).toBe('satellite');
  await expect.poll(() => at(12, -6)).toBe('satellite');
  await page.keyboard.press('Escape');

  // Hovering names it.
  await page.mouse.move(...tileCentre(page, 8, -6));
  await expect(page.locator('.tooltip')).toContainText(/Satellite hub|Hub satellite/);

  // A satellite against an extractor of 1s takes its items: they count for level 1.
  const placed = await page.evaluate(() => {
    const api = window.__chalkflow;
    const d = api?.findDeposit(1);
    if (!api || !d || !api.place('extractor', d.x, d.y)) return false;
    const e = api.buildingAt(d.x, d.y);
    return e !== null && e !== undefined && api.place('satellite', e.x + 3, e.y);
  });
  expect(placed).toBe(true);
  await page.evaluate(() => window.__chalkflow?.step(30));
  const st = await page.evaluate(() => window.__chalkflow?.getState());
  expect(st?.totalDelivered ?? 0).toBeGreaterThan(0);
  expect(st?.level).toBe(2);
  expect(errors).toEqual([]);
});
