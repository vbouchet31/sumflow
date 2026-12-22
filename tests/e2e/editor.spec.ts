import { expect, type Page, test } from '@playwright/test';

const seed = (page: Page) => page.locator('#new-seed');
const verdict = (page: Page) => page.locator('.rules-verdict');
const building = (page: Page, code: string) =>
  page.locator(`.rule-building[data-building="${code}"]`);

async function openForm(page: Page): Promise<void> {
  await page.goto('./?debug=1&tutorial=0&seed=42');
  await page.waitForFunction(() => window.__chalkflow);
  await page.keyboard.press('Escape');
  await page.locator('.menu-card .menu-btn').nth(1).click();
  await expect(seed(page)).toBeVisible();
}

test('a theme picked in the list is written after the seed, shown and playable', async ({
  page,
}) => {
  await openForm(page);
  await expect(verdict(page)).toBeHidden(); // nothing to say of a normal game
  await seed(page).fill('chalkflow');
  await page.locator('#new-theme').selectOption('parity');
  await expect(seed(page)).toHaveValue('chalkflow::mine=even,goal=odd,start=add+div');
  await expect(page.locator('.rules-preview')).toContainText('2, 4, 6, 8, 12, 14…');
  await expect(page.locator('.rules-preview')).toContainText('1, 3, 5, 7, 11');
  await expect(verdict(page)).toContainText('Playable');
  await Promise.all([page.waitForEvent('load'), page.locator('.new-actions .primary-btn').click()]);
  await expect
    .poll(() => page.evaluate(() => window.__chalkflow?.getState().unlockedBuildings))
    .toEqual(['extractor', 'adder', 'divider']);
});

test('rules set one by one; an impossible theme says why and how to repair it', async ({
  page,
}) => {
  await openForm(page);
  await page.locator('.rules-editor summary').click();
  await page.locator('#rule-mine').selectOption('even');
  await page.locator('#rule-goal').selectOption('odd');
  await expect(seed(page)).toHaveValue('::mine=even,goal=odd');
  await expect(verdict(page)).toContainText('Level 1: no way found to make 1.');
  await page.locator('[data-action="repair"]').click();
  await expect(seed(page)).toHaveValue('::mine=even,goal=odd,start=div');
  await expect(building(page, 'div')).toHaveAttribute('data-state', 'start');
  await expect(verdict(page)).toContainText('Playable');
  await building(page, 'div').click(); // given → banned: no repair left
  await expect(seed(page)).toHaveValue('::mine=even,goal=odd,ban=div');
  await expect(page.locator('[data-action="repair"]')).toHaveCount(0);
  await building(page, 'div').click();
  await page.locator('#rule-mine').selectOption('multiple');
  await page.locator('#rule-goal').selectOption('multiple');
  await page.locator('#rule-goal + input').fill('14');
  await page.locator('#rule-end').fill('12');
  await page.locator('#rule-end').press('Tab');
  await expect(seed(page)).toHaveValue('::mine=x7,goal=x14,end=12');
  await expect(page.locator('#new-theme')).toHaveValue('custom');
  await page.locator('#new-theme').selectOption('none');
  await expect(seed(page)).toHaveValue('');
});

test('a text typed or pasted sets the controls', async ({ page }) => {
  await openForm(page);
  await page.locator('.rules-editor summary').click();
  await seed(page).fill('42::ban=mul');
  await expect(page.locator('#new-theme')).toHaveValue('noMul');
  await expect(building(page, 'mul')).toHaveAttribute('data-state', 'ban');
  await expect(building(page, 'mul')).toHaveAccessibleName('Multiplier: banned');
  await seed(page).fill('42::ban=mu');
  await expect(page.locator('.rules-preview')).toBeHidden();
  await expect(page.locator('#new-seed-error')).toBeHidden(); // not while typing
});

test('the link copied opens the very game previewed, even without a seed', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openForm(page);
  await page.locator('#new-theme').selectOption('seven');
  await page.locator('[data-action="copy-link"]').click();
  await expect(seed(page)).toHaveValue(/^\d+::mine=x7,goal=x7$/);
  const text = await seed(page).inputValue();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(`${new URL('./', page.url()).href}?seed=${text}`);
  await page.goto(`${link}&debug=1&tutorial=0`);
  await expect
    .poll(() => page.evaluate(() => window.__chalkflow?.getState().seed))
    .toBe(Number(text.split('::')[0]));
});
