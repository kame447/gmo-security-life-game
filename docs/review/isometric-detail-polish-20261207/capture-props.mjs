import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '../../../game/node_modules/playwright/index.mjs';

const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const out = resolve(process.env.SLG_DETAIL_OUT ?? '../docs/review/isometric-detail-polish-20261207/props/current');
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}) });
await mkdir(out, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));

try {
  await page.goto(base + '/?review=1&townReview=main', { waitUntil: 'networkidle' });
  // Independent production renderers leave the running game's player, story,
  // collision grid and animation clocks untouched.
  const scenes = [
    ['main-school-goals', 'town-main', 106, 27, 2],
    ['neighbor-school-goals', 'town-neighbor', 18, 21, 2],
    ['playground-slide', 'town-main', 106, 71, 4],
  ];
  for (const [name, areaId, x, y, zoom] of scenes) {
    const png = await page.evaluate(async ({ areaId, x, y, zoom }) => {
      const { buildWorld } = await import('/src/world/index.ts');
      const { Renderer } = await import('/src/render/renderer.ts');
      const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
      const area = buildWorld().areas.get(areaId), canvas = document.createElement('canvas');
      const renderer = new Renderer(canvas);
      renderer.resize(1000, 650, 1); renderer.lifeStage = 'junior-high';
      renderer.draw({ area, player: { x: x * 16, y: y * 16, facing: 'down' }, appearance: DEFAULT_APPEARANCE,
        moving: false, walkTime: 0, dialog: {}, hidePlayer: true, instant: true, projection: 'isometric',
        camera: { centerX: x * 16, centerY: y * 16, zoom } }, 0);
      return canvas.toDataURL('image/png');
    }, { areaId, x, y, zoom });
    await writeFile(resolve(out, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
  }
  assert.deepEqual(errors, [], 'Detail review has no browser exceptions');
  console.log(JSON.stringify({ out, scenes: scenes.length, pageErrors: errors }));
} finally { await browser.close(); }
