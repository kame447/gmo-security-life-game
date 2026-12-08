import { gameplayUrl } from './lib/gameplay-url.mjs';
// 人生イベント（選択肢つきの会話）の実画面での確認。開発サーバーが SLG_URL で起動している前提。
// 位置合わせだけはデバッグ用の window.__slg で行い、会話・選択は実際のキー／クリック／タップで操作する。
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const url = process.env.SLG_URL || 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const errors = [];

async function openPage(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(gameplayUrl(url));
  await page.waitForFunction(() => !!window.__slg?.game);
  await page.locator('#view').focus();
  return page;
}

const shot = async (page, name) => {
  if (shots) { await page.waitForTimeout(100); await page.screenshot({ path: `${shots}/${name}.png` }); }
};
const dialogText = page => page.evaluate(() => {
  const d = window.__slg.game.dialog;
  return d ? d.lines[d.index] : null;
});
const player = page => page.evaluate(() => ({ ...window.__slg.game.player }));
const choice = page => page.locator('#life-choice');

/** Stand on a free tile next to the interaction, facing it. */
async function standNextTo(page, areaId, interactionId) {
  const ok = await page.evaluate(async ({ areaId, interactionId }) => {
    const { canStand } = await import('/src/map/explorer.ts');
    const game = window.__slg.game;
    const area = game.world.areas.get(areaId);
    const item = area.interactions.find(i => i.id === interactionId);
    for (const [dx, dy, facing] of [[0, 1, 'up'], [0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left']]) {
      const x = (item.x + dx) * 16 + 8, y = (item.y + dy) * 16 + 14;
      if (canStand(area, x, y)) { game.player = { areaId, x, y, facing }; return true; }
    }
    return false;
  }, { areaId, interactionId });
  assert.ok(ok, `No free tile next to ${interactionId}`);
  await page.waitForFunction(id => window.__slg.game.facingInteraction()?.id === id, interactionId);
}

/** Press a key until the dialog closes (at most `limit` times). */
async function finishDialog(page, key = 'Space', limit = 10) {
  for (let i = 0; i < limit && await dialogText(page) !== null; i++) await page.keyboard.press(key);
  assert.equal(await dialogText(page), null, 'dialog should close');
}

async function check(name, fn) {
  await fn();
  console.log(`PASS ${name}`);
}

const cutsceneCases = [
  { scene: null, eventId: 'story.jh.club', stageIndex: 0, areaId: 'school-classroom-interior', actor: 'school-teacher', seat: 'school-classroom-interior-own-seat' },
  { scene: 'first-workday', eventId: 'story.work.first-day', stageIndex: 3, areaId: 'office-interior', actor: 'office-mentor' },
];

async function cutsceneFixtures(page) {
  return page.evaluate(async cases => {
    const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
    const { STORY_EXPERIENCES: { layout } } = await import('/src/story/experience/integration.ts');
    return cases.map(({ eventId, stageIndex }) => {
      const save = window.__slg.game.serialize();
      const stage = layout.stages[stageIndex];
      const at = stage.steps.findIndex(step => step.eventId === eventId);
      if (at < 0) throw new Error('Missing story step ' + eventId);
      save.story = {
        ...newStoryState(EXPERIENCE_STEP_LAYOUT, layout), phase: 'stage', stageIndex, bikeChoice: 'site-a',
        stepsDone: stage.steps.slice(0, at).map(step => step.eventId),
        ...(stageIndex === 0 ? { schoolOnboarding: true, classConfirmed: true, clubDayReady: true } : {}),
      };
      return { cookies: [], origins: [{ origin: location.origin,
        localStorage: [{ name: 'slg-map-save-v1', value: JSON.stringify(save) }] }] };
    });
  }, cutsceneCases);
}

async function readCutsceneDialogue(page, select) {
  for (let i = 0; i < 16; i++) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const guide = page.locator('#story-guide .story-guide-primary');
    if (await guide.isVisible()) await select(guide);
    else if (await choice(page).isVisible() || await dialogText(page) === null) return;
    else await select(page.locator('#dialog'));
  }
  throw new Error('Story dialogue did not finish');
}

async function checkStoryCutscene(settings, scenario, storageState) {
  const { viewport, hasTouch } = settings;
  const { scene, eventId, areaId, actor } = scenario;
  const club = eventId === 'story.jh.club';
  const page = await openPage({ ...settings, reducedMotion: 'reduce', storageState });
  const select = button => hasTouch ? button.tap() : button.click();
  const act = () => hasTouch ? select(page.locator('#touch [data-act]')) : page.keyboard.press('KeyZ');
  const cutscene = page.locator('#story-cutscene');
  const storyState = () => page.evaluate(id => {
    const story = window.__slgStory;
    const life = story.lifeEvents.state;
    return { choice: story.save().choices[id], life: life.toJSON(), times: life.history.filter(entry => entry.eventId === id).length };
  }, eventId);
  async function enableTouch() {
    if (hasTouch && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) {
      await select(page.locator('#btn-touch'));
    }
  }
  async function skip(view) {
    const button = view.locator('[data-cutscene-skip]');
    const box = await button.boundingBox();
    assert.ok(box && box.height >= 44 && box.x >= 0 && box.x + box.width <= viewport.width &&
      box.y >= 0 && box.y + box.height <= viewport.height);
    if (hasTouch) await select(button);
    else { await button.focus(); await page.keyboard.press('Escape'); }
    await button.waitFor({ state: 'hidden' });
  }
  async function startCutscene() {
    // The club announcement starts by itself in the classroom after the lesson; no teacher interaction is needed.
    if (scene) await act();
    if (!scene) {
      await page.locator('#dialog').waitFor({ state: 'visible' });
      assert.equal(await cutscene.isVisible(), false, 'club orientation must not play a lesson movie');
      return;
    }
    await cutscene.waitFor();
    assert.equal(await cutscene.getAttribute('data-scene'), scene);
    assert.ok(await cutscene.locator('canvas').isVisible());
  }
  try {
    await enableTouch();
    if (club) {
      // The morning lesson comes first: sit at the own desk with a real key press / tap, then the film plays.
      await standNextTo(page, areaId, scenario.seat);
      await act();
      await page.locator('#dialog').waitFor({ state: 'visible' });
      assert.match(await dialogText(page), /自分の席に座った/);
      for (let i = 0; i < 6 && !await cutscene.isVisible(); i++) {
        if (hasTouch) await select(page.locator('#dialog')); else await act();
        await page.waitForTimeout(200);
      }
      await cutscene.waitFor();
      assert.equal(await cutscene.getAttribute('data-scene'), 'class-lesson');
      assert.ok(await cutscene.locator('canvas').isVisible());
      await skip(cutscene);
      await page.reload();
      await page.waitForFunction(() => !!window.__slgStory);
      await enableTouch();
      assert.equal((await storyState()).choice, undefined);
      assert.equal(await cutscene.isVisible(), false, 'the lesson film must not replay after a reload');
      await page.locator('#view').focus();
    } else {
      await standNextTo(page, areaId, actor);
      await startCutscene();
    }
    if (scene) await skip(cutscene);
    await readCutsceneDialogue(page, select);
    await choice(page).waitFor();
    const before = await storyState();
    if (club) {
      const overview = choice(page).locator('.club-overview');
      assert.deepEqual(await overview.locator('[data-club-choice]').evaluateAll(nodes => nodes.map(n => n.dataset.clubChoice)),
        ['soccer', 'basketball', 'drawing', 'music', 'none']);
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains('club-visit')), true);
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      assert.equal(await overview.isVisible(), true);
      assert.deepEqual(await storyState(), before);
      const results = { soccer: 'ゴール', basketball: 'ネットを通った', drawing: '完成', music: '一曲' };
      for (const [trial, result] of Object.entries(results)) {
        await select(choice(page).locator(`[data-club-trial="${trial}"]`));
        const clip = choice(page).locator('.pixel-cutscene');
        assert.ok(await clip.locator('canvas').isVisible());
        if (trial === (hasTouch ? 'music' : 'soccer')) {
          for (let shot = 0; shot < 3; shot++) {
            assert.equal(await clip.getAttribute('data-shot'), String(shot));
            const next = clip.locator('[data-cutscene-next]');
            assert.equal(await next.textContent(), shot === 2 ? 'とじる' : 'つぎへ ▶');
            await select(next);
          }
          await clip.waitFor({ state: 'hidden' });
        }
        else if (trial === 'basketball') {
          const box = await clip.locator('[data-cutscene-skip]').boundingBox();
          assert.ok(box);
          const x = box.x + box.width / 2, y = box.y + box.height / 2;
          const press = () => hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
          await shot(page, `club-skip-before-${viewport.width}`);
          await press();
          for (let i = 0; i < 6; i++) await press();
          assert.ok(await overview.isVisible());
          assert.ok(!await choice(page).locator('.club-confirmation').isVisible());
          assert.deepEqual(await storyState(), before);
          await shot(page, `club-skip-after-${viewport.width}`);
        } else await skip(clip);
        assert.match(await choice(page).getByRole('status').innerText(), new RegExp(result));
      }
      assert.deepEqual(await storyState(), before);
      await page.keyboard.press('Enter');
      assert.equal(await overview.isVisible(), true);
      await select(overview.locator('[data-club-choice="none"]'));
      const confirm = choice(page).locator('.club-confirmation');
      assert.equal(await confirm.isVisible(), true);
      assert.match(await confirm.innerText(), /部活に入らず/);
      await page.keyboard.press('Enter');
      assert.deepEqual(await storyState(), before);
      await select(confirm.locator('[data-club-cancel]'));
      assert.equal(await overview.isVisible(), true);
      assert.deepEqual(await storyState(), before);
    }
    const answer = club ? (hasTouch ? 'music' : 'soccer') : 'ask';
    if (club) {
      await select(choice(page).locator(`[data-club-choice="${answer}"]`));
      const confirm = choice(page).locator('.club-confirmation');
      assert.equal(await confirm.isVisible(), true);
      assert.deepEqual(await storyState(), before);
      await select(confirm.locator('[data-club-confirm]'));
    } else await select(choice(page).locator(`[data-choice-id="${answer}"]`));
    await choice(page).waitFor({ state: 'hidden' });
    await readCutsceneDialogue(page, select);
    const after = await storyState();
    assert.equal(after.choice, answer);
    assert.equal(after.times, 1);
    await select(page.locator('#btn-save'));
    await select(page.locator('#save-panel [data-save-action="title"]'));
    await select(page.locator('#opening-menu [data-id="continue"]'));
    await page.waitForFunction(() => !!window.__slgStory);
    assert.deepEqual(await storyState(), after);
    assert.equal(await cutscene.isVisible(), false);
  } finally {
    await page.context().close();
  }
}

