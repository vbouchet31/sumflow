import { expect, test } from '@playwright/test';
import { gameUrl, tileCentre } from './helpers';

/** Téléporteur (docs/objets/teleporter.md): card, tool (start then arrival), click, demolish. */
test('Teleporter: place a pair, stop halfway, select, demolish', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="teleporter"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('teleporter'));
  await expect(tool).toBeVisible();
  await expect(tool.locator('.build-badge')).toHaveText('×1');

  const at = (x: number, y: number) =>
    page.evaluate(([x, y]) => window.__chalkflow?.buildingAt(x, y)?.type ?? null, [x, y] as const);

  // Key K picks the tool. A first click puts the start down; Escape takes it back.
  await page.keyboard.press('k');
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('teleporter');
  await page.mouse.click(...tileCentre(page, 8, -8));
  expect(await at(8, -8)).toBeNull();
  await expect(page.locator('.tool-hint-text')).toContainText(/arrivée|arrival/i);
  await page.keyboard.press('Escape');
  expect(await at(8, -8)).toBeNull();
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('teleporter');

  // Start, then arrival: both land, and the tool is put down (no pair left).
  await page.mouse.click(...tileCentre(page, 8, -8));
  await page.mouse.click(...tileCentre(page, 14, -8));
  await expect.poll(() => at(8, -8)).toBe('tele-in');
  await expect.poll(() => at(14, -8)).toBe('tele-out');
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('none');
  await expect(tool.locator('.build-badge')).toHaveText('×0');

  // Hovering names the piece; clicking selects it.
  await page.mouse.move(...tileCentre(page, 8, -8));
  await expect(page.locator('.tooltip')).toContainText(/Téléporteur 1|Teleporter 1/);
  await page.mouse.click(...tileCentre(page, 8, -8));
  const sel = (await page.evaluate(() => window.__chalkflow?.getState()))?.selection;
  expect(sel).toMatchObject({ x0: 8, y0: -8 });

  // Demolishing one piece takes the pair, and gives it back.
  await page.keyboard.press('Delete');
  await expect.poll(() => at(8, -8)).toBeNull();
  await expect.poll(() => at(14, -8)).toBeNull();
  await expect(tool.locator('.build-badge')).toHaveText('×1');
  expect(errors).toEqual([]);
});
