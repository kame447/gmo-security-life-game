import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { useGameRegistrationFixture } from './lib/game-registration-fixture.mjs';

// Representative interaction checks, not a full-school walkthrough. Each case gets one
// isolated initial fixture positioned beside its real, currently placed story actor.
// After loading gameplay, evaluate() only reads state: all progress and saves use UI.
const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5478');
const url = gameplayUrl(new URL('/?localReview=hs-start', base));
const saveKey = 'slg-map-save-v1.review.hs-start';
const output = process.env.SLG_SHOTS ? resolve(process.env.SLG_SHOTS)
  : fileURLToPath(new URL('../../docs/review/high-school-flow-20261208/experience', import.meta.url));
const cases = [
  { id: 'lesson', eventId: 'story.hs.lesson' },
  { id: 'activity', eventId: 'story.hs.activity' },
  { id: 'club-badminton', eventId: 'story.hs.club-badminton', activity: 'badminton', preparation: 'prepare-practice', performance: 'cover' },
  { id: 'club-table-tennis', eventId: 'story.hs.club-table-tennis', activity: 'table-tennis', preparation: 'prepare-practice', performance: 'open' },
  { id: 'club-photography', eventId: 'story.hs.club-photography', activity: 'photography', preparation: 'prepare-select', performance: 'detail' },
  { id: 'club-light-music', eventId: 'story.hs.club-light-music', activity: 'light-music', preparation: 'prepare-ensemble', performance: 'lower' },
  { id: 'part-time-manager', eventId: 'story.hs.part-time', activity: 'part-time', manager: true },
  { id: 'part-time', eventId: 'story.hs.part-time', activity: 'part-time' },
  { id: 'trip-plan', eventId: 'story.hs.trip-plan' },
  { id: 'trip-plan-route', eventId: 'story.hs.trip', trip: 'plan' },
  { id: 'trip-follow-route', eventId: 'story.hs.trip', trip: 'follow' },
  { id: 'festival-cafe', eventId: 'story.hs.festival-day', festival: 'cafe-plan' },
  { id: 'festival-play', eventId: 'story.hs.festival-day', festival: 'play-plan' },
  { id: 'exam-university', eventId: 'story.hs.career-exam', application: 'apply-info' },
  { id: 'exam-vocational', eventId: 'story.hs.career-exam', application: 'vocational' },
  { id: 'exam-employment', eventId: 'story.hs.career-exam', application: 'employment' },
  { id: 'alternate', eventId: 'story.hs.career-alternate' },
  { id: 'picdays-safety', eventId: 'story.hs.photo-followup', phone: true },
];

