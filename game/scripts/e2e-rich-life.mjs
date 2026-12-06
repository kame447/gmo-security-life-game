import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const saveKey = 'slg-map-save-v1';
const browser = await chromium.launch();
const cases = [{ width: 1280, height: 800, gender: 'female' }, { width: 390, height: 844, gender: 'male' }];
const selectedCases = new Set(process.argv.slice(2));
const shouldRun = name => selectedCases.size === 0 || selectedCases.has(name);
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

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

async function walkSchool(page, touch, destination, targetEvent) {
  await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
  const route = await page.evaluate(async destination => {
    const { findPath } = await import('/src/world/path.ts');
    const { area, player } = window.__slg.game;
    const portal = area.def.portals.find(item => item.to.areaId === destination);
    const target = portal?.from ?? destination;
    const solid = area.solid.slice();
    for (const [index, other] of area.portalAt) if (other !== portal) solid[index] = 1;
    const start = { x: Math.floor(player.x / 16), y: Math.floor((player.y - 4) / 16) };
    return { path: findPath({ ...area, solid }, start, target), areaId: area.def.id };
  }, destination);
  assert.ok(route.path?.length, 'No school route to ' + JSON.stringify(destination));
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const position = () => page.evaluate(() => window.__slg.game.player);
  const withDirection = async (dir, move) => {
    const key = 'Arrow' + dir[0].toUpperCase() + dir.slice(1);
    if (cdp) {
      const button = await page.locator(`#touch [data-dir="${dir}"]`).boundingBox();
      assert.ok(button, 'School touch controls are visible');
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x: button.x + button.width / 2, y: button.y + button.height / 2 }],
      });
    } else await page.keyboard.down(key);
    try { await move(); }
    finally {
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.keyboard.up(key);
    }
  };
  try {
    await page.locator('#view').focus();
    for (let i = 1; i < route.path.length; i++) {
      const previous = route.path[i - 1];
      const axis = route.path[i].x === previous.x ? 'y' : 'x';
      const sign = Math.sign(route.path[i][axis] - previous[axis]);
      while (i + 1 < route.path.length && route.path[i + 1][axis] - route.path[i][axis] === sign) i++;
      const goal = route.path[i][axis] * 16 + (axis === 'x' ? 8 : 12);
      const mustEnter = i === route.path.length - 1 && typeof destination === 'string';
      for (let pulse = 0; pulse <= 50; pulse++) {
        const actual = await position();
        if (actual.areaId !== route.areaId) {
          assert.equal(actual.areaId, destination, 'Only the selected school doorway may trigger');
          await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
          return;
        }
        const delta = goal - actual[axis];
        if (!mustEnter && Math.abs(delta) <= 3) break;
        assert.ok(pulse < 50, 'School movement stalled: ' + JSON.stringify({ destination, actual, next: route.path[i] }));
        const positive = mustEnter ? sign > 0 : delta > 0;
        const dir = axis === 'x' ? (positive ? 'right' : 'left') : (positive ? 'down' : 'up');
        const duration = Math.max(24, Math.min(150, Math.abs(delta) / 72 * 1000 - 30));
        await withDirection(dir, () => page.waitForTimeout(duration));
      }
    }
    if (targetEvent) {
      // Hold until a game frame has turned the player toward the actual interaction.
      const facingTimeout = 4_000;
      try {
        await withDirection('up', () => page.waitForFunction(
          key => window.__slg.game.facingInteraction()?.eventKey === key, targetEvent, { timeout: facingTimeout },
        ));
      } catch (cause) {
        const player = await position();
        throw new Error(`Could not face ${targetEvent} after holding up once (limit ${facingTimeout} ms): ${JSON.stringify(player)}`, { cause });
      }
    }
  } finally { await cdp?.detach(); }
}

