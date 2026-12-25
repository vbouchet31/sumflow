import { expect, test, type Page } from '@playwright/test';
import type { DebugSnapshot } from '../../src/debug/debugApi';
import { gameUrl, pickTool, tileCentre } from './helpers';

async function state(page: Page): Promise<DebugSnapshot> {
  const s = await page.evaluate(() => window.__chalkflow?.getState() ?? null);
  if (!s) throw new Error('debug API missing');
  return s;
}

async function typeAt(page: Page, x: number, y: number): Promise<string | null> {
  return page.evaluate(([tx, ty]) => window.__chalkflow?.buildingAt(tx, ty)?.type ?? null, [
    x,
    y,
  ] as const);
}

test('Concatenator: tool with its counter, place, demolish, variants, paste blocked', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="concat"]');
  const badge = tool.locator('.build-badge');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('concat', 'legendaire'));
  await expect(tool).toBeVisible();
  await expect(badge).toHaveText('★×1');

  // Key 0 picks the tool; a click places it, with its native edition.
  await page.keyboard.press('0');
  expect((await state(page)).tool).toBe('concat');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBe('concat');
  expect(await page.evaluate(() => window.__chalkflow?.editionAt(6, -6))).toMatchObject({
    edition: 'legendaire',
    applied: false,
  });
  expect((await state(page)).specials['concat:legendaire']).toEqual({
    obtained: 1,
    placed: 1,
    free: 0,
  });
  await expect(badge).toHaveText('★×0');
  await expect(tool).toHaveClass(/build-btn-empty/);
  // None left: another click places nothing.
  await page.mouse.click(...tileCentre(page, 12, -6));
  expect(await typeAt(page, 12, -6)).toBeNull();

  // A second native edition owned: the variants row appears, the key cycles them.
  await page.evaluate(() => window.__chalkflow?.grant('concat', 'base'));
  const base = page.locator('.variant-btn[data-native="base"]');
  const legendary = page.locator('.variant-btn[data-native="legendaire"]');
  await expect(base).toBeVisible();
  await expect(legendary).toBeDisabled();
  await expect(legendary.locator('.variant-count')).toHaveText('×0');
  await base.click();
  await expect(base).toHaveAttribute('aria-pressed', 'true');
  await expect(badge).toHaveText('×1');
  await page.keyboard.press('0');
  await expect(legendary).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('0');
  await expect(base).toHaveAttribute('aria-pressed', 'true');

  // Demolish: the légendaire copy comes back.
  await page.keyboard.press('x');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBeNull();
  expect((await state(page)).specials['concat:legendaire']?.free).toBe(1);
  await page.keyboard.press('Escape');
  await expect(tool).not.toHaveClass(/build-btn-empty/);

  // Paste: one copy placed, the clip pastes only while a copy is free.
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.place('concat', 6, -6, 0, 'legendaire');
    api.copy(6, -6, 7, -5);
  });
  expect((await state(page)).tool).toBe('paste');
  await page.mouse.click(...tileCentre(page, 14, -6));
  expect(await typeAt(page, 14, -6)).toBeNull();
  expect((await state(page)).specials['concat:legendaire']?.placed).toBe(1);
  expect(errors).toEqual([]);
});

/** Pixels of the map canvas in a CSS rectangle that match `test`. */
async function countPixels(
  page: Page,
  r: { x: number; y: number; w: number; h: number },
  kind: 'gold' | 'purple',
): Promise<number> {
  return page.locator('canvas#world').evaluate(
    (el: HTMLCanvasElement, [rect, k]) => {
      const ctx = el.getContext('2d');
      if (!ctx) return 0;
      const dpr = el.width / el.clientWidth;
      const data = ctx.getImageData(rect.x * dpr, rect.y * dpr, rect.w * dpr, rect.h * dpr).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [red = 0, green = 0, blue = 0] = [data[i], data[i + 1], data[i + 2]];
        const gold = red > 150 && green > 105 && blue < 110 && red > green && red - blue > 70;
        const purple = blue > green + 20 && red > green && blue > 90;
        if (k === 'gold' ? gold : purple) n++;
      }
      return n;
    },
    [r, kind] as const,
  );
}

