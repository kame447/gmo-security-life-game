import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
const reviewDirectory = process.env.SLG_SHOTS;
const viewports = [{ name: 'desktop', width: 1280, height: 800, mobile: false },
  { name: 'phone', width: 390, height: 844, mobile: true }];
const browser = await chromium.launch({ headless: true });
const localErrors = [];

async function screenshot(page, experience, name) {
  if (!reviewDirectory) return;
  const folder = resolve(reviewDirectory, `hs-${experience}-20261202`);
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: resolve(folder, `${name}.png`) });
}

// Before the all-ages registry is wired, mount the production components into a temporary game.
async function installHighSchoolFixture(page) {
  await page.goto(gameplayUrl(new URL('/?review=1', base).href));
  await page.waitForFunction(() => window.__slg?.game);
  await page.evaluate(async () => {
    const { game } = window.__slg;
    const [{ LifeEventDirector }, { LifeState }, { deterministicPercent }, { LifeEventPanel }, { Smartphone },
      registration, career, study, photo, { ITEM_DEFINITIONS }, { SHOP_CATALOGS }] = await Promise.all([
      import('/src/events/director.ts'), import('/src/events/life-state.ts'), import('/src/life/index.ts'),
      import('/src/ui/life-event-panel.ts'), import('/src/ui/smartphone.ts'), import('/src/story/experience/hs-registration.ts'),
      import('/src/story/experience/hs-career.ts'), import('/src/story/experience/hs-career-scenes.ts'),
      import('/src/story/experience/hs-photo.ts'), import('/src/data/items.ts'), import('/src/data/shop-catalogs.ts'),
    ]);
    if (!ITEM_DEFINITIONS.some(item => item.id === study.HS_REFERENCE_BOOK.id)) ITEM_DEFINITIONS.push(study.HS_REFERENCE_BOOK);
    const bookstore = SHOP_CATALOGS.find(catalog => catalog.id === 'bookstore');
    if (!bookstore.offers.some(offer => offer.itemId === study.HS_REFERENCE_OFFER.itemId)) bookstore.offers.push(study.HS_REFERENCE_OFFER);
    const rollSeed = Array.from({ length: 2_000 }, (_, i) => i).find(seed =>
      deterministicPercent(seed, career.HS_CAREER_CHECK) > 85 && deterministicPercent(seed, career.HS_CAREER_CHECK, 2) < 40);
    const life = new LifeState({ rollSeed });
    const director = new LifeEventDirector(registration.bindHighSchoolHistory(registration.HS_REGISTRATION.events, life), life);
    const choices = [];
    let stepId;
    const position = () => ({ stageId: 'high-school', stepId });
    const outcome = value => {
      if (!value || value.deferred || value.replayed) return;
      choices.push([value.event.id, value.choice.id]);
      if (value.event.id === photo.HS_TRIP_PHOTO_ID) photo.deliverHighSchoolTripReply(game.phone, value.choice.id, Date.now());
    };
    const commitTrip = id => {
      if (stepId !== photo.HS_TRIP_PHOTO_ID || life.experienced(stepId)) return;
      director.begin(stepId, { areaId: game.player.areaId });
      outcome(director.choose(id));
    };
    document.querySelector('#life-choice').remove();
    const panel = new LifeEventPanel(game, director, outcome, () => false,
      (container, pending, choose) => registration.renderHighSchoolChoice(container, pending, choose, game.assets, life));
    const tick = () => { panel.update(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    document.querySelector('#phone-overlay').remove();
    document.querySelector('#btn-phone').remove();
    const phone = new Smartphone(game.phone, document.querySelector('#stage'), () => {},
      () => ({ remainingMb: game.phone.remainingDataMb, capacityMb: game.phone.dataCapacityMb }));
    phone.setChatScenes(threadId => registration.highSchoolChatScene(threadId, position(), life, commitTrip));
    phone.button.addEventListener('click', () => phone.open());
    game.phone.setOwned(true);
    game.dialog = null;
    window.__hs = {
      choices,
      mark(eventId) {
        stepId = eventId;
        registration.deliverHighSchoolChat(position(), game.phone, Date.now());
      },
      begin(eventId) {
        game.dialog = null;
        stepId = eventId;
        if (!game.warp({ areaId: study.HS_SCHOOL_AREA, x: 12, y: 4, facing: 'up' })) throw new Error('Cannot reach school fixture');
        const start = director.begin(eventId, { areaId: game.player.areaId });
        if (!start || !game.say(start.speaker ?? '', start.lines)) throw new Error(`Could not start ${eventId}`);
      },
      shop() {
        game.dialog = null;
        const area = game.world.areas.get('neighbor-shop-bookstore-interior');
        const clerk = area.interactions.find(item => item.eventKey === 'shopping.bookstore.clerk');
        const stand = [[0, 1, 'up'], [1, 0, 'left'], [-1, 0, 'right'], [0, -1, 'down']]
          .some(([dx, dy, facing]) => game.warp({ areaId: area.def.id, x: clerk.x + dx, y: clerk.y + dy, facing }));
        if (!stand) throw new Error('No accessible shop counter');
        game.action();
      },
      route: () => career.highSchoolRoute(life),
      next: () => career.nextHighSchoolCareerEvent(life),
      check: attempt => life.checkResult(career.HS_CAREER_CHECK, attempt),
    };
  });
}

async function visitScene(page, eventId) {
  await page.evaluate(id => window.__hs.begin(id), eventId);
  for (let index = 0; index < 8 && !(await page.locator('#life-choice').isVisible()); index++) {
    await page.evaluate(() => window.__slg.game.action());
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await page.locator('#life-choice').waitFor({ state: 'visible' });
}

async function playCareer(page, tap, name) {
  const started = performance.now();
  const wallet = () => page.evaluate(() => window.__slg.game.assets.moneyYen);
  const before = await wallet();
  const initialChoices = await page.evaluate(() => [...window.__hs.choices]);
  // Separate fixture balance from the ordinary-play checkpoint; verify that the
  // guide is conditional, then restore the original balance for the purchase test.
  await page.evaluate(() => { const assets = window.__slg.game.assets; assets.changeMoney(1_040 - assets.moneyYen); });
  await visitScene(page, 'story.optional.hs.career-practice');
  assert.match(await page.locator('[data-book-funding-hint]').innerText(), /お母さんの手伝い.*3,000円/);
  await screenshot(page, 'career', name + '-funding-hint');
  await tap(page.locator('[data-choice-id="prepare-book"]'));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices), initialChoices);
  assert.equal(await wallet(), 1_040);
  await page.evaluate(amount => { const assets = window.__slg.game.assets; assets.changeMoney(amount - assets.moneyYen); }, before);
  await visitScene(page, 'story.optional.hs.career-practice');
  assert.equal(await page.locator('[data-book-funding-hint]').count(), 0);
  assert.equal(await page.locator('[data-choice-id="use-book"]').isDisabled(), true);
  assert.match(await page.locator('.life-choice-wallet').innerText(), /所持金/);
  assert.equal(await page.locator('[data-choice-id="prepare-book"]').isEnabled(), true);
  await screenshot(page, 'career', name + '-practice-before-purchase');
  await tap(page.locator('[data-choice-id="prepare-book"]'));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices), initialChoices);
  assert.equal(await wallet(), before);
  await visitScene(page, 'story.hs.study');
  assert.equal(await page.locator('[data-choice-id="use-book"]').isDisabled(), true);
  assert.match(await page.locator('[data-choice-id="use-book"]').textContent(), /隣町の本屋で購入・2,000円/);
  await screenshot(page, 'career', `${name}-study-before-purchase`);
  await tap(page.locator('[data-choice-id="prepare-book"]'));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices), initialChoices);
  assert.equal(await wallet(), before);
  await page.evaluate(() => window.__hs.shop());
  const book = page.getByRole('button', { name: /進路の参考書/ });
  await book.waitFor({ state: 'visible' });
  await tap(book);
  if (!(await page.locator('#shop-checkout').isVisible())) await tap(book);
  await tap(page.locator('#shop-confirm'));
  assert.equal(await wallet(), before - 2_000);
  await tap(page.getByRole('button', { name: '店を出る' }));

  await visitScene(page, 'story.hs.study');
  assert.equal(await page.locator('[data-choice-id="prepare-book"]').isDisabled(), true);
  await screenshot(page, 'career', `${name}-study-after-purchase`);
  await tap(page.locator('[data-choice-id="use-book"]'));
  assert.equal(await wallet(), before - 2_000);
  await visitScene(page, 'story.hs.career');
  assert.equal(await page.locator('[data-career-route]').count(), 3);
  await tap(page.locator('[data-career-route="university"]'));
  const university = page.locator('[data-choice-id="apply-info"]');
  assert.match(await university.textContent(), /合格見込み.*参考書で復習/s);
  const confirmationEstimate = page.locator('.evidence-career-confirmation .life-check-total');
  const universityEstimate = await university.locator('.life-check-total').textContent();
  assert.match(universityEstimate, /^合格見込み \d+%$/);
  await tap(university);
  assert.equal(await confirmationEstimate.textContent(), universityEstimate);
  await tap(page.locator('[data-career-cancel]'));
  await tap(page.locator('[data-choice-id="prepare-later"]'));
  assert.equal(await page.evaluate(() => window.__hs.check(1)), undefined);
  await visitScene(page, 'story.optional.hs.career-practice');
  assert.equal(await page.locator('[data-choice-id="prepare-book"]').isDisabled(), true);
  assert.equal(await page.locator('[data-choice-id="use-book"]').isDisabled(), true);
  await screenshot(page, 'career', name + '-practice-after-purchase');
  await tap(page.locator('[data-choice-id="group"]'));
  await visitScene(page, 'story.hs.career');
  await tap(page.locator('[data-career-route="employment"]'));
  const employment = page.locator('[data-choice-id="employment"]');
  assert.match(await employment.textContent(), /成功率.*アオイと話し方を練習/s);
  const employmentEstimate = await employment.locator('.life-check-total').textContent();
  await screenshot(page, 'career', name);
  await tap(employment);
  assert.equal(await confirmationEstimate.textContent(), employmentEstimate);
  assert.equal(await page.evaluate(() => window.__hs.check(1)), undefined);
  await screenshot(page, 'career', name + '-employment-confirm');
  await tap(page.locator('[data-career-cancel]'));
  assert.equal(await page.evaluate(() => window.__hs.check(1)), undefined);
  await tap(page.locator('[data-choice-id="employment"]'));
  await tap(page.locator('[data-career-confirm="employment"]'));
  assert.equal(await page.evaluate(() => window.__hs.check(1)?.succeeded), false);
  await visitScene(page, await page.evaluate(() => window.__hs.next()));
  await tap(page.locator('[data-choice-id="second-round"]'));
  await visitScene(page, await page.evaluate(() => window.__hs.next()));
  await tap(page.locator('[data-choice-id="practice"]'));
  await visitScene(page, await page.evaluate(() => window.__hs.next()));
  await tap(page.locator('[data-career-route="vocational"]'));
  const vocational = page.locator('[data-choice-id="vocational"]');
  const vocationalEstimate = await vocational.locator('.life-check-total').textContent();
  assert.match(vocationalEstimate, /^合格見込み \d+%$/);
  await tap(vocational);
  assert.equal(await confirmationEstimate.textContent(), vocationalEstimate);
  assert.equal(await page.evaluate(() => window.__hs.check(2)), undefined);
  await screenshot(page, 'career', name + '-vocational-confirm');
  await tap(page.locator('[data-career-cancel]'));
  assert.equal(await page.evaluate(() => window.__hs.check(2)), undefined);
  await tap(page.locator('[data-choice-id="vocational"]'));
  await tap(page.locator('[data-career-confirm="vocational"]'));
  assert.equal(await page.evaluate(() => window.__hs.check(2)?.succeeded), true);
  assert.equal(await page.evaluate(() => window.__hs.route()), 'vocational');
  console.log(`PASS ${name}: bookstore, study, review, return to prepare, retry, route (${Math.round((performance.now() - started) / 100) / 10}s)`);
}

