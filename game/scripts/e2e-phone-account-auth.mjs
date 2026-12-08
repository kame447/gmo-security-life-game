import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { useGameRegistrationFixture, registerGameFixture, confirmGameFixture } from './lib/game-registration-fixture.mjs';

const url = gameplayUrl(process.env.SLG_URL || 'http://127.0.0.1:5173/');
const password = 'fictional-demo-704';
const email = 'player@life-mail.example';
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile,
    });
    await useGameRegistrationFixture(context, url);
    const page = await context.newPage(), errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(url).origin) external.push(request.url());
    });
    const press = async target => {
      const locator = typeof target === 'string' ? page.locator(target) : target;
      await (mobile ? locator.tap() : locator.click());
    };
    const open = async () => {
      await page.waitForFunction(() => !!window.__slg?.game);
      await press('#btn-phone');
      await page.locator('#phone-device').waitFor();
    };
    await page.goto(url);
    await open();
    for (const id of ['picdays', 'class-puzzle']) {
      await press('[data-app="store"]');
      await press('[data-store-app="' + id + '"]'); await press('[data-store-get="' + id + '"]');
      const installed = page.locator('[data-app="' + id + '"][data-just-installed]');
      await installed.waitFor();
    }
    for (const id of ['picdays', 'class-puzzle']) {
      if (await page.locator('#phone-home').isEnabled()) await press('#phone-home');
      await press('[data-app="' + id + '"]');
      if (id === 'picdays') {
        await page.locator('[data-app-password="create"]').waitFor();
        assert.equal(await page.locator('[data-social-guest]').count(), 0);
        await press(page.locator('[data-app-password="create"]').getByRole('button', { name: '戻る', exact: true }));
        assert.equal(await page.locator('[data-social-guest]').count(), 1);
        await press('[data-social-guest-create]');
        assert.equal(await page.locator('[data-privacy-account]').count(), 0);
        await press(page.locator('[data-app-password]').getByRole('button', { name: '戻る', exact: true }));
        await press('[data-social-tab="mine"]');
        await press('[data-social-register]');
        assert.equal(await page.locator('[data-privacy-account]').count(), 0);
        await press(page.locator('[data-app-password]').getByRole('button', { name: '戻る', exact: true }));
        await press('[data-social-tab="feed"]');
        await press('[data-social-like="town-park"]');
        await page.locator('[data-social-signup]').waitFor();
        await press(page.getByRole('button', { name: 'あとで', exact: true }));
        assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'), 'false');
        await press('[data-social-follow="town-park"]');
        await page.locator('[data-social-signup]').waitFor();
        await press('[data-social-signup-create]');
        assert.equal(await page.locator('[data-app-settings]').count(), 0);
        assert.equal(await page.locator('[data-privacy-account]').count(), 0);
        await registerGameFixture(page, press, id, password);
      } else {
        const setupWord = 'fictional-setup-704';
        await registerGameFixture(page, press, id, setupWord);
        await press('[data-app-preferences="class-puzzle"]');
        await press('[data-setting-password="class-puzzle"]');
        await page.locator('[data-password-field="old"]').fill(setupWord);
        await page.locator('[data-password-field="new"]').fill(password);
        await page.locator('[data-password-field="confirm"]').fill(password);
        await press('[data-password-submit]');
      }
      if (id === 'picdays') {
        await page.locator('[data-story-index]').first().waitFor();
        assert.equal(await page.locator('[data-app-settings]').count(), 0);
        assert.equal(await page.locator('[data-privacy-account]').count(), 0);
        assert.equal(await page.locator('[data-social-guest]').count(), 0);
        assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('[data-social-follow="town-park"]').getAttribute('aria-pressed'), 'false');
        await press('[data-social-like="town-park"]');
        await press('[data-social-follow="town-park"]');
        assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('[data-social-follow="town-park"]').getAttribute('aria-pressed'), 'true');
      } else {
        await page.locator('[data-setting-password="class-puzzle"]').waitFor();
      }
    }
    const saved = await page.evaluate(() => window.__slg.game.phone.save().installedApps);
    assert.equal(saved.accounts.picdays.token, saved.accounts['class-puzzle'].token);
    assert.ok(!JSON.stringify(saved).includes(password));

    await press('#phone-close');
    await page.reload();
    await open();
    await press('[data-app="picdays"]');
    await page.locator('[data-social-app]').waitFor();
    assert.equal(await page.locator('[data-app-password]').count(), 0, 'registration session survives reload');
    await press('[data-app-preferences="picdays"]');
    assert.equal(await page.locator('[data-app-two-step="picdays"]').getAttribute('aria-pressed'), 'true', 'enabled at registration');
    await press('[data-app-two-step="picdays"]');
    assert.equal(await page.locator('[data-app-two-step="picdays"]').getAttribute('aria-pressed'), 'false');
    await press('[data-app-two-step="picdays"]');
    assert.equal(await page.locator('[data-app-two-step="picdays"]').getAttribute('aria-pressed'), 'true');
    await press('[data-app-logout="picdays"]');
    await page.locator('[data-app-password="login"]').waitFor();
    await page.locator('[data-account-email]').fill(email);
    await page.locator('[data-password-field="new"]').fill(password);
    await press('[data-password-submit]');
    await confirmGameFixture(page, press, 'picdays', 'ログイン認証コード');

    await press('#phone-close');
    await page.reload();
    await open();
    await press('[data-app="picdays"]');
    await page.locator('[data-social-app]').waitFor();
    assert.equal(await page.locator('[data-app-password]').count(), 0, 'verified session survives reload');
    await press('#phone-home');
    await press('[data-app="class-puzzle"]');
    await page.locator('[data-puzzle-app]').waitFor();
    assert.equal(await page.locator('[data-app-password]').count(), 0, 'the other account remains signed in');
    assert.deepEqual(errors, []);
    assert.deepEqual(external, [], 'authentication stays inside the game');
    console.log('PASS ' + (mobile ? 'mobile' : 'desktop') + ' account registration, email verification and session persistence');
    await context.close();
  }
} finally {
  await browser.close();
}
