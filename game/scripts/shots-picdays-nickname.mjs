// PicDays のニックネーム（#437）：名前を付ける → 変更する → 保存して再開、の画面を PC とスマホで撮る。
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { registerGameFixture, useGameRegistrationFixture } from './lib/game-registration-fixture.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5198');
const out = process.env.SLG_SHOTS || '../docs/review/picdays-nickname-20261208';
const url = gameplayUrl(new URL('/?localReview=hs-start', base));
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const name = mobile ? 'mobile' : 'pc';
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile });
    try {
      await useGameRegistrationFixture(context, base);
      const page = await context.newPage();
      await page.goto(new URL('/review.html', base).href);
      await page.evaluate(async () => {
        const { buildWorld } = await import('/src/world/index.ts');
        const { createDevStartSave } = await import('/src/app/dev-start.ts');
        const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
        const { PhoneModel } = await import('/src/phone/model.ts');
        const { PHONE_CONTENT } = await import('/src/phone/content.ts');
        const { LocalSaveStore } = await import('/src/app/local-save.ts');
        const world = buildWorld(), save = createDevStartSave(world, 'hs-start');
        const steps = STORY_EXPERIENCES.layout.stages[1].steps;
        save.story.stepsDone = steps.slice(0, steps.findIndex(s => s.eventId === 'story.hs.sns-profile')).map(s => s.eventId);
        const device = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved: save.phone });
        device.exchangeFriendContact('aoi'); device.exchangeFriendContact('haru'); save.phone = device.save();
        const result = new LocalSaveStore('slg-map-save-v1.review.hs-start').save(save);
        if (!result.ok) throw Error(JSON.stringify(result));
      });
      const press = target => { const el = typeof target === 'string' ? page.locator(target) : target; return mobile ? el.tap() : el.click(); };
      const shot = label => page.screenshot({ path: `${out}/${name}-${label}.png` });
      await page.goto(url);
      await page.waitForFunction(() => window.__slgStory?.currentStep?.eventId === 'story.hs.sns-profile');
      await press('#btn-phone'); await press('[data-app="store"]'); await press('[data-store-app="picdays"]'); await press('[data-store-get="picdays"]');
      await press('[data-app="picdays"]'); await page.locator('[data-app-password="create"]').waitFor();
      await registerGameFixture(page, press, 'picdays', '4829');
      await press(page.getByRole('button', { name: 'プロフィールを編集', exact: true }));
      await page.locator('#picdays-profile-nickname').waitFor();
      await shot('1-editor-default');
      await page.locator('#picdays-profile-nickname').fill('そら');
      await page.locator('[data-picdays-profile-editor] input[name="pet"]').check();
      await page.locator('[data-picdays-profile-audience]').selectOption('public');
      await shot('2-editor-named');
      await press('[data-picdays-profile-save]');
      await page.getByText('そら · 全員').waitFor();
      await shot('3-summary');
      // 変更する
      await press(page.getByRole('button', { name: 'プロフィールを編集', exact: true }));
      await page.locator('#picdays-profile-nickname').fill('うみ');
      await press('[data-picdays-profile-save]');
      await page.getByText('うみ · 全員').waitFor();
      await shot('4-renamed');
      await press('#phone-close');
      await page.waitForTimeout(500);
      await page.reload();
      await page.waitForFunction(() => !!window.__slgStory);
      await press('#btn-phone'); await press('[data-app="picdays"]');
      await page.locator('[data-social-app]').waitFor().catch(() => {});
      await press('[data-social-tab="mine"]');
      await page.getByText('うみ · 全員').waitFor();
      await shot('5-after-reload');
      console.log('OK', name, await page.evaluate(() => document.body.innerText.includes('うみ')));
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
