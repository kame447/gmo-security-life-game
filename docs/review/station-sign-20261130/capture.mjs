// 使い方: node docs/review/station-sign-20261130/capture.mjs <before|after> [URL]
// 駅ホームの「のりば」看板が見える位置で、PC(1280x800)とスマホ縦(390x844)を撮る。
import { chromium } from '../../../game/node_modules/playwright/index.mjs';
import { fileURLToPath } from 'node:url';

const label = process.argv[2] || 'after';
const base = process.argv[3] || 'http://127.0.0.1:5314/';
const out = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch({ headless: true });
for (const [name, viewport, touch] of [['desktop', { width: 1280, height: 800 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(`${base}?skipOpening=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slg?.game && !window.__slg.renderer.stats.fading);
  await page.evaluate(async () => {
    const { STATION_ACCESS } = await import('/src/world/landmarks.ts');
    const { positionAt } = await import('/src/map/explorer.ts');
    window.__slg.game.player = positionAt({ ...STATION_ACCESS.boarding, x: STATION_ACCESS.boarding.x + 3, y: STATION_ACCESS.boarding.y + 3, facing: 'up' });
  });
  await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}${name}-${label}.png` });
  await context.close();
}
await browser.close();
