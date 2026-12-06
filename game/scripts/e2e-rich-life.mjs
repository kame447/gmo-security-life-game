import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const saveKey = 'slg-map-save-v1';
const browser = await chromium.launch();
const cases = [{ width: 1280, height: 800, gender: 'female' }, { width: 390, height: 844, gender: 'male' }];
const selectedCases = new Set(process.argv.slice(2));
const shouldRun = name => selectedCases.size === 0 || selectedCases.has(name);

async function frame(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function face(page, eventKey, areaIds) {
  // Only movement is assisted. The real action prompt and interactions still handle the selected target.
  assert.ok(await page.evaluate(async ({ eventKey, areaIds }) => {
    const { crossingContains, getCrossings } = await import('/src/town-train/crossings.ts');
    const game = window.__slg.game;
    for (const area of game.world.areas.values()) {
      if (areaIds && !areaIds.includes(area.def.id)) continue;
      const actor = area.interactions.find(item => item.eventKey === eventKey);
      if (!actor) continue;
      const crossings = getCrossings(area);
      for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
        if (area.solid[y * area.width + x] || area.portalAt.has(y * area.width + x)) continue;
        if (crossings.some(crossing => crossingContains(crossing, x * 16 + 8, y * 16 + 15))) continue;
        for (const facing of ['up', 'right', 'down', 'left']) {
          game.player = { areaId: area.def.id, x: x * 16 + 8, y: y * 16 + 15, facing };
          if (game.facingInteraction()?.id === actor.id) return true;
        }
      }
    }
    return false;
  }, { eventKey, areaIds }), `Could not face ${eventKey}`);
}

