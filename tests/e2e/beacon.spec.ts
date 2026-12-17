import { expect, test } from '@playwright/test';
import { gameUrl, tileCentre } from './helpers';

/** Balise (docs/objets/beacon.md): card, tool, ghost, place, feed, tooltip, demolish. */
test('Beacon: place it, feed it, it speeds up an adder in its circle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // Every tool unlocked: wide enough for the whole bar in line (since the Opposé, ~1 310 px).
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="beacon"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => {
    const s = window.__chalkflow;
    s?.unlockAll();
    s?.setLevel(18);
    s?.grant('beacon');
  });
  await expect(tool).toBeVisible();
  await expect(tool.locator('.build-badge')).toHaveText('×1');
  const fuel = await page.evaluate(() => window.__chalkflow?.beacons()[0]?.fuel ?? 0);
  expect(fuel).toBeGreaterThanOrEqual(30);

  const at = (x: number, y: number) =>
    page.evaluate(([x, y]) => window.__chalkflow?.buildingAt(x, y)?.type ?? null, [x, y] as const);

  // Key O picks the tool; the hint names the balise and its number.
  await page.keyboard.press('o');
  expect((await page.evaluate(() => window.__chalkflow?.getState()))?.tool).toBe('beacon');
  await page.mouse.move(...tileCentre(page, 8, -8));
  await expect(page.locator('.tool-hint-text')).toContainText(String(fuel));
  await page.mouse.click(...tileCentre(page, 8, -8));
  await expect.poll(() => at(8, -8)).toBe('beacon');
  await expect.poll(() => at(9, -7)).toBe('beacon');
  await expect(tool.locator('.build-badge')).toHaveText('×0');

  // An adder in its circle: sped up once the balise burns its number.
  await page.evaluate(() => window.__chalkflow?.place('adder', 11, -8, 0));
  await page.keyboard.press('Escape');
  await page.mouse.move(...tileCentre(page, 11, -8));
  await expect(page.locator('.tooltip')).not.toContainText(/1,5|1\.5/);
  await page.evaluate(() => window.__chalkflow?.feedBeacon(8, -8, 4));
  await page.mouse.move(...tileCentre(page, 12, -8));
  await page.mouse.move(...tileCentre(page, 11, -8));
  await expect(page.locator('.tooltip')).toContainText(/× ?1[,.]5/);
  await page.mouse.move(...tileCentre(page, 8, -8));
  await expect(page.locator('.tooltip')).toContainText(String(fuel));

  // Demolishing gives it back.
  await page.mouse.click(...tileCentre(page, 8, -8));
  await page.keyboard.press('Delete');
  await expect.poll(() => at(8, -8)).toBeNull();
  await expect(tool.locator('.build-badge')).toHaveText('×1');
  expect(errors).toEqual([]);
});

/** Grande balise (docs/objets/big-beacon.md): the choice strip, the O key, a 3×3 placed. */
test('Beacons: the strip and the O key choose which one to place', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(gameUrl());
  await page.evaluate(() => {
    const s = window.__chalkflow;
    s?.unlockAll();
    s?.setLevel(22);
    s?.grant('beacon');
    s?.grant('big-beacon');
  });
  const tool = page.locator('.build-btn[data-tool="beacon"]');
  await expect(tool.locator('.build-badge')).toHaveText('×2');
  const strip = page.locator('.choice-strip');
  const choices = strip.locator('.build-btn');
  await expect(strip).toBeHidden();

  // O: the tool, the strip with both balises, the first one pressed.
  await page.keyboard.press('o');
  await expect(strip).toBeVisible();
  await expect(choices).toHaveCount(2);
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(choices.nth(1)).toContainText('Large');
  // O again: the next one; a click in the strip: that one.
  await page.keyboard.press('o');
  await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await choices.nth(0).click();
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await choices.nth(1).click();
  await page.mouse.move(...tileCentre(page, 10, -10));
  await expect(page.locator('.tool-hint-text')).toContainText('large beacon 2');

  // Placed: a 3×3 centred on the cursor; it leaves the strip.
  await page.mouse.click(...tileCentre(page, 10, -10));
  const at = (x: number, y: number) =>
    page.evaluate(([x, y]) => window.__chalkflow?.buildingAt(x, y)?.type ?? null, [x, y] as const);
  await expect.poll(() => at(9, -11)).toBe('big-beacon');
  await expect.poll(() => at(11, -9)).toBe('big-beacon');
  await expect(choices).toHaveCount(1);
  await expect(choices.nth(0)).toContainText('Small');
  await expect(tool.locator('.build-badge')).toHaveText('×1');
  await page.keyboard.press('Escape');
  await expect(strip).toBeHidden();
  expect(errors).toEqual([]);
});
