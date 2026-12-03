import { expect, test } from '@playwright/test';
import { gameUrl, pickTool, tileCentre } from './helpers';

/**
 * Filon π (docs/objets/pi-vein.md): unlocked with the Trieur, one on the map at a time, it
 * gives the digits of π in order. Against the hub, its 1s count for level 1.
 */
test('π vein: tool, one placement only, its digits in the details, delivered to the hub', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  await page.evaluate(() => {
    window.__sumflow?.grant('sorter');
    window.__sumflow?.grant('pi-vein');
  });

  // Centred on the tile clicked: (4, 0) puts it at x 3 to 5, against the hub's east side.
  await pickTool(page, 'pi-vein');
  expect((await page.evaluate(() => window.__sumflow?.getState()))?.tool).toBe('pi-vein');
  await page.mouse.click(...tileCentre(page, 4, 0));
  const at = (x: number, y: number) =>
    page.evaluate(([x, y]) => window.__sumflow?.buildingAt(x, y)?.type ?? null, [x, y] as const);
  await expect.poll(() => at(4, 0)).toBe('pi-vein');

  // A second click places nothing: one vein at a time, the hint says why.
  await page.mouse.click(...tileCentre(page, 10, 0));
  await page.evaluate(() => window.__sumflow?.step(0.1));
  expect(await at(10, 0)).toBeNull();
  await expect(page.locator('body')).toContainText(/already placed|déjà posé/);
  await page.keyboard.press('Escape');

  // Hovering it lists the next digits.
  await page.mouse.move(...tileCentre(page, 4, 0));
  await expect(page.locator('.tooltip')).toContainText(/π/);
  await expect(page.locator('.tooltip')).toContainText(/3 1 4 1 5 9 2 6/);

  // Its 1s go straight into the hub: level 1 (ten 1s) fills.
  await page.evaluate(() => window.__sumflow?.step(240));
  const st = await page.evaluate(() => window.__sumflow?.getState());
  expect(st?.totalDelivered ?? 0).toBeGreaterThan(0);
  expect(st?.level ?? 1).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