async function playPhoto(page, tap, name) {
  const started = performance.now();
  await visitScene(page, 'story.hs.photo');
  const canvas = page.getByRole('img', { name: /校門の前/ });
  await canvas.waitFor({ state: 'visible' });
  assert.equal(await page.locator('.evidence-mark, .evidence-clues').count(), 0);
  assert.equal(await page.getByRole('button', { name: '投稿する' }).isDisabled(), true);
  const badge = page.locator('[data-region="name-tag"]');
  const gate = page.locator('[data-region="gate-sign"]');
  await tap(badge);
  await tap(gate);
  assert.equal(await badge.getAttribute('aria-pressed'), 'true');
  assert.equal(await gate.getAttribute('aria-pressed'), 'true');
  await page.getByLabel('公開範囲').selectOption('friends');
  await screenshot(page, 'photo', name);
  await tap(page.getByRole('button', { name: '投稿する' }));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices.at(-1)), ['story.hs.photo', 'friends']);
  console.log(`PASS ${name}: photo cover and audience (${Math.round((performance.now() - started) / 100) / 10}s)`);
}

async function playTripChat(page, tap, name, choice) {
  const started = performance.now();
  await page.evaluate(() => {
    window.__slg.game.dialog = null;
    window.__hs.mark('story.hs.trip-photo');
  });
  await tap(page.locator('#btn-phone'));
  await tap(page.locator('[data-app="messages"]'));
  await tap(page.locator('[data-chat-thread="friend"]'));
  assert.equal(await page.locator('.phone-chat-conversation-name').textContent(), 'ハル');
  assert.equal(await page.locator('.evidence-trip-post').count(), 0);
  await tap(page.getByRole('button', { name: '写真を見る' }));
  await page.getByText('旅行のアルバム・公開範囲：全体').waitFor({ state: 'visible' });
  await screenshot(page, 'photo', `${name}-trip`);
  await tap(page.getByRole('button', { name: choice === 'ask' ? '写真の削除を頼む' : '旅行の話を続ける' }));
  assert.match(await page.locator('.phone-chat-input').inputValue(), choice === 'ask' ? /消して/ : /また行きたい/);
  await tap(page.locator('.phone-chat-send'));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices.at(-1)), ['story.hs.trip-photo', choice]);
  assert.equal(await page.locator('.phone-chat-quick-reply').count(), 0);
  await page.locator('[data-chat-message="hs-trip-reply-' + choice + '"]').waitFor({ state: 'visible' });
  if (choice === 'ask') {
    await tap(page.getByRole('button', { name: 'アルバムの写真' }));
    await page.getByText('この写真は投稿者が削除しました。').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.evidence-trip-post').count(), 0);
  }
  await tap(page.locator('#phone-close'));
  console.log(`PASS ${name}: in-game Haru chat, photo inspection, ${choice} and reply (${Math.round((performance.now() - started) / 100) / 10}s)`);
}

