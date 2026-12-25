import { expect, test, type Page } from '@playwright/test';
import type { DebugSnapshot } from '../../src/debug/debugApi';
import { pickTool, tileCentre, touchDriver } from './helpers';

async function pageScale(page: Page): Promise<number> {
  return page.evaluate(() => window.visualViewport?.scale ?? 1);
}

async function state(page: Page): Promise<DebugSnapshot> {
  const s = await page.evaluate(() => window.__chalkflow?.getState() ?? null);
  if (!s) throw new Error('debug API missing');
  return s;
}

test('pinching never zooms the page, on the map or on the interface', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');

  // On the map the game zooms instead, around the fingers.
  const centre = tileCentre(page, 6, 0);
  await touch.pinch(centre, 60, 180);
  expect(await pageScale(page)).toBe(1);
  const zoomed = (await state(page)).camera;
  expect(zoomed.zoom).toBeCloseTo(3, 1);
  // Tile (6.5, 0.5) was under the midpoint and still is.
  expect((centre[0] - viewport.width / 2) / (32 * zoomed.zoom) + zoomed.x).toBeCloseTo(6.5, 1);
  expect((centre[1] - viewport.height / 2) / (32 * zoomed.zoom) + zoomed.y).toBeCloseTo(0.5, 1);

  // Starting on the build bar.
  const bar = await page.locator('.build-bar').boundingBox();
  if (!bar) throw new Error('no build bar');
  await touch.pinch([viewport.width / 2, bar.y + bar.height / 2], 40, 200);
  expect(await pageScale(page)).toBe(1);
  expect((await state(page)).camera.zoom).toBe(zoomed.zoom);
});

test('without a tool one finger moves the map, two fingers move it too', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const from = tileCentre(page, 6, 0);

  // Held still before lifting, so the map does not glide (see the inertia test).
  await touch.start(from);
  await touch.move([from[0] - 48, from[1] - 16]);
  await touch.move([from[0] - 96, from[1] - 32]);
  await page.waitForTimeout(150);
  await touch.end();
  const panned = (await state(page)).camera;
  expect(panned.x).toBeCloseTo(3, 5);
  expect(panned.y).toBeCloseTo(1, 5);
  expect(panned.zoom).toBe(1);
  expect((await state(page)).belts).toBe(0);

  // Two fingers at a constant distance: pan only.
  await touch.start([200, 150], [300, 150]);
  await touch.move([232, 182], [332, 182]);
  await touch.end();
  const moved = (await state(page)).camera;
  expect(moved.x).toBeCloseTo(2, 5);
  expect(moved.y).toBeCloseTo(0, 5);
  expect(moved.zoom).toBeCloseTo(1, 5);
});

test('a tap with a tool acts like a click', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.locator('.build-btn[data-tool="belt"]').tap();
  expect((await state(page)).tool).toBe('belt');
  await touch.tap(tileCentre(page, 6, 0));
  await expect.poll(async () => (await state(page)).belts).toBe(1);
  // No finger, no hovered tile: the ghost does not stay behind.
  expect((await state(page)).hover).toBeNull();
});

test('with a tool one finger draws, and the map stays still', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.locator('.build-btn[data-tool="belt"]').tap();

  await touch.drag(tileCentre(page, 5, 0), tileCentre(page, 8, 0));
  const drawn = await state(page);
  expect(drawn.belts).toBe(4);
  expect(drawn.camera).toEqual({ x: 0, y: 0, zoom: 1 });
  expect(drawn.hover).toBeNull();
});

test('with "follows the finger", one stroke draws several turns', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('chalkflow.settings', JSON.stringify({ beltDraw: 'free' })),
  );
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.locator('.build-btn[data-tool="belt"]').tap();
  // No elbow to swap in this mode.
  await expect(page.locator('.hint-btn[data-action="elbow"]')).toBeHidden();

  // A U: right, down, back left. An L between the ends would be 3 belts.
  await touch.start(tileCentre(page, 5, -2));
  for (const [x, y] of [
    [6, -2],
    [7, -2],
    [8, -2],
    [8, -1],
    [8, 0],
    [7, 0],
    [6, 0],
    [5, 0],
  ] as const)
    await touch.move(tileCentre(page, x, y));
  await touch.end();
  expect((await state(page)).belts).toBe(9);
});

