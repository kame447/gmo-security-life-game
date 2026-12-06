import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url = gameplayUrl(process.env.SLG_URL || 'http://127.0.0.1:5173/');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    const errors = [];
    const shot = async name => { if (shots) await page.screenshot({path: `${shots}/${mobile ? 'mobile' : 'desktop'}-${name}.png`}); };
    page.on('pageerror', error => errors.push(error.message));
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    const enter = async digits => {
      for (const digit of digits) await press(`[data-pin-digit="${digit}"]`);
    };
    const pin = async digits => { await enter(digits); await press('[data-pin-submit]'); };
    const open = async () => {
      await page.waitForFunction(() => !!window.__slg?.game);
      await press('#btn-phone');
      await page.locator('#phone-device').waitFor();
    };
    await page.goto(url);
    await open();
    await press('[data-app="settings"]');
    await press('[data-pin-configure]');
    await page.locator('[data-phone-pin="setup"]').waitFor();
    assert.equal(await page.locator('[data-pin-submit]').isDisabled(), true);
    await shot('setup');
    assert.equal(await page.locator('[data-pin-sample]').count(),0);
    await pin('0057');
    await pin('0058');
    assert.match(await page.locator('[data-phone-pin] [role="status"]').innerText(), /一致しません/);
    await enter('0058');
    await press('[data-pin-erase]');
    await enter('7');
    await press('[data-pin-submit]');
    await shot('confirmation');
    await pin('0057');
    // 設定に手動のロックボタンはない。再読み込みで自動ロックされることを確かめる。
    assert.equal(await page.getByRole('button', { name: '画面をロック' }).count(), 0);
    await shot('settings-configured');
    await press('#phone-close');
    await page.reload();
    await open();
    await page.locator('[data-phone-pin="unlock"]').waitFor();
    assert.equal(await page.locator('[data-app="web"]').count(), 0);
    await pin('2715');
    assert.match(await page.locator('[data-phone-pin] [role="status"]').innerText(), /番号が違います/);
    await shot('locked');
    await pin('0057');
    await press('[data-app="messages"]');
    await press('#phone-close');
    await open();
    await page.locator('[data-app="messages"]').waitFor();
    await press('#phone-close');
    await page.reload();
    await open();
    await page.locator('[data-phone-pin="unlock"]').waitFor();
    await press('[data-pin-reminder]');
    assert.match(await page.locator('[data-phone-pin] [role="status"]').innerText(), /お父さん.*0057/);
    await pin('0057');
    await press('[data-app="web"]');
    await page.locator('.phone-web-input').waitFor();
    await shot('web');
    assert.deepEqual(errors, []);
    console.log(`PASS ${mobile ? 'mobile' : 'desktop'} fictional PIN setup, lock, wrong entry, reload, recovery and normal app use`);
    await context.close();
  }
} finally { await browser.close(); }