async function playTripJourney(page, tap, name) {
  await visitScene(page, 'story.hs.trip');
  const panel = page.locator('.evidence-trip-plan');
  const before = await page.evaluate(() => window.__hs.choices.length);
  assert.equal(await panel.locator('.evidence-trip-route').count(), 2);
  assert.match(await panel.innerText(), /歴史資料館.*商店街/s);
  await screenshot(page, 'trip', name + '-plan');
  const route = name === 'phone' ? 'follow' : 'plan';
  await tap(panel.locator('[data-choice-id="' + route + '"]'));
  await panel.locator('canvas').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => window.__hs.choices.length), before);
  await screenshot(page, 'trip', name + '-train');
  await page.waitForFunction(() => document.querySelector('.evidence-trip-plan')?.getAttribute('data-trip-scene') === '1');
  await screenshot(page, 'trip', name + '-day');
  if (name === 'phone') {
    await tap(panel.getByRole('button', { name: '旅行の場面をスキップ' }));
  } else {
    await page.waitForFunction(() => document.querySelector('.evidence-trip-plan')?.getAttribute('data-trip-scene') === '2');
    await screenshot(page, 'trip', name + '-inn');
  }
  await page.waitForFunction(() => window.__hs.choices.at(-1)?.[0] === 'story.hs.trip', null, { timeout: 12000 });
  assert.deepEqual(await page.evaluate(() => window.__hs.choices.at(-1)), ['story.hs.trip', route]);
  assert.equal(await page.evaluate(() => window.__hs.choices.length), before + 1);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.__hs.choices.length), before + 1);
  console.log('PASS ' + name + ': trip plan, ' + (name === 'phone' ? 'skip' : 'complete') + ', one commit');
}

