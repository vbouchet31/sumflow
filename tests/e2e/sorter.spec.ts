import { expect, test } from '@playwright/test';
import { gameUrl, tileCentre } from './helpers';

/** Trieur (docs/objets/sorter.md): unlock, place with T, set its filter from the bubble. */
test('Sorter: tool, filter dialog, sorting', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="sorter"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('sorter'));
  await expect(tool).toBeVisible();

  // Key T picks the tool; a click places it, filtering « = target of the level ».
  await page.keyboard.press('t');
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('sorter');
  await page.mouse.click(...tileCentre(page, 6, -6));
  const at = () => page.evaluate(() => window.__chalkflow?.buildingAt(6, -6)?.type ?? null);
  const filter = () => page.evaluate(() => window.__chalkflow?.filterAt(6, -6) ?? null);
  await expect.poll(at).toBe('sorter');
  const target = await page.evaluate(() => window.__chalkflow?.getState().levelRequirement?.value);
  expect(await filter()).toEqual({ mode: 'eq', n: target });

  // Select it: the bubble has a Filter button opening the dialog, = only for now.
  await page.keyboard.press('Escape');
  await page.mouse.click(...tileCentre(page, 6, -6));
  const button = page.locator('.sel-bubble [data-action="filter"]');
  await expect(button).toBeVisible();
  await button.click();
  const dialog = page.locator('.filter-overlay');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.filter-modes')).toBeHidden();
  await dialog.locator('.filter-input').fill('7');
  await dialog.locator('.filter-step').last().click(); // + 1
  await dialog.locator('.primary-btn').click();
  await expect(dialog).toBeHidden();
  expect(await filter()).toEqual({ mode: 'eq', n: 8 });

  // The comparison card: the dialog now offers =, > and <.
  await page.evaluate(() => window.__chalkflow?.grant('sorter-compare'));
  await page.mouse.click(...tileCentre(page, 6, -6));
  await button.click();
  await expect(dialog.locator('.filter-mode')).toHaveCount(3);
  await dialog.locator('.filter-mode[data-mode="gt"]').click();
  await dialog.locator('.filter-input').fill('40');
  await page.keyboard.press('Enter');
  expect(await filter()).toEqual({ mode: 'gt', n: 40 });

  // Undo gives the previous filter back.
  await page.evaluate(() => window.__chalkflow?.undo());
  expect(await filter()).toEqual({ mode: 'eq', n: 8 });
  expect(errors).toEqual([]);
});
