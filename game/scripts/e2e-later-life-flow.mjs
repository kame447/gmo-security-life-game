import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5479';
const output = process.env.SLG_OUTPUT || process.env.SLG_SHOTS
  ? browserOutputDirectory('e2e-later-life-flow')
  : fileURLToPath(new URL('../../docs/review/later-life-flow-20261208/', import.meta.url));
const reviewId = 'later-life-flow';
const slot = `slg-map-save-v1.review.${reviewId}`;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: process.env.SLG_BROWSER_ARGS?.split(' ').filter(Boolean) ?? [],
});

// Representative saves begin each scenario at a real, reachable position. Progress and position
// are never assigned after loading: dialogs, phone pages, choices, and saving use the real UI.
async function fixtures() {
  const page = await browser.newPage();
  try {
    await page.goto(gameplayUrl(`${origin}/?review=1`), { waitUntil: 'networkidle' });
    return await page.evaluate(async () => {
      const { Game } = await import('/src/session/game.ts');
      const { buildWorld } = await import('/src/world/index.ts');
      const { canStand } = await import('/src/map/explorer.ts');
      const { LifeState } = await import('/src/events/life-state.ts');
      const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
      const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
      const { storyExperienceEvents } = await import('/src/story/events.ts');
      const { activeExperiencePlacements, installExperiencePlacements } = await import('/src/story/experience/registry.ts');
      const cases = [
        { name: 'week-stay', id: 'story.later.week', kind: 'week', choice: 'photo', living: 'home', retirement: 'stay' },
        { name: 'week-retire', id: 'story.later.week', kind: 'week', choice: 'walk', living: 'alone', retirement: 'retire' },
        { name: 'child-billing', id: 'story.later.child-game', kind: 'billing', choice: 'configure-approval', living: 'home', married: true },
        { name: 'nephew-billing', id: 'story.later.nephew-game', kind: 'billing', choice: 'remove-card', living: 'alone' },
        { name: 'child-billing-kept', id: 'story.later.child-game', kind: 'billing', choice: 'pause-device', living: 'home', married: true },
        { name: 'nephew-billing-kept', id: 'story.later.nephew-game', kind: 'billing', choice: 'leave-card', living: 'alone' },
        { name: 'refund-risk', id: 'story.later.refund-call', kind: 'refund', choice: 'atm-transfer', living: 'alone' },
        { name: 'refund-low', id: 'story.later.refund-call', kind: 'refund', choice: 'atm-transfer', living: 'alone', money: 150_000 },
        { name: 'refund-empty', id: 'story.later.refund-call', kind: 'refund', choice: 'atm-unfunded', living: 'alone', money: 0 },
        { name: 'refund-safe', id: 'story.later.refund-call', kind: 'refund', choice: 'verify-contact', living: 'alone' },
        { name: 'reunion-photo', id: 'story.later.reunion', kind: 'reunion', choice: 'phone', living: 'home', routine: 'photo' },
        { name: 'reunion-walk', id: 'story.later.reunion', kind: 'reunion', choice: 'talk', living: 'alone', routine: 'walk' },
        { name: 'partner', id: 'story.later.partner-time', kind: 'family', choice: 'cook', living: 'home', married: true, retirement: 'stay' },
        { name: 'partner-low', id: 'story.later.partner-time', kind: 'family', choice: 'cook', living: 'home', married: true, money: 49_999 },
        { name: 'partner-exact', id: 'story.later.partner-time', kind: 'family', choice: 'travel', living: 'home', married: true, money: 50_000 },
        { name: 'parents-share', id: 'story.later.parents', kind: 'family', choice: 'share-support', living: 'home' },
        { name: 'parents-community', id: 'story.later.parents', kind: 'family', choice: 'community-support', living: 'home' },
        { name: 'grandchild', id: 'story.later.grandchild', kind: 'family', choice: 'safety', living: 'alone', married: true },
        { name: 'grandchild-photo', id: 'story.later.grandchild', kind: 'family', choice: 'photo-learning', living: 'alone', married: true },
      ];
      const stage = STORY_EXPERIENCES.layout.stages.find(item => item.id === 'later');
      return cases.map(scenario => {
        const index = stage.steps.findIndex(step => step.eventId === scenario.id);
        if (index < 0) throw new Error(`Missing later step ${scenario.id}`);
        const life = new LifeState({ rollSeed: 15 });
        const choices = {
          'story.jh.club': 'none', 'story.univ.living': scenario.living,
          'story.univ.confession': scenario.married ? 'date' : 'friends',
          'story.work.partner': scenario.married ? 'marry' : 'career',
          'story.work.usb': 'report', 'story.work.account-sale': 'check', 'story.work.job-offer': 'stay',
          ...(scenario.married ? { 'story.work.newlife': 'weekend' } : {}),
        };
        for (const [id, choice] of Object.entries(choices)) life.record(id, choice);
        const definitions = storyExperienceEvents(life);
        const prior = stage.steps.slice(0, index).map(step => step.eventId);
        const stepsDone = prior.filter(id => !(id === 'story.later.child-game' && !scenario.married)
          && !(id === 'story.later.nephew-game' && scenario.married)
          && !['story.later.training', 'story.later.home-loan-denied', 'story.later.refund-aftermath'].includes(id)
          && !(id === 'story.later.partner-time' && !scenario.married));
        for (const id of stepsDone) {
          const definition = definitions.find(event => event.id === id);
          const choice = id === 'story.later.retire' ? scenario.retirement ?? 'retire'
            : id === 'story.later.week' ? scenario.routine ?? 'photo'
            : id === 'story.later.child-game' ? 'rules'
            : id === 'story.later.nephew-game' ? 'settings'
            : id === 'story.later.refund-call' ? 'family'
            : id === 'story.later.parents' ? 'service'
            : id === 'story.later.home' ? 'rent'
            : definition?.choices?.find(option => !option.defer)?.id;
          life.record(id, choice ?? null);
          if (choice) choices[id] = choice;
        }
        const state = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
          phase: 'stage', stageIndex: 4, stepsDone, choices };
        const areaId = scenario.kind === 'reunion' ? 'neighbor-shop-cafe-interior'
          : scenario.living === 'home' ? 'home-family-interior' : 'neighbor-home-interior';
        const world = buildWorld();
        installExperiencePlacements(world,
          activeExperiencePlacements(STORY_EXPERIENCES.placements, { stageId: 'later', stepId: scenario.id }, life));
        const area = world.areas.get(areaId);
        const required = STORY_EXPERIENCES.scenes.find(entry => entry.mode === 'required' && entry.scene.event.id === scenario.id);
        const targetKey = required?.scene.trigger.type === 'interact' ? required.scene.trigger.eventKey : undefined;
        const actor = targetKey && area.interactions.find(candidate => candidate.eventKey === targetKey);
        if (targetKey && !actor) throw new Error(`No actor for ${scenario.name} in ${areaId}`);
        const game = new Game(world);
        let found = false;
        for (let y = 1; y < area.height && !found; y++) for (let x = 1; x < area.width && !found; x++) {
          if (!canStand(area, x * 16 + 8, y * 16 + 14) || area.portalAt.has(y * area.width + x)) continue;
          for (const facing of ['up', 'right', 'down', 'left']) {
            game.player = { areaId, x: x * 16 + 8, y: y * 16 + 14, facing };
            if (!actor || game.facingInteraction()?.id === actor.id) { found = true; break; }
          }
        }
        if (!found) throw new Error(`No reachable position for ${scenario.name}`);
        game.assets.changeMoney((scenario.money ?? 700_000) - game.assets.moneyYen);
        const data = game.serialize();
        data.story = state;
        data.life = life.toJSON();
        if (data.phone) data.phone.owned = true;
        return { ...scenario, areaId, actorId: actor?.id, data };
      });
    });
  } finally { await page.close(); }
}