test('a second finger abandons the drawing and takes the map', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.locator('.build-btn[data-tool="belt"]').tap();
  const a = tileCentre(page, 5, 0);
  const b = tileCentre(page, 8, 0);

  await touch.start(a);
  await touch.move([a[0] + 40, a[1]]);
  await touch.move(b);
  // Second finger down: the drawing is dropped, then both fingers spread.
  await touch.start(b, [b[0], b[1] + 60]);
  await touch.move(b, [b[0], b[1] + 120]);
  // Lifting one finger must not build with the other.
  await touch.end(b);
  await touch.move([b[0] + 32, b[1]]);
  await touch.end();

  const after = await state(page);
  expect(after.belts).toBe(0);
  expect(after.undo).toBe(0);
  expect(after.camera.zoom).toBeCloseTo(2, 1);
  expect(after.tool).toBe('belt');
});

test('the mouse still works on a touch device', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await page.keyboard.press('1');
  const [x, y] = tileCentre(page, 5, 0);
  await page.mouse.move(x, y);
  expect((await state(page)).hover).toEqual({ x: 5, y: 0 });
  await page.mouse.down();
  await page.mouse.move(x + 64, y, { steps: 4 });
  await page.mouse.up();
  expect((await state(page)).belts).toBe(3);
});

test('the action bar replaces the keys: rotate, elbow, clipboard, quit', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const bar = page.locator('.tool-hint');
  const action = (id: string) => bar.locator(`.hint-btn[data-action="${id}"]`);
  await expect(bar).toBeHidden();

  // Belt: rotate and elbow. A tap places one belt facing the rotation (East, then South).
  await page.locator('.build-btn[data-tool="belt"]').tap();
  await expect(bar).toBeVisible();
  await expect(action('mirror')).toBeHidden();
  await touch.tap(tileCentre(page, 5, -3));
  await action('rotate').tap();
  await touch.tap(tileCentre(page, 6, -3));
  const dirs = await page.evaluate(() => {
    const api = window.__chalkflow;
    return api ? [api.layout()] : [];
  });
  // Two different belts: the rotation changed the direction of the second one.
  const rows = (dirs[0] ?? '').split('|')[1]?.trim().split('\n') ?? [];
  expect(rows).toHaveLength(2);
  expect(rows[0]?.replace(/^\[-?\d+,/, '')).not.toBe(rows[1]?.replace(/^\[-?\d+,/, ''));

  await action('elbow').tap();
  await expect(action('elbow')).toHaveAttribute('aria-pressed', 'true');

  // Select the two belts with a drag, copy them from the tray: paste mode, with its actions.
  await page.locator('.build-btn[data-tool="select"]').tap();
  await touch.drag(tileCentre(page, 5, -3), tileCentre(page, 6, -3));
  await page.locator('.sel-tray .build-btn[data-action="copy"]').tap();
  await expect(bar).toContainText('1 / 1');
  await expect(action('mirror')).toBeVisible();
  await expect(action('nextClip')).toBeHidden(); // a single entry
  await action('removeClip').tap();
  expect((await state(page)).clipboard).toBe(0);
  expect((await state(page)).tool).toBe('none');

  // Quit.
  await page.locator('.build-btn[data-tool="demolish"]').tap();
  await action('quit').tap();
  expect((await state(page)).tool).toBe('none');
  await expect(bar).toBeHidden();
});

test('a long press selects the object; with a tool it picks it', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.place('adder', 5, -3, 0);
    api.place('belt', 9, -3, 0);
  });

  // Without a tool: the adder is selected, no tool is taken.
  await touch.start(tileCentre(page, 5, -3));
  await expect
    .poll(async () => (await state(page)).selection)
    .toEqual({
      x0: 5,
      y0: -3,
      x1: 6,
      y1: -2,
    });
  await touch.end();
  expect((await state(page)).tool).toBe('none');
  expect((await state(page)).buildings).toBe(2);

  // With a tool: the pipette, as before.
  await pickTool(page, 'belt', 'tap');
  // It takes the tool on release only: until then the finger may be about to draw.
  await touch.start(tileCentre(page, 5, -3));
  await page.waitForTimeout(600);
  expect((await state(page)).tool).toBe('belt');
  await touch.end();
  await expect.poll(async () => (await state(page)).tool).toBe('adder');
  // The press was a pick, not a build.
  expect((await state(page)).buildings).toBe(2);

  // With a tool, holding still over empty ground still builds on release.
  await touch.start(tileCentre(page, 9, 0));
  await page.waitForTimeout(600);
  await touch.end();
  expect((await state(page)).buildings).toBe(3);
});