test('an edition frames the building in its chalk, the operator keeps its colour', async ({
  page,
}) => {
  await page.goto(gameUrl());
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.grant('edition-legendaire');
    api.place('divider', 6, -6, 0);
    api.place('divider', 10, -6, 0);
    const b = api.editionAt(6, -6);
    if (b) api.applyEdition(b.id, 'legendaire');
  });
  await page.mouse.move(5, 300);
  await page.waitForTimeout(100);
  const box = (x: number, y: number) => {
    const [cx, cy] = tileCentre(page, x, y);
    return { x: cx - 16, y: cy - 16, w: 64, h: 64 };
  };
  const goldEdition = await countPixels(page, box(6, -6), 'gold');
  const goldBase = await countPixels(page, box(10, -6), 'gold');
  // The hatching inside each tile (away from the outlines and the frame).
  const inner = async (x: number, y: number): Promise<number> => {
    let n = 0;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const [cx, cy] = tileCentre(page, x + dx, y + dy);
      n += await countPixels(page, { x: cx - 9, y: cy - 9, w: 18, h: 18 }, 'purple');
    }
    return n;
  };
  const purpleEdition = await inner(6, -6);
  const purpleBase = await inner(10, -6);
  // A golden frame...
  expect(goldEdition).toBeGreaterThan(150);
  expect(goldBase).toBeLessThan(goldEdition / 10);
  // ...around a divider still hatched in its own purple.
  expect(purpleBase).toBeGreaterThan(200);
  expect(purpleEdition).toBeGreaterThan(purpleBase * 0.6);
});

test('end screen: "Your picks" lists the cards, level by level and palier by palier', async ({
  page,
}) => {
  await page.goto(gameUrl('', 'none'));
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    const play = (cards: string[], edition?: 'legendaire') => {
      const st = api.getState();
      const r = st.levelRequirement;
      if (!r) return false;
      api.deliver(r.value, r.required - r.delivered);
      while (api.getState().pendingOffers.length > 0) {
        if (cards.length > 0) api.forceOffer(cards, edition);
        else api.offer();
        api.choose(0);
      }
      return true;
    };
    for (let i = 0; i < 5; i++) play([]); // levels 1 to 5: no palier
    play(['concat'], 'legendaire'); // the palier of level 6
    play(['edition-brillante']); // the palier of level 7
    // Then the natural cards to the end.
    for (let i = 0; i < 3000 && play([]); i++);
  });
  const end = page.locator('.end-card');
  await expect(end).toBeVisible();
  const picks = end.locator('.end-picks li');
  await expect(picks.nth(0)).toHaveText(/Lv\. 1\s*Adder/);
  await expect(picks.nth(2)).toHaveText(/Lv\. 3\s*Value 2/);
  // Each level is delivered at once here: its reward comes before the choice of its palier.
  await expect(picks.nth(5)).toHaveText(/Lv\. 6\s*Value 4/);
  await expect(picks.nth(6)).toHaveText(/Lv\. 6 · milestone 1\s*Concatenator \(legendary\)/);
  await expect(picks.nth(8)).toHaveText(/Lv\. 7 · milestone 1\s*Shiny edition/);
  // Long: it scrolls inside the card, the button stays on screen.
  expect(await picks.count()).toBeGreaterThan(20);
  await expect(end.locator('.primary-btn')).toBeInViewport();
  const scrolls = await end
    .locator('.end-picks')
    .evaluate((el) => el.scrollHeight > el.clientHeight + 1);
  expect(scrolls).toBe(true);
});

test('debug panel: the weights of the next offer and the inventory', async ({ page }) => {
  await page.goto(gameUrl());
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.setLevel(8);
    api.grant('edition-legendaire');
    api.grant('concat', 'brillante');
  });
  const weights = page.locator('.debug-weights');
  await expect(weights).toBeHidden();
  await page.locator('.debug-toggle').click();
  await expect(weights).toBeVisible();
  await expect(weights.locator('.debug-weights-title').first()).toHaveText('Draw of level 8');
  // One table per card of the offer; the socle (values, operators…) is never drawn.
  await expect(weights.locator('table.debug-table')).toHaveCount(2);
  const first = weights.locator('table[data-draw="1"]');
  await expect(first.locator('tr[data-card="concat"]')).toBeVisible();
  await expect(first.locator('tr[data-card="eventail"]')).toBeVisible();
  await expect(weights.locator('tr[data-card="value"]')).toHaveCount(0);
  await expect(weights.locator('.debug-inventory')).toContainText(
    'legendary edition: obtained 1, applied 0, lost 0, free 1',
  );
  await expect(weights.locator('.debug-inventory')).toContainText(
    'Concatenator (shiny): obtained 1, placed 0, free 1',
  );
  await page.locator('.debug-toggle').click();
  await expect(weights).toBeHidden();
});

test('Reverser: key I, a 1 × 2 building with a single input (docs/objets/reverse.md)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="reverse"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('reverse'));
  await expect(tool).toBeVisible();

  await page.keyboard.press('i');
  expect((await state(page)).tool).toBe('reverse');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBe('reverse');
  expect(await typeAt(page, 6, -5)).toBe('reverse');
  expect(await typeAt(page, 7, -6)).toBeNull();
  // Placed without limit, like the other operators.
  await page.mouse.click(...tileCentre(page, 8, -6));
  expect(await typeAt(page, 8, -6)).toBe('reverse');
  expect(errors).toEqual([]);
});

