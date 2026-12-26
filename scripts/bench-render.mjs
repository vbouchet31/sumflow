/**
 * Time the drawing of a dense factory: `npm run build && npm run bench:render`. Milliseconds
 * per frame, pixels included. Compare two runs on the same machine, one per branch: the
 * numbers mean nothing by themselves, and nothing is asserted (the budgets that hold in CI
 * are counts, in tests/e2e/render-budget.spec.ts).
 */
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const FRAMES = 25;
const SCENES = [
  { zoom: 0.35 },
  { zoom: 0.7 },
  { zoom: 1.2 },
  { zoom: 0.7, dense: true },
  { zoom: 1.2, dense: true },
  { zoom: 0.7, zooming: true },
];

const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch();
try {
  for (const { zoom, dense = false, zooming = false } of SCENES) {
    const page = await browser.newPage({
      viewport: dense ? { width: 1180, height: 820 } : { width: 1600, height: 900 },
      deviceScaleFactor: dense ? 2 : 1,
    });
    await page.goto(`${server.resolvedUrls.local[0]}?debug=1&seed=42&tutorial=0&pick=first`);
    const ms = await page.evaluate(
      ([z, frames, moving]) => {
        const api = window.__chalkflow;
        api.loadDense();
        api.lookAt(100, 75, z);
        api.drawDense(10, { zooming: moving });
        return [0, 1, 2]
          .map((run) => api.drawDense(frames, { from: 10 + run * frames, zooming: moving }))
          .sort((a, b) => a - b)[1];
      },
      [zoom, FRAMES, zooming],
    );
    const name = `zoom ${zoom}${dense ? ', dense screen' : ''}${zooming ? ', zooming' : ''}`;
    process.stdout.write(`${name.padEnd(28)}${ms.toFixed(1).padStart(7)} ms\n`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
