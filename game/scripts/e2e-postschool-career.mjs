import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { FullLifeControls } from './lib/full-life-controls.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

// Checkpoints supply the past and starting position once. Applications, movement,
// interviews, reading results and save/reload then use the normal game UI.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:4183';
const out = resolve(process.env.SLG_SHOTS ?? '/tmp/gmo-postschool-career');
const slot = 'postschool-career-reaudit';
const requestedCases = process.env.SLG_CASES?.split(',').map(value => value.trim()).filter(Boolean);
const results = [], actions = [], pictures = [], errors = [];
let currentCase;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: ['--no-sandbox', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });

async function shot(page, suffix) {
  const file = `${currentCase}-${suffix}.png`, bytes = await page.screenshot();
  await writeFile(resolve(out, file), bytes);
  pictures.push({ file, sha256: createHash('sha256').update(bytes).digest('hex') });
}

async function fixture(page, spec) {
  await page.route('**/__postschool-career-seed.html', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Career checkpoint</title>',
  }));
  await page.goto(new URL('/__postschool-career-seed.html', base).href);
  const seeded = await page.evaluate(async ({ spec, slot }) => {
    const [{ buildWorld }, { createSave }, { DEFAULT_APPEARANCE }, { LifeState },
      { newStoryState, EXPERIENCE_STEP_LAYOUT }, { STORY_EXPERIENCES }, { STORY_ERRANDS },
      { positionAt, canStand }, { activeExperiencePlacements, installExperiencePlacements }, { SAVE_KEY },
      { storyExperienceEvents }, { UNIV_CAREER, UNIV_APPLICATION_KEY }, { UNIV_DAILY }] = await Promise.all([
      import('/src/world/index.ts'), import('/src/state/save.ts'), import('/src/core/appearance.ts'),
      import('/src/events/life-state.ts'), import('/src/story/state.ts'), import('/src/story/experience/integration.ts'),
      import('/src/story/config.ts'), import('/src/map/explorer.ts'), import('/src/story/experience/registry.ts'),
      import('/src/app/local-save.ts'), import('/src/story/events.ts'), import('/src/story/experience/univ-career.ts'),
      import('/src/story/experience/univ-daily.ts'),
    ]);
    const definitions = storyExperienceEvents(new LifeState());
    const apply = definitions.find(event => event.id === UNIV_CAREER.apply);
    const first = apply.choices.find(choice => choice.id === `apply-${spec.job ?? 'it'}`);
    let rollSeed = 1;
    if (spec.kind === 'application' || spec.kind === 'work') {
      for (; rollSeed < 10000; rollSeed++) {
        const probe = new LifeState({ rollSeed });
        const firstResult = probe.resolveCheck(first.check, first.id);
        if (firstResult.succeeded !== (spec.outcome !== 'retry' && spec.outcome !== 'regional')) continue;
        if (spec.outcome === 'retry') {
          const review = definitions.find(event => event.id === UNIV_CAREER.review).choices.find(choice => choice.id === 'retry');
          probe.apply(review.effects);
          const again = definitions.find(event => event.id === UNIV_CAREER.retry).choices.find(choice => choice.id === 'apply-local');
          if (!probe.resolveCheck(again.check, again.id).succeeded) continue;
        }
        break;
      }
      if (rollSeed === 10000) throw new Error('No deterministic fixture seed');
    }
    const life = new LifeState({ rollSeed });
    life.apply([{ kind: 'flag', flag: `hs.route.${spec.route ?? 'university'}` }]);
    const choices = { 'story.univ.living': 'home' };
    life.record('story.univ.living', 'home');
    const stageId = spec.kind === 'work' || spec.kind === 'employment' || spec.kind === 'floor' ? 'work' : 'university';
    const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === stageId);
    const stage = stageId === 'university' ? STORY_EXPERIENCES.postSchool[spec.route ?? 'university']
      : STORY_EXPERIENCES.layout.stages[stageIndex];
    const eventId = spec.kind === 'application' ? UNIV_CAREER.apply
      : spec.kind === 'cafe' ? UNIV_DAILY.cafeHiring
      : spec.kind === 'research' ? UNIV_DAILY.researchStart : 'story.work.first-day';
    if (spec.kind === 'application') life.record(UNIV_CAREER.briefing, null);
    if (spec.kind === 'work') {
      life.resolveCheck(first.check, first.id);
      life.record(UNIV_CAREER.apply, first.id);
      choices[UNIV_CAREER.apply] = first.id;
    }
    if (spec.kind === 'research') {
      life.record(UNIV_DAILY.partTime, 'few');
      life.apply([{ kind: 'flag', flag: 'univ.research.flow-enabled' }]);
    }
    const index = stage.steps.findIndex(step => step.eventId === eventId);
    if (index < 0) throw new Error(`Missing step ${eventId}`);
    const step = stage.steps[index];
    const areaId = spec.kind === 'floor' ? 'office-elevator-2'
      : step.trigger.kind === 'place' ? step.trigger.place.areaIds[0] : 'home-family-interior';
    const world = buildWorld();
    installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, { stageId, stepId: eventId }, life));
    const area = world.areas.get(areaId);
    const entry = STORY_EXPERIENCES.scenes.find(entry => entry.mode === 'required' && entry.scene.event.id === eventId
      && entry.scene.trigger.type === 'interact' && entry.scene.trigger.areaIds?.includes(areaId));
    const key = spec.kind === 'application' ? UNIV_APPLICATION_KEY : entry?.scene.trigger.eventKey;
    const actor = area.interactions.find(actor => actor.eventKey === key) ?? { x: 10, y: 7 };
    const points = [];
    for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
      const point = { areaId, x, y, facing: 'up' }, player = positionAt(point);
      if (canStand(area, player.x, player.y) && !area.portalAt.has(y * area.width + x)) {
        points.push({ point, distance: Math.abs(x - actor.x) + Math.abs(y - actor.y) });
      }
    }
    points.sort((a, b) => a.distance - b.distance);
    if (!points[0]) throw new Error('No walkable checkpoint');
    const save = createSave(world, positionAt(points[0].point), DEFAULT_APPEARANCE, { moneyYen: 600000, items: [] });
    save.story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex,
      stepsDone: stage.steps.slice(0, index).map(step => step.eventId), choices, errandsDone: STORY_ERRANDS.map(errand => errand.id),
      bikeChoice: 'site-a', bikeOrderReady: true, playerName: 'アキ' };
    save.life = life.toJSON(); save.phone.owned = true;
    localStorage.setItem(SAVE_KEY, 'normal-save-untouched');
    localStorage.setItem(`${SAVE_KEY}.review.${slot}`, JSON.stringify(save));
    return { eventId, areaId, key, rollSeed };
  }, { spec, slot });
  await page.goto(gameplayUrl(new URL(`/?localReview=${slot}&ambientSeed=123`, base).href), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
  assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), seeded.eventId);
  return seeded;
}

