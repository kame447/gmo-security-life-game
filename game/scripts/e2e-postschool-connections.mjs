import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { FullLifeControls } from './lib/full-life-controls.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

// Focused checkpoints in a disposable review slot. The fixture sets past choices
// and position once; every subsequent interaction, decision and save uses the UI.
// This is not a full-life playthrough or a physical-phone test.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:4183';
const out = resolve(process.env.SLG_SHOTS ?? '/tmp/gmo-postschool-connections');
const slot = 'postschool-connections';
const errors = [], actions = [], results = [], pictures = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: ['--no-sandbox', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
let currentCase;

async function shot(page, name) {
  const bytes = await page.screenshot();
  const file = name + '.png';
  await writeFile(resolve(out, file), bytes);
  pictures.push({ file, sha256: createHash('sha256').update(bytes).digest('hex') });
}

async function fixture(page, spec) {
  await page.route('**/__postschool-seed.html', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Post-school checkpoint</title>',
  }));
  await page.goto(new URL('/__postschool-seed.html', base).href);
  const seeded = await page.evaluate(async ({ spec, slot }) => {
    const [{ buildWorld }, { createSave }, { DEFAULT_APPEARANCE }, { LifeState },
      { newStoryState, EXPERIENCE_STEP_LAYOUT }, { STORY_EXPERIENCES }, { STORY_ERRANDS },
      { positionAt, canStand }, { activeExperiencePlacements, installExperiencePlacements }, { SAVE_KEY }] = await Promise.all([
      import('/src/world/index.ts'), import('/src/state/save.ts'), import('/src/core/appearance.ts'),
      import('/src/events/life-state.ts'), import('/src/story/state.ts'), import('/src/story/experience/integration.ts'),
      import('/src/story/config.ts'), import('/src/map/explorer.ts'), import('/src/story/experience/registry.ts'),
      import('/src/app/local-save.ts'),
    ]);
    const world = buildWorld(), life = new LifeState();
    life.apply([{ kind: 'flag', flag: `hs.route.${spec.route ?? 'university'}` }]);
    const choices = { 'story.univ.living': 'home', ...spec.choices };
    for (const [event, choice] of Object.entries(choices)) life.record(event, choice);
    const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === spec.stage);
    const stage = spec.stage === 'university' ? STORY_EXPERIENCES.postSchool[spec.route]
      : STORY_EXPERIENCES.layout.stages[stageIndex];
    const stepIndex = stage.steps.findIndex(step => step.eventId === spec.step);
    if (stepIndex < 0) throw new Error(`Missing checkpoint ${spec.step}`);
    const step = stage.steps[stepIndex];
    const areaId = spec.area ?? (step.trigger.kind === 'place' ? step.trigger.place.areaIds[0] : 'home-family-interior');
    const position = { stageId: spec.stage, stepId: spec.step };
    installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, position, life));
    const area = world.areas.get(areaId);
    if (!area) throw new Error(`Missing fixture area ${areaId}`);
    const required = STORY_EXPERIENCES.scenes.find(entry => entry.mode === 'required' &&
      entry.scene.event.id === spec.step && entry.scene.trigger.type === 'interact' &&
      entry.scene.trigger.areaIds?.includes(areaId));
    const key = spec.actor ?? required?.scene.trigger.eventKey;
    const actor = key && area.interactions.find(item => item.eventKey === key);
    const center = actor ?? { x: Math.floor(area.width / 2), y: Math.floor(area.height * .65) };
    const candidates = [];
    for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
      const point = { areaId, x, y, facing: 'up' }, player = positionAt(point);
      if (canStand(area, player.x, player.y) && !area.portalAt.has(y * area.width + x)) {
        candidates.push({ point, distance: Math.abs(center.x - x) + Math.abs(center.y - y) });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    if (!candidates[0]) throw new Error(`No walkable fixture tile in ${areaId}`);
    const save = createSave(world, positionAt(candidates[0].point), DEFAULT_APPEARANCE,
      { moneyYen: 600_000, items: [] });
    save.story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex,
      stepsDone: stage.steps.slice(0, stepIndex).map(step => step.eventId), choices,
      errandsDone: STORY_ERRANDS.map(errand => errand.id), bikeChoice: 'site-a', bikeOrderReady: true, playerName: 'アキ' };
    save.life = life.toJSON();
    save.phone.owned = true;
    localStorage.setItem(SAVE_KEY, 'normal-save-untouched');
    localStorage.setItem(`${SAVE_KEY}.review.${slot}`, JSON.stringify(save));
    return { areaId, key, stageIndex, stepsDone: save.story.stepsDone, choices };
  }, { spec, slot });
  await page.goto(gameplayUrl(new URL(`/?localReview=${slot}&ambientSeed=123`, base).href), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slg?.game && !!window.__slgStory);
  assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), spec.step);
  assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), seeded.areaId);
  return seeded;
}

