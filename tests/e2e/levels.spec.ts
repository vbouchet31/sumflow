import { expect, test } from '@playwright/test';
import { gameUrl } from './helpers';

test('HUD, no levels panel, and level-complete toast', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());

  await expect(page.locator('.hud-target')).toHaveText('1');
  await expect(page.locator('.hud-count')).toHaveText('0 / 10');

  // The next levels and their rewards stay a surprise: no Levels button, L opens nothing.
  await expect(page.locator('.top-btn[data-action="levels"]')).toHaveCount(0);
  await page.keyboard.press('l');
  await expect(page.locator('.panel:visible')).toHaveCount(0);

  // Completing level 1 shows a toast and unlocks the adder.
  await page.evaluate(() => window.__chalkflow?.deliver(1, 10));
  await expect(page.locator('.toast').first()).toBeVisible();
  const state = await page.evaluate(() => window.__chalkflow?.getState());
  expect(state?.level).toBe(2);
  expect(state?.unlockedBuildings).toContain('adder');
  await expect(page.locator('.hud-target')).toHaveText('2');
  // No palier before level 6: no mark.
  await expect(page.locator('.hud-tick')).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('the paliers of a level: marks on the HUD bar, an offer at the first', async ({ page }) => {
  await page.goto(gameUrl('', 'none'));
  await page.evaluate(() => window.__chalkflow?.setLevel(17));
  // Level 17: 3 000 items, paliers at 750, 1 500 and 2 250.
  const ticks = page.locator('.hud-bar .hud-tick');
  await expect(ticks).toHaveCount(3);
  await expect(page.locator('.hud-tick.is-reached')).toHaveCount(0);
  await page.evaluate(() => {
    const r = window.__chalkflow?.getState().levelRequirement;
    if (r) window.__chalkflow?.deliver(r.value, 800);
  });
  await expect(page.locator('.hud-tick.is-reached')).toHaveCount(1);
  await expect(page.locator('.toast', { hasText: /1 \/ 3/ })).toBeVisible();

  await expect(page.locator('.offer-overlay')).toBeVisible();
});

test('from the first palier an offer waits across a reload; a debug choice takes it and the screen follows', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl('', 'none'));
  const offer = await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.deliver(1, 10);
    api.deliver(2, 20);
    api.deliver(3, 35);
    api.setLevel(6);
    const st = api.getState();
    const r = st.levelRequirement;
    if (!r) throw new Error('no level');
    api.deliver(r.value, st.paliers[0] ?? 0);
    return api.offer();
  });
  expect(offer.pendingOffers).toEqual([{ level: 6, palier: 1 }]);
  expect(offer.current).toMatchObject({ level: 6, palier: 1 });
  expect(offer.current?.cards).toHaveLength(2);
  expect(offer.draws).toHaveLength(2);
  await page.evaluate(() => window.__chalkflow?.save());

  await page.reload();
  const after = await page.evaluate(() => window.__chalkflow?.offer());
  expect(after?.current).toEqual(offer.current);
  const screen = page.locator('.offer-overlay');
  await expect(screen).toBeVisible();
  expect(await page.evaluate(() => window.__chalkflow?.choose(0))).toBe(true);
  await expect(screen).toBeHidden();
  await expect(page.locator('.toast', { hasText: /Obtained|Obtenu/ })).toBeVisible();
  const state = await page.evaluate(() => window.__chalkflow?.getState());
  expect(state?.pendingOffers).toEqual([]);
  expect(state?.picks).toBe(6);
  expect(errors).toEqual([]);
});

test('levels give their reward at once; with ?pick=first a palier offer is taken by itself', async ({
  page,
}) => {
  await page.goto(gameUrl());
  await page.evaluate(() => {
    const api = window.__chalkflow;
    api?.deliver(1, 10);
    api?.deliver(2, 20);
    api?.deliver(3, 35);
  });
  let state = await page.evaluate(() => window.__chalkflow?.getState());
  expect(state?.picks).toBe(3);
  expect(state?.maxExtraction).toBe(2);
  expect(state?.level).toBe(4);
  await page.evaluate(() => {
    const api = window.__chalkflow;
    api?.setLevel(6);
    const r = api?.getState().levelRequirement;
    if (r) api?.deliver(r.value, r.required);
  });
  await expect
    .poll(() => page.evaluate(() => window.__chalkflow?.getState().pendingOffers.length))
    .toBe(0);
  state = await page.evaluate(() => window.__chalkflow?.getState());
  expect(state?.picks).toBe(7); // levels 1 to 6, and the palier of level 6
  expect(state?.level).toBe(7);
  await expect(page.locator('.offer-overlay')).toBeHidden();
});