async function play(page, touch, gender) {
  const select = locator => touch ? locator.tap() : locator.click();
  const button = name => page.getByRole('button', { name, exact: true });
  const choices = page.locator('#life-choice');
  const cutscene = page.locator('#story-cutscene');
  const seenScenes = new Set();
  async function resume() {
    await page.reload();
    await select(page.locator('#opening-menu [data-id="continue"]'));
    await page.waitForFunction(() => !!window.__slgStory && !window.__slg.renderer.stats.fading);
  }
  async function skipClip(root) {
    const skip = root.locator('[data-cutscene-skip]');
    if (touch) await skip.tap();
    else { await skip.focus(); await page.keyboard.press('Escape'); }
    await skip.waitFor({ state: 'hidden' });
  }
  const action = async () => {
    if (touch) await select(page.locator('#touch [data-act]'));
    else { await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
  };
  const talk = async (key, areas) => { await face(page, key, areas); await action(); };
  const read = async () => {
    for (let lines = 0; lines < 35; lines++) {
      await frame(page);
      if (await cutscene.isVisible()) {
        const id = await cutscene.getAttribute('data-scene');
        const tested = ['class-lesson', 'university-lecture', 'first-workday'].includes(id);
        if (tested) {
          assert.ok(!seenScenes.has(id), `Repeated story clip ${id}`);
          seenScenes.add(id);
        }
        assert.ok(await cutscene.locator('canvas').isVisible());
        if (id === 'class-lesson') {
          await resume();
          assert.equal(await page.evaluate(() => window.__slgStory.save().choices['story.jh.club']), undefined);
          // The player is still facing the teacher after the game's own page-hide save.
          await action();
          await cutscene.waitFor();
          assert.equal(await cutscene.getAttribute('data-scene'), id);
        }
        await skipClip(cutscene);
        continue;
      }
      if (await page.locator('#story-guide').isVisible()) { await select(page.locator('#story-guide .story-guide-primary')); continue; }
      if (await choices.isVisible() || !(await page.locator('#dialog').isVisible())) return;
      if (touch) await select(page.locator('#dialog'));
      else await action();
    }
    throw new Error('Dialogue did not finish');
  };

  await page.goto(base.href);
  await select(page.locator('#opening-menu [data-id="new"]'));
  const create = page.locator('#character-create');
  await select(create.getByRole('radio', { name: gender === 'female' ? '女の子' : '男の子' }));
  await select(button('つぎへ'));
  await select(create.getByRole('radio', { name: '好奇心旺盛' }));
  await select(button('つぎへ'));
  await select(button('この主人公ではじめる'));
  await page.waitForFunction(() => !!window.__slgStory && !window.__slg.renderer.stats.fading);
  if (touch && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await select(page.locator('#btn-touch'));
  assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).life.profile, saveKey), { gender, personality: 'curious' });
  assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), 'home-family-2f');
  await read();
  await talk('home.mother'); await read();
  await talk('home.father');
  assert.ok(await page.evaluate(() => window.__slg.game.dialog?.lines.length));
  await read();
  for (const key of ['school.route', 'park.friend', 'station.staff']) { await talk(key); await read(); }
  await talk('shopping.konbini.clerk');
  const notebook = page.locator('.shop-product').filter({ hasText: 'ノート' });
  await select(notebook);
  // Touch opens confirmation on the first tap; mouse selection retains its preview.
  if (!touch && !await page.locator('#shop-checkout').isVisible()) await select(notebook);
  await page.locator('#shop-checkout').waitFor({ state: 'visible' });
  await select(page.locator('#shop-confirm'));
  await select(page.locator('#shop-exit'));
  await page.waitForFunction(() => window.__slgStory.phase === 'return-home');
  await read();
  await talk('home.mother'); await read();
  await select(page.locator('#btn-phone'));
  // Keep the original scenario while explicitly deferring the new first-use PIN dialog.
  await page.locator('[data-phone-pin="setup"]').waitFor();
  await select(page.locator('[data-pin-later]'));
  await select(page.locator('[data-app="web"]'));
  await page.locator('.phone-web-input').fill('自転車');
  await page.locator('.phone-web-input').press('Enter');
  await select(page.locator('[data-web-result="https://hayate-cycle.example/bicycle"]'));
  await select(page.locator('.phone-web-order-start'));
  await select(page.locator('.phone-web-order-confirm'));
  await select(page.locator('#phone-close'));

  const stages = new Set();
  let normal;
  for (let operation = 0; operation < 550; operation++) {
    await read();
    normal = await page.evaluate(async () => {
      const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
      const { experienceWindowOpen } = await import('/src/story/experience/registry.ts');
      const story = window.__slgStory, life = story.lifeEvents;
      const existing = STORY_EXPERIENCES.scenes.filter(entry => experienceWindowOpen(entry.at, story.experiencePosition, life.state) &&
        life.meetsConditions(entry.scene.event.id) && !life.state.experienced(entry.scene.event.id));
      const trigger = (existing.find(entry => entry.mode === 'required') ?? existing.find(entry => entry.mode === 'preparation'))?.scene.trigger;
      const event = life.pending?.event;
      const ordinary = event?.choices?.filter(item => !item.defer) ?? [];
      const preferred = { 'story.advance': 'go', 'story.jh.admissions.next-opportunity': 'retry', 'story.hs.career-review': 'alternate',
        'story.univ.living': 'commute', 'story.work.usb': 'report' }[event?.id];
      return { stage: story.stage.id, phase: story.phase, step: story.currentStep, trigger, eventId: event?.id,
        choice: ordinary.find(item => item.id === preferred)?.id ?? ordinary.find(item => item.score?.judgment === 'safe')?.id ?? ordinary[0]?.id };
    });
    if (normal.phase === 'finished') break;
    if (normal.phase !== 'return-home' && !stages.has(normal.stage)) {
      stages.add(normal.stage);
      console.log(`${touch ? 'mobile' : 'desktop'}: entered ${normal.stage}`);
    }
    if (normal.eventId && await choices.isVisible()) {
      if (normal.eventId === 'story.optional.jh.park-project') {
        // Exercise both actual plans. The generic first-enabled-button fallback
        // would otherwise select the deferral indefinitely.
        const route = touch ? 'organize' : 'map';
        await select(choices.locator(`[data-park-route="${route}"]`));
        const items = route === 'map' ? ['川沿いの道', 'ベンチ'] : ['お絵描き', '鬼ごっこ', 'ひと休み'];
        for (const item of items) await select(choices.locator(`[data-park-item="${item}"]`));
        await select(choices.locator(`[data-choice-id="${route}"]`));
      } else if (normal.eventId === 'story.jh.club') {
        const clubState = () => page.evaluate(() => {
          const s = window.__slgStory;
          return { choice: s.save().choices['story.jh.club'], life: s.lifeEvents.state.toJSON() };
        });
        const before = await clubState();
        const trialResult = { soccer: 'ゴール', basketball: 'ネットを通った', drawing: '完成', music: '一曲' };
        for (const [kind, result] of Object.entries(trialResult)) {
          await select(choices.locator(`[data-club-trial="${kind}"]`));
          const clip = choices.locator('.pixel-cutscene');
          assert.ok(await clip.locator('canvas').isVisible());
          if (kind === (touch ? 'music' : 'soccer')) await clip.waitFor({ state: 'hidden' });
          else await skipClip(clip);
          assert.match(await choices.getByRole('status').innerText(), new RegExp(result));
        }
        assert.deepEqual(await clubState(), before);
        const club = touch ? 'culture' : 'sports';
        await select(choices.locator(`[data-choice-id="${club}"]`));
        await read();
        assert.equal((await clubState()).choice, club);
        await resume();
        assert.equal((await clubState()).choice, club);
        assert.equal(await cutscene.isVisible(), false);
      } else if (normal.eventId === 'story.jh.first-account') {
        await select(choices.locator('[data-choice-id="friend-play"]'));
      } else if (normal.eventId === 'story.jh.app-permission') {
        await select(choices.locator('[data-permission-mode="allow"]'));
        await select(choices.locator('[data-permission-mode="deny"]'));
        assert.equal(await choices.locator('[data-permission-mode="deny"]').getAttribute('aria-pressed'), 'true');
        await select(choices.locator('[data-permission-preview]'));
        for (const number of [1, 2, 3]) await select(choices.locator(`[data-permission-tile="${number}"]`));
        assert.match(await choices.locator('[data-permission-puzzle]').innerText(), /クリア/);
        await select(choices.locator('[data-choice-id="deny"]'));
      } else if (normal.eventId === 'story.univ.shared-pc') {
        for (const service of ['メール', 'SNS']) {
          await select(button(`${service}のメニュー`)); await select(button(`${service}からログアウト`));
        }
        await select(button('ブラウザを閉じて席を譲る'));
      } else if (normal.eventId === 'story.univ.captcha') {
        await select(button('空席案内を開く'));
        await select(button('販売元を確かめる'));
        await select(button('公式の販売窓口を開く'));
        await select(button('この窓口で購入へ進む'));
      } else if (normal.eventId === 'story.work.account-sale') {
        await select(button('届いたメッセージを開く'));
        await select(button('社内ポータルを開く'));
        await select(button('登録済みの人事窓口に問い合わせる'));
      } else if (normal.eventId === 'story.univ.free-wifi') {
        await select(button('Wi-Fiを切り、いつもの銀行アプリを開く'));
      } else if (normal.eventId === 'story.hs.photo') {
        await select(page.locator('[data-region="name-tag"]')); await select(page.locator('[data-region="gate-sign"]'));
        await page.getByLabel('公開範囲').selectOption('friends'); await select(button('投稿する'));
      } else if (normal.eventId === 'story.hs.sns-profile') {
        await select(button('プロフィールを保存'));
      } else {
        if (['story.hs.career', 'story.hs.career-retry'].includes(normal.eventId)) {
          await select(page.locator('[data-career-route="university"]'));
        }
        const target = choices.locator(`[data-choice-id="${normal.choice}"]`);
        const available = await target.isVisible() && await target.isEnabled();
        const option = available ? target : choices.locator('button[data-choice-id]:visible:enabled').first();
        assert.ok(await option.isVisible(), `${normal.eventId}: no visible choice for ${normal.choice}\n${await choices.innerText()}`);
        await select(option);
        const confirm = choices.locator("[data-career-confirm]");
        if (await confirm.isVisible()) await select(confirm);
      }
      continue;
    }
    if (normal.eventId || await page.locator('#dialog').isVisible() || await page.locator('#story-guide').isVisible()) continue;
    if (await page.evaluate(() => window.__slgStory.needsClassCheck)) { await talk('school.class-list'); continue; }
    if (await page.evaluate(() => window.__slgStory.awaitingClubDay)) { await talk('home.bed', ['home-family-2f']); continue; }
    if (normal.step?.eventId === 'story.jh.club' && await page.evaluate(() => window.__slgStory.save().clubDayReady)) { await talk('school.teacher'); continue; }
    if (normal.phase === 'milestone') { await talk('home.bed'); continue; }
    if (normal.trigger?.type === 'interact') { await talk(normal.trigger.eventKey, normal.trigger.areaIds); continue; }
    if (normal.trigger) {
      assert.ok(await page.evaluate(({ type, target }) => {
        const phone = window.__slg.game.phone;
        phone.open(); phone.launch(type === 'chat' ? 'messages' : type);
        const displayed = type === 'web' ? phone.webOpen(target) : type === 'mail' ? phone.openMail(target) : phone.openChatThread(target);
        phone.close(); return displayed;
      }, normal.trigger), `Could not display ${normal.trigger.target} in ${normal.step?.eventId}`);
    } else {
      // Use the actual story clock to shorten existing waiting steps. Never change saved story state.
      await page.evaluate(() => {
        const story = window.__slgStory, game = window.__slg.game, trigger = story.currentStep?.trigger;
        if (trigger?.kind === 'place' && !trigger.place.areaIds.includes(game.player.areaId)) {
          const area = game.world.areas.get(trigger.place.areaIds[0]);
          const cell = area.solid.findIndex((solid, i) => !solid && !area.portalAt.has(i) && i % area.width > 0 && i % area.width < area.width - 1);
          if (cell >= 0) game.warp({ areaId: area.def.id, x: cell % area.width, y: Math.floor(cell / area.width), facing: 'down' });
        }
        if (!game.dialog && !story.lifeEvents.pending) story.tick(30, true);
      });
    }
  }
  assert.equal(normal?.phase, 'finished', JSON.stringify(normal));
  assert.deepEqual([...seenScenes], ['class-lesson', 'university-lecture', 'first-workday']);
  assert.deepEqual([...stages], ['junior-high', 'high-school', 'university', 'work', 'later']);
  await page.locator('#story-result').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).life.profile.gender, saveKey), gender);
  const parkHistory = await page.evaluate(key => {
    const { story } = JSON.parse(localStorage.getItem(key));
    return {
      project: story.choices['story.optional.jh.park-project'],
      map: story.choices['story.optional.hs.park-map'],
      guide: story.choices['story.optional.hs.park-guide'],
    };
  }, saveKey);
  assert.equal(parkHistory.project, touch ? 'organize' : 'map');
  assert.ok(touch ? parkHistory.guide && !parkHistory.map : parkHistory.map && !parkHistory.guide,
    'Expected only the corresponding high-school park follow-up: ' + JSON.stringify(parkHistory));
}