try {
  const page = await openPage({ viewport: { width: 1280, height: 800 } });
  // Keep story fixtures independent of the positions and encounters in the sample checks.
  const fixtures = await cutsceneFixtures(page);
  const home = 'home-family-interior';

  await check('security sample: intro → choices → result, with movement and dialog advance blocked', async () => {
    await standNextTo(page, home, 'home-tablet');
    await page.keyboard.press('Space');
    assert.match(await dialogText(page), /画面が切り替わった/);
    assert.equal(await choice(page).isHidden(), true, 'no choices during the intro');
    await page.keyboard.press('Space');
    assert.match(await dialogText(page), /おめでとう/);
    await page.keyboard.press('Space');
    await choice(page).waitFor({ state: 'visible' });
    assert.equal(await dialogText(page), 'どうする？');
    assert.deepEqual(await choice(page).locator('button').allTextContents(), ['お母さんに聞く', 'タップしてみる', '閉じて動画を見る']);
    assert.equal(await choice(page).locator('[aria-current="true"]').textContent(), 'お母さんに聞く');
    await shot(page, 'tablet-choices');

    // Arrow keys move the cursor (once per press) and must not walk.
    const before = await player(page);
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(200);
    await page.keyboard.up('ArrowDown');
    assert.deepEqual(await player(page), before, 'choosing blocks movement');
    assert.equal(await choice(page).locator('[aria-current="true"]').textContent(), 'タップしてみる');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    assert.equal(await choice(page).locator('[aria-current="true"]').textContent(), '閉じて動画を見る', 'cursor wraps');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');

    // Clicking the dialog box or the map button must not skip the choice.
    await page.locator('#dialog').click();
    assert.equal(await page.locator('#minimap-button').isDisabled(), true, 'map cannot open while choosing');
    assert.equal(await choice(page).isVisible(), true, 'choices stay open');
    assert.equal(await dialogText(page), 'どうする？');
    assert.equal(await page.locator('#btn-avatar').isDisabled(), true);

    await page.keyboard.press('Space');
    await choice(page).waitFor({ state: 'hidden' });
    assert.match(await dialogText(page), /名前と住所/);
    await shot(page, 'tablet-result');
    await finishDialog(page);
  });

  await check('a past choice changes what mother says later', async () => {
    await standNextTo(page, home, 'home-mother');
    await page.keyboard.press('KeyZ');
    assert.match(await dialogText(page), /タブレット/);
    await finishDialog(page, 'KeyZ');
  });

  await check('an experienced event falls back to the default lines', async () => {
    await standNextTo(page, home, 'home-tablet');
    await page.keyboard.press('Enter');
    assert.equal(await dialogText(page), '家族で使うタブレットだ。次は何を見ようかな。');
    await finishDialog(page, 'Enter');
    assert.equal(await choice(page).isHidden(), true);
  });

  await check('daily sample: choose with the mouse', async () => {
    await standNextTo(page, 'town-main', 'park-friend');
    await page.keyboard.press('Space');
    assert.match(await dialogText(page), /一緒に遊ぼう/);
    await page.keyboard.press('Space');
    await choice(page).waitFor({ state: 'visible' });
    await choice(page).getByRole('button', { name: '砂場でお城作り' }).click();
    await choice(page).waitFor({ state: 'hidden' });
    assert.match(await dialogText(page), /お城/);
    await finishDialog(page);
    // Back to exploring: walking works again.
    const before = await player(page);
    await page.keyboard.down('ArrowDown');
    await page.waitForFunction(y => window.__slg.game.player.y !== y, before.y, { timeout: 3000 }).catch(() => {});
    await page.keyboard.up('ArrowDown');
    const after = await player(page);
    assert.ok(after.y !== before.y || after.facing === 'down', 'player can move after the event');
  });

  const phone = await openPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await check('phone width: choices fit on screen, avoid the dialog, and work by tap', async () => {
    await standNextTo(phone, 'home-family-interior', 'home-tablet');
    for (let i = 0; i < 3; i++) await phone.keyboard.press('Space');
    await choice(phone).waitFor({ state: 'visible' });
    const box = await choice(phone).boundingBox();
    const dialog = await phone.locator('#dialog').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390 && box.y >= 0, 'inside the viewport');
    assert.ok(box.y + box.height <= dialog.y, 'above the dialog box');
    for (const b of await choice(phone).locator('button').all()) assert.ok((await b.boundingBox()).height >= 40, 'tap target');
    await shot(phone, 'phone-choices');
  });

  await check('reset while choosing cancels without recording, so the event can happen again', async () => {
    await phone.locator('#btn-reset').click();
    await choice(phone).waitFor({ state: 'hidden' });
    assert.equal(await dialogText(phone), null);
    await standNextTo(phone, 'home-family-interior', 'home-tablet');
    for (let i = 0; i < 3; i++) await phone.keyboard.press('Space');
    await choice(phone).waitFor({ state: 'visible' });
    await choice(phone).getByRole('button', { name: 'お母さんに聞く' }).tap();
    assert.match(await dialogText(phone), /だまそうとする広告/);
    await finishDialog(phone);
  });


  await page.context().close();
  await phone.context().close();

  for (const settings of [
    { viewport: { width: 1280, height: 800 }, hasTouch: false },
    { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  ]) {
    for (const [index, scenario] of cutsceneCases.entries()) {
      await check(`${settings.viewport.width}px: ${scenario.scene ?? 'club orientation'} playback, skip and save resume`,
        () => checkStoryCutscene(settings, scenario, fixtures[index]));
    }
  }

  assert.deepEqual(errors, [], 'no page errors');
  console.log('PASS no page errors');
} finally {
  await browser.close();
}
