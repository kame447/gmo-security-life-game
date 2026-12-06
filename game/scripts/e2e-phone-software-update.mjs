import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
const url = gameplayUrl(new URL('/?localReview=event-jh-os-update', base));
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
const messageId = 'story.story.jh.os-update';

try {
  for (const mobile of [false, true]) {
    const name = mobile ? 'mobile' : 'desktop';
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
    const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
      const shot = stage => shots && page.screenshot({ path: `${shots}/${name}-${stage}.png` });
      const model = () => page.evaluate(() => window.__slg.game.phone.save());
      const openSettings = async () => {
        await press('#btn-phone');
        await press('[data-app="settings"]');
        await press('[data-software-update-open]');
      };
      const checkpoint = async () => {
        await press('#phone-close');
        await press('#btn-save');
        await press('[data-save-action="save"]');
        await page.getByText('保存しました。', { exact: true }).waitFor();
        await page.reload();
      };

      await page.goto(url);
      await page.waitForFunction(() => Boolean(window.__slg?.game));
      assert.equal(await page.locator('#life-choice').isVisible(), false);
      assert.equal(await page.locator('#dialog').isVisible(), false);
      await press('#btn-phone');
      await press('[data-app="mail"]');
      const row = page.locator(`[data-mail="${messageId}"]`);
      await row.waitFor();
      assert.match(await row.getAttribute('class'), /is-unread/);
      assert.deepEqual((await model()).softwareUpdate, { status: 'available', checked: false });
      await press(`[data-mail="${messageId}"]`);
      assert.match(await page.locator('.phone-mail-body').innerText(), /設定.*ソフトウェアアップデート/);
      await shot('after-notice');
      assert.equal((await model()).mail.messages.find(mail => mail.id === messageId).read, true);
      assert.deepEqual((await model()).softwareUpdate, { status: 'available', checked: false });
      await press('#phone-close');
      await openSettings();
      assert.deepEqual((await model()).softwareUpdate, { status: 'available', checked: true });
      assert.match(await page.locator('[data-software-update]').innerText(), /現在のバージョン：1\.0/);
      assert.match(await page.locator('[data-software-update]').innerText(), /不正なアプリ/);
      assert.match(await page.locator('[data-software-update-availability]').innerText(), /更新できます/);
      await shot('after-available');
      await press('[data-software-update-defer]');
      await page.locator('[data-software-update="deferred"]').waitFor();
      await checkpoint();
      await openSettings();
      assert.match(await page.locator('[data-software-update-availability]').innerText(), /延期中/);
      await press('[data-software-update-install]');
      await page.locator('[data-software-update="installed"]').waitFor();
      await checkpoint();
      await openSettings();
      assert.match(await page.locator('[data-software-update="installed"]').innerText(), /現在のバージョン：1\.1/);
      assert.equal(await page.locator('[data-software-update-install]').count(), 0);
      await shot('after-resume');
      assert.deepEqual(errors, []);
      console.log('PASS ' + name + ': notice, read, check, defer, install, and reload');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
