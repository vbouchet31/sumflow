import { expect, test } from '@playwright/test';
import { gameUrl } from './helpers';

test('storage unlocks at level 24 and can be placed with key 8', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const btn = page.locator('.build-btn[data-tool="storage"]');
  await expect(btn).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.setLevel(24));
  await expect(btn).toBeVisible();

  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');
  await page.keyboard.press('Digit8');
  await page.mouse.click(viewport.width / 2 + 32 * 9 + 16, viewport.height / 2 + 16);
  expect(await page.evaluate(() => window.__chalkflow?.getState().buildings)).toBe(2);
  await expect(page.locator('.tooltip')).toContainText(/Storage|Stockage/);
  expect(errors).toEqual([]);
});
