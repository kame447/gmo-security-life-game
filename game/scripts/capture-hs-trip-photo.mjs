// 修学旅行の写真などを「見て確かめる」画面の撮影。SLG_URL（既定 http://127.0.0.1:5315）で開発サーバーが起動している前提。
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const url = process.env.SLG_URL || 'http://127.0.0.1:5315';
const out = process.env.SLG_SHOTS || '../docs/review/hs-trip-photo-20261130';
await mkdir(out, { recursive: true });
const scenes = [['trip-photo', 'event-hs-trip-photo'], ['festival-photo', 'event-hs-photo'], ['sns-profile', 'event-hs-sns-profile']];
const viewports = [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]];
const browser = await chromium.launch({ headless: true });
const errors = [];
for (const [vp, viewport] of viewports) {
  for (const [name, id] of scenes) {
    const context = await browser.newContext({ viewport, hasTouch: vp === 'phone' });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => { if (!r.url().startsWith(url) && !r.url().startsWith('data:')) errors.push(`external request: ${r.url()}`); });
    await page.goto(`${url}/?skipOpening=1&localReview=${id}`);
    await page.waitForFunction(() => !!window.__slg?.game);
    await page.locator('#view').focus();
    for (let i = 0; i < 30 && await page.locator('#life-choice').isHidden(); i++) {
      await page.keyboard.press('KeyZ'); await page.waitForTimeout(150);
    }
    await page.locator('#event-evidence').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${vp}-${name}.png` });
    console.log(vp, name, (await page.locator('#event-evidence .evidence-clues li').allTextContents()).join(' | '));
    await context.close();
  }
}
await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