async function dialogToChoice(page, c, capture) {
  for (let count = 0, quiet = 0; count < 120; count++) {
    if (await page.locator('#life-choice').isVisible()) return 'choice';
    const dialog = await page.evaluate(() => {
      const d = window.__slg.game.dialog;
      return d && { speaker: d.speaker, index: d.index, text: d.lines[d.index] };
    });
    if (dialog) {
      actions.push({ case: currentCase, kind: 'dialog', ...dialog });
      if (capture) { await shot(page, capture); capture = undefined; }
      await page.locator('#dialog').click(); quiet = 0;
    } else if (++quiet >= 5) return 'exploring';
    await page.waitForTimeout(60);
  }
  throw new Error('Dialogue did not settle');
}

async function interact(page, c, key, area, capture) {
  await c.face(key, area);
  await page.locator('#view').focus();
  await page.keyboard.press('KeyZ');
  actions.push({ case: currentCase, kind: 'interact', key, area });
  return dialogToChoice(page, c, capture);
}

async function choose(page, c, choice, touch) {
  const button = page.locator(`#life-choice [data-choice-id="${choice}"]`);
  await button.waitFor({ state: 'visible' });
  if (touch) await button.tap(); else await button.click();
  actions.push({ case: currentCase, kind: 'choice', choice, input: touch ? 'tap' : 'click' });
  await c.read();
}

async function verifySavedChoice(page, c, eventId, choice) {
  assert.equal(await page.evaluate(id => window.__slgStory.choices[id], eventId), choice);
  await c.click('#btn-save'); await c.read();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slgStory);
  assert.equal(await page.evaluate(id => window.__slgStory.choices[id], eventId), choice);
  assert.notEqual(await page.evaluate(() => window.__slgStory.currentStep?.eventId), eventId);
  assert.equal(await page.evaluate(() => localStorage.getItem('slg-map-save-v1')), 'normal-save-untouched');
}

const scenarios = [
  ...['university', 'vocational', 'employment'].map(route => ({ id: `${route}-photo`, route,
    stage: 'university', step: 'story.univ.footprint', choices: { 'story.hs.trip-photo': 'leave' }, choice: 'delete' })),
  ...['university', 'vocational', 'employment'].map(route => ({ id: `${route}-final-project`, route,
    stage: 'university', step: 'story.univ.thesis',
    choice: route === 'university' ? 'deep' : route === 'vocational' ? 'test-drawing' : 'clarify-handoff' })),
  { id: 'employment-promise', route: 'employment', stage: 'university', step: 'story.univ.confession', choice: 'friends' },
  { id: 'partner', stage: 'work', step: 'story.work.partner', actor: 'story.work.aoi',
    choices: { 'story.univ.confession': 'date' }, choice: 'marry', special: 'partner' },
  { id: 'job-invitation', stage: 'work', step: 'story.work.job-offer', area: 'home-family-interior',
    actor: 'home.father', special: 'job-mail' },
  { id: 'transferred-promotion', stage: 'later', step: 'story.later.promotion', area: 'office-floor-3',
    choices: { 'story.work.job-offer': 'move', 'story.work.usb': 'report', 'story.univ.confession': 'friends' }, choice: 'expert' },
];

