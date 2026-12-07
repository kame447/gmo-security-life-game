// The guide follows the actual enabled controls, not the device's touch capability.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.SLG_URL ?? 'http://127.0.0.1:5492';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}) });
const controlCopy = {
  desktop: [/矢印キー.*WASD/, /Shift/, /Z・Space・Enter/, /もちもの（I）/],
  touch: [/スライド.*指を離す/, /大きく倒したまま.*ダッシュボタン/, /A ボタン/, /画面のメニュー/],
};
async function settleIntro(page) {
  for (let i = 0; i < 40; i++) {
    if (await page.locator('#story-guide').isVisible()) return;
    if (await page.locator('#dialog').isVisible()) await page.locator('#dialog').click();
    await page.waitForTimeout(100);
  }
  throw new Error('Initial story guide not shown');
}
async function checkGuide(page, touch, label) {
  const mode = touch ? 'touch' : 'desktop';
  const common = [];
  for (let i = 1; i <= 8; i++) {
    await page.waitForFunction(i => document.querySelector('.story-guide-counter')?.textContent === i + ' / 8', i);
    const text = await page.locator('#story-guide .story-guide-card > p').innerText();
    const keys = await page.locator('.story-guide-keys').textContent();
    if (touch) assert.equal(keys, '', label + ' shows keyboard hint');
    if (i < 5) {
      common.push(text);
      assert.equal(await page.locator('.story-guide-figure img').count(), 0);
    } else {
      assert.match(text, controlCopy[mode][i - 5]);
      if (!touch) assert.ok(keys.trim(), label + ' missing keyboard hint');
      const img = page.locator('.story-guide-figure img');
      await img.waitFor({ state: 'visible' });
      assert.equal(await img.getAttribute('src'), '/tutorial/' + mode + '-' + (i - 4) + '.png');
      assert.ok(await img.evaluate(img => img.complete && img.naturalWidth > 0));
      if (shots) await page.screenshot({ path: shots + '/' + label + '-' + i + '.png' });
    }
    await page.locator('.story-guide-primary').click();
  }
  await page.locator('#story-guide').waitFor({ state: 'hidden' });
  return common;
}
try {
  let expectedIntro;
  for (const [width, height, touch] of [[1280, 800, false], [390, 844, true], [844, 390, true]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(url + '/?story=1&skipOpening=1');
      await page.waitForFunction(() => !!window.__slg?.game);
      await settleIntro(page);
      assert.equal(await page.locator('#btn-touch').getAttribute('aria-pressed'), String(touch));
      const label = width + 'x' + height;
      const intro = await checkGuide(page, touch, label + '-initial');
      if (expectedIntro) assert.deepEqual(intro, expectedIntro);
      else expectedIntro = intro;
      for (let i = 0; i < 20 && await page.locator('#dialog').isVisible(); i++) {
        await page.locator('#dialog').click(); await page.waitForTimeout(80);
      }
      await page.locator('#btn-touch').click();
      assert.equal(await page.locator('#btn-touch').getAttribute('aria-pressed'), String(!touch));
      await page.locator('.story-guide-help').click();
      assert.deepEqual(await checkGuide(page, !touch, label + '-switched'), intro);
      await page.locator('#btn-touch').click();
      await page.locator('.story-guide-help').click();
      assert.deepEqual(await checkGuide(page, touch, label + '-restored'), intro);
      assert.deepEqual(errors, []);
      console.log('PASS ' + label + ': initial, switched, restored; common intro and matching images/text/keys');
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
