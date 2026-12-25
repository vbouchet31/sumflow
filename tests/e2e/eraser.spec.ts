import { expect, test } from '@playwright/test';
import { tileCentre } from './helpers';

/** Tampon (docs/objets/eraser.md): the clear tool, its demo and its chalk circle come with a card. */
test('the Tampon card brings its demo and its tool, which erases without demolishing', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./?debug=1&seed=42&pick=none');
  const tip = page.locator('.tut-card');
  await expect(tip).toHaveAttribute('data-tip', 'start');
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  const button = page.locator('.build-bar .build-btn[data-tool="clear"]');
  await expect(button).toBeHidden();
  await page.keyboard.press('c');
  await expect(page.locator('.tool-hint')).toBeHidden();

  // The shop: a back with the genre, the name and one sentence.
  await page.evaluate(() => window.__chalkflow?.forceOffer(['eraser', 'burner']));
  const card = page.locator('.offer-card[data-card="eraser"]');
  await card.click();
  await expect(card.locator('.offer-genre')).toHaveText('Feature');
  await expect(card.locator('.offer-text')).toHaveText(/^Erases every number/);
  await expect(card.locator('.offer-gives')).toHaveCount(0);
  await expect(card.locator('.offer-tags')).toBeHidden();
  await page.locator('.offer-choose').first().click();

  await expect(tip).toHaveAttribute('data-tip', 'eraser');
  await expect(tip.locator('.tut-tool-art')).toBeVisible({ timeout: 8000 });
  await expect(tip.locator('.tut-caption')).toHaveText('Only the 2s reach the Hub', {
    timeout: 15000,
  });
  await page.keyboard.press('Escape');
  await expect(button).toBeVisible();
  await expect(button).toHaveClass(/has-hint/);

  // A stopped belt full of 1s: wiped, still there, and the circle goes.
  await page.keyboard.press('Space'); // paused: the extractor refills nothing
  const [x, y] = await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    const d = api.findDeposit(1);
    if (!d) throw new Error('no deposit of 1');
    api.place('extractor', d.x, d.y);
    api.beltPath(d.x - 2, d.y, d.x - 5, d.y);
    api.step(20);
    return [d.x, d.y];
  });
  const before = await page.evaluate(() => window.__chalkflow?.getState());
  expect(before?.items).toBeGreaterThan(0);
  await page.keyboard.press('c');
  await page.mouse.move(...tileCentre(page, x - 6, y - 1));
  await page.mouse.down();
  await page.mouse.move(...tileCentre(page, x - 2, y + 1), { steps: 4 });
  await page.mouse.up();
  const after = await page.evaluate(() => window.__chalkflow?.getState());
  expect(after?.items).toBe(0);
  expect(after?.belts).toBe(before?.belts);
  expect(after?.buildings).toEqual(before?.buildings);
  await expect(button).not.toHaveClass(/has-hint/);
  expect(errors).toEqual([]);
});