async function resumeLegacy(page) {
  await page.goto(new URL('/review.html', base).href);
  await page.evaluate(async key => {
    const { createReviewSave } = await import('/src/app/local-review-fixtures.ts');
    const { buildWorld } = await import('/src/world/index.ts');
    const old = createReviewSave(buildWorld(), 'junior-high');
    old.story.phase = 'stage';
    old.story.choices = { 'story.jh.career': 'academic', 'story.jh.exam': 'stuck' };
    delete old.life;
    localStorage.setItem(key, JSON.stringify(old));
  }, saveKey);
  await page.goto(base.href);
  await page.locator('#opening-menu [data-id="continue"]').click();
  await page.waitForFunction(() => window.__slgStory?.phase === 'milestone');
  const resumed = await page.evaluate(() => ({ choice: window.__slgStory.choices['story.jh.exam'],
    checks: window.__slgStory.lifeEvents.state.toJSON().progress.checks.length,
    ticket: window.__slg.game.assets.quantity('exam-ticket') }));
  assert.deepEqual(resumed, { choice: 'stuck', checks: 0, ticket: 0 });
  assert.equal(await page.locator('#character-create').isVisible(), false);
  console.log('PASS legacy v2 save resumes after the original exam');
}

try {
  for (const { width, height, gender } of cases) {
    const touch = width < 500;
    if (!shouldRun(touch ? 'mobile' : 'desktop')) continue;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await play(page, touch, gender);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}×${height}: character creation, father, prologue, every era and reflection`);
    } finally { await context.close(); }
  }
  if (shouldRun('legacy')) {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    try { await resumeLegacy(await context.newPage()); } finally { await context.close(); }
  }
} finally { await browser.close(); }
