import { expect, test } from '@playwright/test';
import { gameUrl } from './helpers';

/** Delivered panel: a value leads to the buildings it comes from, one after the other. */
test('Delivered numbers: the view goes to their sources, ‹ › go through them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  // Two extractors of 1, each against its own satellite.
  const extractors = await page.evaluate(() => {
    const api = window.__sumflow;
    if (!api) return null;
    api.grant('satellite');
    const out: { x: number; y: number }[] = [];
    const seen = new Set<string>();
    for (let r = 0; r < 80 && out.length < 2; r++) {
      for (let x = -r; x <= r && out.length < 2; x++) {
        for (const y of [-r, r]) {
          const d = api.depositAt(x, y) ?? api.depositAt(y, x);
          if (d?.value !== 1 || seen.has(`${d.x},${d.y}`)) continue;
          seen.add(`${d.x},${d.y}`);
          if (!api.place('extractor', d.x, d.y)) continue;
          const e = api.buildingAt(d.x, d.y);
          if (!e || !api.place('satellite', e.x + 3, e.y)) continue;
          out.push({ x: e.x + 1.5, y: e.y + 1.5 });
          if (out.length === 2) break;
        }
      }
    }
    return out;
  });
  expect(extractors).toHaveLength(2);
  await page.evaluate(() => window.__sumflow?.step(20));

  await page.keyboard.press('n');
  // No count beside the value: its tooltip still says how many sources feed it.
  const row = page.locator('.deliv-locate').filter({ hasText: /^1$/ });
  await expect(row).toBeEnabled();
  await expect(row).toHaveAttribute('title', /\(2 /);
  await row.click();
  const nav = page.locator('.source-nav');
  await expect(nav).toBeVisible();
  await expect(nav.locator('.source-nav-count')).toHaveText('1/2');
  await expect(nav).toContainText(/Extracteur|Extractor/);

  const camera = async () => (await page.evaluate(() => window.__sumflow?.getState()))?.camera;
  const near = (c: { x: number; y: number } | undefined) =>
    extractors?.findIndex((e) => c && Math.abs(c.x - e.x) < 0.01 && Math.abs(c.y - e.y) < 0.01);
  const first = near(await camera());
  expect(first).toBeGreaterThanOrEqual(0);

  await nav.locator('.source-nav-next').click();
  await expect(nav.locator('.source-nav-count')).toHaveText('2/2');
  expect(near(await camera())).toBe(1 - (first ?? 0));

  // The same value again: the next source (round the list).
  await row.click();
  await expect(nav.locator('.source-nav-count')).toHaveText('1/2');

  await nav.locator('.source-nav-close').click();
  await expect(nav).toBeHidden();
  expect(errors).toEqual([]);
});
