import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';

// Slice branches are tested before the story and review entry points have been integrated.
if (process.env.GITHUB_ACTIONS === 'true' && !existsSync(new URL('../src/story/experience/integration.ts', import.meta.url))) {
  console.log('SKIP junior high admissions: normal and review entry points are wired in PR #133.');
  process.exit(0);
}

const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const shots = process.env.SLG_SHOTS;
const saveKey = 'slg-map-save-v1';
const application = 'story.jh.admissions.application';
const ticket = 'story.jh.admissions.ticket';
const reception = 'story.jh.admissions.reception';
const checkId = 'story.jh.admissions.check';
const guide = 'https://tonarimachi-hs.example/courses';
const applicationPage = 'https://tonarimachi-hs.example/admissions';
const teacher = 'school.high.teacher';
const examSeat = 'school.high.exam-seat';

const cases = [
  { name: 'normal-pass', width: 1280, height: 800, outcome: 'pass' },
  { name: 'review-pass', width: 390, height: 844, outcome: 'pass', review: 'jh-admissions-pass' },
  { name: 'review-alternate', width: 1280, height: 800, outcome: 'alternate', review: 'jh-admissions-retry' },
  { name: 'review-retry', width: 390, height: 844, outcome: 'retry', review: 'jh-admissions-retry' },
];

const browser = await chromium.launch();
if (shots) await mkdir(shots, { recursive: true });

const select = (locator, touch) => touch ? locator.tap() : locator.click();
const waitStep = (page, id) => page.waitForFunction(id => window.__slgStory?.currentStep?.eventId === id, id);
const choicePanel = page => page.locator('#life-choice');

async function ready(page, touch) {
  await page.waitForFunction(() => !!window.__slgStory && !window.__slg.renderer.stats.fading);
  if (touch && !await page.locator('#touch').evaluate(pad => pad.classList.contains('on'))) {
    await page.locator('#btn-touch').tap();
  }
}

async function continueGame(page, touch) {
  const resume = page.locator('#opening-menu [data-id="continue"]');
  await resume.waitFor({ state: 'attached' });
  // Reduced motion can open the menu immediately. Escape skips only while the animation is playing.
  if (!await resume.isVisible()) await page.keyboard.press('Escape');
  await select(resume, touch);
  await ready(page, touch);
}

async function readDialogue(page, touch) {
  for (let n = 0; n < 20; n++) {
    if (await choicePanel(page).isVisible()) return;
    const previous = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const dialog = window.__slg.game.dialog;
      return dialog && { index: dialog.index, line: dialog.lines[dialog.index] };
    });
    if (!previous || await choicePanel(page).isVisible()) return;
    await select(page.locator('#dialog'), touch);
    await page.waitForFunction(before => {
      const dialog = window.__slg.game.dialog;
      return !dialog || dialog.index !== before.index || dialog.lines[dialog.index] !== before.line ||
        !document.querySelector('#life-choice')?.hidden;
    }, previous);
  }
  assert.fail('Dialogue did not finish after 20 lines');
}

