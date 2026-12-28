import { expect, test, type Page } from '@playwright/test';

/** Every tool unlocked, the stock objects owned too: the bar at its widest. */
async function fullBar(page: Page): Promise<void> {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    for (const card of ['concat', 'teleporter', 'beacon', 'edition-brillante']) api.grant(card);
    api.unlockAll();
  });
  await expect(page.locator('.build-group[data-family="settings"]')).toBeVisible();
}

const tool = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => window.__chalkflow?.getState().tool);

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

  // Too narrow for the names, wide enough for the icons: still every tool in view. (Since the
  // Opposé, the full bar of icons needs about 1 490 px: narrower, it folds into families.)
  await page.setViewportSize({ width: 1536, height: 864 });
  await expect(bar).toHaveAttribute('data-labels', 'off');
  expect(await toolsInView(page)).toBe(all);
});

test('selecting a tool never changes the size of the bar', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await fullBar(page);
  const bar = page.locator('.build-bar');
  const btn = page.locator('.build-bar .build-btn[data-tool="adder"]');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  const before = await bar.boundingBox();
  const btnBefore = await btn.evaluate((e: HTMLElement) => [e.offsetWidth, e.offsetHeight]);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  const after = await bar.boundingBox();
  if (!before || !after) throw new Error('no bar');
  expect(after.height).toBe(before.height);
  expect(after.width).toBe(before.width);
  expect(await btn.evaluate((e: HTMLElement) => [e.offsetWidth, e.offsetHeight])).toEqual(
    btnBefore,
  );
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
  // Narrower than the bar folded down to its families.
  await page.setViewportSize({ width: 250, height: 600 });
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
  expect(await page.evaluate(() => window.__chalkflow?.getState().camera.zoom)).toBe(1);
});

test('a narrow bar folds into families; a family opens its tools above it', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await fullBar(page);
  const bar = page.locator('.build-bar');
  await expect(bar).toHaveAttribute('data-fold', 'families');
  const calc = page.locator('.build-head[data-family="calc"]');
  const panel = page.locator('.build-fly');
  // The editing tools stay in line.
  await expect(page.locator('.build-bar .build-btn[data-tool="demolish"]')).toBeVisible();

  // A click opens the family without taking a tool: looking is not choosing.
  await calc.click();
  expect(await tool(page)).toBe('none');
  await expect(panel).toBeVisible();
  await expect(calc).toHaveAttribute('aria-expanded', 'true');
  await expect(calc).toHaveAttribute('aria-pressed', 'false');
  await panel.locator('.build-btn[data-tool="multiplier"]').click();
  expect(await tool(page)).toBe('multiplier');
  await expect(panel).toBeHidden();
  // The family holding the tool keeps today's yellow frame; its picture does not change.
  await expect(calc).toHaveAttribute('aria-pressed', 'true');
  await expect(calc).toHaveAttribute('title', /^(Calcul|Compute)$/);
  // « En main » names the tool, with its picture, and puts it away.
  const hint = page.locator('.tool-hint');
  await expect(hint).toContainText('Multipli');
  await expect(hint.locator('.hint-pic canvas')).toBeVisible();
  // Opening another family keeps the tool in hand; the panel takes the place of « En main »,
  // on the bar, and gives it back when it closes.
  const barBox = await bar.boundingBox();
  await page.locator('.build-head[data-family="transport"]').click();
  expect(await tool(page)).toBe('multiplier');
  await expect(hint).toBeHidden();
  const fly = await panel.boundingBox();
  if (!fly || !barBox) throw new Error('no panel or no bar');
  expect(Math.abs(fly.y + fly.height - barBox.y)).toBeLessThanOrEqual(1);
  // Centred on the bar, like « En main », not on the family's button.
  expect(Math.abs(fly.x + fly.width / 2 - (barBox.x + barBox.width / 2))).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(hint).toBeVisible();
  expect(await tool(page)).toBe('multiplier');
  await page.locator('.build-head[data-family="transport"]').click();
  await page.locator('.build-fly .build-btn[data-tool="belt"]').click();
  expect(await tool(page)).toBe('belt');
  // The tool in hand, touched again in its panel, is put away.
  await page.locator('.build-head[data-family="transport"]').click();
  await page.locator('.build-fly .build-btn[data-tool="belt"]').click();
  expect(await tool(page)).toBe('none');
  await expect(panel).toBeHidden();
  await calc.click();
  await panel.locator('.build-btn[data-tool="multiplier"]').click();
  await calc.click();
  expect(await tool(page)).toBe('multiplier');

  // Escape closes the panel and keeps the tool; a key changes the family's tool.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  expect(await tool(page)).toBe('multiplier');
  await page.keyboard.press('Digit5');
  expect(await tool(page)).toBe('subtractor');
  await expect(calc).toHaveAttribute('aria-pressed', 'true');

  // A press on the map closes the panel.
  await calc.click({ button: 'right' });
  await expect(panel).toBeVisible();
  expect(await tool(page)).toBe('subtractor');
  await page.mouse.click(200, 200);
  await expect(panel).toBeHidden();
});

test('press a family, slide onto a tool, release: one gesture', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await fullBar(page);
  const head = await page.locator('.build-head[data-family="calc"]').boundingBox();
  if (!head) throw new Error('no family button');
  await page.mouse.move(head.x + head.width / 2, head.y + head.height / 2);
  await page.mouse.down();
  await page.mouse.move(head.x + head.width / 2, head.y - 30, { steps: 4 });
  const divider = await page.locator('.build-fly .build-btn[data-tool="divider"]').boundingBox();
  if (!divider) throw new Error('no panel');
  await page.mouse.move(divider.x + divider.width / 2, divider.y + divider.height / 2, {
    steps: 4,
  });
  await expect(page.locator('.build-fly .build-btn[data-tool="divider"]')).toHaveClass(/is-target/);
  await page.mouse.up();
  expect(await tool(page)).toBe('divider');
  await expect(page.locator('.build-fly')).toBeHidden();
});

test('a phone held upright folds the editing tools too; the panel stays on screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await fullBar(page);
  await expect(page.locator('.build-bar')).toHaveAttribute('data-fold', 'all');
  await page.locator('.build-head[data-family="calc"]').click();
  const panel = await page.locator('.build-fly').boundingBox();
  if (!panel) throw new Error('no panel');
  expect(panel.x).toBeGreaterThanOrEqual(0);
  expect(panel.x + panel.width).toBeLessThanOrEqual(390);
  // Ten tools in two rows of five (offsets: the chosen tool is drawn a bit turned).
  const tops = await page
    .locator('.build-fly .build-btn:visible')
    .evaluateAll((buttons) =>
      buttons.map((b) => (b as HTMLElement).offsetTop + (b as HTMLElement).offsetHeight),
    );
  const rows = new Map<number, number>();
  for (const top of tops) rows.set(top, (rows.get(top) ?? 0) + 1);
  expect([...rows.values()]).toEqual([5, 5]);
});
