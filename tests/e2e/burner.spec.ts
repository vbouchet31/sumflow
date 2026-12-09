import { expect, test } from '@playwright/test';
import { gameUrl, tileCentre } from './helpers';

/** Brûleur (docs/objets/burner.md): unlock, place with V, it destroys without counting. */
test('Burner: tool, placement, items destroyed and counted nowhere', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="burner"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('burner'));
  await expect(tool).toBeVisible();

  // Key V picks the tool; a click places it, several times (no limit).
  await page.keyboard.press('v');
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('burner');
  await page.mouse.click(...tileCentre(page, 8, -6));
  await page.mouse.click(...tileCentre(page, 10, -6));
  const at = (x: number, y: number) =>
    page.evaluate(([x, y]) => window.__chalkflow?.buildingAt(x, y)?.type ?? null, [x, y] as const);
  await expect.poll(() => at(8, -6)).toBe('burner');
  await expect.poll(() => at(10, -6)).toBe('burner');
  await page.keyboard.press('Escape');

  // Hovering names it.
  await page.mouse.move(...tileCentre(page, 8, -6));
  await expect(page.locator('.tooltip')).toContainText(/Burner|Brûleur/);

  // A burner against an extractor of 1s takes its items: nothing is delivered.
  const placed = await page.evaluate(() => {
    const api = window.__chalkflow;
    const d = api?.findDeposit(1);
    if (!api || !d || !api.place('extractor', d.x, d.y)) return false;
    const e = api.buildingAt(d.x, d.y);
    return e !== null && e !== undefined && api.place('burner', e.x + 3, e.y);
  });
  expect(placed).toBe(true);
  await page.evaluate(() => window.__chalkflow?.step(30));
  const st = await page.evaluate(() => window.__chalkflow?.getState());
  expect(st?.totalDelivered ?? -1).toBe(0);
  expect(st?.level).toBe(1);
  expect(errors).toEqual([]);
});
