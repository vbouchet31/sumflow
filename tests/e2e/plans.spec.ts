import { expect, test } from '@playwright/test';
import { gameUrl, pickTool } from './helpers';

test('create a plan from the factory, name it, share its code, preview and paste it', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(gameUrl());
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');
  const at = (tx: number, ty: number): [number, number] => [
    viewport.width / 2 + tx * 32 + 16,
    viewport.height / 2 + ty * 32 + 16,
  ];
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.place('adder', 6, -6, 0);
    api.beltPath(6, -4, 6, -2);
  });

  // Select a zone: the tray offers "Create a plan".
  await pickTool(page, 'select');
  await page.mouse.move(...at(5, -7));
  await page.mouse.down();
  await page.mouse.move(...at(8, -2), { steps: 5 });
  await page.mouse.up();
  await page.locator('.sel-tray [data-action="savePlan"]').click();

  // The plans window opens on the new plan, its default name ready to be replaced.
  const item = page.locator('.plan-item.is-fresh');
  await expect(item).toBeVisible();
  const name = item.locator('.plan-name');
  await expect(name).toBeFocused();
  await expect(name).toHaveValue(/^\d+×\d+ · \d+ /);
  await page.keyboard.type('My adder');
  await page.keyboard.press('Enter');
  await expect(name).toHaveValue('My adder');

  // Hovering the code shows "Copy", which puts the code in the system clipboard.
  const copy = item.locator('.plan-copy');
  await expect(copy).toHaveCSS('opacity', '0');
  await item.locator('.plan-code-box').hover();
  await expect(copy).toHaveCSS('opacity', '1');
  await copy.click();
  const code = await page.evaluate(() => navigator.clipboard.readText());
  expect(code).toMatch(/^CHALKFLOW-PLAN:1:/);

  // Preview: a second window; the wheel and the buttons zoom.
  await item.locator('.plan-btn', { hasText: /Preview|Aperçu/ }).click();
  const viewer = page.locator('.plan-viewer');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('.plan-viewer-title')).toHaveText('My adder');
  const zoom = viewer.locator('.plan-viewer-zoom');
  await expect(zoom).toHaveText(/%/);
  const before = await zoom.textContent();
  const box = await viewer.locator('canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -300);
  await expect(zoom).not.toHaveText(before ?? '');
  // Escape closes the preview only, then the list.
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(page.locator('.plans-card')).toBeVisible();

  // Import the same code: a second plan, named the same, at the top.
  await page.locator('.plans-import-input').fill(code);
  await page.locator('.plans-import .primary-btn').click();
  await expect(page.locator('.plan-item')).toHaveCount(2);
  await expect(page.locator('.plan-item').first().locator('.plan-name')).toHaveValue('My adder');
  // A broken code is refused with a message.
  await page.locator('.plans-import-input').fill('CHALKFLOW-PLAN:1:nope');
  await page.locator('.plans-import .primary-btn').click();
  await expect(page.locator('.plans-status.is-error')).toBeVisible();

  // Paste: the window closes and the map is in paste mode on that plan.
  await page.locator('.plan-item').first().locator('.plan-paste').click();
  await expect(page.locator('.plans-card')).toBeHidden();
  expect(await page.evaluate(() => window.__chalkflow?.getState().tool)).toBe('paste');
  await expect(page.locator('.tool-hint')).toContainText('My adder');
  await page.mouse.click(...at(12, -4));
  expect(await page.evaluate(() => window.__chalkflow?.getState().buildings)).toBe(3);
  expect(errors).toEqual([]);
});

test('the plans window opens from the menu, even with no plan', async ({ page }) => {
  await page.goto(gameUrl());
  await page.evaluate(() => window.__chalkflow?.grant('clipboard'));
  await page.locator('.top-btn[data-action="menu"]').click();
  await page.locator('.menu-btn', { hasText: /Shared plans|Plans partagés/ }).click();
  await expect(page.locator('.plans-card')).toBeVisible();
  await expect(page.locator('.plans-empty')).toBeVisible();
  // Game keys do nothing while it is open.
  await page.keyboard.press('u');
  await expect(page.locator('.panel:visible')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.plans-card')).toBeHidden();
});
