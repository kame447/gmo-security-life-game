import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { useGameRegistrationFixture, registerGameFixture } from './lib/game-registration-fixture.mjs';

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
      await useGameRegistrationFixture(context, base);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const press = target => {
        const element = typeof target === 'string' ? page.locator(target) : target;
        return mobile ? element.tap() : element.click();
      };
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
      await press('[data-store-app="class-puzzle"]'); await press('[data-store-get="class-puzzle"]');
      await press('[data-app="class-puzzle"]');
      // #182 adds account registration to this application before app settings are available.
      if (await page.locator('[data-puzzle-setup]').count()) await registerGameFixture(page, press, 'class-puzzle', 'fictional-permission-demo');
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

      // Retain the phone response cases from the retired full review-hub runner.
      const normalKey = 'slg-map-save-v1';
      await page.evaluate(key => localStorage.setItem(key, 'ordinary-save-sentinel'), normalKey);
      for (const incident of [
        { review: 'event-hs-contact-spam', event: 'story.hs.contact-spam', mail: /当選のSMS.*追加機能の権限/s },
        { review: 'event-univ-secret-question', event: 'story.univ.secret-question', mail: /パスワードが再設定されました.*PicDays 復旧/s },
        { review: 'event-univ-shared-pc-aftermath', event: 'story.univ.shared-pc-aftermath', mail: /PicDays.*投稿とログイン中の端末を確認/s },
      ]) {
        const incidentChoice = () => page.evaluate(id => window.__slgStory.choices[id], incident.event);
        const ready = () => page.waitForFunction(id => window.__slgStory?.stepsDone.includes(id), incident.event);
        const saveAndReload = async () => {
          await press('#phone-close');
          await press('#btn-save');
          await press('[data-save-action="save"]');
          await page.getByText('保存しました。', { exact: true }).waitFor();
          await page.reload();
          await ready();
          assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
        };
        await page.goto(gameplayUrl(new URL('/?localReview=' + incident.review, base)));
        await ready();
        assert.equal(await page.locator('#life-choice').isVisible(), false);
        assert.equal(await page.evaluate(() => window.__slg.game.dialog), null);
        assert.equal(await incidentChoice(), undefined);
        await press('#btn-phone');
        await press('[data-app="mail"]');
        await press('[data-mail="story.' + incident.event + '"]');
        assert.match(await page.locator('.phone-mail-body').innerText(), incident.mail);
        assert.equal(await incidentChoice(), undefined, 'reading the notice does not record a response');
        await shot(incident.review + '-notice');

        if (incident.event === 'story.hs.contact-spam') {
          const outcome = () => page.evaluate(id => {
            const { damages, responses, ties, growth } = window.__slgStory.evaluate();
            return { choice: window.__slgStory.choices[id], damages, responses, ties, growth };
          }, incident.event);
          const unanswered = { choice: undefined, damages: 1, responses: 0, ties: -1, growth: 0 };
          assert.deepEqual(await outcome(), unanswered);
          await page.reload();
          await ready();
          assert.deepEqual(await outcome(), unanswered, 'unanswered damage survives reload');
          await press('#btn-phone');
          await press('[data-app="store"]');
          await press('[data-store-app="class-puzzle"]'); await press('[data-store-get="class-puzzle"]');
          await press('[data-app="class-puzzle"]');
          if (await page.locator('[data-puzzle-setup]').count()) await registerGameFixture(page, press, 'class-puzzle', 'fictional-permission-demo');
          await press('[data-app-preferences="class-puzzle"]');
          assert.match(await page.locator('[data-app-settings="class-puzzle"]').innerText(), /権限を許可済み/);
          await press('[data-puzzle-permissions-open]');
          await press('[data-permission-mode="deny"]');
          assert.deepEqual(await outcome(), unanswered, 'previewing revocation does not record a response');
          await press('[data-puzzle-permissions] [data-choice-id="deny"]');
          const revoked = { choice: 'settings-revoked', damages: 1, responses: 1, ties: 0, growth: 1 };
          assert.deepEqual(await outcome(), revoked);
          await saveAndReload();
          assert.deepEqual(await outcome(), revoked);
          await press('#btn-phone');
          await press('[data-app="class-puzzle"]');
          await press('[data-app-preferences="class-puzzle"]');
          assert.match(await page.locator('[data-app-settings="class-puzzle"]').innerText(), /権限は未許可/);
        } else if (incident.event === 'story.univ.secret-question') {
          const openSupport = async () => {
            await press('[data-app="web"]');
            await page.locator('.phone-web-input').fill('PicDays 復旧');
            await press('.phone-web-submit');
            const address = 'https://picdays.example/support/recovery';
            await press('[data-web-result="' + address + '"]');
            assert.equal(await page.locator('.phone-web-address').textContent(), address);
          };
          await press('#phone-home');
          await openSupport();
          assert.equal(await incidentChoice(), undefined, 'opening support does not request recovery');
          await press('[data-picdays-recovery-submit]');
          assert.equal(await incidentChoice(), 'recover');
          await saveAndReload();
          assert.equal(await incidentChoice(), 'recover');
          await press('#btn-phone');
          await openSupport();
          await page.getByText('復旧の申し込みを受け付けました。', { exact: true }).waitFor();
          assert.equal(await page.locator('[data-picdays-recovery-submit]').count(), 0);
        } else {
          const openActivity = async () => {
            await press('[data-app="web"]');
            await page.locator('.phone-web-input').fill('PicDays アカウントの利用状況');
            await press('.phone-web-submit');
            const address = 'https://picdays.example/support/activity';
            await press('[data-web-result="' + address + '"]');
            assert.equal(await page.locator('.phone-web-address').textContent(), address);
          };
          await press('#phone-home');
          await openActivity();
          assert.equal(await incidentChoice(), undefined, 'viewing account activity is not a response');
          await press('[data-picdays-activity="remove-post"]');
          assert.equal(await incidentChoice(), undefined, 'removing the post alone does not complete the response');
          await page.reload();
          await ready();
          await press('#btn-phone');
          await openActivity();
          await page.getByText('投稿を削除しました。', { exact: true }).waitFor();
          assert.equal(await incidentChoice(), undefined, 'the partial response survives reload');
          await press('[data-picdays-activity="sign-out"]');
          assert.equal(await incidentChoice(), 'fix');
          await saveAndReload();
          assert.equal(await incidentChoice(), 'fix');
          await press('#btn-phone');
          await openActivity();
          await page.getByText('共用 PC からログアウトしました。', { exact: true }).waitFor();
          await page.getByText('投稿を削除しました。', { exact: true }).waitFor();
          assert.equal(await page.locator('[data-picdays-activity]').count(), 0);
        }
        await shot(incident.review + '-response-after-reload');
        assert.deepEqual(errors, []);
        console.log('PASS ' + name + ': ' + incident.review + ' optional response and persistence');
      }

    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