test('the selection stays until a tap elsewhere and offers its actions', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.place('adder', 5, -3, 0);
  });
  const bar = page.locator('.tool-hint');
  const action = (id: string) => bar.locator(`[data-action="${id}"]`);
  const bubble = page.locator('.sel-bubble');
  // On a phone the bubble has everything, and the action bar stays away.
  const phone = await page.evaluate(() => document.documentElement.matches('.ui-compact'));

  await touch.tap(tileCentre(page, 5, -3));
  if (phone) await expect(bar).toBeHidden();
  else {
    await expect(bar).toContainText(/Additionneur|Adder/);
    await expect(action('pick')).toBeVisible();
  }
  // Rotate and delete are in the bubble next to the building.
  await expect(action('delete')).toBeHidden();
  await expect(bubble).toBeVisible();
  await expect(action('quit')).toBeHidden();
  // Moving the map keeps it.
  await touch.drag(tileCentre(page, 9, 0), tileCentre(page, 8, 0));
  expect((await state(page)).selection).not.toBeNull();
  // A tap on empty ground drops it (clear of the bubble and the selection tray).
  await touch.tap(tileCentre(page, -6, -1));
  expect((await state(page)).selection).toBeNull();
  await expect(bar).toBeHidden();
  await expect(bubble).toBeHidden();

  // Delete, then undo.
  await touch.tap(tileCentre(page, 5, -3));
  await bubble.locator('[data-action="delete"]').tap();
  expect((await state(page)).buildings).toBe(1);
  expect((await state(page)).selection).toBeNull();

  // The pipette button takes the tool.
  await page.evaluate(() => window.__chalkflow?.undo());
  await touch.tap(tileCentre(page, 5, -3));
  await (phone ? bubble : bar).locator('[data-action="pick"]').tap();
  expect((await state(page)).tool).toBe('adder');
});

test('a long press lifts a building and the finger moves it, with its belts', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.evaluate(() => {
    const api = window.__chalkflow;
    if (!api) throw new Error('debug API missing');
    api.unlockAll();
    api.place('adder', 5, -3, 0);
    api.beltPath(3, -3, 4, -3); // → A, from the West
  });
  const building = () => page.evaluate(() => window.__chalkflow?.buildingAt(5, -3) ?? null);
  const moved = () => page.evaluate(() => window.__chalkflow?.buildingAt(8, -3) ?? null);

  // Long press, then drag without lifting the finger.
  await touch.start(tileCentre(page, 5, -3));
  await expect.poll(async () => (await state(page)).selection).not.toBeNull();
  for (let i = 1; i <= 6; i++) {
    const [x, y] = tileCentre(page, 5, -3);
    await touch.move([x + (96 * i) / 6, y]);
  }
  await touch.end();
  expect(await building()).toBeNull();
  expect(await moved()).toEqual({ type: 'adder', x: 8, y: -3, rot: 0 });
  expect((await state(page)).camera.x).toBe(0); // the map did not move
  // The belt followed the adder.
  expect(await page.evaluate(() => window.__chalkflow?.beltAt(7, -3))).toBe(2);

  // Once selected, a plain drag from the building moves it too; elsewhere it pans.
  await touch.drag(tileCentre(page, 8, -3), tileCentre(page, 8, -1));
  expect((await page.evaluate(() => window.__chalkflow?.buildingAt(8, -1)))?.y).toBe(-1);
  // The rotate button turns the selection.
  await page.locator('.sel-bubble [data-action="rotate"]').tap();
  expect((await page.evaluate(() => window.__chalkflow?.buildingAt(8, -1)))?.rot).toBe(1);
  expect((await state(page)).undo).toBe(5);
});