const results = [];
let failed = 0;
try {
  const scenarios = await fixtures();
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    for (const scenario of scenarios) {
      if (process.env.SLG_CASES && !process.env.SLG_CASES.split(',').some(name => scenario.name.includes(name))) continue;
      const label = `${device}-${scenario.name}`;
      const context = await browser.newContext({ viewport, isMobile: device === 'mobile', hasTouch: device === 'mobile', deviceScaleFactor: 1,
        storageState: { cookies: [], origins: [{ origin: new URL(origin).origin,
          localStorage: [{ name: slot, value: JSON.stringify(scenario.data) }] }] } });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      page.setDefaultNavigationTimeout(30000);
      const errors = [], spoken = [], screenshots = [], awaitedReports = [];
      page.on('pageerror', error => errors.push(error.message));
      const press = target => {
        const element = typeof target === 'string' ? page.locator(target) : target;
        return device === 'mobile' ? element.tap() : element.click();
      };
      const shot = async suffix => {
        const file = `${label}-${suffix}.png`;
        await page.screenshot({ path: `${output}/${file}` }); screenshots.push(file);
      };
      const act = async () => {
        if (device === 'mobile') await press('#touch [data-act]');
        else { await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
      };
      const read = async (untilChoice = false) => {
        let idle = 0;
        for (let turn = 0; turn < 100; turn++) {
          if (await page.locator('#life-choice').isVisible()) return;
          if (await page.locator('#story-guide').isVisible()) {
            if ((await page.locator('#story-guide').innerText()).includes('セキュリティの判定') && awaitedReports.length) {
              await shot('judgment-' + awaitedReports.shift().split('.').at(-1));
            }
            await press('#story-guide .story-guide-primary'); idle = 0;
          } else {
            const dialog = await page.evaluate(() => window.__slg.game.dialog);
            if (dialog) {
              const line = dialog.lines[dialog.index];
              if (line && spoken.at(-1) !== line) spoken.push(line);
              await press('#dialog'); idle = 0;
            } else if (++idle > 4 && !untilChoice && !awaitedReports.length) return;
          }
          await page.waitForTimeout(35);
        }
        if (untilChoice) throw new Error('No choice appeared after reading the scene');
        assert.equal(awaitedReports.length, 0, 'The security judgment must be read before continuing');
      };
      const choose = async id => {
        if (['share-support', 'community-support'].includes(id)) {
          // 母の暮らしの分担表：夜の連絡を地域の支援へ回すと community-support、そのままなら share-support。
          if (id === 'community-support') await press('#life-choice [data-task="night"][data-owner="community"]');
          await press('#life-choice .later-parents-save');
          return;
        }
        if (['configure-approval', 'remove-card'].includes(id)) {
          // 子ども・甥の課金は端末の設定画面で承認（と登録カード）を切り替えて保存する。
          await press('#life-choice [data-setting="approval"]');
          if (id === 'remove-card') await press('#life-choice [data-setting="card"]');
          await press('#life-choice .later-device-save');
          return;
        }
        if (['pause-device', 'leave-card'].includes(id)) {
          // 設定を変えずに保存する経路。
          await press('#life-choice .later-device-save');
          return;
        }
        const button = page.locator(`#life-choice [data-choice-id="${id}"]`);
        await button.scrollIntoViewIfNeeded();
        const box = await button.boundingBox();
        assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1,
          `Choice ${id} is reachable within ${device} viewport`);
        const report = await page.evaluate(choiceId => {
          const event = window.__slgStory.lifeEvents.pending?.event;
          const choice = event?.choices?.find(option => option.id === choiceId);
          const score = choice?.score ?? {};
          return event?.category === 'security' && !choice?.defer
            && (score.judgment || score.response !== undefined || score.damage) ? event.id : null;
        }, id);
        if (report) awaitedReports.push(report);
        await press(button);
      };
      const phoneHome = async () => {
        if (!await page.locator('#phone-device').isVisible()) await press('#btn-phone');
        if (await page.locator('#phone-home').isEnabled()) await press('#phone-home');
      };
      const openMail = async id => {
        await phoneHome(); await press('[data-app="mail"]'); await press(`[data-mail="${id}"]`);
        await press('#phone-close'); await read(true);
      };
      const search = async (query, address) => {
        await phoneHome(); await press('[data-app="web"]');
        if (!await page.locator('.phone-web-input').count()) {
          await press('#phone-back');
        }
        await page.locator('.phone-web-input').fill(query); await press('.phone-web-submit');
        await press(`[data-web-result="${address}"]`);
        assert.equal(await page.locator('.phone-web-address').textContent(), address);
      };
      const saveAndReload = async () => {
        await press('#btn-save'); await press('[data-save-action="save"]');
        await page.getByText('保存しました。', { exact: true }).waitFor();
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
      };
      try {
        await page.goto(gameplayUrl(`${origin}/?localReview=${reviewId}`), { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
        assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), scenario.id);
        assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), scenario.areaId);
        const walletBefore = await page.evaluate(() => window.__slg.game.assets.moneyYen);
        const evaluationBefore = await page.evaluate(() => window.__slgStory.evaluate());

        if (scenario.actorId) {
          await page.waitForTimeout(150);
          assert.equal(await page.locator('#life-choice').isVisible(), false, 'Entering a room does not start a conversation');
          assert.equal(await page.evaluate(() => window.__slg.game.dialog), null, 'The player must actually address the actor');
          assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.id), scenario.actorId);
          await shot('actor');
          // 母は最初の挨拶のあと、もう一度話しかけると暮らし方の相談が始まる。
          if (scenario.id === 'story.later.parents') { await act(); await read(); }
          await act(); await read(true);
        } else if (scenario.kind === 'refund') {
          await openMail('later-refund-voicemail');
        } else await read(true);

        if (scenario.kind === 'billing') {
          const screen = await page.locator('#life-choice .app-screen').innerText();
          assert.match(screen, /12,000円/); assert.match(screen, /18,000円/); assert.match(screen, /今月の合計\s*30,000円/);
          assert.doesNotMatch(screen, /60,000円/);
          await shot('initial-billing'); await choose('review'); await read();
          assert.equal(await page.evaluate(id => window.__slgStory.choices[id], scenario.id), undefined);
          await search('購入履歴', 'https://family-device.example/purchases');
          const billing = await page.locator('article.phone-web-page').innerText();
          assert.match(billing, /今月の合計\s*30,000円/);
          await shot('purchase-history'); await press('#phone-close');
          await act(); await read(true); await choose(scenario.choice);
        } else if (scenario.kind === 'refund' && scenario.choice === 'verify-contact') {
          assert.equal(await page.locator('#life-choice [data-choice-id="verify-contact"]').count(), 0);
          await choose('check-contact'); await read();
          assert.equal(await page.evaluate(id => window.__slgStory.choices[id], scenario.id), undefined);
          await search('役場 代表番号', 'https://honmachi-town.example/contact');
          const official = await page.locator('article.phone-web-page').innerText();
          assert.match(official, /ゲーム内受付 101/); assert.match(official, /ATMの操作をお願いすることはありません/);
          await shot('official-contact');
          // Move from the official page to the call memo without closing the phone in between.
          await openMail('later-refund-voicemail');
          assert.equal(await page.evaluate(() => window.__slgStory.lifeEvents.state.experienced('story.later.refund-call.contact-check')), true);
          assert.equal(await page.locator('#life-choice [data-choice-id="verify-contact"]').count(), 1);
          await choose('review'); await read();
          await saveAndReload();
          await openMail('later-refund-voicemail');
          assert.equal(await page.locator('#life-choice [data-choice-id="verify-contact"]').count(), 1, 'The saved official check does not require another search');
          await shot('choice'); await choose('verify-contact');
        } else if (scenario.kind === 'reunion') {
          const introduction = spoken.join('\n');
          assert.match(introduction, scenario.routine === 'photo' ? /写真/ : /散歩|川沿い/);
          await choose(scenario.routine === 'photo' ? 'river' : 'bench'); await read();
          await act(); await read(true); await shot('choice'); await choose(scenario.choice);
        } else {
          if (scenario.name === 'partner-low' || scenario.name === 'partner-exact') {
            assert.equal(await page.locator('#life-choice [data-choice-id="travel"]').isDisabled(), scenario.name === 'partner-low');
            assert.equal(await page.locator('#life-choice [data-choice-id="cook"]').isEnabled(), true);
            if (scenario.name === 'partner-low') assert.match(await page.locator('#life-choice').innerText(), /お金が足りない/);
          }
          await shot('choice'); await choose(scenario.choice);
        }
        await page.waitForFunction(id => !!window.__slgStory.choices[id], scenario.id);
        await read();

        if (scenario.kind === 'week') {
          assert.match(spoken.join('\n'), scenario.retirement === 'stay' ? /週3日/ : /最後の出勤日|出勤のない/);
          assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.later.refund-call');
        }
        if (scenario.kind === 'billing') {
          const flags = await page.evaluate(() => window.__slgStory.lifeEvents.state.toJSON().flags);
          assert.equal(flags['later.device.approval-on'] === true, scenario.choice === 'configure-approval' || scenario.choice === 'remove-card');
          assert.equal(flags['later.device.card-removed'] === true, scenario.choice === 'remove-card');
          // This location also starts the following housing decision. Complete that real,
          // zero-cost choice before opening Save rather than modifying or cancelling progress.
          if (await page.locator('#life-choice').isVisible()) {
            assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.later.home');
            await choose('rent'); await read();
          }
        }
        if (scenario.kind === 'refund' && scenario.choice === 'atm-transfer') {
          const transferred = Math.min(walletBefore, 300_000);
          assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.later.refund-aftermath');
          assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), walletBefore - transferred);
          assert.equal(await page.evaluate(() => window.__slgStory.lifeEvents.state.stat('later.refund.transfer-yen')), transferred);
          assert.match(spoken.join('\n'), new RegExp(`${transferred.toLocaleString('ja-JP')}円`));
          await saveAndReload();
          assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.later.refund-aftermath');
          assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), walletBefore - transferred);
          assert.equal(await page.evaluate(() => window.__slgStory.lifeEvents.state.stat('later.refund.transfer-yen')), transferred);
          await phoneHome(); await press('[data-app="mail"]'); await press('[data-mail="later-refund-followup"]');
          const message = await page.locator('.phone-mail-body').innerText();
          assert.match(message, /振込.*記録|明細/); assert.doesNotMatch(message, /数日後|ニュース|お母さん/);
          await shot('immediate-followup'); await press('#phone-close'); await read(true);
          const record = await page.locator('#life-choice .app-screen').innerText();
          assert.match(record, new RegExp(`${transferred.toLocaleString('ja-JP')}円`));
          if (transferred < 300_000) assert.doesNotMatch(record, /300,000円|30万円/);
          await shot('transfer-record');
          await choose('report-now'); await read();
          assert.equal(await page.evaluate(() => window.__slgStory.choices['story.later.refund-aftermath']), 'report-now');
        }
        if (scenario.choice === 'atm-unfunded') {
          assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.later.reunion');
          assert.equal(await page.evaluate(() => window.__slgStory.choices['story.later.refund-aftermath']), undefined);
          assert.equal(await page.evaluate(() => window.__slgStory.lifeEvents.state.stat('later.refund.transfer-yen')), 0);
        }
        if (scenario.kind === 'family') {
          const exists = await page.evaluate(({ areaId, actorId }) => window.__slg.game.world.areas.get(areaId).interactions.some(actor => actor.id === actorId), scenario);
          assert.equal(exists, true, 'The family member remains visible after the conversation');
        }

        const walletAfter = await page.evaluate(() => window.__slg.game.assets.moneyYen);
        const delta = scenario.kind === 'billing' ? scenario.choice === 'configure-approval' ? -15_000 : scenario.choice === 'leave-card' ? -60_000 : -30_000
          : scenario.choice === 'atm-transfer' ? -Math.min(walletBefore, 300_000) : scenario.choice === 'travel' ? -50_000 : 0;
        assert.equal(walletAfter - walletBefore, delta);
        const evaluationAfter = await page.evaluate(() => window.__slgStory.evaluate());
        if (scenario.kind === 'billing' || scenario.choice === 'atm-transfer') {
          assert.equal(evaluationAfter.damages - evaluationBefore.damages, 1);
          const answered = scenario.kind !== 'billing' || ['configure-approval', 'remove-card'].includes(scenario.choice);
          assert.equal(evaluationAfter.responses - evaluationBefore.responses, answered ? 1 : 0);
        }
        if (scenario.choice === 'atm-unfunded' || scenario.choice === 'verify-contact') {
          assert.equal(evaluationAfter.damages, evaluationBefore.damages);
        }
        if (scenario.choice === 'photo-learning') assert.equal(evaluationAfter.growth - evaluationBefore.growth, 1);
        const choice = await page.evaluate(id => window.__slgStory.choices[id], scenario.id);
        assert.equal(choice, scenario.choice);
        await shot('after');
        await saveAndReload();
        const resumed = await page.evaluate(id => ({ choice: window.__slgStory.choices[id],
          money: window.__slg.game.assets.moneyYen, next: window.__slgStory.currentStep?.eventId,
          phase: window.__slgStory.phase, flags: window.__slgStory.lifeEvents.state.toJSON().flags }), scenario.id);
        assert.equal(resumed.choice, choice); assert.equal(resumed.money, walletAfter);
        assert.notEqual(resumed.next, scenario.id);
        if (scenario.kind === 'billing') assert.equal(resumed.flags['later.device.approval-on'] === true, ['configure-approval', 'remove-card'].includes(scenario.choice));
        if (scenario.name.startsWith('grandchild')) {
          assert.equal(resumed.phase, 'milestone');
          assert.equal(await page.evaluate(({ areaId, actorId }) => window.__slg.game.world.areas.get(areaId).interactions.some(actor => actor.id === actorId), scenario), true);
        }
        assert.deepEqual(errors, []);
        results.push({ case: label, passed: true, step: scenario.id, area: scenario.areaId, spoken,
          choice, walletBefore, walletAfter, evaluationBefore, evaluationAfter, resumed, screenshots });
        console.log(`PASS ${label}`);
      } catch (error) {
        failed++;
        await shot('failure').catch(() => {});
        results.push({ case: label, passed: false, error: String(error), errors, spoken, screenshots });
        console.error(`FAIL ${label}: ${error.message}`);
      } finally { await context.close(); }
    }
  }
  await writeFile(`${output}/report.json`, JSON.stringify({
    description: 'Representative saved-state UI checks, not a complete new-game playthrough. Only fixture construction assigns initial progress and position; loaded scenarios use actual keyboard/touch, dialog, phone, search, choice and save UI.',
    passed: results.filter(result => result.passed).length, failed, results,
  }, null, 2));
} finally { await browser.close(); }
assert.equal(failed, 0, `${failed} later-life UI scenarios failed; see ${output}/report.json`);
