import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.SLG_URL ?? 'http://127.0.0.1:5494';
const shots = process.env.SLG_SHOTS;
const groupFilter = process.env.SLG_REVIEW_FILTER;
const sceneFilter = process.env.SLG_REVIEW_IDS?.split(',').map(value => value.trim()).filter(Boolean);
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [], results = [];
const normalKey = 'slg-map-save-v1';
const noticeReviews = {
  'event-jh-os-update': /「設定」から「ソフトウェアアップデート」/,
  'event-jh-app-permission': /クラスパズルのアプリ内.*追加機能が使う権限/,
  'event-hs-contact-spam': /当選のSMS.*クラスパズルの「設定」から「追加機能の権限」/s,
  'event-univ-secret-question': /パスワードが再設定されました.*「PicDays 復旧」/s,
  'event-univ-shared-pc-aftermath': /PicDays.*投稿とログイン中の端末を確認/s,
};
async function shot(page, name, fullPage = false) { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage }); }
async function readIntroduction(page, touch) {
  for (let remaining = 20; remaining > 0; remaining--) {
    if (await page.locator('#life-choice').isVisible()) return;
    const before = await page.evaluate(() => {
      const d = window.__slg.game.dialog; return d && { index: d.index, text: d.lines[d.index] };
    });
    if (!before) { await page.locator('#life-choice').waitFor({ state: 'visible' }); return; }
    if (touch) await page.locator('#dialog').tap(); else await page.locator('#dialog').click();
    await page.waitForFunction(before => {
      const d = window.__slg.game.dialog;
      return !d || d.index !== before.index || d.lines[d.index] !== before.text || !document.querySelector('#life-choice').hidden;
    }, before);
  }
  throw new Error('Introduction did not finish after 20 explicit inputs');
}
async function assertFits(page, selector, width, height) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, `${selector} fits ${width}x${height}`);
}

async function openPicDaysSupport(page, open, query, urlPath) {
  await open('[data-app="web"]');
  await page.locator('.phone-web-input').fill(query);
  await open('.phone-web-submit');
  const address = `https://picdays.example/support/${urlPath}`;
  await open(`[data-web-result="${address}"]`);
  assert.equal(await page.locator('.phone-web-address').textContent(), address);
}