test('a tap without a tool pins the tooltip of the object', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const tooltip = page.locator('.tooltip');
  await page.evaluate(() => window.__chalkflow?.place('belt', 5, -3, 0));
  await expect(tooltip).toBeHidden();

  await touch.tap(tileCentre(page, 5, -3));
  await expect(tooltip).toBeVisible();
  await expect(tooltip.locator('.tooltip-title')).toHaveText(/^(Tapis|Belt)$/);
  // Moving the map keeps it; choosing a tool drops it.
  await touch.drag(tileCentre(page, 7, -1), tileCentre(page, 6, -1));
  await expect(tooltip).toBeVisible();
  await page.locator('.build-btn[data-tool="belt"]').tap();
  await expect(tooltip).toBeHidden();
});

test('the pause button pauses and resumes the simulation', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const pause = page.locator('.top-btn[data-action="pause"]');
  await pause.tap();
  expect((await state(page)).paused).toBe(true);
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.status-paused')).toBeVisible();
  const tick = (await state(page)).tick;
  await page.waitForTimeout(200);
  expect((await state(page)).tick).toBe(tick);
  await pause.tap();
  expect((await state(page)).paused).toBe(false);
  await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(tick);
});

test('pasting with a finger: the preview is put down, moved, then confirmed', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const place = page.locator('.hint-btn[data-action="place"]');
  await page.evaluate(() => {
    window.__chalkflow?.place('belt', 4, -3, 0);
    window.__chalkflow?.place('belt', 5, -3, 0);
  });

  // Select with a drag, then copy: paste mode starts with the preview already on the map.
  await page.locator('.build-btn[data-tool="select"]').tap();
  await touch.drag(tileCentre(page, 4, -3), tileCentre(page, 5, -3));
  await page.locator('.sel-tray .build-btn[data-action="copy"]').tap();
  expect((await state(page)).tool).toBe('paste');
  await expect(place).toBeVisible();

  // Tapping only moves the preview: nothing is built yet.
  await touch.tap(tileCentre(page, 6, -1));
  expect((await state(page)).belts).toBe(2);
  expect((await state(page)).undo).toBe(2);

  await place.tap();
  const pasted = await state(page);
  expect(pasted.belts).toBe(4);
  expect(pasted.undo).toBe(3);
  expect(pasted.tool).toBe('paste');
  await expect(place).toBeHidden();
});

test('a finger that rests on a belt, then draws, keeps its tool and its drawing', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.evaluate(() => window.__chalkflow?.place('belt', 5, -2, 0));
  await pickTool(page, 'belt', 'tap');
  await touch.start(tileCentre(page, 5, -2));
  await page.waitForTimeout(600);
  for (const x of [6, 7, 8]) await touch.move(tileCentre(page, x, -2));
  await touch.end();
  await expect.poll(async () => (await state(page)).belts).toBe(4);
  expect((await state(page)).tool).toBe('belt');
});