async function choose(page, controls, choiceId, touch) {
  const selector = `[data-choice-id="${choiceId}"]`;
  const button = page.locator(`#life-choice ${selector}`);
  await button.waitFor({ state: 'visible' });
  if (touch) await button.tap(); else await button.click();
  actions.push({ case: currentCase, kind: 'choice', choiceId, input: touch ? 'tap' : 'click' });
  await controls.read();
}

async function saveReload(page, controls) {
  const before = await page.evaluate(() => ({ choices: window.__slgStory.choices,
    checks: [1, 2].map(attempt => window.__slgStory.lifeEvents.state.checkResult('univ.job-hunt.offer', attempt) ?? null),
    next: window.__slgStory.currentStep?.eventId }));
  await controls.click('#btn-save'); await controls.read();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slgStory);
  await controls.read();
  const after = await page.evaluate(() => ({ choices: window.__slgStory.choices,
    checks: [1, 2].map(attempt => window.__slgStory.lifeEvents.state.checkResult('univ.job-hunt.offer', attempt) ?? null),
    next: window.__slgStory.currentStep?.eventId }));
  assert.deepEqual(after, before, 'Save/reload preserves choices, employer, outcome and next action');
  return after;
}

async function interviewAndResult(page, controls, attempt, touch) {
  const interview = `story.univ.job-hunt.selection.interview.${attempt}`;
  assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), interview);
  assert.equal(await page.evaluate(attempt => window.__slg.game.phone.mails.some(mail =>
    mail.id.startsWith(`story.univ.job-hunt.selection.result.${attempt}.`)), attempt), false);
  await saveReload(page, controls);
  const areaId = await page.evaluate(() => window.__slgStory.currentStep.trigger.place.areaIds[0]);
  assert.equal(await controls.talk('univ.career.interviewer', areaId), 'choice');
  await shot(page, `interview-${attempt}`);
  await choose(page, controls, 'experience', touch);
  const resultId = await page.evaluate(() => window.__slgStory.currentStep?.eventId);
  assert.ok(resultId.startsWith(`story.univ.job-hunt.selection.result.${attempt}.`));
  const mail = await page.evaluate(id => window.__slg.game.phone.mails.find(mail => mail.id === id), resultId);
  assert.ok(mail, 'Interview completion delivers the result mail');
  await saveReload(page, controls);
  assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), resultId, 'Receiving the mail alone does not complete the result');
  await controls.openPhone('mail');
  await controls.click(`[data-mail="${resultId}"]`);
  await shot(page, `result-${attempt}`);
  await controls.closePhone();
  assert.notEqual(await page.evaluate(() => window.__slgStory.currentStep?.eventId), resultId);
  return { id: resultId, subject: mail.subject };
}