function argument(name, fallback) {
  const inline = process.argv.find(value => value.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
}
const filters = (argument('case', process.env.SLG_CASES || '') || '').split(',').filter(Boolean);
const deviceFilters = (argument('device', process.env.SLG_DEVICES || 'desktop,mobile') || '').split(',');
const selected = cases.filter(item => !filters.length || filters.some(filter => item.id === filter || item.id.startsWith(filter + '-')));
const devices = [false, true].filter(mobile => deviceFilters.includes(mobile ? 'mobile' : 'desktop') || (!mobile && deviceFilters.includes('pc')));
if (process.argv.includes('--list')) {
  console.log(cases.map(item => item.id).join('\n'));
  process.exit(0);
}
assert.ok(selected.length && devices.length, 'No matching cases/devices; use --list, --case=exam or --device=mobile.');

async function seed(page, scenario) {
  await page.goto(new URL('/review.html', base).href);
  return page.evaluate(async ({ scenario: fixture, key }) => {
    const [{ buildWorld }, { createDevStartSave }, { STORY_EXPERIENCES }, { LifeState },
      { activeExperiencePlacements, installExperiencePlacements, experienceWindowOpen },
      { canStand }, { interactionFacing }, { feetAtTile }, { PhoneModel }, { PHONE_CONTENT }, { LocalSaveStore }] = await Promise.all([
      import('/src/world/index.ts'), import('/src/app/dev-start.ts'), import('/src/story/experience/integration.ts'),
      import('/src/events/life-state.ts'), import('/src/story/experience/registry.ts'), import('/src/map/explorer.ts'),
      import('/src/world/runtime.ts'), import('/src/core/coords.ts'), import('/src/phone/model.ts'),
      import('/src/phone/content.ts'), import('/src/app/local-save.ts'),
    ]);
    const world = buildWorld(), save = createDevStartSave(world, 'hs-start');
    const stage = STORY_EXPERIENCES.layout.stages.find(item => item.id === 'high-school');
    const index = stage.steps.findIndex(item => item.eventId === fixture.eventId);
    if (index < 0) throw new Error('Unknown fixture step: ' + fixture.eventId);
    save.story.stepsDone = stage.steps.slice(0, index).map(item => item.eventId);
    save.story.stepElapsed = 0;
    const life = LifeState.from({ ...save.life, progress: { rollSeed: 314159 } });
    const remember = (eventId, choiceId) => {
      if (!life.experienced(eventId)) life.record(eventId, choiceId);
      if (choiceId !== null) save.story.choices[eventId] = choiceId;
    };
    // History here describes only prerequisites, never the interaction under test.
    if (index > stage.steps.findIndex(item => item.eventId === 'story.hs.activity')) remember('story.hs.activity', fixture.activity || 'photography');
    if (fixture.trip) remember('story.hs.trip-plan', fixture.trip);
    if (fixture.festival || fixture.phone) {
      remember('story.hs.festival', fixture.festival || 'cafe-plan');
      remember('story.hs.festival-materials', 'notebook');
      remember('story.hs.trip-photo', 'ask');
    }
    if (fixture.application) {
      remember('story.hs.career-survey', fixture.application.startsWith('apply-') ? 'university' : fixture.application);
      remember('story.hs.study', 'group');
      remember('story.hs.career', fixture.application);
      life.flags.set('hs.career.submitted.1', true);
    }
    if (fixture.id === 'alternate') {
      const failed = { id: 'story.hs.career', attempt: 1, probability: 15, threshold: 99,
        succeeded: false, routeId: 'pending', choiceId: 'apply-info' };
      // A valid already-seen failed attempt is an initial fixture, not a reroll during play.
      const prior = life.toJSON(); prior.progress.checks = [failed];
      const failure = LifeState.from(prior);
      failure.record('story.hs.career', 'apply-info');
      failure.record('story.hs.career-exam', 'apply-info');
      failure.record('story.hs.career-result.1.pending', null);
      failure.record('story.hs.career-review', 'alternate');
      failure.flags.set('hs.career.submitted.1', true);
      save.story.choices['story.hs.career'] = 'apply-info';
      save.story.choices['story.hs.career-review'] = 'alternate';
      save.life = failure.toJSON();
    } else save.life = life.toJSON();
    if (fixture.phone) {
      remember('story.hs.festival-day', 'role');
      remember('story.hs.photo', 'public-partial');
      save.life = life.toJSON();
      save.phone.installedApps = {
        v: 1, installed: ['picdays'], likes: [], following: [], posts: [], puzzle: { completed: 0, bestMoves: null },
        accounts: { picdays: { token: 'a'.repeat(64), email: 'player@life-mail.example', twoStep: true, signedIn: true } },
        picDaysProfile: { audience: 'public', birthday: false, pet: true, school: false },
        picDaysFestivalPhoto: { audience: 'public', covered: ['name-tag'] },
      };
    }
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved: save.phone });
    phone.exchangeFriendContact('aoi'); phone.exchangeFriendContact('haru');
    save.phone = phone.save();
    // Applications and the guaranteed alternative must also work without money.
    if (fixture.application || fixture.id === 'alternate') save.assets.moneyYen = 0;
    const position = { stageId: 'high-school', stepId: fixture.eventId };
    const actualLife = LifeState.from(save.life);
    const placements = activeExperiencePlacements(STORY_EXPERIENCES.placements, position, actualLife);
    installExperiencePlacements(world, placements);
    const entry = STORY_EXPERIENCES.scenes.find(item => item.mode === (fixture.manager ? 'preparation' : 'required')
      && item.scene.event.id === (fixture.manager ? 'story.hs.part-time.manager' : fixture.eventId)
      && item.scene.trigger.type === 'interact' && experienceWindowOpen(item.at, position, actualLife) && actualLife.meets(item.scene.event.when));
    let actor;
    if (entry) {
      const trigger = entry.scene.trigger;
      const areas = trigger.areaIds || [...world.areas.keys()];
      outer: for (const areaId of areas) {
        const area = world.areas.get(areaId);
        for (const target of area.interactions.filter(item => item.eventKey === trigger.eventKey)) {
          for (let y = Math.max(0, target.y - 4); y < Math.min(area.height, target.y + (target.h || 1) + 4); y++) {
            for (let x = Math.max(0, target.x - 4); x < Math.min(area.width, target.x + (target.w || 1) + 4); x++) {
              const feet = feetAtTile(x, y);
              if (area.portalAt.has(y * area.width + x) || !canStand(area, feet.x, feet.y)) continue;
              for (const facing of ['up', 'right', 'down', 'left']) if (interactionFacing(area, x, y, facing)?.id === target.id) {
                Object.assign(save, { areaId, ...feet, facing });
                actor = { areaId, eventKey: trigger.eventKey, interactionId: target.id, x, y, facing };
                break outer;
              }
            }
          }
        }
      }
      if (!actor) throw new Error('No standable actor approach for ' + fixture.eventId);
    } else {
      // The trip starts on arrival at the station; it has no required NPC scene.
      const step = stage.steps[index];
      if (step.trigger.kind !== 'place') throw new Error('No map fixture for ' + fixture.eventId);
      const areaId = step.trigger.place.areaIds[0], area = world.areas.get(areaId);
      let found = false;
      outer: for (let y = 2; y < area.height - 2; y++) for (let x = 2; x < area.width - 2; x++) {
        const feet = feetAtTile(x, y);
        if (area.portalAt.has(y * area.width + x) || !canStand(area, feet.x, feet.y)) continue;
        Object.assign(save, { areaId, ...feet, facing: 'down' }); found = true; break outer;
      }
      if (!found) throw new Error('No place fixture for ' + fixture.eventId);
    }
    const result = new LocalSaveStore(key).save(save);
    if (!result.ok) throw new Error(JSON.stringify(result));
    if (localStorage.getItem('slg-map-save-v1') !== null) throw new Error('Unexpected normal save in isolated context');
    return { kind: 'initial-fixture-only', currentStep: fixture.eventId, placementsApplied: placements.length,
      actor, position: { areaId: save.areaId, x: save.x, y: save.y, facing: save.facing },
      account: fixture.phone ? 'fictional signed-in PicDays account in review save' : undefined };
  }, { scenario, key: saveKey });
}

