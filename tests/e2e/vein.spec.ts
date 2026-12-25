import { expect, test } from '@playwright/test';
import { gameUrl, tileCentre } from './helpers';

/**
 * Filon éphémère (docs/objets/ephemeral-vein.md): the card on the choice screen, the vein in
 * the build bar, placing it, its details with the time left, its fading.
 */
test('Vein: chosen in an offer, placed from the bar, gives its number, then fades', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // Every tool unlocked: wide enough for the whole bar in line (since the Opposé, ~1 310 px).
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(gameUrl('', 'none'));
  await page.evaluate(() => {
    const s = window.__chalkflow;
    s?.unlockAll();
    s?.setLevel(18);
    s?.forceOffer(['ephemeral-vein', 'concat']);
  });
  const card = page.locator('.offer-card[data-card="ephemeral-vein"]');
  await expect(card).toBeVisible();
  // The back: one sentence, its number and its time in bold.
  await card.click();
  await expect(card.locator('.offer-text b').first()).toHaveText(/622|743|937/);
  await expect(card.locator('.offer-text b').nth(1)).toHaveText(/2.minutes/);
  await expect(card.locator('.offer-effect')).toHaveCount(0);
  await page.locator('.offer-slot').first().locator('.offer-choose').click();
  await expect(card).toBeHidden();
  const vein = await page.evaluate(() => window.__chalkflow?.veins()[0]);
  expect(vein?.placed).toBe(false);

  // Its own button, with its number.
  const tool = page.locator('.build-btn[data-tool="vein-0"]');
  await expect(tool).toBeVisible();
  await expect(tool).toContainText(String(vein?.value));
  await expect(page.locator('.build-btn[data-tool="vein-1"]')).toBeHidden();

  // Placing it: the hint, then the vein on the map; the button goes away.
  await tool.click();
  await page.mouse.move(...tileCentre(page, 9, -1));
  await expect(page.locator('.tool-hint-text')).toContainText(String(vein?.value));
  await page.mouse.click(...tileCentre(page, 9, -1));
  await expect
    .poll(() => page.evaluate(() => window.__chalkflow?.buildingAt(9, -1)?.type ?? null))
    .toBe('vein');
  await expect(tool).toBeHidden();

  // Its details: the time left.
  await page.mouse.move(...tileCentre(page, 10, 0));
  await page.mouse.move(...tileCentre(page, 9, -1));
  await expect(page.locator('.tooltip')).toContainText(/2:00|1:59/);
  // Nothing more: not its goal, its outputs or how many numbers it has given (#128).
  await expect(page.locator('.tooltip')).not.toContainText(
    /Numbers given|Nombres sortis|Gives|Donne|output|sortie|belt|tapis/i,
  );

  // At its time, it fades for good.
  await page.evaluate(() => window.__chalkflow?.step(121));
  await expect
    .poll(() => page.evaluate(() => window.__chalkflow?.buildingAt(9, -1)?.type ?? null))
    .toBeNull();
  await expect(page.locator('.toast').last()).toContainText(String(vein?.value));
  expect(errors).toEqual([]);
});