test('the corner of a selected zone can be moved, then the zone deleted', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.evaluate(() => window.__chalkflow?.beltPath(4, -2, 8, -2));
  const { belts } = await state(page);
  await pickTool(page, 'select', 'tap');
  await touch.drag(tileCentre(page, 4, -3), tileCentre(page, 6, -1));
  const label = page.locator('.tool-hint-text');
  await expect(label).toContainText('3 × 3');
  // The finger lands one tile off the corner.
  await touch.drag(tileCentre(page, 7, -1), tileCentre(page, 8, -1));
  await expect(label).toContainText('4 × 3');
  await page.locator('.hint-btn[data-action="deleteZone"]').tap();
  await expect.poll(async () => (await state(page)).belts).toBe(belts - 4);
  await expect(page.locator('.hint-btn[data-action="deleteZone"]')).toBeHidden();
  await page.locator('.top-btn[data-action="undo"]').tap();
  await expect.poll(async () => (await state(page)).belts).toBe(belts);
});

test('drawing a belt down to the build bar scrolls the map before hiding behind it', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.locator('.build-btn[data-tool="belt"]').tap();
  const bar = await page.locator('.build-bar').boundingBox();
  if (!bar) throw new Error('no build bar');
  const x = bar.x + bar.width - 12;
  await touch.start([x, bar.y - 90]);
  await touch.move([x, bar.y - 60]);
  await touch.move([x, bar.y - 4]);
  await expect.poll(async () => (await state(page)).camera.y).toBeGreaterThan(3);
  await touch.end();
});

test('undo within reach: the action bar button, and a two-finger tap', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await pickTool(page, 'belt', 'tap');
  const button = page.locator('.hint-btn[data-action="undo"]');
  await expect(button).toBeDisabled();
  await touch.tap(tileCentre(page, 5, -2));
  await touch.tap(tileCentre(page, 6, -2));
  await expect.poll(async () => (await state(page)).belts).toBe(2);
  await button.tap();
  await expect.poll(async () => (await state(page)).belts).toBe(1);
  expect((await state(page)).tool).toBe('belt');

  const { camera } = await state(page);
  await touch.start(tileCentre(page, 5, 0), tileCentre(page, 7, 0));
  await touch.end();
  await expect.poll(async () => (await state(page)).belts).toBe(0);
  expect((await state(page)).camera).toEqual(camera);
  await expect(button).toBeDisabled();
});

test('the hand button: a finger moves the map and builds nothing, the tool is kept', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await pickTool(page, 'belt', 'tap');
  const hand = page.locator('.tool-hint [data-action="hand"]');
  const hint = page.locator('.tool-hint-text');
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  await hand.tap();
  await expect(hand).toHaveAttribute('aria-pressed', 'true');
  await expect(hint).toHaveText('Hand: one finger moves the map');

  await touch.tap(tileCentre(page, 5, -2));
  await touch.drag(tileCentre(page, 6, -2), tileCentre(page, 4, -2));
  expect((await state(page)).camera.x).toBeGreaterThan(1);
  expect(await state(page)).toMatchObject({ belts: 0, tool: 'belt' });

  // Given back: the same finger builds again.
  await hand.tap();
  await page.evaluate(() => window.__chalkflow?.lookAt(0, 0, 1));
  await touch.drag(tileCentre(page, 4, -2), tileCentre(page, 6, -2));
  await expect.poll(async () => (await state(page)).belts).toBe(3);

  // The button of the tool takes it back too; pressed once more, it leaves the tool.
  const tool = page.locator('.build-btn[data-tool="belt"]');
  await hand.tap();
  await tool.tap();
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  expect((await state(page)).tool).toBe('belt');
  await tool.tap();
  expect((await state(page)).tool).toBe('none');

  // A new tool never starts with the hand; a selected zone stays while the map moves.
  await tool.tap();
  await hand.tap();
  await pickTool(page, 'select', 'tap');
  await expect(hand).toHaveAttribute('aria-pressed', 'false');
  await touch.drag(tileCentre(page, 4, -3), tileCentre(page, 6, -1));
  await expect(page.locator('.tool-hint [data-action="deleteZone"]')).toBeVisible();
  await hand.tap();
  await touch.drag(tileCentre(page, 6, -2), tileCentre(page, 5, -2));
  await expect(page.locator('.tool-hint [data-action="deleteZone"]')).toBeVisible();
  expect((await state(page)).belts).toBe(3);
});

