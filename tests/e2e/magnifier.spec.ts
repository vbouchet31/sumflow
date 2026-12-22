import { expect, test } from '@playwright/test';
import { gameUrl } from './helpers';

/** Loupe (docs/objets/magnifier.md): the ⌕ button, its pill and the search. */
test('the Loupe comes with its card and leads to the deposits of a value', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const button = page.locator('.top-btn[data-action="magnifier"]');
  const pill = page.locator('.magnifier');
  const input = pill.locator('.magnifier-input');
  const camera = async () => (await page.evaluate(() => window.__chalkflow?.getState()))?.camera;

  // Before the card: no button, L does nothing.
  await expect(button).toBeHidden();
  await page.keyboard.press('l');
  await expect(pill).toBeHidden();

  await page.evaluate(() => window.__chalkflow?.grant('magnifier'));
  await expect(button).toBeVisible();
  await button.click();
  await expect(input).toBeFocused();

  // Enter: the deposit nearest to the hub, centred.
  const nearest = await page.evaluate(() => window.__chalkflow?.findDeposit(19));
  expect(nearest).toBeTruthy();
  await input.fill('19');
  await page.keyboard.press('Enter');
  const first = await camera();
  expect(first?.x).toBeCloseTo((nearest?.x ?? 0) + 0.5, 3);
  expect(first?.y).toBeCloseTo((nearest?.y ?? 0) + 0.5, 3);

  // › goes to another 19, ‹ comes back.
  await pill.locator('.magnifier-next').click();
  const second = await camera();
  expect([second?.x, second?.y]).not.toEqual([first?.x, first?.y]);
  const there = await page.evaluate(
    (c) => window.__chalkflow?.depositAt(Math.floor(c.x), Math.floor(c.y)),
    { x: second?.x ?? 0, y: second?.y ?? 0 },
  );
  expect(there?.value).toBe(19);
  await pill.locator('.magnifier-prev').click();
  expect((await camera())?.x).toBeCloseTo(first?.x ?? 0, 3);

  // The 10 is refused with a word, the view stays.
  await input.fill('10');
  await page.keyboard.press('Enter');
  await expect(pill.locator('.magnifier-status')).toHaveText(/10/);
  expect((await camera())?.x).toBeCloseTo(first?.x ?? 0, 3);

  // Letters typed in the field are not shortcuts; Escape closes the pill, not the game.
  await page.keyboard.press('Escape');
  await expect(pill).toBeHidden();
  await expect(page.locator('.menu-overlay:visible')).toHaveCount(0);
  await page.keyboard.press('l');
  await expect(pill).toBeVisible();
  await expect(input).toHaveValue('19');
  expect(errors).toEqual([]);
});
