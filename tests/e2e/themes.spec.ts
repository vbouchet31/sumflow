import { expect, type Page, test } from '@playwright/test';

const card = (page: Page) => page.locator('.menu-card');
const state = (page: Page) => page.evaluate(() => window.__chalkflow?.getState());
const RULES = 'mine=even,goal=odd,start=add+div';

async function typeGame(page: Page, text: string): Promise<void> {
  await page.keyboard.press('Escape');
  await card(page).locator('.menu-btn').nth(1).click();
  await page.locator('#new-seed').fill(text);
  await page.locator('#new-seed').press('Enter');
}

/** Values of the deposits around the hub. */
const deposits = (page: Page) =>
  page.evaluate(() => {
    const out = new Set<number>();
    for (let x = -40; x <= 40; x++)
      for (let y = -40; y <= 40; y++) {
        const d = window.__chalkflow?.depositAt(x, y);
        if (d) out.add(d.value);
      }
    return [...out];
  });

test('a link with rules opens a themed game, with the "+" as typed', async ({ page }) => {
  await page.goto(`./?debug=1&tutorial=0&seed=chalkflow::${RULES}`);
  await expect
    .poll(async () => (await state(page))?.unlockedBuildings)
    .toEqual(['extractor', 'adder', 'divider']);
  expect((await state(page))?.maxExtraction).toBe(2);
  const values = await deposits(page);
  expect(values.length).toBeGreaterThan(2);
  expect(values.every((v) => v % 2 === 0)).toBe(true);
});

test('the same seed with and without rules: two games side by side', async ({ page }) => {
  await page.goto('./?debug=1&tutorial=0&seed=42');
  await page.evaluate(() => window.__chalkflow?.place('belt', 10, 10, 0));
  await Promise.all([page.waitForEvent('load'), typeGame(page, `42::${RULES}`)]);
  await expect.poll(async () => (await state(page))?.maxExtraction).toBe(2);
  expect((await state(page))?.belts).toBe(0);
  // Rules in another order: the same game, already started.
  await typeGame(page, '42::start=div+add,goal=odd,mine=even');
  await expect(card(page)).toHaveAttribute('data-view', 'question');
  await expect(card(page)).toContainText(`42::${RULES}`);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await card(page).locator('.menu-btn').nth(2).click();
  await expect(page.locator('.game-item')).toHaveCount(2);
  await expect(page.locator('.game-item').first()).toContainText('Deposits: even numbers');
  await expect(page.locator('.game-item').nth(1).locator('.game-rule')).toHaveCount(0);
  // Started again, a themed game keeps its rules.
  await page.locator('.game-item').first().locator('.secondary-btn').first().click();
  await Promise.all([page.waitForEvent('load'), card(page).locator('.danger-btn').click()]);
  await expect.poll(async () => (await state(page))?.maxExtraction).toBe(2);
  expect((await state(page))?.seed).toBe(42);
});

test('rules that cannot be read are refused with the reason', async ({ page }) => {
  await page.goto('./?debug=1&tutorial=0&seed=42');
  await page.waitForFunction(() => window.__chalkflow);
  await typeGame(page, '42::mine=pairs');
  const error = page.locator('#new-seed-error');
  await expect(error).toHaveText('Value not recognised: “mine=pairs”');
  await expect(page.locator('#new-seed')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('#new-seed').fill('42::mine=even');
  await expect(error).toBeHidden();
  // In a link: the last game opens, not a new one with other rules.
  await page.evaluate(() => window.__chalkflow?.place('belt', 10, 10, 0));
  await page.goto('./?debug=1&tutorial=0&seed=42::speed=3');
  await expect(page.locator('.toast', { hasText: 'Unknown rule: “speed=3”' })).toBeVisible();
  await expect.poll(async () => (await state(page))?.belts).toBe(1);
});

test('rules without a seed: one is drawn, and a reload keeps it', async ({ page }) => {
  await page.goto('./?debug=1&tutorial=0&seed=::mine=x7');
  await expect.poll(async () => (await state(page))?.maxExtraction).toBe(7);
  const seed = (await state(page))?.seed;
  await page.reload();
  await expect.poll(async () => (await state(page))?.seed).toBe(seed);
});

test('a themed game is played and ends at its last level', async ({ page }) => {
  await page.goto('./?debug=1&tutorial=0&seed=42::mine=even,goal=even,end=1');
  await page.waitForFunction(() => window.__chalkflow);
  const before = await state(page);
  expect(before?.level).toBe(1);
  await page.evaluate(() => {
    const g = window.__chalkflow;
    if (!g) return;
    for (let x = -20; x <= 20; x++)
      for (let y = -20; y <= 20; y++) {
        const d = g.depositAt(x, y);
        if (d?.value !== 2 || d.x !== x || d.y !== y) continue;
        g.place('extractor', x, y);
        const clamp = (v: number): number => Math.max(-3, Math.min(2, v));
        g.beltPath(x + (x < 0 ? 2 : -2), y, clamp(x), clamp(y));
      }
    g.step(120);
  });
  await expect(page.locator('.end-card')).toBeVisible();
});