test('too far out, a finger does not build: a tap zooms in there, a drag moves the map', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await pickTool(page, 'belt', 'tap');
  const hint = page.locator('.tool-hint-text');
  await expect(hint).not.toBeEmpty();
  const normal = await hint.textContent();
  const far = (): Promise<void> =>
    page.evaluate(() => window.__chalkflow?.lookAt(0, 0, 0.1)).then(() => undefined);
  await far();
  await expect(hint).not.toHaveText(normal ?? '');

  const p = tileCentre(page, 4, -2);
  await touch.drag(p, [p[0] - 60, p[1]]);
  expect((await state(page)).belts).toBe(0);
  expect((await state(page)).camera.x).toBeGreaterThan(5);

  await far();
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');
  await touch.tap(p);
  await expect.poll(async () => (await state(page)).camera.zoom).toBeCloseTo(28 / 32, 5);
  expect((await state(page)).belts).toBe(0);
  // The place touched stays under the finger.
  const { camera } = await state(page);
  const world = (at: number, size: number, c: number): number => (at - size / 2) / 28 + c;
  expect(world(p[0], viewport.width, camera.x)).toBeCloseTo((p[0] - viewport.width / 2) / 3.2, 3);
  expect(world(p[1], viewport.height, camera.y)).toBeCloseTo((p[1] - viewport.height / 2) / 3.2, 3);
  // Close enough now: the next tap builds.
  await expect(hint).toHaveText(normal ?? '');
  await touch.tap(p);
  await expect.poll(async () => (await state(page)).belts).toBe(1);

  // A zone can still be drawn from afar.
  await far();
  await pickTool(page, 'demolish', 'tap');
  await touch.drag([p[0] - 60, p[1] - 30], [p[0] + 60, p[1] + 30]);
  await expect.poll(async () => (await state(page)).belts).toBe(0);
});

test('drawing a belt past the screen edge scrolls the map', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');
  await page.locator('.build-btn[data-tool="belt"]').tap();

  const from = tileCentre(page, 4, -2);
  const edge: [number, number] = [viewport.width - 6, from[1]];
  await touch.start(from);
  await touch.move([from[0] + 40, from[1]]);
  await touch.move(edge);
  // The finger rests at the edge: the map keeps scrolling under it.
  await expect.poll(async () => (await state(page)).camera.x).toBeGreaterThan(6);
  await touch.end();

  const after = await state(page);
  // More belts than there were tiles between the start and the screen edge.
  expect(after.belts).toBeGreaterThan(Math.ceil((viewport.width - from[0]) / 32) + 5);
  expect(after.camera.y).toBe(0);
  const settled = after.camera.x;
  await page.waitForTimeout(150);
  expect((await state(page)).camera.x).toBe(settled);
});

/**
 * A steady one-finger pan of 320 px (10 tiles) to the left, lifted while still moving. Whether a pan
 * counts as quick depends on when the page receives the events, which a loaded machine
 * delays: the flick is measured and played again until the machine kept up (a finger
 * resting more than 100 ms before lifting must not throw the map, so a slow flick proves
 * nothing either way).
 */
