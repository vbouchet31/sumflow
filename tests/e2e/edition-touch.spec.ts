import { expect, test } from '@playwright/test';
import { gameUrl, pickTool, tileCentre, touchDriver } from './helpers';

test('Edition tool with a finger: tap the tool, tap a building', async ({ page }) => {
  await page.goto(gameUrl());
  const touch = await touchDriver(page);
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.grant('edition-brillante');
    api.place('multiplier', 6, -6, 0);
  });
  await expect(page.locator('.build-group[data-family="settings"]')).toBeVisible();
  await pickTool(page, 'edition', 'tap');
  expect(await page.evaluate(() => window.__chalkflow?.getState().tool)).toBe('edition');
  await touch.tap(tileCentre(page, 7, -6));
  expect(await page.evaluate(() => window.__chalkflow?.editionAt(7, -6)?.edition)).toBe(
    'brillante',
  );
  expect(await page.evaluate(() => window.__chalkflow?.getState().editions.free.brillante)).toBe(0);
});
