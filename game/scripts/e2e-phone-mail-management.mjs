import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url = gameplayUrl(process.env.SLG_URL || 'http://127.0.0.1:5173/');
const shots = process.env.SLG_MAIL_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile,
    });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(error.message));
    const press = async selector => {
      const locator = typeof selector === 'string' ? page.locator(selector) : selector;
      await (mobile ? locator.tap() : locator.click());
    };
    const snap = async name => {
      if (shots) await page.locator('#phone-device').screenshot({ path: shots + '/' + (mobile ? 'mobile-' : 'desktop-') + name + '.png' });
    };
    await page.goto(url);
    await page.waitForFunction(() => !!window.__slg?.game);
    await press('#btn-phone'); await press('[data-app="mail"]');
    await press('[data-mail-account-open]');
    await press('[data-mail-address-copy]');
    await page.getByRole('status').filter({ hasText: 'コピーしました' }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'player@life-mail.example');
    await snap('copy');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } });
      document.execCommand = () => false;
    });
    await press('[data-mail-address-copy]');
    await page.getByRole('status').filter({ hasText: 'ゲーム内にコピーしました' }).waitFor();
    await press('[data-mail-account-open]');
    await press('[data-mail-settings]');
    await page.getByLabel('条件', { exact: true }).selectOption('domain');
    await page.getByLabel('条件の文字列').fill('example-filter.example');
    await page.getByLabel('移動先').selectOption('spam');
    await press(page.getByRole('button', { name: 'フィルターを追加', exact: true }));
    await page.getByText('ドメイン：example-filter.example → 迷惑メール').waitFor();
    await snap('filter');
    await press('[data-mail-settings]');
    await page.evaluate(() => {
      const phone = window.__slg.game.phone;
      phone.deliverMail({id:'mail-ui-normal',from:'本町配送サービス',fromAddress:'news@delivery.example',subject:'配送案内',body:'お受け取りについてのご案内',atMs:Date.now(),authentication:'pass'});
      phone.deliverMail({id:'mail-ui-spam',from:'配送サービス',fromAddress:'news@example-filter.example',subject:'配送の確認',body:'配送状況のご確認',atMs:Date.now(),authentication:'fail'});
    });
    await page.locator('[data-mail="mail-ui-normal"]').waitFor();
    assert.equal(await page.locator('[data-mail="mail-ui-spam"]').count(), 0);
    await press('[data-mail-star="mail-ui-normal"]');
    await page.locator('[data-mail-folder]').selectOption('starred');
    assert.equal(await page.locator('[data-mail="mail-ui-normal"]').count(), 1);
    await page.locator('[data-mail-folder]').selectOption('spam');
    await press('[data-mail="mail-ui-spam"]');
    assert.equal(await page.getByText('送信元認証：失敗').isVisible(), false);
    await press('.phone-mail-sender-toggle');
    await page.getByText('送信元認証：失敗').waitFor();
    await snap('spam');
    await press(page.getByRole('button', { name: 'その他の操作', exact: true }));
    await press(page.getByRole('button', { name: '受信トレイに戻す', exact: true }));
    await page.locator('[data-mail-folder]').selectOption('inbox');
    await page.locator('[data-mail-search]').fill('配送の確認');
    assert.equal(await page.locator('[data-mail="mail-ui-spam"]').count(), 1);
    assert.equal(await page.locator('[data-mail="mail-ui-normal"]').count(), 0);
    await page.locator('[data-mail-search]').fill('');
    await snap('inbox');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await page.reload(); await page.waitForFunction(() => !!window.__slg?.game);
    await press('#btn-phone'); await press('[data-app="mail"]');
    await page.locator('[data-mail="mail-ui-normal"]').waitFor();
    assert.equal(await page.locator('[data-mail-star="mail-ui-normal"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('[data-mail="mail-ui-spam"]').count(),1);
    assert.deepEqual(errors,[]);
    console.log('PASS ' + (mobile ? 'mobile' : 'desktop') + ' clipboard, fallback, filter, search, star, recovery and save');
    await context.close();
  }
} finally { await browser.close(); }
