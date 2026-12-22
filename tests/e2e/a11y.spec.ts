import { expect, test } from '@playwright/test';
import { contrastIssues, gameUrl } from './helpers';

test('DOM text keeps a contrast of at least 4.5:1 in every screen (PLAN §9.5)', async ({
  page,
}) => {
  await page.goto(gameUrl());
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.deliver(1, 10);
    api.place('belt', 4, 4, 0);
    api.copy(4, 4, 4, 4);
    api.setMarker(6, 6, 'ici');
  });
  await page.keyboard.press('F3');
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');
  await page.mouse.move(viewport.width / 2, viewport.height / 2); // tooltip of the hub
  await expect(page.locator('.tooltip')).toBeVisible();
  expect(await contrastIssues(page), 'main screen').toEqual([]);

  for (const key of ['u', 'n']) {
    await page.keyboard.press(key);
    await expect(page.locator('.panel:visible')).toHaveCount(1);
    expect(await contrastIssues(page), `panel ${key}`).toEqual([]);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.panel:visible')).toHaveCount(0);

  await page.locator('.top-btn[data-action="menu"]').click();
  const menu = page.locator('.menu-card');
  await expect(menu).toBeVisible();
  expect(await contrastIssues(page), 'menu').toEqual([]);
  // New game, my games, options, help, about: buttons 1, 2, 7, 8, 9 of the main view.
  for (const index of [1, 2, 7, 8, 9]) {
    await menu.locator('.menu-btn').nth(index).click();
    expect(await contrastIssues(page), `menu view ${index}`).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(menu.locator('.menu-btn').first()).toBeVisible();
  }

  // Shared plans (button 6), then the preview of the plan copied above.
  await menu.locator('.menu-btn').nth(6).click();
  await expect(page.locator('.plans-card')).toBeVisible();
  await page.locator('.plan-code-box').first().hover();
  expect(await contrastIssues(page), 'plans').toEqual([]);
  await page.locator('.plan-btn').first().click();
  await expect(page.locator('.plan-viewer')).toBeVisible();
  expect(await contrastIssues(page), 'plan preview').toEqual([]);
});

test('the reward choice screen keeps the same contrast, both faces of its cards', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 }); // the badge shows its label
  await page.goto(gameUrl('', 'none'));
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.setLevel(8);
    const r = api.getState().levelRequirement;
    if (r) api.deliver(r.value, r.required);
    api.forceOffer(['value', 'edition-legendaire', 'eventail']);
  });
  const screen = page.locator('.offer-overlay');
  await expect(screen.locator('.offer-choose').first()).toBeEnabled();
  expect(await contrastIssues(page), 'fronts').toEqual([]);
  for (const card of await screen.locator('.offer-card').all()) await card.click();
  expect(await contrastIssues(page), 'backs').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.top-reward-label')).toBeVisible();
  expect(await contrastIssues(page), 'badge').toEqual([]);
});