try {
  for (const [width, height, label] of [[1280, 800, 'desktop'], [390, 844, 'portrait']]) {
    const touch = width < 500;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(`${label}: ${error.message}`));
    await page.goto(url + '/review.html', { waitUntil: 'networkidle' });
    await page.locator('#optional-events .event-card').first().waitFor();
    assert.match(await page.title(), /追加機能の確認/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const scenes = await page.evaluate(async () => (await import('/src/app/local-event-review-catalog.ts')).LOCAL_EVENT_REVIEW_SCENES);
    assert.deepEqual(scenes.filter(scene => scene.noticeOnly).map(scene => scene.id).sort(), Object.keys(noticeReviews).sort());
    const optionalIds = scenes.filter(scene => scene.group === 'optional').map(scene => scene.eventId).sort();
    const optionalCards = await page.locator('#optional-events .event-card').evaluateAll(cards => cards.map(card => card.dataset.eventId).sort());
    assert.deepEqual(optionalCards, optionalIds);
    assert.equal(await page.locator('#security-events .event-card').count(), scenes.filter(scene => scene.group === 'security').length);
    const hrefs = await page.locator('main a[href]').evaluateAll(links => links.map(a => a.getAttribute('href')));
    assert.ok(hrefs.every(href => href.startsWith('/') || href.startsWith('#')));
    assert.ok(hrefs.every(href => !/localReview=(?:save|ending|intro)(?:&|$)|world-editor|review=1&skipOpening=1/.test(href)), 'unrelated existing features excluded');
    await page.locator('#event-search').fill('カード会社');
    assert.equal(await page.locator('#security-events .event-card:visible').count(), 1);
    await page.locator('#event-search').fill('存在しないイベント');
    assert.equal(await page.locator('#no-events').isVisible(), true);
    await page.locator('#event-search').fill('');
    await shot(page, `revision-review-hub-${label}`, true);
    await page.evaluate(key => localStorage.setItem(key, 'ordinary-save-sentinel'), normalKey);
    console.log(`PASS review hub ${label}: correct scope, ${optionalIds.length} optional scenes, search and layout`);

    if (sceneFilter) for (const id of sceneFilter) assert.ok(scenes.some(scene => scene.id === id), `Unknown scene: ${id}`);
    const selectedScenes = scenes.filter(scene => (!groupFilter || scene.group === groupFilter) && (!sceneFilter || sceneFilter.includes(scene.id)));
    assert.ok(selectedScenes.length > 0, 'at least one selected event');
    for (const scene of selectedScenes) {
      await page.goto(`${url}/?skipOpening=1&localReview=${scene.id}`, { waitUntil: 'networkidle' });
      if (Object.hasOwn(noticeReviews, scene.id)) {
        await page.waitForFunction(scene => window.__slg?.game.player.areaId === scene.areaId &&
          window.__slgStory?.stepsDone.includes(scene.eventId) && document.querySelector('#local-event-review'), scene);
        assert.equal(await page.locator('#life-choice').isHidden(), true);
        assert.equal(await page.evaluate(() => window.__slg.game.dialog), null);
        assert.equal(await page.evaluate(eventId => window.__slgStory.choices[eventId], scene.eventId), undefined);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
        await assertFits(page, '#local-event-review', width, height);
        const open = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
        await open('#btn-phone');
        await open('[data-app="mail"]');
        await open(`[data-mail="story.${scene.eventId}"]`);
        assert.match(await page.locator('.phone-mail-body').innerText(), noticeReviews[scene.id]);
        await shot(page, `${scene.id}-${label}-notice`);
        if (scene.id === 'event-hs-contact-spam') {
          const outcome = () => page.evaluate(eventId => {
            const { damages, responses, ties, growth } = window.__slgStory.evaluate();
            return { choice: window.__slgStory.choices[eventId], damages, responses, ties, growth };
          }, scene.eventId);
          const unanswered = { choice: undefined, damages: 1, responses: 0, ties: -1, growth: 0 };
          assert.deepEqual(await outcome(), unanswered, 'reading the notice leaves the incident unanswered');
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForFunction(() => !!window.__slgStory && !!document.querySelector('#local-event-review'));
          assert.deepEqual(await outcome(), unanswered, 'an unanswered incident survives reload');
          await open('#btn-phone');
          await open('[data-app="store"]');
          await open('[data-store-app="class-puzzle"]');
          await open('[data-app="class-puzzle"]');
          if (await page.locator('[data-puzzle-setup]').count()) await open('[data-puzzle-register]');
          await open('[data-app-preferences="class-puzzle"]');
          assert.match(await page.locator('[data-app-settings="class-puzzle"]').innerText(), /権限を許可済み/);
          await open('[data-puzzle-permissions-open]');
          await open('[data-permission-mode="deny"]');
          assert.deepEqual(await outcome(), unanswered, 'previewing the choice leaves the incident unanswered');
          await open('[data-puzzle-permissions] [data-choice-id="deny"]');
          const revoked = { choice: 'settings-revoked', damages: 1, responses: 1, ties: 0, growth: 1 };
          assert.deepEqual(await outcome(), revoked);

          await open('#phone-close');
          await open('#btn-save');
          await open('[data-save-action="save"]');
          await page.getByText('保存しました。', { exact: true }).waitFor();
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForFunction(() => !!window.__slgStory && !!document.querySelector('#local-event-review'));
          assert.deepEqual(await outcome(), revoked, 'save and reload preserves damage and successful response');
          assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
          await open('#btn-phone');
          await open('[data-app="class-puzzle"]');
          await open('[data-app-preferences="class-puzzle"]');
          assert.match(await page.locator('[data-app-settings="class-puzzle"]').innerText(), /権限は未許可/);
          await shot(page, `${scene.id}-${label}-revoked-after-reload`);
          console.log(`PASS ${label} ${scene.id}: Class Puzzle permissions revoked, damage and response preserved after reload`);
        }
        if (scene.id === 'event-univ-secret-question') {
          const choice = () => page.evaluate(eventId => window.__slgStory.choices[eventId], scene.eventId);
          const openOfficialSupport = () => openPicDaysSupport(page, open, 'PicDays 復旧', 'recovery');
          assert.equal(await choice(), undefined);
          await open('#phone-home');
          await openOfficialSupport();
          assert.equal(await choice(), undefined, 'opening the official page does not request recovery');
          await open('[data-picdays-recovery-submit]');
          assert.equal(await choice(), 'recover');
          await open('#phone-close');
          await open('#btn-save');
          await open('[data-save-action="save"]');
          await page.getByText('保存しました。', { exact: true }).waitFor();
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForFunction(() => !!window.__slgStory && !!document.querySelector('#local-event-review'));
          assert.equal(await choice(), 'recover');
          assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
          await open('#btn-phone');
          await openOfficialSupport();
          await page.getByText('復旧の申し込みを受け付けました。', { exact: true }).waitFor();
          assert.equal(await page.locator('[data-picdays-recovery-submit]').count(), 0);
          await shot(page, `${scene.id}-${label}-recovery-after-reload`);
          console.log(`PASS ${label} ${scene.id}: response via official PicDays support and saved receipt`);
        }
        if (scene.id === 'event-univ-shared-pc-aftermath') {
          const choice = () => page.evaluate(eventId => window.__slgStory.choices[eventId], scene.eventId);
          const openActivity = () => openPicDaysSupport(page, open, 'PicDays アカウントの利用状況', 'activity');
          await open('#phone-home');
          await openActivity();
          assert.equal(await choice(), undefined, 'viewing a post and login does not resolve the incident');
          await open('[data-picdays-activity="remove-post"]');
          assert.equal(await choice(), undefined, 'removing the post alone does not complete the response');
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForFunction(() => !!window.__slgStory && !!document.querySelector('#local-event-review'));
          await open('#btn-phone');
          await openActivity();
          await page.getByText('投稿を削除しました。', { exact: true }).waitFor();
          assert.equal(await choice(), undefined, 'the partial response survives reload');
          await open('[data-picdays-activity="sign-out"]');
          assert.equal(await choice(), 'fix');
          await open('#phone-close');
          await open('#btn-save');
          await open('[data-save-action="save"]');
          await page.getByText('保存しました。', { exact: true }).waitFor();
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForFunction(() => !!window.__slgStory && !!document.querySelector('#local-event-review'));
          assert.equal(await choice(), 'fix');
          assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
          await open('#btn-phone');
          await openActivity();
          await page.getByText('共用 PC からログアウトしました。', { exact: true }).waitFor();
          await page.getByText('投稿を削除しました。', { exact: true }).waitFor();
          assert.equal(await page.locator('[data-picdays-activity]').count(), 0);
          await shot(page, `${scene.id}-${label}-activity-after-reload`);
          console.log(`PASS ${label} ${scene.id}: separate post removal and sign-out, partial and completed saves`);
        }
        results.push({ scene: scene.id, viewport: label, choiceId: null, passed: true });
        console.log(`PASS ${label} ${scene.id}: mail-only review and separate save`);
        continue;
      }
      await page.waitForFunction(scene => window.__slg?.game.player.areaId === scene.areaId && window.__slg.game.dialog?.index === 0 && document.querySelector('#local-event-review'), scene);
      assert.equal(await page.locator('#life-choice').isHidden(), true, 'introduction is not skipped');
      assert.equal(await page.evaluate(() => window.__slg.game.dialog.index), 0);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
      await assertFits(page, '#local-event-review', width, height);
      if (scene.id === 'event-optional-univ-project' || scene.id === 'event-univ-phishing') await shot(page, `${scene.id}-${label}-intro`);
      await readIntroduction(page, touch);
      await page.locator('#life-choice').waitFor({ state: 'visible' });
      await assertFits(page, '#life-choice', width, height);
      await assertFits(page, '#dialog', width, height);
      await shot(page, `${scene.id}-${label}-choices`);
      const first = page.locator('#life-choice [data-choice-id]').first();
      const choiceId = await first.getAttribute('data-choice-id');
      if (touch) await first.tap(); else await first.click();
      await page.waitForFunction(({ eventId, choiceId }) => window.__slgStory.choices[eventId] === choiceId, { eventId: scene.eventId, choiceId });
      assert.equal(await page.locator('#life-choice').isHidden(), true);
      assert.ok(await page.evaluate(() => !!window.__slg.game.dialog?.lines.length), 'result dialogue is shown');
      await page.waitForFunction(({ id, eventId, choiceId }) => {
        const data = JSON.parse(localStorage.getItem(`slg-map-save-v1.review.${id}`));
        return data?.story?.choices[eventId] === choiceId;
      }, { id: scene.id, eventId: scene.eventId, choiceId });
      results.push({ scene: scene.id, viewport: label, choiceId, passed: true });
      console.log(`PASS ${label} ${scene.id}: direct introduction, selection, result, separate save`);
    }

    const scene = scenes.find(scene => scene.id === 'event-optional-univ-project');
    await page.goto(`${url}/?skipOpening=1&localReview=${scene.id}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slgStory && !!document.querySelector('#local-event-review'));
    if (!selectedScenes.some(selected => selected.id === scene.id)) {
      await readIntroduction(page, touch); await page.locator('#life-choice [data-choice-id]').first().click();
    }
    const original = await page.evaluate(id => window.__slgStory.choices[id], scene.eventId);
    assert.ok(original);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slgStory);
    assert.equal(await page.evaluate(id => window.__slgStory.choices[id], scene.eventId), original);
    assert.equal(await page.evaluate(() => window.__slg.game.dialog), null, 'reload keeps the choice without replay');
    await page.locator('[data-review-restart]').click();
    await page.waitForFunction(id => !!window.__slgStory && !window.__slgStory.choices[id] && window.__slg.game.dialog?.index === 0, scene.eventId);
    await readIntroduction(page, touch);
    const other = page.locator('#life-choice [data-choice-id]');
    const ids = await other.evaluateAll(buttons => buttons.map(button => button.dataset.choiceId));
    const alternative = ids.find(id => id !== original);
    await page.locator(`#life-choice [data-choice-id="${alternative}"]`).click();
    await page.waitForFunction(({ id, alternative }) => window.__slgStory.choices[id] === alternative, { id: scene.eventId, alternative });
    assert.equal(await page.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
    const history = await page.evaluate(id => JSON.parse(localStorage.getItem(`slg-map-save-v1.review.${id}.recovery-v1`)).points, scene.id);
    assert.ok(history.some(point => JSON.parse(point.raw).story.choices[scene.eventId] === original), 'reset retains the reviewed choice in its own history');
    await page.locator('#local-event-review a').filter({ hasText: '次の場面へ' }).click();
    await page.waitForFunction(() => new URLSearchParams(location.search).get('localReview') === 'event-optional-univ-circle' && window.__slg?.game.dialog?.index === 0);
    assert.equal(await page.locator('#life-choice').isHidden(), true);
    console.log(`PASS ${label}: reload, one-click retry, alternative choice, prior review retained and next event`);
    await page.goto(url + '/review.html', { waitUntil: 'networkidle' });
    const popupPromise = page.waitForEvent('popup');
    await page.locator('[data-event-id="story.optional.univ.project"] a').click();
    const popup = await popupPromise;
    popup.on('pageerror', error => errors.push(`${label} linked scene: ${error.message}`));
    await popup.waitForFunction(() => !!window.__slgStory && !window.__slgStory.choices['story.optional.univ.project'] && window.__slg.game.dialog?.index === 0);
    assert.equal(await popup.evaluate(key => localStorage.getItem(key), normalKey), 'ordinary-save-sentinel');
    console.log(`PASS ${label}: one hub click opens a fresh introduction in the game tab`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  if (shots) await writeFile(`${shots}/review-events-results.json`, JSON.stringify({ passed: results.length, results, errors }, null, 2));
  console.log(`PASS ${results.length} direct event browser scenarios and PC/mobile review navigation`);
} finally { await browser.close(); }
