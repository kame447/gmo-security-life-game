// Verify copy/paste through the real in-game PicDays registration flow (#437).
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { useGameRegistrationFixture } from './lib/game-registration-fixture.mjs';

const url = gameplayUrl(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const code = '314159'; // existing isolated registration fixture
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    try {
      await useGameRegistrationFixture(context, url);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      const press = async target => {
        const element = typeof target === 'string' ? page.locator(target) : target;
        await (mobile ? element.tap() : element.click());
      };
      const shot = async name => {
        if (shots) await page.locator('#phone-device').screenshot({ path: shots + '/' + name + '.png' });
      };
      await page.goto(url);
      await page.waitForFunction(() => !!window.__slg?.game);
      await press('#btn-phone');
      await press('[data-app="store"]');
      await press('[data-store-app="picdays"]');
      await press('[data-store-get="picdays"]');
      await press('[data-app="picdays"]');
      await page.locator('[data-app-password="create"]').waitFor();
      await page.locator('[data-account-email]').fill('player@life-mail.example');
      await page.locator('[data-password-field="new"]').fill('4827');
      await page.locator('[data-password-field="confirm"]').fill('4827');
      await press('[data-password-submit]');
      await page.locator('[data-registration-code]').waitFor();
      await press(page.getByRole('button', { name: 'メールを確認', exact: true }));
      await press(page.locator('[data-mail^="login-code-picdays-"]').filter({ hasText: 'アカウント登録認証コード' }).first());
      const line = page.locator('.phone-mail-body p').filter({ hasText: code }).first();
      await line.waitFor();
      assert.equal(await line.evaluate(element => getComputedStyle(element).userSelect), 'text');
      if (!mobile) {
        const box = await line.evaluate((element, code) => {
          const text = element.firstChild, start = text.textContent.indexOf(code);
          const range = document.createRange(); range.setStart(text, start); range.setEnd(text, start + code.length);
          const rect = range.getBoundingClientRect(); return { left: rect.left, right: rect.right, y: rect.top + rect.height / 2 };
        }, code);
        await page.mouse.move(box.left + 1, box.y);
        await page.mouse.down();
        await page.mouse.move(box.right + 2, box.y, { steps: 8 });
        await page.mouse.up();
        assert.equal(await page.evaluate(() => String(getSelection())), code, 'real mail code is selectable');
        await shot('desktop-selected');
        await page.keyboard.press(mod + '+c');
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code);
      } else {
        // Native long-press selection is not simulated by Chromium touch emulation.
        await shot('mobile-mail-code');
      }
      await press('#phone-home');
      await press('[data-app="picdays"]');
      await page.locator('[data-registration-code]').waitFor();
      const field = page.locator('[data-login-code]');
      assert.equal(await field.inputValue(), '');
      await field.fill('000000');
      await press('[data-code-submit]');
      await page.getByRole('status').filter({ hasText: '認証コードが違います。' }).waitFor();
      if (!mobile) {
        await field.focus();
        await page.keyboard.press(mod + '+v');
      } else {
        await field.fill(code);
      }
      assert.equal(await field.inputValue(), code, 'real registration field receives the code');
      await shot(mobile ? 'mobile-registration-code' : 'desktop-registration-paste');
      await press('[data-code-submit]');
      await page.locator('[data-social-app]').waitFor();
      assert.equal(await page.locator('[data-app-password]').count(), 0);
      await shot(mobile ? 'mobile-registration-complete' : 'desktop-registration-complete');
      assert.deepEqual(errors, []);
      console.log('PASS ' + (mobile ? 'mobile: selectable real mail, manual code, real registration' : 'desktop: real mail drag/copy/paste and registration'));
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