/** Position near the actor only. The interaction itself goes through the game controls. */
async function talk(page, touch, eventKey, insideCurrentArea = false) {
  const faced = await page.evaluate(async ({ eventKey, insideCurrentArea }) => {
    const { positionAt } = await import('/src/map/explorer.ts');
    const { crossingContains, getCrossings } = await import('/src/town-train/crossings.ts');
    const game = window.__slg.game;
    for (const area of insideCurrentArea ? [game.area] : game.world.areas.values()) {
      const actor = area.interactions.find(item => item.eventKey === eventKey);
      if (!actor) continue;
      const positions = [
        [actor.x, actor.y + 1, 'up'], [actor.x + 1, actor.y, 'left'],
        [actor.x, actor.y - 1, 'down'], [actor.x - 1, actor.y, 'right'],
      ];
      const crossings = getCrossings(area);
      for (const [x, y, facing] of positions) {
        const spawn = { areaId: area.def.id, x, y, facing };
        const feet = positionAt(spawn);
        // The crossing can close between placing the player and pressing the talk button.
        if (crossings.some(crossing => crossingContains(crossing, feet.x, feet.y))) continue;
        if (!game.warp(spawn)) continue;
        if (game.facingInteraction()?.id === actor.id) return true;
      }
    }
    return false;
  }, { eventKey, insideCurrentArea });
  assert.ok(faced, `Could not face ${eventKey}`);
  await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
  if (touch) await page.locator('#touch [data-act]').tap();
  else { await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
  await readDialogue(page, touch);
}

async function choose(page, touch, id) {
  await choicePanel(page).waitFor({ state: 'visible' });
  await select(choicePanel(page).locator(`[data-choice-id="${id}"]`), touch);
  await choicePanel(page).waitFor({ state: 'hidden' });
  await readDialogue(page, touch);
}

async function openPhoneApp(page, touch, app) {
  await select(page.locator('#btn-phone'), touch);
  await select(page.locator(`[data-app="${app}"]`), touch);
}

const webLink = (page, address) => page.locator(`[data-web-link="${address}"]`);

async function closePhone(page, touch) {
  await select(page.locator('#phone-close'), touch);
  await readDialogue(page, touch);
}

async function searchGuide(page, touch) {
  await openPhoneApp(page, touch, 'web');
  await page.locator('.phone-web-input').fill('隣町 高校');
  await page.locator('.phone-web-input').press('Enter');
  await select(page.locator(`[data-web-result="${guide}"]`), touch);
}

async function compareFromNotice(page, touch, capture) {
  await openPhoneApp(page, touch, 'mail');
  await select(page.getByRole('button', { name: /進路のお知らせ.*隣町高校のコース案内/ }), touch);
  const notice = await page.locator('.phone-mail-body').innerText();
  assert.match(notice, /授業や放課後/);
  assert.doesNotMatch(await page.locator('#dialog').textContent(), /授業や放課後の過ごし方を比べてから/);
  await select(page.locator('.phone-mail-link'), touch);
  await select(page.locator('.phone-mail-open-web'), touch);
  const article = page.locator('article.phone-web-page');
  const body = await article.innerText();
  for (const course of ['普通科', '情報技術科', '総合実務科']) assert.ok(body.includes(course));
  if (capture && shots) await page.screenshot({ path: `${shots}/desktop.png` });
  await select(webLink(page, guide + '/technical'), touch);
  assert.match(await article.innerText(), /プログラミング/);
  await select(webLink(page, 'https://school-voices.example/tonarimachi/technical'), touch);
  assert.match(await article.innerText(), /凪・1年/);
  await closePhone(page, touch);
}

async function openApplication(page, touch) {
  await searchGuide(page, touch);
  await select(webLink(page, applicationPage), touch);
  await closePhone(page, touch);
  await choicePanel(page).waitFor({ state: 'visible' });
  assert.equal(await choicePanel(page).locator('.life-check-total').count(), 3);
  assert.match(await choicePanel(page).locator('[data-choice-id="academic"]').innerText(), /成功率.*%/s);
  assert.match(await choicePanel(page).innerText(), /この出願の結果は、保存し直しても変わりません/);
}

async function resultMail(page, touch, subject, expectedText) {
  await openPhoneApp(page, touch, 'mail');
  await select(page.getByRole('button', { name: subject }), touch);
  assert.match(await page.locator('.phone-mail-body').innerText(), expectedText);
  await closePhone(page, touch);
}

async function seedOrdinarySave(page, legacyOutcome) {
  await page.goto(new URL('/review.html', base).href);
  await page.evaluate(async ({ saveKey, legacyOutcome }) => {
    const { createJhAdmissionsReviewSave } = await import('/src/app/jh-admissions-review.ts');
    const { buildWorld } = await import('/src/world/index.ts');
    const state = createJhAdmissionsReviewSave(buildWorld(), 'jh-admissions-pass');
    if (legacyOutcome) {
      state.story.stepsDone.push('story.jh.career', 'story.jh.exam');
      state.story.choices = { 'story.jh.career': 'academic', 'story.jh.exam': legacyOutcome };
      delete state.life;
    }
    localStorage.setItem(saveKey, JSON.stringify(state));
  }, { saveKey, legacyOutcome });
}

function checkpoint(page, slot) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), slot);
}

