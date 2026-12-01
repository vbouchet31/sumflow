import { expect, test, type Page } from '@playwright/test';

/** Every tool unlocked, the stock objects owned too: the bar at its widest. */
async function fullBar(page: Page): Promise<void> {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await page.evaluate(() => {
    const api = window.__sumflow;
    if (!api) throw new Error('debug API missing');
    for (const card of ['concat', 'teleporter', 'beacon', 'edition-brillante']) api.grant(card);
    api.unlockAll();
  });
  await expect(page.locator('.build-btn[data-tool="beacon"]')).toBeVisible();
}

/** Tools of the bar inside its visible part (not scrolled away). */
async function toolsInView(page: Page): Promise<number> {
  return page.evaluate(() => {
    const bar = document.querySelector('.build-bar');
    if (!bar) return 0;
    const frame = bar.getBoundingClientRect();
    return [...bar.querySelectorAll<HTMLElement>('.build-btn')].filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.left >= frame.left - 1 && r.right <= frame.right + 1;
    }).length;
  });
}

test('names of the tools while they fit, icons only when they no longer do', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await fullBar(page);
  const bar = page.locator('.build-bar');
  await expect(bar).toHaveAttribute('data-labels', 'on');
  const all = await page.locator('.build-bar .build-btn:not([hidden])').count();
  expect(await toolsInView(page)).toBe(all);

  // Too narrow for the names, wide enough for the icons: still every tool in view.
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(bar).toHaveAttribute('data-labels', 'off');
  expect(await toolsInView(page)).toBe(all);
});

test('the status chips never sit under a wide bar', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await fullBar(page);
  const bar = await page.locator('.build-bar').boundingBox();
  const chips = await page.locator('.status-bar').boundingBox();
  if (!bar || !chips) throw new Error('no bar or chips');
  const apart = chips.y + chips.height <= bar.y || chips.x >= bar.x + bar.width;
  expect(apart).toBe(true);
});

test('the mouse wheel scrolls a bar that does not fit', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await fullBar(page);
  const bar = page.locator('.build-bar');
  const box = await bar.boundingBox();
  if (!box) throw new Error('no bar');
  const scroll = (): Promise<number> => bar.evaluate((e) => e.scrollLeft);
  expect(await scroll()).toBe(0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 300);
  await expect.poll(scroll).toBeGreaterThan(0);
  // The map did not zoom.
  expect(await page.evaluate(() => window.__sumflow?.getState().camera.zoom)).toBe(1);
});