async function playFestival(page, tap, name) {
  await visitScene(page, 'story.hs.festival');
  const id = name === 'phone' ? 'cafe' : 'play';
  await tap(page.locator('[data-choice-id="' + id + '"]'));
  await visitScene(page, 'story.hs.festival-materials');
  const preview = page.locator('.festival-board-preview');
  assert.match(await preview.innerText(), name === 'phone' ? /クラス喫茶店/ : /クラス劇/);
  const size = page.getByRole('button', { name: '文字を大きくする' });
  const initial = await size.getAttribute('aria-pressed');
  const count = await page.evaluate(() => window.__hs.choices.length);
  await tap(size);
  assert.notEqual(await size.getAttribute('aria-pressed'), initial);
  await tap(page.getByRole('button', { name: '入口から見る' }));
  assert.equal(await preview.getAttribute('data-far'), 'true');
  await screenshot(page, 'photo', name + '-festival-board');
  await tap(page.getByRole('button', { name: '手元で見る' }));
  assert.equal(await preview.getAttribute('data-far'), 'false');
  assert.equal(await page.evaluate(() => window.__hs.choices.length), count);
  await tap(page.locator('[data-choice-id="stock"]'));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices.at(-1)), ['story.hs.festival-materials', 'stock']);
  assert.equal(await page.evaluate(() => window.__hs.choices.length), count + 1);
  console.log('PASS ' + name + ': festival plan, editable sign, distance preview, one material commit');
}