async function play(page, touch, gender) {
  const select = locator => touch ? locator.tap() : locator.click();
  const button = name => page.getByRole('button', { name, exact: true });
  const choices = page.locator('#life-choice');
  const cutscene = page.locator('#story-cutscene');
  const seenScenes = new Set();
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
        assert.ok(!seenScenes.has(id), `Repeated story clip ${id}`);
        seenScenes.add(id);
        assert.ok(await cutscene.locator('canvas').isVisible());
        await skipClip(cutscene);
        continue;
      }
      if (await page.locator('#story-guide').isVisible()) { await select(page.locator('#story-guide .story-guide-primary')); continue; }
      if (await page.locator('#story-cutscene').isVisible()) { await select(page.locator('[data-cutscene-skip]')); continue; }
      if (await choices.isVisible() || !(await page.locator('#dialog').isVisible())) return;
      await select(page.locator('#dialog'));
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
      const entrance = story.schoolEntranceTarget;
      return { stage: story.stage.id, phase: story.phase, step: story.currentStep, trigger, eventId: event?.id,
        schoolClassList: story.schoolClassListTarget?.eventKey,
        entranceTarget: entrance && 'eventKey' in entrance ? entrance.eventKey : undefined,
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
        await page.reload();
        await select(page.locator('#opening-menu [data-id="continue"]'));
        await page.waitForFunction(() => !!window.__slgStory && !window.__slg.renderer.stats.fading);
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
    const middleSchool = normal.stage === 'junior-high';
    const schoolPrefix = middleSchool ? 'school' : 'high-school';
    const classRoom = middleSchool ? 'school-classroom-interior' : 'high-school-interior';
    const platform = touch ? 'touch' : 'desktop';
    if (normal.schoolClassList) {
      const entrance = schoolPrefix + '-corridor-1f';
      const atFront = await page.evaluate(({ outdoor, entrance }) => {
        const game = window.__slg.game;
        const door = game.world.areas.get(outdoor).def.portals.find(portal => portal.to.areaId === entrance);
        return game.warp({ areaId: outdoor, x: door.from.x, y: door.from.y + 1, facing: 'up' });
      }, { outdoor: middleSchool ? 'town-main' : 'town-neighbor', entrance });
      assert.ok(atFront, 'Stand outside the school before walking through its door');
      await walkSchool(page, touch, entrance);
      await walkSchool(page, touch, { x: 12, y: 5 }, normal.schoolClassList);
      assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), normal.schoolClassList);
      await action();
      await page.locator('#dialog').filter({ hasText: 'クラス案内に自分の名前' }).waitFor();
      if (shots) await page.screenshot({ path: join(shots, `${platform}-${schoolPrefix}-class-list.png`) });
      await read();
      await walkSchool(page, touch, classRoom);
      assert.equal(await page.locator('#dialog').isVisible(), false, 'Entering the classroom must not start homeroom');
      continue;
    }
    if (normal.entranceTarget?.endsWith('.classroom.seat')) {
      await walkSchool(page, touch, { x: middleSchool ? 8 : 10, y: 10 }, normal.entranceTarget);
      assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), normal.entranceTarget);
      await action();
      await page.locator('#dialog').filter({ hasText: '自分の席に座った' }).waitFor();
      await read();
      await page.waitForFunction(() => window.__slgStory.schoolEntranceTarget?.eventKey?.endsWith('.gym.seat'));
      continue;
    }
    if (normal.entranceTarget?.endsWith('.gym.seat')) {
      const classroom = await page.evaluate(() => window.__slg.game.player.areaId);
      assert.equal(classroom, classRoom);
      assert.ok(!await page.evaluate(id => window.__slgStory.stepsDone.includes(id), normal.step.eventId));
      await walkSchool(page, touch, schoolPrefix + '-corridor-1f');
      await walkSchool(page, touch, schoolPrefix + '-gym-interior');
      assert.ok(!await page.evaluate(id => window.__slgStory.stepsDone.includes(id), normal.step.eventId));
      await walkSchool(page, touch, { x: 9, y: 9 }, normal.entranceTarget);
      const seat = await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey);
      assert.equal(seat, normal.entranceTarget);
      await action();
      const seated = page.locator('#dialog').filter({ hasText: '席に座った' });
      await seated.waitFor();
      await select(seated);
      const ceremonyFilm = page.locator('#story-cutscene[data-scene="entrance-ceremony"]');
      await page.waitForFunction(() => window.__slg.game.dialog?.speaker === '校長先生' ||
        !!document.querySelector('#story-cutscene[data-scene="entrance-ceremony"]:not([hidden])'));
      if (await page.locator('#story-cutscene').count()) {
        assert.ok(await ceremonyFilm.isVisible(), 'The available ceremony film must open after taking the gym seat');
      }
      if (await ceremonyFilm.isVisible()) {
        await ceremonyFilm.locator('.pixel-cutscene[data-shot="1"]').waitFor();
        if (shots) await page.screenshot({ path: join(shots, `${platform}-${schoolPrefix}-ceremony-film.png`) });
        await select(ceremonyFilm.locator('[data-cutscene-skip]'));
      }
      await page.locator('#dialog').filter({ hasText: '入学おめでとう' }).waitFor();
      assert.ok(!await page.evaluate(id => window.__slgStory.stepsDone.includes(id), normal.step.eventId));
      await read();
      await page.waitForFunction(() => window.__slgStory.schoolEntranceTarget?.hint?.startsWith('教室に戻って'));
      await select(page.locator('#btn-save'));
      await page.reload();
      await select(page.locator('#opening-menu [data-id="continue"]'));
      await page.waitForFunction(() => window.__slgStory?.schoolEntranceTarget?.hint?.startsWith('教室に戻って'));
      if (touch && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await select(page.locator('#btn-touch'));
      assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), schoolPrefix + '-gym-interior');
      await walkSchool(page, touch, schoolPrefix + '-corridor-1f');
      await walkSchool(page, touch, classRoom);
      continue;
    }
    if (normal.entranceTarget === 'school.classmate' || normal.entranceTarget === 'school.high.friend') {
      const entranceId = normal.step.eventId;
      const current = await page.evaluate(() => window.__slg.game.player.areaId);
      assert.equal(current, classRoom);
      await walkSchool(page, touch, { x: middleSchool ? 12 : 7, y: 7 }, normal.entranceTarget);
      assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), normal.entranceTarget);
      await action();
      assert.equal(await page.evaluate(() => window.__slg.game.dialog?.speaker), 'アオイ');
      if (shots) await page.screenshot({ path: join(shots, `${platform}-${schoolPrefix}-classmates.png`) });
      await read();
      assert.ok(await page.evaluate(id => window.__slgStory.stepsDone.includes(id), entranceId));
      assert.equal(await page.evaluate(() => window.__slgStory.awaitingClubDay), false);
      continue;
    }
    if (await page.evaluate(() => window.__slgStory.awaitingClubDay)) {
      await talk('home.bed', ['home-family-2f']);
      await select(page.locator('#dialog').filter({ hasText: '入学式の一日が終わった' }));
      await page.locator('#story-guide').getByText('入学式の翌朝', { exact: true }).waitFor();
      continue;
    }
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
