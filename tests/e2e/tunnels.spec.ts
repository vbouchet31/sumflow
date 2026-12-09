import { expect, test } from '@playwright/test';

/** Objects of the board and tunnels (docs/obstacles): blocked, then passed under. */
test('a belt is blocked by an object until tunnels are unlocked, then goes under it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const line = await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    const ruler = api.obstacles(4).find((o) => o.kind === 'ruler');
    if (!ruler) throw new Error('no ruler near the hub');
    // Straight across the ruler, through its middle.
    const x = Math.floor(ruler.x);
    const ys = ruler.cells.filter((c) => c.x === x).map((c) => c.y);
    return { x, y0: Math.min(...ys) - 3, y1: Math.max(...ys) + 3, under: ys.length };
  });
  expect(line.under).toBeGreaterThan(0);
  expect(line.under).toBeLessThanOrEqual(4);
  const tiles = line.y1 - line.y0 + 1;

  // Locked: the tiles on the ruler stay empty.
  const before = await page.evaluate(
    ({ x, y0, y1 }) => window.__chalkflow?.beltPath(x, y0, x, y1) ?? 0,
    line,
  );
  expect(before).toBe(tiles - line.under);
  await page.evaluate(() => window.__chalkflow?.undo());

  // Unlocked: the whole line is laid, under the ruler too.
  await page.evaluate(() => window.__chalkflow?.unlockAll());
  const after = await page.evaluate(
    ({ x, y0, y1 }) => window.__chalkflow?.beltPath(x, y0, x, y1) ?? 0,
    line,
  );
  expect(after).toBe(tiles);

  // Hovering the tunnel shows what it is.
  await page.evaluate(({ x, y0 }) => window.__chalkflow?.lookAt(x + 0.5, y0 + 3.5, 2), line);
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.tooltip')).toContainText(
    /Tunnel under the ruler|Tunnel sous la règle/,
  );
  expect(errors).toEqual([]);
});

/** A belt drawn across a building passes under it too (docs/obstacles/tunnel-visuels.html). */
test('a belt drawn across a building goes under it once tunnels are unlocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./?debug=1&seed=42&tutorial=0');
  // Close to the hub: no object of the board there. The adder covers (3..4, -8..-7).
  const placed = await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    return api.place('adder', 3, -8, 0);
  });
  expect(placed).toBe(true);
  const laid = await page.evaluate(() => window.__chalkflow?.beltPath(0, -8, 8, -8) ?? 0);
  expect(laid).toBe(9);
  const under = await page.evaluate(() => [
    window.__chalkflow?.beltAt(3, -8) ?? null,
    window.__chalkflow?.beltAt(4, -8) ?? null,
  ]);
  expect(under.every((b) => b !== null)).toBe(true);

  // Hovering the building says a tunnel runs under it.
  await page.evaluate(() => window.__chalkflow?.lookAt(3.5, -7.5, 2));
  const box = await page.locator('canvas').first().boundingBox();
  if (!box) throw new Error('no canvas');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.tooltip')).toContainText(
    /A tunnel runs under it|Un tunnel passe dessous/,
  );
  expect(errors).toEqual([]);
});
