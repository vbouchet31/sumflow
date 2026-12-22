import { expect, type Page, test } from '@playwright/test';

const card = (page: Page) => page.locator('.menu-card');
const game = (page: Page, name: string) => page.locator('.game-item', { hasText: name });
const seedOf = (page: Page) => page.evaluate(() => window.__chalkflow?.getState().seed);
const beltsOf = (page: Page) => page.evaluate(() => window.__chalkflow?.getState().belts);
const place = (page: Page, x: number) =>
  page.evaluate((at) => window.__chalkflow?.place('belt', at, 10, 0), x);

async function openGames(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await card(page).locator('.menu-btn').nth(2).click();
  await expect(card(page)).toHaveAttribute('data-view', 'games');
}

async function newGame(page: Page, seed: string): Promise<void> {
  await page.keyboard.press('Escape');
  await card(page).locator('.menu-btn').nth(1).click();
  await page.locator('#new-seed').fill(seed);
  await page.locator('#new-seed').press('Enter');
}

/** Two games: 42 with one belt, then Chalkflow with two, being played. */
async function twoGames(page: Page): Promise<void> {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await place(page, 10);
  await Promise.all([page.waitForEvent('load'), newGame(page, 'Chalkflow')]);
  await expect.poll(() => seedOf(page)).toBe(3394863374);
  await place(page, 10);
  await place(page, 11);
}

test('several games side by side: each one is found as it was left', async ({ page }) => {
  await twoGames(page);
  await openGames(page);
  await expect(page.locator('.game-item')).toHaveCount(2);
  await expect(page.locator('.game-item').first()).toHaveClass(/is-current/);
  await expect(page.locator('.game-item').first()).toContainText('Chalkflow');
  await Promise.all([page.waitForEvent('load'), game(page, '42').locator('.primary-btn').click()]);
  await expect.poll(() => seedOf(page)).toBe(42);
  expect(await beltsOf(page)).toBe(1);
  // The address no longer names a game: a reload stays on this one.
  expect(page.url()).not.toContain('seed=');
  await page.reload();
  await expect.poll(() => seedOf(page)).toBe(42);
  await openGames(page);
  await Promise.all([
    page.waitForEvent('load'),
    game(page, 'Chalkflow').locator('.primary-btn').click(),
  ]);
  await expect.poll(() => beltsOf(page)).toBe(2);
});

test('a seed already played is resumed or started again, never replaced unasked', async ({
  page,
}) => {
  await twoGames(page);
  await newGame(page, '42');
  await expect(card(page)).toHaveAttribute('data-view', 'question');
  await expect(card(page).locator(':focus')).toHaveText('Cancel');
  await page.keyboard.press('Escape'); // back to the form
  await expect(card(page)).toHaveAttribute('data-view', 'newGame');
  await page.locator('#new-seed').fill('42');
  await page.locator('#new-seed').press('Enter');
  await Promise.all([page.waitForEvent('load'), card(page).locator('.primary-btn').click()]);
  await expect.poll(() => seedOf(page)).toBe(42);
  expect(await beltsOf(page)).toBe(1);
  // Same map as "Chalkflow": the word in another case is the same game. Start it again.
  await newGame(page, 'CHALKFLOW');
  await Promise.all([page.waitForEvent('load'), card(page).locator('.danger-btn').click()]);
  await expect.poll(() => seedOf(page)).toBe(3394863374);
  expect(await beltsOf(page)).toBe(0);
});

test('restart and delete ask first; deleting the game played opens another one', async ({
  page,
}) => {
  await twoGames(page);
  await openGames(page);
  await game(page, 'Chalkflow').locator('.secondary-btn').first().click();
  await Promise.all([page.waitForEvent('load'), card(page).locator('.danger-btn').click()]);
  await expect.poll(() => beltsOf(page)).toBe(0);
  expect(await seedOf(page)).toBe(3394863374);

  await openGames(page);
  await game(page, 'Chalkflow').locator('.danger-btn').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.game-item')).toHaveCount(2); // cancelled
  await game(page, 'Chalkflow').locator('.danger-btn').click();
  await Promise.all([page.waitForEvent('load'), card(page).locator('.danger-btn').click()]);
  await expect.poll(() => seedOf(page)).toBe(42);
  await openGames(page);
  await expect(page.locator('.game-item')).toHaveCount(1);
});

test('deleting another game keeps the one being played', async ({ page }) => {
  await twoGames(page);
  await openGames(page);
  await game(page, '42').locator('.danger-btn').click();
  await card(page).locator('.danger-btn').click();
  await expect(page.locator('.game-item')).toHaveCount(1);
  expect(await beltsOf(page)).toBe(2);
});

test('a ?seed= link opens its game and leaves the others alone', async ({ page }) => {
  await twoGames(page);
  await page.goto('./?debug=1&seed=7&tutorial=0');
  await expect.poll(() => seedOf(page)).toBe(7);
  await page.goto('./?debug=1&seed=chalkflow&tutorial=0');
  await expect.poll(() => beltsOf(page)).toBe(2);
  await openGames(page);
  await expect(page.locator('.game-item')).toHaveCount(3);
});

test('plans and cards seen follow the player from game to game', async ({ page }) => {
  await page.goto('./?debug=1&seed=42');
  await expect(page.locator('.tut-card')).toBeVisible();
  await page.keyboard.press('Enter');
  await place(page, 10);
  await page.evaluate(() => window.__chalkflow?.copy(10, 10, 10, 10));
  await page.keyboard.press('Escape'); // leaves the paste mode
  await Promise.all([page.waitForEvent('load'), newGame(page, '43')]);
  await expect.poll(() => seedOf(page)).toBe(43);
  expect(await page.evaluate(() => window.__chalkflow?.getState().clipboard)).toBe(1);
  await page.waitForTimeout(300);
  await expect(page.locator('.tut-card')).toBeHidden();
});

test('importing a file whose seed is already played asks before replacing it', async ({ page }) => {
  await twoGames(page);
  await page.keyboard.press('Escape');
  const download = page.waitForEvent('download');
  await card(page).locator('.menu-btn').nth(4).click(); // Export
  const path = await (await download).path();
  await place(page, 12);
  await page.locator('.menu-overlay input[type="file"]').setInputFiles(path);
  await expect(card(page)).toHaveAttribute('data-view', 'question');
  expect(await beltsOf(page)).toBe(3);
  await Promise.all([page.waitForEvent('load'), card(page).locator('.danger-btn').click()]);
  await expect.poll(() => beltsOf(page)).toBe(2);
  expect(await seedOf(page)).toBe(3394863374);
});