try {
  for (const touch of [false, true]) {
    const selected = touch ? scenarios.filter(spec => ['employment-photo', 'university-final-project', 'partner'].includes(spec.id)) : scenarios;
    for (const spec of selected) {
      currentCase = `${touch ? 'mobile' : 'desktop'}-${spec.id}`;
      const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push({ case: currentCase, message: error.message }));
      const c = new FullLifeControls(page, (kind, details) => actions.push({ case: currentCase, kind, ...details }));
      try {
        const seeded = await fixture(page, spec);
        if (spec.id.endsWith('-photo')) {
          assert.equal(seeded.areaId, { employment: 'office-interior', vocational: 'vocational-career-interior' }[spec.route] ?? 'university-career-interior');
          const invitation = await page.evaluate(() => window.__slg.game.phone.mails.find(mail => mail.id === 'story.univ.footprint.invitation'));
          assert.ok(invitation, 'The photo conversation has an invitation');
          if (spec.route === 'employment') assert.doesNotMatch(invitation.body, /大学|採用面接/);
          await c.openPhone('mail');
          await page.locator(`[data-mail="${invitation.id}"]`).click();
          if (spec.route === 'employment') await shot(page, `${currentCase}-mail`);
          await c.closePhone();
        }
        if (spec.id.endsWith('-final-project')) {
          assert.notEqual(seeded.areaId, 'neighbor-shop-bookstore-interior');
          if (spec.route === 'employment') assert.equal(seeded.areaId, 'office-interior');
          if (spec.route === 'vocational') assert.equal(seeded.areaId, 'vocational-workshop-interior');
        }
        let mode = await dialogToChoice(page, c, `${currentCase}-intro`);
        if (spec.special === 'partner') {
          await interact(page, c, 'story.work.aoi', seeded.areaId, `${currentCase}-greeting`);
          assert.equal(await interact(page, c, 'shopping.cafe.table-south-west', seeded.areaId), 'choice');
          await choose(page, c, 'weekdays', touch);
          mode = await interact(page, c, 'story.work.aoi', seeded.areaId);
        } else if (spec.special === 'job-mail') {
          const mail = await page.evaluate(async () => {
            const { WORK_REGISTRATION } = await import('/src/story/experience/work-registration.ts');
            const invitation = WORK_REGISTRATION.mail.find(mail => mail.at.stepIds.includes('story.work.job-offer'));
            return invitation && window.__slg.game.phone.mails.find(mail => mail.id === invitation.id);
          });
          assert.ok(mail, 'The job invitation arrives before talking to father');
          await c.openPhone('mail');
          await page.locator(`[data-mail="${mail.id}"]`).click();
          await shot(page, `${currentCase}-mail`);
          await c.closePhone();
          await interact(page, c, 'home.father', seeded.areaId);
          assert.equal(await page.evaluate(() => localStorage.getItem('slg-map-save-v1')), 'normal-save-untouched');
          results.push({ case: currentCase, seeded, mail: { id: mail.id, subject: mail.subject }, outcome: 'invitation then father consultation' });
          continue;
        } else if (mode !== 'choice' && seeded.key) {
          mode = await interact(page, c, seeded.key, seeded.areaId, `${currentCase}-intro`);
        }
        assert.equal(mode, 'choice', `Expected a choice for ${currentCase}`);
        assert.equal(await page.evaluate(() => window.__slgStory.lifeEvents.pending?.event.id), spec.step);
        if (spec.id === 'employment-promise') {
          const intro = await page.evaluate(() => window.__slgStory.lifeEvents.pending.event.intro);
          assert.doesNotMatch(JSON.stringify(intro), /卒業/);
        }
        await shot(page, `${currentCase}-choices`);
        if (spec.id.endsWith('-photo')) {
          const handset = page.locator('#life-choice .hs-shell');
          const press = async target => {
            if (touch) await target.tap(); else await target.click();
          };
          const post = () => handset.getByRole('link', { name: '修学旅行の夜（PicDays・ハル）', exact: true });
          await press(post());
          assert.match(await handset.locator('.hs-browser-view').innerText(), /公開範囲：全体/);
          await shot(page, `${currentCase}-post`);
          await press(handset.locator('[data-handset-home]'));
          await press(handset.locator('[data-handset-app="chat"]'));
          await press(handset.locator('[data-row="haru"]'));
          await press(handset.locator('[data-chat-reply="ask-delete"]'));
          assert.match(await handset.locator('.hs-chat-log').innerText(), /今すぐ消すね/);
          await press(handset.locator('[data-game-action="footprint-done"]'));
          assert.equal(await handset.isVisible(), true, 'Deleting the post alone does not finish search cleanup');
          await press(handset.locator('[data-handset-home]'));
          await press(handset.locator('[data-handset-app="web"]'));
          assert.match(await handset.locator('.hs-browser-view').innerText(), /この投稿は削除されました/);
          await press(handset.locator('[data-header-action="web-back"]'));
          assert.equal(await post().isVisible(), true, 'Search retains the old result until removal is requested');
          await press(handset.locator('[data-search-more]'));
          await press(handset.locator('[data-search-removal]'));
          await shot(page, `${currentCase}-requested`);
          assert.equal(await post().count(), 0, 'The removed search result is no longer listed');
          await shot(page, `${currentCase}-search-after`);
          await press(handset.locator('[data-game-action="footprint-done"]'));
          await c.read();
        } else await choose(page, c, spec.choice, touch);
        await verifySavedChoice(page, c, spec.step, spec.choice);
        results.push({ case: currentCase, seeded, choice: spec.choice, outcome: 'chosen, saved and reloaded without replay' });
        console.log('PASS ' + currentCase);
      } catch (error) {
        await shot(page, `${currentCase}-failure`);
        throw error;
      } finally { await context.close(); }
    }
  }
  assert.deepEqual(errors, []);
} catch (error) {
  errors.push({ case: currentCase, message: String(error), stack: error.stack });
  throw error;
} finally {
  const files = ['game/src/story/experience/univ-daily.ts', 'game/src/story/experience/univ-registration.ts',
    'game/src/story/experience/work-partner.ts', 'game/src/story/experience/work-registration.ts',
    'game/src/story/experience/later-registration.ts', 'game/src/story/events.ts'];
  const sourceHashes = Object.fromEntries(await Promise.all(files.map(async file =>
    [file, createHash('sha256').update(await readFile(resolve(root, file))).digest('hex')])));
  await writeFile(resolve(out, 'connections-proof.json'), JSON.stringify({
    baseCommitAtRun: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    sourceHasUncommittedChanges: execFileSync('git', ['diff', '--name-only'], { cwd: root, encoding: 'utf8' }).trim().length > 0,
    sourceHashes,
    fixture: 'Each case starts from a fabricated checkpoint in a disposable review save; subsequent actions use ordinary UI input.',
    coverage: 'Representative post-school branches and save/reload. Not a complete life playthrough or physical-phone test.',
    completed: errors.length === 0, results, errors, pictures,
  }, null, 2));
  await writeFile(resolve(out, 'actions.json'), JSON.stringify(actions, null, 2));
  await browser.close();
}