async function playProfile(page, tap, name) {
  await visitScene(page, 'story.hs.sns-profile');
  assert.equal(await page.locator('.evidence-profile-qr').count(), 0);
  await page.getByText('友達にアカウント名を直接教えることもできます。').waitFor({ state: 'visible' });
  await screenshot(page, 'profile', name);
  const question = page.getByText('パスワードの再設定の質問：ペットの名前は？');
  assert.equal(await question.isVisible(), false);
  const nickname = page.getByLabel('ニックネーム');
  await nickname.fill('');
  if (name === 'phone') {
    await nickname.blur();
    await tap(nickname);
    assert.equal(await nickname.evaluate(field => field === document.activeElement), true);
    await page.keyboard.insertText('なつ');
    assert.equal(await nickname.inputValue(), 'なつ');
  } else {
    const before = await page.evaluate(() => ({ ...window.__slg.game.player }));
    await nickname.pressSequentially('alice wasdzp');
    assert.equal(await nickname.inputValue(), 'alice wasdzp');
    assert.equal(await page.locator('#dialog-log').isVisible(), false);
    assert.equal(await page.locator('#phone-overlay').isVisible(), false);
    assert.equal(await nickname.evaluate(field => field === document.activeElement), true);
    assert.deepEqual(await page.evaluate(() => ({ ...window.__slg.game.player })), before);
  }
  await tap(page.getByRole('button', { name: 'アカウント設定を見る' }));
  await question.waitFor({ state: 'visible' });
  await tap(page.getByLabel('ペットの名前（コムギ）'));
  await page.getByLabel('公開範囲').selectOption('public');
  await tap(page.getByRole('button', { name: 'プロフィールを保存' }));
  assert.deepEqual(await page.evaluate(() => window.__hs.choices.at(-1)), ['story.hs.sns-profile', 'public-pet']);
  console.log(`PASS ${name}: profile ${name === 'phone' ? 'tap and text entry' : 'physical keyboard and shortcut isolation'}, account setting and audience`);
}

try {
  for (const { name, width, height, mobile } of viewports) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    try {
      await context.route('**/*', route => {
        if (new URL(route.request().url()).origin === base.origin) return route.continue();
        localErrors.push(`Unexpected external request: ${route.request().url()}`);
        return route.abort();
      });
      const page = await context.newPage();
      page.on('pageerror', error => localErrors.push(String(error)));
      await installHighSchoolFixture(page);
      const tap = locator => mobile ? locator.tap() : locator.click();
      await playFestival(page, tap, name);
      await playCareer(page, tap, name);
      await playPhoto(page, tap, name);
      await playTripJourney(page, tap, name);
      await playTripChat(page, tap, name, mobile ? 'leave' : 'ask');
      await playProfile(page, tap, name);
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(localErrors, []);
} finally {
  await browser.close();
}