async function flick(page: Page): Promise<{ atRelease: number; later: number }> {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  await page.evaluate(() => {
    const times: number[] = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      document
        .getElementById('world')
        ?.addEventListener(type, (e) => times.push(e.timeStamp), true);
    }
    (window as unknown as { __times: number[] }).__times = times;
  });
  const touch = await touchDriver(page);
  const [x, y] = tileCentre(page, 6, -1);
  for (let attempt = 1; attempt <= 6; attempt++) {
    // Not a reload: the game saves its camera when the page is left.
    await page.evaluate(() => {
      window.__chalkflow?.lookAt(0, 0, 1);
      (window as unknown as { __times: number[] }).__times.length = 0;
    });
    await touch.start([x, y]);
    for (let i = 1; i <= 8; i++) await touch.move([x - i * 40, y]);
    await touch.end();
    const atRelease = (await state(page)).camera.x;
    const times = await page.evaluate(() => (window as unknown as { __times: number[] }).__times);
    const gaps = times.slice(1).map((t, k) => t - (times[k] ?? t));
    // 40 px per move: a gap under 90 ms keeps the speed above the 150 px/s of a throw.
    if (gaps.length === 9 && Math.max(...gaps) < 90) {
      await page.waitForTimeout(600);
      return { atRelease, later: (await state(page)).camera.x };
    }
    await page.waitForTimeout(1500); // let any glide of this attempt end
  }
  throw new Error('the machine is too slow to play a quick flick');
}

test('a quick pan lets the map glide', async ({ page }) => {
  const { atRelease, later } = await flick(page);
  expect(atRelease).toBeGreaterThanOrEqual(10);
  expect(later).toBeGreaterThan(atRelease + 0.5);
  // It comes to rest.
  await page.waitForTimeout(1500);
  const rest = (await state(page)).camera.x;
  await page.waitForTimeout(200);
  expect((await state(page)).camera.x).toBe(rest);
});

test('no glide when animations are reduced', async ({ page }) => {
  // "Reduce animations" follows the system setting on a new game.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { atRelease, later } = await flick(page);
  expect(atRelease).toBeCloseTo(10, 5);
  expect(later).toBe(atRelease);
});

test('level 1 can be completed with touches alone', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('no viewport');

  // Frame a deposit of 1 and the hub between the bars: the one that allows the largest tiles,
  // as the first view of a game does (too far out, a finger does not build).
  const margin = { top: 70, bottom: 130, side: 24 };
  const plan = await page.evaluate(
    ([vw, vh, m]) => {
      const api = window.__chalkflow;
      if (!api) throw new Error('debug API missing');
      const zoomFor = (d: { x: number; y: number }): number =>
        Math.min(
          1,
          (vw - 2 * m.side) / ((Math.abs(d.x) + 6) * 32),
          (vh - m.top - m.bottom) / ((Math.abs(d.y) + 6) * 32),
        );
      let d = api.findDeposit(1);
      if (!d) throw new Error('no deposit of 1');
      for (let y = -16; y <= 16; y++)
        for (let x = -16; x <= 16; x++) {
          const other = api.depositAt(x, y);
          if (other?.value === 1 && zoomFor(other) > zoomFor(d)) d = other;
        }
      const zoom = zoomFor(d);
      // The free area sits a little above the screen centre.
      api.lookAt(d.x / 2, d.y / 2 + (m.bottom - m.top) / 2 / (32 * zoom), zoom);
      // Leave the extractor (3×3) on the side facing the hub, then go to the hub's edge.
      const horizontal = Math.abs(d.x) >= Math.abs(d.y);
      const start = horizontal
        ? { x: d.x - 2 * Math.sign(d.x), y: d.y }
        : { x: d.x, y: d.y - 2 * Math.sign(d.y) };
      const corner = horizontal ? { x: start.x, y: 0 } : { x: 0, y: start.y };
      // A hub tile: skipped, so the last belt points into the hub.
      const end = horizontal ? { x: d.x > 0 ? 2 : -3, y: 0 } : { x: 0, y: d.y > 0 ? 2 : -3 };
      return { deposit: { x: d.x, y: d.y }, start, corner, end };
    },
    [viewport.width, viewport.height, margin] as const,
  );
  const cam = (await state(page)).camera;
  const at = (p: { x: number; y: number }): [number, number] => [
    viewport.width / 2 + (p.x + 0.5 - cam.x) * 32 * cam.zoom,
    viewport.height / 2 + (p.y + 0.5 - cam.y) * 32 * cam.zoom,
  ];

  await page.locator('.build-btn[data-tool="extractor"]').tap();
  await touch.tap(at(plan.deposit));
  expect((await state(page)).buildings).toBe(2);

  // Two straight drags: away from the extractor, then into the hub.
  await page.locator('.build-btn[data-tool="belt"]').tap();
  const same = plan.start.x === plan.corner.x && plan.start.y === plan.corner.y;
  if (!same) await touch.drag(at(plan.start), at(plan.corner), 12);
  await touch.drag(at(plan.corner), at(plan.end), 12);
  expect((await state(page)).belts).toBeGreaterThan(2);
  expect((await state(page)).camera).toEqual(cam);

  await page.evaluate(() => window.__chalkflow?.step(120));
  expect((await state(page)).level).toBeGreaterThan(1);
});

