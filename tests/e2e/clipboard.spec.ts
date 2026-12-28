import { expect, type Page, test } from '@playwright/test';
import { tileCentre } from './helpers';

/** Copier-coller (docs/objets/clipboard.md): copy, cut, paste and the plans come with a card. */

async function selectZone(page: Page): Promise<void> {
  await page.locator('.build-btn[data-tool="select"]').click();
  await page.mouse.move(...tileCentre(page, 6, -4));
  await page.mouse.down();
  await page.mouse.move(...tileCentre(page, 9, -4), { steps: 4 });
  await page.mouse.up();
}

const tool = (page: Page) => page.evaluate(() => window.__chalkflow?.getState().tool);
const plansButton = (page: Page) => page.locator('.menu-btn', { hasText: 'Shared plans' });

test('the Copy and paste card brings its demo, its keys, its buttons and the plans', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./?debug=1&seed=42&pick=none');
  const tip = page.locator('.tut-card');
  await expect(tip).toHaveAttribute('data-tip', 'start');
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.beltPath(6, -4, 9, -4));

  // Before the card: no Sélection tool (Démolir deletes a zone), and the keys do nothing.
  const tray = page.locator('.sel-tray');
  await expect(page.locator('.build-btn[data-tool="demolish"]')).toBeVisible();
  await expect(page.locator('.build-btn[data-tool="select"]')).toBeHidden();
  await expect(tray).toBeHidden();
  for (const key of ['c', 'x', 'v']) {
    await page.keyboard.press(`Control+${key}`);
    expect(await tool(page)).toBe('none');
  }
  expect(await page.evaluate(() => window.__chalkflow?.getState())).toMatchObject({
    clipboard: 0,
    belts: 4,
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-card')).toBeVisible();
  await expect(plansButton(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The shop, then the tutorial card.
  await page.evaluate(() => window.__chalkflow?.forceOffer(['clipboard', 'burner']));
  const card = page.locator('.offer-card[data-card="clipboard"]');
  await card.click();
  await expect(card.locator('.offer-genre')).toHaveText('Feature');
  await expect(card.locator('.offer-text')).toHaveText(/^Lets you copy, cut and paste/);
  await page.locator('.offer-choose').first().click();
  await expect(tip).toHaveAttribute('data-tip', 'clipboard');
  await expect(tip.locator('.tut-caption')).toHaveText(
    'Two lines, and twice as many 2s in the Hub',
    { timeout: 20000 },
  );
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();

  // Now the zone can be copied, and the plans are in the menu.
  await selectZone(page);
  await expect(tray.locator('[data-action="copy"]')).toBeVisible();
  await expect(tray.locator('[data-action="cut"]')).toBeVisible();
  await page.keyboard.press('Control+c');
  expect(await tool(page)).toBe('paste');
  await page.mouse.click(...tileCentre(page, 8, 4));
  expect(await page.evaluate(() => window.__chalkflow?.getState().belts)).toBe(8);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(plansButton(page)).toBeVisible();
  expect(errors).toEqual([]);
});