test('Reducer: key M, a 1 × 2 building that adds up the digits (docs/objets/reducer.md)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="reducer"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('reducer'));
  await expect(tool).toBeVisible();

  await page.keyboard.press('m');
  expect((await state(page)).tool).toBe('reducer');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBe('reducer');
  expect(await typeAt(page, 6, -5)).toBe('reducer');
  expect(await typeAt(page, 7, -6)).toBeNull();
  // Placed without limit, like the other operators.
  await page.mouse.click(...tileCentre(page, 8, -6));
  expect(await typeAt(page, 8, -6)).toBe('reducer');
  expect(errors).toEqual([]);
});

test('Square: no key, a 1 × 2 building that squares its input (docs/objets/square.md)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="square"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('square'));
  await expect(tool).toBeVisible();

  await pickTool(page, 'square');
  expect((await state(page)).tool).toBe('square');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBe('square');
  expect(await typeAt(page, 6, -5)).toBe('square');
  expect(await typeAt(page, 7, -6)).toBeNull();
  // Placed without limit, like the other operators.
  await page.mouse.click(...tileCentre(page, 8, -6));
  expect(await typeAt(page, 8, -6)).toBe('square');
  expect(errors).toEqual([]);
});

test('Opposite: no key, a 1 × 2 building that changes the sign (docs/objets/negate.md)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="negate"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('negate'));
  await expect(tool).toBeVisible();

  await pickTool(page, 'negate');
  expect((await state(page)).tool).toBe('negate');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBe('negate');
  expect(await typeAt(page, 6, -5)).toBe('negate');
  expect(await typeAt(page, 7, -6)).toBeNull();
  // Placed without limit, like the other operators.
  await page.mouse.click(...tileCentre(page, 8, -6));
  expect(await typeAt(page, 8, -6)).toBe('negate');
  expect(errors).toEqual([]);
});

test('Totalizer: key Y, a 1 × 2 special whose bubble sets N (docs/objets/totalizer.md)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl());
  const tool = page.locator('.build-btn[data-tool="totalizer"]');
  await expect(tool).toBeHidden();
  await page.evaluate(() => window.__chalkflow?.grant('totalizer'));
  await expect(tool).toBeVisible();

  await page.keyboard.press('y');
  expect((await state(page)).tool).toBe('totalizer');
  await page.mouse.click(...tileCentre(page, 6, -6));
  expect(await typeAt(page, 6, -6)).toBe('totalizer');
  expect(await typeAt(page, 6, -5)).toBe('totalizer');
  expect(await typeAt(page, 7, -6)).toBeNull();

  // No tool: a click selects it, − and + in its bubble set N (3 at first, 2 to 9).
  await page.keyboard.press('Escape');
  await page.mouse.click(...tileCentre(page, 6, -6));
  const size = page.locator('.sel-stepper[data-action="totalSize"]');
  const less = size.locator('[data-action="totalLess"]');
  const more = size.locator('[data-action="totalMore"]');
  await expect(size).toBeVisible();
  await expect(size).toContainText('N = 3');
  await more.click();
  await expect(size).toContainText('N = 4');
  await less.click();
  await less.click();
  await expect(size).toContainText('N = 2');
  await expect(less).toBeDisabled();
  expect(errors).toEqual([]);
});

test('shop: only a building with a limited number shows its copies (issue 170)', async ({
  page,
}) => {
  await page.goto(gameUrl('', 'none'));
  await page.evaluate(() => {
    window.__chalkflow?.setLevel(12);
    window.__chalkflow?.forceOffer(['totalizer', 'burner']);
  });
  const totalizer = page.locator('.offer-card[data-card="totalizer"]');
  await expect(totalizer.locator('.offer-front .offer-copies')).toHaveText('2 copies');
  // The second copy sticks out under the card.
  await expect(totalizer.locator('.offer-under')).toHaveCount(1);
  const burner = page.locator('.offer-card[data-card="burner"]');
  await expect(burner).toBeVisible();
  await expect(burner.locator('.offer-copies, .offer-under')).toHaveCount(0);
});

test('Copier: a limited edition, ribbon on the front, count on the back (docs/objets/copier.md)', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(gameUrl('', 'none'));
  await page.evaluate(() => {
    window.__chalkflow?.setLevel(24);
    window.__chalkflow?.forceOffer(['copier', 'teleporter']);
  });
  const card = page.locator('.offer-card[data-card="copier"]');
  await expect(card.locator('.offer-ribbon')).toBeVisible();
  await expect(page.locator('.offer-card[data-card="teleporter"] .offer-ribbon')).toHaveCount(0);
  // Its copies on both faces (issue 170); a pair of teleporters is counted as one.
  await expect(card.locator('.offer-front .offer-copies')).toHaveText('1 copy');
  await expect(card.locator('.offer-back .offer-copies')).toHaveText('1 copy');
  await expect(
    page.locator('.offer-card[data-card="teleporter"] .offer-front .offer-copies'),
  ).toHaveText('1 pair');
  await card.click();
  await expect(card.locator('.offer-tag-limited')).toBeVisible();
  await expect(card.locator('.offer-gives')).toContainText('2');
  expect(errors).toEqual([]);
});
