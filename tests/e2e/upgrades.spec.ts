import { expect, test } from '@playwright/test';
import { gameUrl } from './helpers';

test('upgrades panel: badge, purchase and effect; delivered panel with units', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());

  const upgradesBtn = page.locator('.top-btn[data-action="upgrades"]');
  await expect(upgradesBtn).toBeHidden();

  // Levels 1 and 2 → upgrades unlocked.
  await page.evaluate(() => {
    window.__chalkflow?.deliver(1, 10);
    window.__chalkflow?.deliver(2, 20);
  });
  await expect(upgradesBtn).toBeVisible();
  await expect(upgradesBtn).not.toHaveClass(/has-badge/);

  await page.keyboard.press('u');
  const beltRow = page.locator('.upg-row[data-track="belt"]');
  await expect(beltRow).toBeVisible();
  await expect(beltRow.locator('.upg-buy')).toBeDisabled();

  // Belt t1 = 1: deliver 200 → ready, badge on, buy → level 2.
  await page.evaluate(() => window.__chalkflow?.deliver(1, 200));
  await expect(upgradesBtn).toHaveClass(/has-badge/);
  await expect(beltRow.locator('.upg-buy')).toBeEnabled();
  await beltRow.locator('.upg-buy').click();
  const state = await page.evaluate(() => window.__chalkflow?.getState());
  expect(state?.upgrades.belt).toBe(2);
  await expect(upgradesBtn).not.toHaveClass(/has-badge/);

  // Delivered panel (won with its card) replaces the upgrades panel; the unit button cycles.
  await page.evaluate(() => window.__chalkflow?.grant('delivered'));
  await page.keyboard.press('n');
  await expect(page.locator('.upgrades-panel')).toBeHidden();
  const unit = page.locator('.delivered-panel .unit-btn');
  await expect(unit).toHaveText('/s');
  await unit.click();
  await expect(unit).toHaveText('/min');
  await expect(page.locator('.delivered-panel tr.is-target')).toHaveCount(1);
  // The targets of the next levels stay a surprise.
  await expect(page.locator('.delivered-panel .chip')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('upgrades tutorial card: the demo clicks the button, opens the panel, buys, closes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  await page.evaluate(() => {
    window.__chalkflow?.deliver(1, 10);
    window.__chalkflow?.deliver(2, 20);
  });
  await page.locator('.top-btn[data-action="menu"]').click();
  await page.locator('.menu-btn', { hasText: /Help|Aide/ }).click();
  await page.locator('.help-tip[data-tip="upgrades"]').click();

  const demo = page.locator('.tut-ui');
  await expect(demo).toBeVisible();
  await expect(demo).toHaveClass(/has-badge/);
  await expect(page.locator('.tut-ui-panel')).toBeHidden();
  // The pointer clicks the top bar button: the panel opens.
  await expect(demo).toHaveClass(/is-open/, { timeout: 8000 });
  await expect(page.locator('.tut-ui-panel')).toBeVisible();
  // Then the Upgrade button (level 2, dot gone), then the close button: the result shows.
  await expect(demo).not.toHaveClass(/has-badge/, { timeout: 8000 });
  await expect(demo).toHaveClass(/is-result/, { timeout: 8000 });
  await expect(page.locator('.tut-ui-panel')).toBeHidden();
  // The demo is a picture: the player's own game is untouched.
  const state = await page.evaluate(() => window.__chalkflow?.getState());
  expect(state?.upgrades.belt).toBe(1);
  expect(errors).toEqual([]);
});
