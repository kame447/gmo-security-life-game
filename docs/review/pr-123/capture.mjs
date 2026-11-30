// 使い方: node docs/review/pr-123/capture.mjs [URL]
// 新しく始めた直後（スマホを持つ前）と、スマホを持った後の右上のメニューを、PC(1280x800)とスマホ縦(390x844)で撮る。
import { chromium } from '../../../game/node_modules/playwright/index.mjs';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] || 'http://127.0.0.1:5323/';
const out = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch({ headless: true });
for (const [name, viewport, touch] of [['desktop', { width: 1280, height: 800 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(`${base}?skipOpening=1&story=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slg?.game && !window.__slg.renderer.stats.fading);
  await page.evaluate(() => { window.__slg.game.dialog = null; });
  await page.waitForTimeout(2500);
  console.log(name, 'owned:', await page.evaluate(() => window.__slg.game.phone.isOwned), 'hidden:', await page.locator('#btn-phone').isHidden());
  await page.screenshot({ path: `${out}${name}-before-phone.png` });
  await page.evaluate(() => window.__slg.game.phone.setOwned(true));
  await page.waitForTimeout(300);
  console.log(name, 'owned:', await page.evaluate(() => window.__slg.game.phone.isOwned), 'hidden:', await page.locator('#btn-phone').isHidden());
  await page.screenshot({ path: `${out}${name}-with-phone.png` });
  await context.close();
}
await browser.close();