async function inspect(page) {
  return page.evaluate(() => {
    const story = window.__slgStory, game = window.__slg.game, life = story.lifeEvents.state;
    return { step: story.currentStep?.eventId, choices: { ...story.choices }, life: life.toJSON(), moneyYen: game.assets.moneyYen,
      routes: ['university', 'vocational', 'employment'].filter(route => life.flag('hs.route.' + route)),
      check: life.checkResult('story.hs.career'), check2: life.checkResult('story.hs.career', 2),
      phone: game.phone.save(), pending: story.lifeEvents.pending?.event.id, position: { ...game.player },
      facing: game.facingInteraction()?.id, normalSave: localStorage.getItem('slg-map-save-v1') };
  });
}

async function runCase(browser, scenario, mobile) {
  const device = mobile ? 'mobile' : 'desktop';
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: mobile, hasTouch: mobile, });
  const directory = resolve(output, device);
  await mkdir(directory, { recursive: true });
  const page = await context.newPage(), errors = [], screenshots = [];
  page.setDefaultTimeout(12_000);
  page.on('pageerror', error => errors.push(error.stack || error.message));
  const started = Date.now();
  let fixture;
  const press = async target => {
    const locator = typeof target === 'string' ? page.locator(target) : target;
    await locator.scrollIntoViewIfNeeded();
    if (mobile) await locator.tap(); else await locator.click();
  };
  const byName = name => page.getByRole('button', { name, exact: true });
  const school = action => `[data-school-action="${action}"]`;
  const shot = async name => {
    const path = resolve(directory, `${scenario.id}-${name}.png`);
    await page.screenshot({ path }); screenshots.push(path);
  };
  async function settle() {
    for (let count = 0, quiet = 0; count < 300; count++) {
      if (await page.locator('#story-guide').isVisible()) { await press('#story-guide .story-guide-primary'); quiet = 0; }
      else if (await page.locator('#story-cutscene').isVisible()) { await press('#story-cutscene [data-cutscene-skip]'); quiet = 0; }
      else if (await page.locator('#life-choice').isVisible()) return 'choice';
      else if (await page.evaluate(() => window.__slg.game.phone.isOpen)) return 'phone';
      else if (await page.evaluate(() => !!window.__slg.game.dialog)) {
        if (mobile) await press('#dialog'); else await page.keyboard.press('KeyZ');
        quiet = 0;
      } else if (++quiet >= 5) return 'exploring';
      await page.waitForTimeout(60);
    }
    throw new Error('Game did not settle: ' + JSON.stringify(await inspect(page)));
  }
  async function ready() {
    await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
    await settle();
    if (mobile && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await press('#btn-touch');
  }
  async function saveReload(label) {
    assert.equal(await settle(), 'exploring', 'Explicit save happens after modal/dialogue closes');
    const before = await inspect(page);
    await press('#btn-save'); await press('#save-panel [data-save-action="save"]');
    await page.locator('#save-panel [role="status"]').filter({ hasText: '保存しました' }).waitFor();
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
    assert.deepEqual(saved.life, before.life, 'Save UI stores the live life state');
    await page.reload(); await ready();
    const after = await inspect(page);
    assert.deepEqual(after.life, before.life, label + ': save/reload preserves abilities, history and fixed checks');
    assert.equal(after.moneyYen, before.moneyYen, label + ': no second reward');
    assert.deepEqual(after.routes, before.routes, label + ': no premature career route');
    assert.equal(after.normalSave, null, 'Normal save remains untouched');
    return after;
  }
  const rows = state => state.life.history.filter(row => row.eventId === scenario.eventId);
  let baseline;
  async function provisional(label) {
    const state = await inspect(page);
    assert.equal(state.step, scenario.eventId, label + ': event still pending');
    assert.deepEqual(state.life, baseline.life, label + ': no early history, ability or check commit');
    assert.equal(state.moneyYen, baseline.moneyYen, label + ': no early reward');
    assert.deepEqual(state.routes, baseline.routes, label + ': no early route');
  }
  async function finish(choiceId, delta = 0) {
    await provisional('Before final confirmation');
    await shot('confirmation');
    await press(`#life-choice [data-choice-id="${choiceId}"]`);
    await settle();
    const state = await inspect(page);
    assert.deepEqual(rows(state), [{ eventId: scenario.eventId, choiceId }], 'Final confirmation records exactly one choice');
    assert.equal(state.moneyYen, baseline.moneyYen + delta, 'Reward applies once at final confirmation');
    await saveReload('Final confirmation');
  }
  async function readLaterResult(prefix, expectedRoute) {
    const pending = await inspect(page);
    assert.ok(pending.step?.startsWith(prefix), 'A separate result step is now pending');
    assert.deepEqual(pending.routes, [], 'Route remains unset before opening the later notice');
    await press('#btn-phone'); await press('[data-app="mail"]');
    await press(`[data-mail="${pending.step}.notice"]`);
    await shot('later-result');
    await press('#phone-close'); await settle();
    const state = await inspect(page);
    assert.deepEqual(state.check, pending.check, 'Opening a result does not reroll the examination');
    assert.deepEqual(state.routes, expectedRoute ? [expectedRoute] : [], 'Route is decided only by the separate notice');
    await saveReload('Later result');
  }
  try {
    await useGameRegistrationFixture(context, base);
    fixture = await seed(page, scenario);
    await page.goto(url); await ready();
    baseline = await inspect(page);
    assert.equal(baseline.step, scenario.eventId, 'Loaded the real current story step');
    assert.equal(rows(baseline).length, 0, 'Fixture did not complete the event under test');
    if (scenario.id === 'lesson') {
      // The lesson film starts only when the player sits at the own desk (a real key press / tap), then
      // the homeroom teacher opens the work. Positioning is the only debug aid, as in e2e-life-events.
      const teacherAt = baseline.position;
      await page.evaluate(async seat => {
        const { canStand } = await import('/src/map/explorer.ts');
        const game = window.__slg.game, areaId = game.player.areaId, area = game.world.areas.get(areaId);
        const item = area.interactions.find(i => i.eventKey === seat);
        for (const [dx, dy, facing] of [[0, 1, 'up'], [0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left']]) {
          const x = (item.x + dx) * 16 + 8, y = (item.y + dy) * 16 + 14;
          if (canStand(area, x, y)) { game.player = { areaId, x, y, facing }; return; }
        }
        throw new Error('No free tile next to ' + seat);
      }, 'school.high.classroom.seat');
      await page.waitForFunction(() => window.__slg.game.facingInteraction()?.eventKey === 'school.high.classroom.seat');
      if (mobile) await press('#touch [data-act]'); else await page.keyboard.press('KeyZ');
      await page.locator('#dialog').waitFor({ state: 'visible' });
      assert.match(await page.evaluate(() => { const d = window.__slg.game.dialog; return d.lines[d.index]; }), /自分の席に座った/);
      const film = page.locator('#story-cutscene');
      for (let i = 0; i < 8 && !await film.isVisible(); i++) {
        // The dialog closes as the film opens, so a late tap may find no dialog; the loop re-checks the film.
        if (mobile) await page.locator('#dialog').tap({ timeout: 2000 }).catch(() => {}); else await page.keyboard.press('KeyZ');
        await page.waitForTimeout(250);
      }
      await film.waitFor({ state: 'visible' });
      assert.equal(await film.getAttribute('data-scene'), 'high-school-lesson');
      const skipButton = page.locator('#story-cutscene [data-cutscene-skip]');
      await skipButton.waitFor({ state: 'visible' });
      if (mobile) await skipButton.tap();
      else { await skipButton.focus(); await page.keyboard.press('Escape'); }
      await film.waitFor({ state: 'hidden' });
      await settle();
      assert.equal(await page.evaluate(() => window.__slgStory.save().highSchoolLessonSeated), true, 'Sitting played the lesson once');
      await page.evaluate(position => { window.__slg.game.player = { ...position }; }, teacherAt);
      await page.waitForFunction(() => !!window.__slg.game.facingInteraction());
    }
    const partTime = scenario.id.startsWith('part-time');
    if (partTime) {
      assert.equal(baseline.facing, fixture.actor?.interactionId, 'Fixture faces the shift NPC');
      assert.equal(await page.locator('#life-choice').isVisible(), false);
      if (mobile) await press('#touch [data-act]'); else await page.keyboard.press('KeyZ');
      await page.locator('#dialog').waitFor({ state: 'visible' });
      assert.match(await page.evaluate(() => { const d = window.__slg.game.dialog; return d.lines[d.index]; }),
        scenario.manager ? /最初のシフト/ : /これをお願いします/);
      await shot('conversation');
      assert.equal(await settle(), 'exploring', 'Shift dialogue completes without a choice modal');
      assert.equal(await page.locator('#life-choice').isVisible(), false);
      const state = await inspect(page);
      if (scenario.manager) {
        assert.equal(state.step, scenario.eventId, 'Manager instructions do not finish the shift');
        assert.deepEqual(rows(state), [], 'No completed shift before customer interaction');
        assert.equal(state.moneyYen, baseline.moneyYen, 'No salary before customer interaction');
      } else {
        assert.notEqual(state.step, scenario.eventId, 'Customer interaction advances the story');
        assert.deepEqual(rows(state), [{ eventId: scenario.eventId, choiceId: null }], 'Exactly one completed shift without a choice');
        assert.equal(state.moneyYen, baseline.moneyYen + 30_000, 'One salary payment');
      }
      await shot('after');
      await saveReload(scenario.manager ? 'Manager instructions' : 'Completed shift');
    } else if (!scenario.phone && !await page.locator('#life-choice').isVisible()) {
      assert.equal(baseline.facing, fixture.actor?.interactionId, 'Fixture faces the currently placed story actor');
      if (mobile) await press('#touch [data-act]'); else await page.keyboard.press('KeyZ');
      await settle();
    }
    if (!partTime && !scenario.phone) {
      await page.locator('#life-choice').waitFor({ state: 'visible' });
      assert.equal((await inspect(page)).pending, scenario.eventId, 'Actual map interaction opened the expected event');
      assert.equal(await page.locator('#dialog').isVisible(), false, 'The working screen replaces the duplicate generic choice prompt');
      const bounds = await page.locator('#life-choice').boundingBox();
      const viewport = page.viewportSize();
      assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 1
        && bounds.y + bounds.height <= viewport.height + 1, 'The working screen fits the viewport');
    }
    if (!partTime) await provisional('Initial screen');

    if (partTime) {
      // The dedicated map checks above exercise manager and customer in separate initial fixtures.
    } else if (scenario.id === 'lesson') {
      const method = mobile ? 'diagram' : 'solve';
      await press(school('lesson-' + method));
      await press(school('lesson-answer-sales'));
      assert.equal(await page.locator('[data-hs-school-step="lesson-work"]').count(), 1, 'Wrong answer keeps the work visible');
      await provisional('Lesson correction');
      await press(school('lesson-answer-profit'));
      await finish(method);
    } else if (scenario.id === 'activity') {
      assert.equal(await page.locator('[data-school-action^="activity-preview-"]').count(), 6);
      await press(school('activity-preview-badminton'));
      await press(page.locator('[data-school-action^="activity-try-"]').first());
      await provisional('Activity preview');
      await press(school('activity-back'));
      await press(school('activity-preview-photography'));
      await press(page.locator('[data-school-action^="activity-try-"]').first());
      await finish('photography');
    } else if (scenario.id.startsWith('club-')) {
      await press(school('club-prepare-' + scenario.preparation));
      await press(page.locator('[data-school-action^="club-practice-"]').first());
      await provisional('Club preparation');
      await press(school('club-performance'));
      await press(school('club-perform-' + scenario.performance));
      await finish(scenario.preparation);
    } else if (scenario.id === 'trip-plan') {
      assert.equal(await page.locator('[data-hs-experience="trip-plan"] [data-choice-id]').count(), 2);
      await finish(mobile ? 'follow' : 'plan');
    } else if (scenario.trip) {
      const trip = page.locator('[data-hs-experience="trip"]');
      assert.equal(await trip.locator('[data-choice-id]').count(), 1, 'Only the saved itinerary can depart');
      await press(trip.locator(`[data-choice-id="${scenario.trip}"]`));
      const skip = trip.locator('[data-cutscene-skip]');
      if (await skip.isVisible()) await press(skip);
      await page.locator('[data-trip-stage="1"]').waitFor();
      await press(trip.locator('button').first()); await provisional('Travel stop');
      await press(byName('班のみんなと次へ進む'));
      await press(trip.locator('button').nth(1));
      assert.equal(await trip.locator('.hs-trip-route-warning').count(), 1, 'Late route explains the need to reconsider');
      await provisional('Travel route correction');
      await press(trip.locator('button').first()); await press(byName('班のみんなと次へ進む'));
      await press(byName('写る人に確認して、記念写真を撮る')); await provisional('Travel photo');
      await press(byName('班のみんなと次へ進む'));
      await finish(scenario.trip);
      assert.ok((await inspect(page)).position.areaId.startsWith('home-family'), 'Return journey reaches home');
    } else if (scenario.festival) {
      const role = mobile ? 'help' : 'role';
      assert.match(await page.locator('[data-hs-school-step="festival-role"]').innerText(), scenario.festival === 'cafe-plan' ? /喫茶店/ : /クラス劇/);
      await press(school('festival-role-' + role));
      await press(school('festival-work-retry')); await provisional('Festival correction');
      assert.equal(await page.locator('[data-hs-school-step="festival-work"]').count(), 1);
      await press(school('festival-work-correct'));
      await finish(role);
    } else if (scenario.application) {
      assert.deepEqual(baseline.routes, []); assert.equal(baseline.check, undefined);
      await press(byName('受付で持ち物を確認する'));
      assert.equal(await page.locator('[data-career-stage="arrival"]').count(), 1, 'Checking belongings keeps the player at the venue');
      await provisional('Belongings checked at the venue');
      await press(byName('会場に入る'));
      await press(page.locator('[data-answer-id]').first()); await provisional('Examination answer');
      await press(byName('回答を見直す'));
      await press(byName('回答に戻る'));
      await press(page.locator('[data-answer-id]').last()); await press(byName('回答を見直す'));
      assert.deepEqual(await page.locator('[data-career-stage="review"] [data-choice-id]').evaluateAll(nodes => nodes.map(node => node.dataset.choiceId)),
        [scenario.application], 'Final submit cannot change the saved application');
      await finish(scenario.application);
      const state = await inspect(page);
      assert.ok(state.check, 'Submission resolves one saved attempt');
      assert.equal(state.check.choiceId, scenario.application);
      assert.equal(state.life.progress.checks.length, 1, 'Reload did not add an attempt');
      await readLaterResult('story.hs.career-result.1.', state.check.succeeded ? state.check.routeId : undefined);
    } else if (scenario.id === 'alternate') {
      const choice = mobile ? 'apply-employment' : 'apply-university';
      assert.equal(await page.locator('[data-career-candidate]').count(), 3);
      await press('[data-career-candidate="apply-vocational"]'); await provisional('Alternative details');
      await press(byName('候補の比較に戻る')); await press(`[data-career-candidate="${choice}"]`);
      assert.match(await page.locator('[data-career-stage="confirm"]').innerText(), /申込|書類/);
      await finish(choice);
      assert.deepEqual((await inspect(page)).check, baseline.check, 'Alternative application does not retry the failed exam');
      await readLaterResult('story.hs.career-alternate-result.', choice.slice('apply-'.length));
    } else if (scenario.phone) {
      const actions = ['save-message', 'consult', 'remove-photo', 'block', 'report'];
      const openInbox = async () => {
        await press('#btn-phone'); await press('[data-app="picdays"]'); await press('[data-picdays-messages]');
        await page.locator('[data-picdays-inbox]').waitFor();
      };
      await openInbox(); await press(byName('メッセージを残し、担任と家族に相談する'));
      await provisional('Safety workflow opened');
      for (const [index, action] of actions.entries()) {
        assert.equal(await page.locator('[data-picdays-safety-action]').count(), 1, 'Only the next safety action is offered');
        await press(`[data-picdays-safety-action="${action}"]`);
        const state = await inspect(page), apps = state.phone.installedApps;
        assert.deepEqual(apps.picDaysSafety.completed, actions.slice(0, index + 1));
        assert.deepEqual(apps.picDaysSafety.savedPhoto, { audience: 'public', covered: ['name-tag'] }, 'Evidence remains after deletion');
        if (index >= 2) assert.equal(apps.picDaysFestivalPhoto, undefined, 'The actual published photo is removed');
        else assert.ok(apps.picDaysFestivalPhoto, 'Evidence recording and consultation do not remove the post early');
        await provisional('Safety action ' + action);
        if (action === 'consult') {
          await shot('safety-midway'); await press('#phone-close');
          const restored = await saveReload('Safety midway');
          assert.deepEqual(restored.phone.installedApps.picDaysSafety.completed, actions.slice(0, 2));
          await openInbox();
          assert.equal(await page.locator('[data-picdays-safety-action="remove-photo"]').count(), 1, 'Reload resumes the next action');
          await shot('safety-resumed');
        }
      }
      await shot('safety-all-actions');
      await press(byName('対応の記録を確認して閉じる'));
      await press('#phone-close'); await settle();
      const committed = await inspect(page);
      assert.deepEqual(rows(committed), [{ eventId: scenario.eventId, choiceId: 'consult' }]);
      assert.equal(committed.moneyYen, baseline.moneyYen);
      const restored = await saveReload('Completed safety response');
      assert.deepEqual(restored.phone.installedApps.picDaysSafety.completed, actions, 'Saved record includes block and report');
      assert.equal(restored.phone.installedApps.picDaysFestivalPhoto, undefined);
      await openInbox();
      assert.equal(await page.locator('[data-picdays-safety-action]').count(), 0, 'Completed actions cannot be applied again');
      assert.equal(await byName('対応の記録を確認して閉じる').count(), 0, 'Story acknowledgement cannot repeat');
      await shot('safety-completed'); await press('#phone-close'); await settle();
      assert.deepEqual((await inspect(page)).life, restored.life, 'Reopening the completed workflow adds no reward');
    }
    assert.deepEqual(errors, [], 'No browser page errors');
    const state = await inspect(page);
    assert.equal(state.normalSave, null);
    const result = { status: 'passed', device, case: scenario.id, mode: 'actual-game-ui', ms: Date.now() - started,
      fixture, checks: { historyRows: rows(state).length, moneyYen: state.moneyYen, routes: state.routes,
        examination: state.check, safety: state.phone.installedApps?.picDaysSafety }, screenshots };
    console.log(JSON.stringify(result));
    return result;
  } catch (error) {
    await shot('failure').catch(() => {});
    const state = await inspect(page).catch(() => null);
    const result = { status: 'failed', device, case: scenario.id, ms: Date.now() - started,
      error: error.stack || String(error), browserErrors: errors, fixture, state, screenshots };
    console.error(JSON.stringify(result));
    return result;
  } finally { await context.close(); }
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch(), results = [];
try {
  for (const mobile of devices) for (const scenario of selected) {
    results.push(await runCase(browser, scenario, mobile));
    await writeFile(resolve(output, 'results.json'), JSON.stringify({ url, scope: 'Representative initial fixtures followed by real UI; not a walkthrough', results }, null, 2));
  }
} finally { await browser.close(); }
const failed = results.filter(result => result.status === 'failed').length;
console.log(JSON.stringify({ status: failed ? 'failed' : 'passed', cases: results.length, failed, output }));
if (failed) process.exitCode = 1;