test('the tutorial card plays a finger demo and closes with a tap, on the card or beside it', async ({
  page,
}) => {
  await page.goto('./?debug=1&seed=42');
  const touch = await touchDriver(page);
  const card = page.locator('.tut-card');
  await expect(card).toBeVisible();
  // Nothing touched yet: a touch screen gets the finger demo.
  await expect(card).toHaveAttribute('data-pointer', 'touch');
  await expect(card.locator('.tut-caption')).not.toBeEmpty();
  // While the card is open, a finger on the map does nothing behind it.
  const before = (await state(page)).camera;
  const box = await card.boundingBox();
  if (!box) throw new Error('no card');
  await touch.tap([box.x + box.width / 2, box.y + box.height / 2]);
  await expect(card).toBeVisible();
  await card.locator('.tut-ok').tap();
  await expect(card).toBeHidden();
  expect((await state(page)).camera).toEqual(before);
  expect((await state(page)).tool).toBe('none');

  // The next card, after an unlock: a tap beside it closes it too.
  await page.evaluate(() => window.__chalkflow?.unlockAll());
  const next = page.locator('.tut-card[data-tip="adder"]');
  await expect(next).toBeVisible();
  await expect(next.locator('.tut-count')).toHaveText('1 / 23');
  await touch.tap([4, 4]);
  await expect(page.locator('.tut-card[data-tip="upgrades"]')).toBeVisible();
});

test('a finger slides from a family of the bar onto one of its tools', async ({ page }) => {
  await page.goto('./?debug=1&seed=42&tutorial=0');
  const touch = await touchDriver(page);
  await page.evaluate(() => {
    window.__chalkflow?.grant('concat');
    window.__chalkflow?.unlockAll();
  });
  const head = page.locator('.build-head[data-family="calc"]');
  await expect(head).toBeVisible();
  const box = await head.boundingBox();
  if (!box) throw new Error('no family button');
  const from: [number, number] = [box.x + box.width / 2, box.y + box.height / 2];
  await touch.start(from);
  await touch.move([from[0], from[1] - 30]);
  const target = page.locator('.build-fly .build-btn[data-tool="exponent"]');
  const t = await target.boundingBox();
  if (!t) throw new Error('the family did not open');
  await touch.move([t.x + t.width / 2, t.y + t.height / 2]);
  await expect(target).toHaveClass(/is-target/);
  await touch.end();
  expect((await state(page)).tool).toBe('exponent');
  await expect(page.locator('.build-fly')).toBeHidden();

  // A held finger opens the family without taking a tool; a tap then chooses.
  await page.locator('.hint-btn[data-action="quit"]').tap();
  await touch.start(from);
  await expect(page.locator('.build-fly')).toBeVisible();
  await touch.end();
  expect((await state(page)).tool).toBe('none');
  await page.locator('.build-fly .build-btn[data-tool="adder"]').tap();
  expect((await state(page)).tool).toBe('adder');
});
