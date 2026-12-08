// #377: メール着信などのトーストが、上部メニュー・左上の案内欄に重ならないことを確かめる。
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const url = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const browser = await chromium.launch({ headless: true });
try {
  for (const [name, options, mobile] of [
    ['desktop', { viewport: { width: 1280, height: 800 } }, false],
    ['mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, true],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto(url + '/?skipOpening=1&story=1', { waitUntil: 'networkidle' });
    await page.locator('#story-hud').waitFor({ state: 'visible' });
    await page.waitForTimeout(4000); // 目覚めの明転が終わるのを待つ
    // 実機では hud.showToast が表示する。ここでは同じ #toast を表示し続けて配置だけを測る。
    await page.evaluate(() => {
      const toast = document.querySelector('#toast');
      toast.textContent = 'メールが とどきました（P）';
      Object.defineProperty(toast, 'hidden', { get: () => false, set: () => {} });
      toast.removeAttribute('hidden');
    });
    await page.locator('#toast').waitFor({ state: 'visible' });
    // 位置は毎フレームの hud.update() が決めるので、遅い環境でも 1 回反映されるまで待つ。
    if (mobile) await page.waitForFunction(() => document.querySelector('#toast').style.top !== '', null, { timeout: 15000 });
    const rects = await page.evaluate(() => {
      const r = id => { const e = document.querySelector(id); if (!e || e.hidden || getComputedStyle(e).visibility === 'hidden') return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
      return { toast: r('#toast'), menu: r('#menu'), hud: r('#hud'), story: r('#story-hud'), minimap: r('#minimap-button'), hint: r('#hint'), dialog: r('#dialog'), touch: [...document.querySelectorAll('#touch button')].map(b => { const x = b.getBoundingClientRect(); return { left: x.left, top: x.top, right: x.right, bottom: x.bottom }; }) };
    });
    console.log(name, JSON.stringify(rects));
    if (shots) await page.screenshot({ path: shots + '/' + name + '-toast.png' });
    for (const key of ['menu', 'hud', 'story', 'minimap', 'hint', 'dialog']) {
      if (rects[key]) assert.ok(!overlaps(rects.toast, rects[key]), name + ': トーストが #' + key + ' に重なっている');
    }
    for (const b of rects.touch) assert.ok(!overlaps(rects.toast, b), name + ': トーストがタッチ操作ボタンに重なっている');
    await context.close();
  }
} finally {
  await browser.close();
}