async function runCase(scenario) {
  const touch = scenario.width < 500;
  const context = await browser.newContext({ viewport: { width: scenario.width, height: scenario.height },
    hasTouch: touch, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const errors = [];
  const outgoing = [];
  context.on('page', page => {
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (new URL(request.url()).origin !== base.origin) outgoing.push(request.url()); });
  });
  try {
    const initialPage = await context.newPage();
    let page = initialPage;
    let slot = saveKey;
    if (scenario.review) {
      await page.goto(new URL('/review.html', base).href);
      const link = page.locator(`a[data-fresh-scene="${scenario.review}"]`);
      const [opened] = await Promise.all([context.waitForEvent('page'), select(link, touch)]);
      page = opened;
      slot = `${saveKey}.review.${scenario.review}`;
      await ready(page, touch);
    } else {
      await seedOrdinarySave(page, null);
      await page.goto(base.href);
      await continueGame(page, touch);
    }

    const start = performance.now();
    await waitStep(page, application);
    await compareFromNotice(page, touch, scenario.name === 'normal-pass');
    await talk(page, touch, 'school.classmate');
    await choose(page, touch, 'divide');

    await openApplication(page, touch);
    if (scenario.name === 'review-pass' && shots) await page.screenshot({ path: `${shots}/mobile.png` });
    if (scenario.name === 'normal-pass') {
      await choose(page, touch, 'prepare-more');
      await waitStep(page, application);
      assert.equal((await checkpoint(page, slot)).life.progress.checks.length, 0);
      await openApplication(page, touch);
    }
    await choose(page, touch, 'academic');
    await waitStep(page, ticket);
    const first = (await checkpoint(page, slot)).life.progress.checks.find(check => check.id === checkId && check.attempt === 1);
    assert.equal(first.succeeded, scenario.outcome === 'pass');
    assert.equal(first.choiceId, 'academic');

    await talk(page, touch, 'school.teacher');
    await waitStep(page, reception);
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.assets.items.some(
      item => item.itemId === 'exam-ticket' && item.quantity === 1), slot);
    await page.reload();
    if (scenario.review) await ready(page, touch);
    else await continueGame(page, touch);
    await waitStep(page, reception);
    assert.deepEqual((await checkpoint(page, slot)).life.progress.checks, [first]);
    await talk(page, touch, teacher);
    await talk(page, touch, examSeat);
    await choose(page, touch, 'mark');

    const passed = scenario.outcome === 'pass';
    await resultMail(page, touch, /高校入試の結果/, passed ? /普通科に合格/ : /不合格.*二次募集/s);
    await talk(page, touch, teacher);
    let enrolled = 'academic';
    if (!passed) {
      await choose(page, touch, scenario.outcome);
      await talk(page, touch, teacher);
      if (scenario.outcome === 'alternate') {
        enrolled = 'technical';
        await choose(page, touch, enrolled);
      } else {
        await choose(page, touch, 'conditions');
        await talk(page, touch, teacher);
        await choose(page, touch, enrolled);
        await talk(page, touch, examSeat);
        await choose(page, touch, 'outline');
        await resultMail(page, touch, /二次募集の結果/, /普通科に合格/);
        await talk(page, touch, teacher);
        const [unchanged, retry] = (await checkpoint(page, slot)).life.progress.checks;
        assert.deepEqual(unchanged, first);
        assert.equal(retry.attempt, 2);
        assert.equal(retry.succeeded, true);
      }
    }

    await page.waitForFunction(() => window.__slgStory.phase === 'milestone');
    await readDialogue(page, touch);
    await talk(page, touch, teacher);
    await choose(page, touch, 'go');
    const schoolStep = `story.hs.arrival.${enrolled}`;
    await waitStep(page, schoolStep + '.meet');
    assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), 'town-neighbor');
    await talk(page, touch, schoolStep + '.meet', true);
    await waitStep(page, schoolStep + '.classroom');
    await talk(page, touch, teacher);
    await page.waitForFunction(id => window.__slgStory.stepsDone.includes(id), schoolStep + '.classroom');
    if (scenario.review) assert.equal(await checkpoint(page, saveKey), null);
    assert.deepEqual(errors, []);
    assert.deepEqual(outgoing, []);
    console.log(`PASS ${scenario.name} ${scenario.width}×${scenario.height}: ${(performance.now() - start).toFixed(0)} ms to first day (position assistance)`);
  } finally { await context.close(); }
}

try {
  for (const scenario of cases) await runCase(scenario);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await seedOrdinarySave(page, 'stuck');
    await page.goto(base.href);
    await continueGame(page, true);
    await page.waitForFunction(() => window.__slgStory.phase === 'milestone');
    const saved = await checkpoint(page, saveKey);
    assert.equal(saved.story.choices['story.jh.exam'], 'stuck');
    assert.equal(saved.story.choices[application], undefined);
    assert.ok(!saved.life.progress.checks.some(record => record.id === checkId));
    assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('exam-ticket')), 0);
    console.log('PASS ordinary legacy save after the exam resumes at the milestone');
  } finally { await context.close(); }
} finally { await browser.close(); }
