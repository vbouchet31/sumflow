import { expect, test } from '@playwright/test';
import { gameUrl } from './helpers';

/** Delivered panel: a value leads to the buildings it comes from, one after the other. */
test('Delivered numbers: the view goes to their sources, ‹ › go through them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  // Two extractors of 1, each against its own satellite.
  const extractors = await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) return null;
    api.grant('satellite');
    api.grant('delivered');
    api.grant('sources');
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
  await page.evaluate(() => window.__chalkflow?.step(20));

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

  const camera = async () => (await page.evaluate(() => window.__chalkflow?.getState()))?.camera;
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

/** Nombres livrés and Origine des nombres are cards (docs/objets/delivered.md, sources.md). */
test('the ∑ panel comes with its card, clickable numbers with the next one', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const button = page.locator('.top-btn[data-action="delivered"]');
  const panel = page.locator('.delivered-panel');
  // Before the card: no button, N does nothing.
  await expect(button).toBeHidden();
  await page.keyboard.press('n');
  await expect(panel).toBeHidden();

  // A 1 delivered at once, so that the panel has a number with a source.
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.grant('delivered');
    api.deliver(1, 3);
  });
  await expect(button).toBeAttached();
  await page.keyboard.press('n');
  await expect(panel).toBeVisible();
  // Without Origine des nombres the numbers are plain text.
  await expect(panel.locator('tr.is-target .deliv-value')).toHaveText('1');
  await expect(panel.locator('.deliv-locate')).toHaveCount(0);

  await page.evaluate(() => window.__chalkflow?.grant('sources'));
  await expect(panel.locator('tr.is-target .deliv-locate')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('the Nombres livrés card brings its tutorial demo, then a chalk circle on ∑', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42');
  const card = page.locator('.tut-card');
  await expect(card).toHaveAttribute('data-tip', 'start');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('delivered'));
  await expect(card).toHaveAttribute('data-tip', 'delivered');
  // The demo draws the game's interface: the ∑ panel opens over the running factory.
  await expect(card.locator('.tut-ui.tut-dv')).toBeVisible();
  await expect(card.locator('.tut-caption')).toHaveText('Open the panel (N key)', {
    timeout: 8000,
  });
  await expect(card.locator('.tut-dv-row.is-other')).toHaveCount(1, { timeout: 8000 });
  await page.keyboard.press('Escape');
  const button = page.locator('.top-btn[data-action="delivered"]');
  await expect(button).toHaveClass(/has-hint/);
  await page.keyboard.press('n');
  await expect(page.locator('.delivered-panel')).toBeVisible();
  await expect(button).not.toHaveClass(/has-hint/);
});
