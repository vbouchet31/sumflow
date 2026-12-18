import { expect, test } from '@playwright/test';

/** Marqueurs (docs/objets/markers.md): the card brings its demo, then a chalk circle on the ⚑ tool. */
test('the Marqueurs card brings its tutorial demo, then a chalk circle on the ⚑ tool', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./?debug=1&seed=42');
  const card = page.locator('.tut-card');
  await expect(card).toHaveAttribute('data-tip', 'start');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  const button = page.locator('.build-bar .build-btn[data-tool="marker"]');
  await expect(button).toBeHidden();

  await page.evaluate(() => window.__chalkflow?.grant('markers'));
  await expect(card).toHaveAttribute('data-tip', 'markers');
  await expect(card.locator('.tut-caption')).toHaveText('Write a note, then Enter', {
    timeout: 8000,
  });
  await expect(card.locator('.tut-caption')).toHaveText(/only the marker stays readable/, {
    timeout: 8000,
  });
  await page.keyboard.press('Escape');
  await expect(button).toBeVisible();
  await expect(button).toHaveClass(/has-hint/);

  // The first marker placed: the circle goes.
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');
  await page.keyboard.press('b');
  await page.mouse.click(viewport.width / 2 + 8 * 32 + 16, viewport.height / 2 + 16);
  const input = page.locator('.marker-input');
  await input.fill('ligne des 47');
  await input.press('Enter');
  await expect(button).not.toHaveClass(/has-hint/);
  expect(errors).toEqual([]);
});
