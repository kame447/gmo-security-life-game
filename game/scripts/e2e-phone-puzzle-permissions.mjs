import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
const url = gameplayUrl(new URL('/?localReview=event-jh-app-permission', base));
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
const event = 'story.jh.app-permission';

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
      const choice = () => page.evaluate(id => window.__slgStory.choices[id], event);
      const shot = stage => shots && page.screenshot({ path: `${shots}/${name}-${stage}.png` });
      await page.goto(url);
      await page.waitForFunction(id => window.__slgStory?.stepsDone.includes(id), event);
      assert.equal(await page.locator('#life-choice').isVisible(), false);
      assert.equal(await choice(), undefined);
      await press('#btn-phone');
      await press('[data-app="mail"]');
      await press('[data-mail="story.story.jh.app-permission"]');
      assert.match(await page.locator('.phone-mail-body').innerText(), /追加機能が使う権限/);
      assert.equal(await choice(), undefined);
      await shot('permission-notice');

      await press('#phone-home');
      await press('[data-app="store"]');
      await press('[data-store-app="class-puzzle"]');
      await press('[data-app="class-puzzle"]');
      // #182 adds account registration to this application before app settings are available.
      if (await page.locator('[data-puzzle-setup]').count()) await press('[data-puzzle-register]');
      await press('[data-app-preferences="class-puzzle"]');
      await press('[data-puzzle-permissions-open]');
      await press('[data-permission-mode="allow"]');
      await press('[data-permission-mode="deny"]');
      assert.equal(await page.locator('[data-permission-mode="deny"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await choice(), undefined);
      await press('[data-permission-preview]');
      for (const number of [1, 2, 3]) await press(`[data-permission-tile="${number}"]`);
      assert.match(await page.locator('[data-permission-puzzle]').innerText(), /クリア/);
      await shot('permission-settings');
      await press('[data-puzzle-permissions] [data-choice-id="deny"]');
      assert.equal(await choice(), 'deny');
      await press('#phone-close');
      await press('#btn-save');
      await press('[data-save-action="save"]');
      await page.getByText('保存しました。', { exact: true }).waitFor();
      await page.reload();
      await page.waitForFunction(id => window.__slgStory?.choices[id] === 'deny', event);
      await press('#btn-phone');
      await press('[data-app="class-puzzle"]');
      await press('[data-app-preferences="class-puzzle"]');
      assert.match(await page.locator('[data-app-settings="class-puzzle"]').innerText(), /権限は未許可/);
      await shot('permission-resume');
      await press('[data-puzzle-permissions-open]');
      await press('[data-permission-mode="allow"]');
      await press('[data-puzzle-permissions] [data-choice-id="allow"]');
      assert.equal(await choice(), 'allow');
      assert.deepEqual(errors, []);
      console.log('PASS ' + name + ': optional notice, app permissions, preview, save and reload');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
