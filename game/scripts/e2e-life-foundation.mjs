import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url = gameplayUrl(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
const profiles = [
  { name: 'desktop', width: 1280, height: 800, hasTouch: false, fixture: 'story-v1', seed: 0, pauseMigrationWrite: true },
  { name: 'mobile', width: 390, height: 844, hasTouch: true, fixture: 'story-v2', seed: 1 },
  { name: 'narrow', width: 320, height: 568, hasTouch: true, fixture: 'story-v2', seed: 4 },
];
const readSaved = () => JSON.parse(localStorage.getItem('slg-map-save-v1'));
const saved = page => page.evaluate(readSaved);
const checkId = 'fixture.admission';
const errors = [];
let passed = 0;
const pass = (profile, description) => { passed++; console.log(`PASS ${profile}: ${description}`); };

async function talkToFixtureActor(page) {
  const faced = await page.evaluate(() => {
    const game = window.__slg.game;
    const area = game.world.areas.get('town-main');
    const target = area.interactions.find(item => item.eventKey === 'neighborhood.grandma');
    const sides = [
      { dx: 0, dy: -1, facing: 'down' }, { dx: 1, dy: 0, facing: 'left' },
      { dx: 0, dy: 1, facing: 'up' }, { dx: -1, dy: 0, facing: 'right' },
    ];
    for (const { dx, dy, facing } of sides) {
      const x = target.x + dx, y = target.y + dy;
      if (area.solid[y * area.width + x]) continue;
      game.player = { areaId: area.def.id, x: x * 16 + 8, y: y * 16 + 14, facing };
      if (game.facingInteraction()?.id === target.id) return true;
    }
    return false;
  });
  assert.equal(faced, true);
  await page.locator('#view').focus();
  await page.keyboard.press('KeyZ');
  await page.locator('#dialog:not([hidden])').waitFor();
  await page.keyboard.press('KeyZ');
  await page.locator('#life-choice').waitFor();
}

async function finishDialogue(page) {
  await page.locator('#view').focus();
  for (let i = 0; i < 10; i++) {
    if (await page.evaluate(() => !window.__slg.game.dialog)) break;
    await page.keyboard.press('KeyZ');
  }
  await page.locator('#dialog').waitFor({ state: 'hidden' });
}

async function waitForGame(page) {
  await page.waitForFunction(() => Boolean(window.__slg?.game && window.__slgStory));
  await page.evaluate(() => document.fonts.ready);
}

async function verifyViewport(locator, viewport) {
  const box = await locator.boundingBox();
  assert.ok(box);
  assert.ok(box.x >= 0 && box.y >= 0);
  assert.ok(box.x + box.width <= viewport.width && box.y + box.height <= viewport.height);
  assert.equal(await locator.evaluate(node => node.scrollWidth <= node.clientWidth + 1), true);
}

const seeds = [];
try {
  for (const profile of profiles) {
    const { width, height, hasTouch } = profile;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    try {
      const fixtureUrl = new URL(`../tests/fixtures/life-foundation/${profile.fixture}.json`, import.meta.url);
      const fixture = JSON.parse(await readFile(fixtureUrl, 'utf8'));
      await page.addInitScript(({ data, seed, pauseMigrationWrite }) => {
        const saveKey = 'slg-map-save-v1';
        if (localStorage.getItem(saveKey) === null) localStorage.setItem(saveKey, JSON.stringify(data));
        let blockPrimary = pauseMigrationWrite && !Number.isInteger(JSON.parse(localStorage.getItem(saveKey))?.life?.progress?.rollSeed);
        window.__resumeLifeSaveWrites = () => { blockPrimary = false; };
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (this === localStorage && key === saveKey && blockPrimary) {
            throw new DOMException('Temporary failure writing the active save', 'QuotaExceededError');
          }
          return write.call(this, key, value);
        };
        // Supply the seed through the same browser API to cover both outcomes without random test failures.
        const random = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = array => {
          if (!(array instanceof Uint32Array) || array.length !== 1) return random(array);
          array[0] = seed;
          return array;
        };
      }, { data: fixture, seed: profile.seed, pauseMigrationWrite: profile.pauseMigrationWrite });
      // Isolate the test scenario. Gameplay still uses the normal startup, map, choice panel and save store.
      await page.route('**/src/events/samples/childhood.ts*', route => route.fulfill({
        contentType: 'text/javascript',
        body: 'export { foundationDemoEvents as CHILDHOOD_SAMPLE_EVENTS } from "/tests/fixtures/life-foundation/demo-events.ts";',
      }));
      await page.goto(url);
      await waitForGame(page);
      const old = await saved(page);
      const recovering = profile.pauseMigrationWrite === true;
      const seed = recovering ? await page.evaluate(() => JSON.parse(localStorage.getItem('slg-map-save-v1.recovery-v1')).migration.seed)
        : old.life.progress.rollSeed;
      seeds.push(seed);
      assert.equal(seed, profile.seed);
      assert.equal(old.assets.moneyYen, fixture.assets.moneyYen);
      assert.equal(old.phone.owned, true);
      assert.equal(await page.evaluate(() => window.__slgStory.stage.id), 'high-school');
      if (recovering) assert.equal(old.life, undefined);
      else assert.equal(old.life.progress.checks.length, 0);
      assert.deepEqual(old.story.choices, fixture.story.choices);
      pass(profile.name, 'old story resumes with funds, phone, history and a reserved seed');

      await talkToFixtureActor(page);
      const minimap = page.locator('#minimap-button');
      await minimap.waitFor({ state: 'hidden' });
      if (hasTouch) {
        await verifyViewport(page.locator('#life-choice'), profile);
        if (shots) await page.screenshot({ path: join(shots, `foundation-normal-${profile.name}.png`) });
        pass(profile.name, 'ordinary choices remain reachable without the minimap over them');
      }
      const study = page.locator('.life-choice-option[data-choice-id="study"]');
      await (hasTouch ? study.tap() : study.click());
      const dialog = await page.evaluate(() => window.__slg.game.dialog.lines);
      assert.ok(dialog.includes('学力 +3（アオイと勉強会）'));
      await page.locator('#view').focus();
      await finishDialogue(page);
      await minimap.waitFor({ state: 'visible' });

      if (recovering) {
        assert.equal((await saved(page)).life, undefined);
        // Exercise the ordinary manual save without reloading the live state that just grew.
        await page.evaluate(() => window.__resumeLifeSaveWrites());
        await page.locator('#btn-save').click();
        await page.locator('#save-panel [data-save-action="save"]').click();
        assert.match(await page.locator('#save-panel .save-status').innerText(), /保存しました/);
        await page.locator('#save-panel .save-close').click();
        const recovered = await saved(page);
        assert.equal(recovered.life.progress.rollSeed, seed);
        assert.equal(recovered.life.progress.abilities.study, 3);
        assert.equal(recovered.life.progress.relationships['school.junior-high.classmate'].memories[0].id, 'study-together');
        assert.deepEqual(recovered.life.history, [{ eventId: 'fixture.prepare', choiceId: 'study' }]);
        pass(profile.name, 'the next manual save keeps the staged seed and progress made during the failed migration');
      }

      const launch = page.getByRole('button', { name: '能力と人間関係' });
      await (hasTouch ? launch.tap() : launch.click());
      const panel = page.getByRole('dialog', { name: '能力と人間関係' });
      await panel.waitFor();
      const details = await panel.innerText();
      assert.match(details, /学力\s+3/);
      assert.match(details, /アオイ\s+気軽に話せる/);
      assert.match(details, /アオイと勉強会/);
      await verifyViewport(panel, profile);
      if (shots && profile.name !== 'narrow') await page.screenshot({ path: join(shots, `foundation-profile-${profile.name}.png`) });
      await panel.getByRole('button', { name: '閉じる' }).click();
      pass(profile.name, 'abilities, reasoned growth, relationship level and memory fit');

      await talkToFixtureActor(page);
      const choicePanel = page.locator('#life-choice');
      const options = choicePanel.locator('.life-choice-option');
      assert.equal(await options.count(), 3);
      await minimap.waitFor({ state: 'hidden' });
      const unobscured = await options.first().evaluate(button => {
        const { right, top } = button.getBoundingClientRect();
        return document.elementFromPoint(right - 10, top + 20)?.closest('button') === button;
      });
      assert.equal(unobscured, true, 'the first option is in front and clickable');
      const before = await saved(page);
      const view = await choicePanel.innerText();
      assert.match(view, /所持金/);
      assert.match(view, /この出願の結果は、保存し直しても変わりません/);
      assert.match(view, /どの進路も同じ抽選を使います/);
      assert.match(view, /次の受験や募集の機会/);
      assert.match(await options.nth(0).innerText(), /成功率 64%/);
      assert.match(await options.nth(1).innerText(), /成功率 55%/);
      assert.match(view, /基本\s+45%/);
      assert.match(view, /学力\s+\+9 pt/);
      assert.match(view, /アオイと勉強会\s+\+5 pt/);
      assert.match(view, /学校案内を確認\s+\+5 pt/);
      await verifyViewport(choicePanel, profile);
      if (shots) await page.screenshot({ path: join(shots, `foundation-check-${profile.name}.png`) });
      pass(profile.name, 'the odds and their component values fit before choosing');

      const defer = choicePanel.locator('[data-choice-id="defer"]');
      await (hasTouch ? defer.tap() : defer.click());
      assert.deepEqual((await saved(page)).life, before.life);
      await finishDialogue(page);
      await talkToFixtureActor(page);
      pass(profile.name, 'returning to preparation leaves completion, effects and the result unset');

      // Read localStorage in the same JS task as the choice-click handler. No interval or pagehide can save first.
      const committed = await choicePanel.locator('[data-choice-id="apply"]').evaluate(button => {
        button.click();
        return JSON.parse(localStorage.getItem('slg-map-save-v1'));
      });
      const result = committed.life.progress.checks.find(check => check.id === checkId);
      assert.equal(committed.life.progress.rollSeed, seed);
      assert.equal(result.probability, 64);
      assert.equal(result.routeId, result.succeeded ? 'creative' : 'general');
      assert.equal(committed.life.progress.abilities.study, 4);
      assert.equal(await page.evaluate(() => window.__slg.game.dialog.lines[0]), '出願を受け付けました。');
      const bytes = await page.evaluate(() => localStorage.getItem('slg-map-save-v1'));
      await page.reload();
      await waitForGame(page);
      const restored = await saved(page);
      assert.deepEqual(restored.life.progress.checks, [result]);
      assert.equal(restored.life.progress.abilities.study, 4);
      assert.equal(restored.life.progress.rollSeed, seed);
      assert.equal(JSON.parse(bytes).life.progress.checks[0].routeId, result.routeId);
      pass(profile.name, 'the callback saved the result immediately and a reload keeps the same route and effects');

      if (!result.succeeded) {
        assert.equal(result.routeId, 'general');
        await talkToFixtureActor(page);
        assert.match(await choicePanel.innerText(), /普通科に進む/);
        await choicePanel.getByRole('button', { name: /次の募集に応募する/ }).click();
        const attempts = (await saved(page)).life.progress.checks;
        assert.deepEqual(attempts[0], result);
        assert.equal(attempts[1].attempt, 2);
        assert.equal(attempts[1].id, checkId);
        pass(profile.name, 'failure offers an alternate route and a separately saved official retry');
      }

      // Resume a finished story with the accumulated progress to exercise the real reflection panel.
      await page.evaluate(() => {
        const key = 'slg-map-save-v1';
        const data = JSON.parse(localStorage.getItem(key));
        data.story.phase = 'finished';
        localStorage.setItem(key, JSON.stringify(data));
      });
      await page.reload();
      await waitForGame(page);
      await page.locator('#btn-story-result').click();
      const reflection = page.locator('#story-result-content');
      assert.match(await reflection.innerText(), /学力 \+3（アオイと勉強会）/);
      assert.match(await reflection.innerText(), /アオイとの関係/);
      await page.locator('#story-result-tab-security').click();
      assert.doesNotMatch(await reflection.innerText(), /アオイとの関係/);
      pass(profile.name, 'the daily reflection shows growth and relationships alongside the saved choices');
    } finally { await context.close(); }
  }
  assert.equal(new Set(seeds).size, profiles.length);
  assert.deepEqual(errors, []);
  console.log(`${passed} checks passed; independent legacy browser profiles received distinct seeds`);
} finally { await browser.close(); }