const scenarios = [
  { id: 'university-it', kind: 'application', route: 'university', job: 'it', outcome: 'offer' },
  { id: 'vocational-service', kind: 'application', route: 'vocational', job: 'service', outcome: 'offer' },
  { id: 'retry-local', kind: 'application', route: 'university', job: 'it', outcome: 'retry' },
  { id: 'regional', kind: 'application', route: 'university', job: 'local', outcome: 'regional' },
  ...['it', 'local', 'service'].map(job => ({ id: `work-${job}`, kind: 'work', job, outcome: 'offer' })),
  { id: 'employment-assignment', kind: 'employment', route: 'employment' },
  { id: 'cafe-hiring', kind: 'cafe', route: 'university' },
  { id: 'research-start', kind: 'research', route: 'university' },
  { id: 'third-floor', kind: 'floor' },
];

try {
  for (const touch of [false, true]) {
    const selected = touch ? scenarios.filter(spec => ['vocational-service', 'work-local', 'cafe-hiring'].includes(spec.id)) : scenarios;
    for (const spec of selected) {
      currentCase = `${touch ? 'mobile' : 'desktop'}-${spec.id}`;
      if (requestedCases && !requestedCases.includes(currentCase)) continue;
      const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        isMobile: touch, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const page = await context.newPage(); page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push({ case: currentCase, message: error.message }));
      const controls = new FullLifeControls(page, (kind, detail) => actions.push({ case: currentCase, kind, ...detail }));
      try {
        const seeded = await fixture(page, spec);
        let result;
        if (spec.kind === 'application') {
          assert.equal(await controls.talk(seeded.key, seeded.areaId), 'choice');
          await choose(page, controls, `apply-${spec.job}`, touch);
          const first = await interviewAndResult(page, controls, 1, touch);
          let second;
          if (spec.outcome === 'retry' || spec.outcome === 'regional') {
            assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.univ.job-hunt.review');
            await controls.talk('univ.career.senior', seeded.areaId);
            await choose(page, controls, spec.outcome, touch);
            if (spec.outcome === 'retry') {
              await controls.talk('univ.career.senior', seeded.areaId);
              await choose(page, controls, 'apply-local', touch);
              second = await interviewAndResult(page, controls, 2, touch);
              assert.match(second.id, /local\.offer$/);
            }
          }
          assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), 'story.univ.thesis');
          result = { first, second, saved: await saveReload(page, controls) };
        } else if (spec.kind === 'floor') {
          await controls.talk('office.elevator.panel', seeded.areaId);
          const label = await page.locator('#office-elevator-panel [data-floor="3"]').innerText();
          assert.match(label, /別会社/);
          await shot(page, 'elevator');
          await controls.click('#office-elevator-panel [data-floor="3"]');
          await page.waitForFunction(() => window.__slg.game.player.areaId === 'office-elevator-3');
          result = { floorLabel: label };
        } else {
          await controls.face(seeded.key, seeded.areaId);
          await page.locator('#view').focus(); await page.keyboard.press('KeyZ');
          if (spec.kind === 'work' || spec.kind === 'employment') {
            await page.locator('#story-cutscene').waitFor({ state: 'visible' });
            assert.match(await page.locator('#story-cutscene').innerText(), /新しい担当/);
            await shot(page, 'assignment');
          }
          assert.equal(await controls.read(), 'choice');
          const intro = await page.evaluate(() => window.__slgStory.lifeEvents.pending.event.intro.map(line => typeof line === 'string' ? line : line.text).join('\n'));
          const employer = { it: 'まちのシステム工房', local: 'みどり設備', service: 'まちのひろば運営' }[spec.job];
          if (employer) assert.ok(intro.includes(employer));
          if (spec.kind === 'employment') assert.match(intro, /店|本部/);
          await shot(page, 'choice');
          const choiceId = await page.locator('#life-choice [data-choice-id]').first().getAttribute('data-choice-id');
          assert.ok(choiceId); await choose(page, controls, choiceId, touch);
          if (spec.kind === 'research') {
            const next = await page.evaluate(() => window.__slgStory.currentStep?.eventId);
            assert.equal(next, 'story.univ.captcha', 'Research flows into the existing PC security event');
            assert.equal(await page.locator('#btn-save').isEnabled(), false, 'Saving waits for the next active choice to finish');
            result = { intro, choiceId, next, save: 'Covered by unit save/resume; the next required choice is already open in this UI checkpoint' };
          } else result = { intro, choiceId, saved: await saveReload(page, controls) };
        }
        assert.equal(await page.evaluate(() => localStorage.getItem('slg-map-save-v1')), 'normal-save-untouched');
        results.push({ case: currentCase, checkpoint: seeded, ...result });
        console.log(`PASS ${currentCase}`);
      } catch (error) {
        await shot(page, 'failure').catch(() => {});
        errors.push({ case: currentCase, message: String(error), stack: error.stack });
        throw error;
      } finally { await context.close(); }
    }
  }
  assert.ok(results.length > 0, 'At least one requested review case must run');
  assert.deepEqual(errors, []);
} finally {
  const paths = ['game/src/story/experience/univ-career.ts', 'game/src/story/experience/univ-career-flow.ts',
    'game/src/story/experience/univ-registration.ts', 'game/src/story/experience/univ-daily.ts',
    'game/src/story/experience/univ-security.ts', 'game/src/story/experience/univ-employment.ts',
    'game/src/story/experience/work-career-history.ts', 'game/src/story/experience/integration.ts',
    'game/src/story/events.ts', 'game/src/story/state.ts', 'game/src/scenes/library.ts', 'game/src/world/office-tower.ts',
    'game/src/render/people/campus-profiles.ts'];
  const hashes = Object.fromEntries(await Promise.all(paths.map(async path => [path,
    createHash('sha256').update(await readFile(resolve(root, path))).digest('hex')])));
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    note: 'Focused seeded review checkpoints; real UI after seed. Mobile uses touch choices and keyboard movement, not a physical phone or full-life run.',
    hashes, results, pictures, errors }, null, 2) + '\n');
  await writeFile(resolve(out, 'actions.json'), JSON.stringify(actions, null, 2) + '\n');
  await browser.close();
}
