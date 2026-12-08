import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import { startWorldDirection } from './lib/world-input.mjs';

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
const admissions = 'https://tonarimachi-hs.example/admissions/guide';
const voices = 'https://school-voices.example/tonarimachi';
const teacher = 'school.high.teacher';
const examSeat = 'school.high.exam-seat';

const cases = [
  { name: 'normal-pass', width: 1280, height: 800, outcome: 'pass' },
  { name: 'review-pass', width: 390, height: 844, outcome: 'pass', review: 'jh-admissions-pass' },
  { name: 'review-alternate', width: 1280, height: 800, outcome: 'alternate', review: 'jh-admissions-retry' },
  { name: 'review-retry', width: 390, height: 844, outcome: 'retry', review: 'jh-admissions-retry' },
];

const browser = await chromium.launch({
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: process.env.SLG_BROWSER_ARGS?.split(' ').filter(Boolean) ?? [],
});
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

async function openReviewScene(menu, touch, id) {
  await menu.goto(new URL('/review.html', base).href);
  const link = menu.locator(`a[data-fresh-scene="${id}"]`);
  const [page] = await Promise.all([menu.context().waitForEvent('page'), select(link, touch)]);
  await ready(page, touch);
  return page;
}

async function continueGame(page, touch) {
  const resume = page.locator('#opening-menu [data-id="continue"]');
  const tap = page.locator('#opening-tap');
  await page.waitForFunction(() => !document.querySelector('#opening-tap')?.hidden || document.querySelector('#opening-menu [data-id="continue"]'));
  if (await tap.isVisible()) await select(tap, touch);
  await resume.waitFor({ state: 'attached' });
  // Reduced motion can open the menu immediately. Escape skips only while the animation is playing.
  if (!await resume.isVisible()) await page.keyboard.press('Escape');
  await select(resume, touch);
  await ready(page, touch);
}

async function readDialogue(page, touch, options = {}) {
  for (let n = 0; n < 20; n++) {
    if (await choicePanel(page).isVisible()) return;
    const previous = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const dialog = window.__slg.game.dialog;
      return dialog && { index: dialog.index, line: dialog.lines[dialog.index] };
    });
    // A queued clip can open on either of those frames without opening a dialog.
    const cutscene = page.locator('#story-cutscene');
    if (await cutscene.isVisible()) {
      options.cutscenes?.push(await page.evaluate(() => window.__slgStory.schoolSequence?.phase));
      await select(cutscene.locator('[data-cutscene-skip]'), touch);
      await cutscene.waitFor({ state: 'hidden' });
      continue;
    }
    const time = page.locator('#story-guide[data-kind="time"]');
    if (options.timeCards && await time.isVisible()) {
      await select(time.locator('.story-guide-primary'), touch);
      await time.waitFor({ state: 'hidden' });
      continue;
    }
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
async function talk(page, touch, eventKey, insideCurrentArea = false, afterAction, readingOptions) {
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
  await readDialogue(page, touch, readingOptions);
  if (touch) await page.locator('#touch [data-act]').tap();
  else { await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
  await afterAction?.();
  await readDialogue(page, touch, readingOptions);
}

async function checkSeatedPlayer(page, eventKey, captureName) {
  await page.waitForFunction(() => window.__slg.game.seated);
  const state = await page.evaluate(async key => {
    const { feetAtTile } = await import('/src/core/coords.ts');
    const game = window.__slg.game;
    const seat = game.area.interactions.find(actor => actor.eventKey === key);
    const chair = seat && game.area.objects.find(object => object.kind === 'chair-wood' &&
      object.x >= seat.x && object.x < seat.x + (seat.w ?? 1) &&
      object.y >= seat.y && object.y < seat.y + (seat.h ?? 1));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { player: { ...game.player }, chair,
      expected: chair && { areaId: game.area.def.id, ...feetAtTile(chair.x, chair.y), facing: chair.facing } };
  }, eventKey);
  assert.ok(state.chair, `${eventKey} has a real chair`);
  assert.deepEqual(state.player, state.expected, `${eventKey}: the player sits on the chair facing the same direction`);
  if (shots && captureName) await page.screenshot({ path: `${shots}/${captureName}.png` });
}

async function finishEntranceCeremony(page, touch, captureName, cutscenes) {
  for (let n = 0; n < 20; n++) {
    const next = await page.waitForFunction(() => {
      if (window.__slgStory.save().entranceCeremony === 'story.hs.entrance') return 'done';
      const cutscene = document.querySelector('#story-cutscene');
      return window.__slg.game.dialog || (cutscene && !cutscene.hidden) ? 'read' : false;
    }, undefined, { timeout: 60_000 });
    const state = await next.jsonValue();
    await next.dispose();
    if (state === 'done') {
      assert.ok(cutscenes.includes('high-school-movie'), 'High school plays its short entrance movie');
      await checkSeatedPlayer(page, 'school.high.classroom.seat', captureName);
      assert.equal(await page.evaluate(() => window.__slgStory.save().entranceHomeroom), 'story.hs.entrance');
      return;
    }
    await readDialogue(page, touch, { cutscenes });
  }
  assert.fail('The short entrance movie did not reach the first homeroom');
}

/** From reception to the exam seat: movement and action must be real input.
 * Read-only map data supplies a short route, without warping or changing story state. */
async function walkToExamSeat(page, touch) {
  const position = () => page.evaluate(() => ({ ...window.__slg.game.player, fading: window.__slg.renderer.stats.fading }));
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  await page.locator('#view').focus();
  async function hold(dir, until) {
    const release = await startWorldDirection(page, dir, { touch, cdp });
    try { await until(); }
    finally { await release(); }
  }
  try {
    const route = await page.evaluate(async key => {
      const { findPath } = await import('/src/world/path.ts');
      const { SCHOOL_CLASSROOM } = await import('/src/world/school-layout.ts');
      const game = window.__slg.game, area = game.area;
      const found = area.interactions.find(item => item.eventKey === key);
      const actor = found && { ...found, ...SCHOOL_CLASSROOM.examSeat };
      if (!actor || area.solid[actor.y * area.width + actor.x] || area.portalAt.has(actor.y * area.width + actor.x)) return null;
      const start = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
      const approaches = [[0,1,'up'],[1,0,'left'],[0,-1,'down'],[-1,0,'right']].flatMap(([dx,dy,facing]) => {
        const path = findPath(area, start, { x: actor.x + dx, y: actor.y + dy });
        return path ? [{ path, facing }] : [];
      });
      approaches.sort((a,b) => a.path.length - b.path.length);
      return approaches[0] ?? null;
    }, examSeat);
    assert.ok(route, 'A non-overlapping exam seat is reachable from the teacher');
    const initial = await position();
    for (let i = 1; i < route.path.length;) {
      const prev = route.path[i - 1], next = route.path[i];
      const horizontal = next.x !== prev.x;
      const axis = horizontal ? 'x' : 'y';
      const sign = horizontal ? Math.sign(next.x - prev.x) : Math.sign(next.y - prev.y);
      // Combine straight runs and use short feedback-controlled key holds. The game
      // can update several frames between Playwright polling and key release.
      let end = i;
      while (end + 1 < route.path.length && (horizontal
        ? route.path[end + 1].y === prev.y && Math.sign(route.path[end + 1].x - route.path[end].x) === sign
        : route.path[end + 1].x === prev.x && Math.sign(route.path[end + 1].y - route.path[end].y) === sign)) end++;
      const last = route.path[end];
      const target = horizontal ? last.x * 16 + 8 : last.y * 16 + 11;
      for (let pulse = 0; pulse < 35; pulse++) {
        const delta = target - (await position())[axis];
        const actual = await position();
        const tile = horizontal ? Math.floor(actual.x / 16) : Math.floor((actual.y - 4) / 16);
        if (tile === (horizontal ? last.x : last.y) && Math.abs(delta) <= 7) break;
        const dir = horizontal ? (delta > 0 ? 'right' : 'left') : (delta > 0 ? 'down' : 'up');
        await hold(dir, () => page.waitForTimeout(Math.max(15, Math.min(150, Math.abs(delta) * 1000 / 72 - 35))));
      }
      const actual = await position();
      assert.equal(actual.areaId, initial.areaId);
      assert.equal(Math.floor(actual.x / 16), last.x, JSON.stringify({prev,last,actual}));
      assert.equal(Math.floor((actual.y - 4) / 16), last.y, JSON.stringify({prev,last,actual}));
      i = end + 1;
    }
    // Turn toward the seat using a brief ordinary movement input.
    if ((await position()).facing !== route.facing) await hold(route.facing, () => page.waitForTimeout(25));
    assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), examSeat);
    if (touch) await page.locator('#touch [data-act]').tap();
    else await page.keyboard.press('KeyZ');
    await readDialogue(page, touch);
    console.log('PASS ' + (touch ? 'touch' : 'desktop') + ': walked from reception to the empty exam seat without teleporting');
  } finally { await cdp?.detach(); }
}

/** Keep in sync with JH_EXAM_QUESTIONS (index of the correct option per question). */
const EXAM_CORRECT = { 1: [0, 1, 2, 1], 2: [1, 0, 2, 2] };

/** The real exam: answer each question, review, confirm, and submit once. Right or wrong is never shown. */
async function takeExam(page, touch, attempt, correct) {
  const panel = choicePanel(page);
  await panel.locator('[data-jh-exam]').waitFor({ state: 'visible' });
  const resolved = () => page.evaluate(({ id, attempt }) => window.__slgStory.lifeEvents.state.checkResult(id, attempt), { id: checkId, attempt });
  const shot = name => shots && correct && page.screenshot({ path: `${shots}/${touch ? 'mobile' : 'desktop'}-exam-${attempt}-${name}.png` });
  let number = 0;
  for (const right of EXAM_CORRECT[attempt]) {
    await select(panel.locator(`[data-exam-option="${correct ? right : (right + 1) % 3}"]`), touch);
    if (!number++) await shot('question');
    assert.doesNotMatch(await panel.innerText(), /正解|おしい|解き方の例|点/);
    await select(panel.locator('[data-exam-next]'), touch);
  }
  await shot('review');
  await select(panel.locator('[data-exam-next="confirm"]'), touch);
  await shot('confirm');
  assert.equal(await resolved(), undefined, 'Reviewing does not resolve the result');
  assert.match(await panel.innerText(), /提出すると、解答は変えられません/);
  await select(panel.locator('[data-exam-submit]'), touch);
  await panel.waitFor({ state: 'hidden' });
  assert.notEqual(await resolved(), undefined, 'Submitting commits the result');
  await readDialogue(page, touch);
}

async function choose(page, touch, id) {
  await choicePanel(page).waitFor({ state: 'visible' });
  const arrival = choicePanel(page).locator('[data-career-stage="arrival"]');
  if (await arrival.isVisible()) {
    await select(arrival.getByRole('button', { name: '会場に入る', exact: true }), touch);
    await select(choicePanel(page).locator('[data-answer-id]').first(), touch);
    await select(choicePanel(page).getByRole('button', { name: '回答を見直す', exact: true }), touch);
    assert.equal(await page.evaluate(() => window.__slgStory.lifeEvents.state.checkResult('story.hs.career')), undefined,
      'Reading the task and reviewing an answer do not resolve the examination');
  }
  if (await choicePanel(page).getByRole('button', { name: '問1を見る', exact: true }).count()) {
    // 入試の問題用紙：提出ボタンは操作を終えるまで押せない。選ぶ手のつけ方に合わせて操作する。
    const step = name => select(choicePanel(page).getByRole('button', { name, exact: true }), touch);
    if (id === 'draw') {
      for (const name of ['問1の図を描く', 'えんぴつ3本とノート2冊で480円', 'えんぴつ1本とノート2冊で320円']) await step(name);
    } else {
      for (const name of ['問1を見る', '問1に印をつけて、次の問題へ', '27', '16cm', '問1を見る', '印をつけた問1に戻る', '途中までの考えを書く']) await step(name);
    }
  }
  if ((id === 'evidence' || id === 'diagram') && await choicePanel(page).locator('[data-practice-method]').count()) {
    // 教卓のプリントの紙面：方法を選び、2問に答え（採点と解き方の例を読み）、終える。
    const [method, first, second] = id === 'evidence' ? ['計算で解く', '20人', '25％'] : ['図で解く', '4区画', '25％'];
    const click = name => select(choicePanel(page).getByRole('button', { name, exact: true }), touch);
    await click(method);
    await click(first);
    await click('次の問題へ');
    await click(second);
    await select(choicePanel(page).locator('[data-practice-next="finish"]'), touch);
    await choicePanel(page).waitFor({ state: 'hidden' });
    await readDialogue(page, touch);
    return;
  }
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
  await page.locator('#phone-close').waitFor({ state: 'hidden' });
  await readDialogue(page, touch, { timeCards: true });
}

/** A completed mail event can queue the next time card before saving becomes available. */
async function readyToSave(page, touch) {
  await choicePanel(page).waitFor({ state: 'hidden' });
  for (let n = 0; n < 20; n++) {
    await readDialogue(page, touch, { timeCards: true });
    const next = await page.waitForFunction(() => {
      const visible = selector => {
        const element = document.querySelector(selector);
        return element && !element.hidden && element.getClientRects().length > 0;
      };
      if (window.__slg.game.dialog || visible('#story-guide[data-kind="time"]') || visible('#story-cutscene')) return 'read';
      const save = document.querySelector('#btn-save');
      return save && !save.disabled && !window.__slg.renderer.stats.fading ? 'save' : false;
    });
    const action = await next.jsonValue();
    await next.dispose();
    if (action === 'save') return;
  }
  assert.fail('Story presentations did not settle before saving');
}

async function searchGuide(page, touch) {
  await openPhoneApp(page, touch, 'web');
  await page.locator('.phone-web-input').fill('隣町 高校');
  if (touch) await page.locator('.phone-web-submit').tap();
  else await page.locator('.phone-web-input').press('Enter');
  await page.locator('[data-web-view="results"]').waitFor();
  const results = await page.locator('[data-web-result]').evaluateAll(rows => rows.map(row => row.dataset.webResult));
  for (const address of [guide, voices]) {
    assert.equal(results.filter(result => result === address).length, 1, 'The school search includes ' + address);
  }
  await select(page.locator(`[data-web-result="${guide}"]`), touch);
}

async function compareSchoolGuide(page, touch, capture) {
  await searchGuide(page, touch);
  const article = page.locator('article.phone-web-page');
  const address = page.locator('.phone-web-address');
  assert.equal(await address.textContent(), guide);
  assert.equal(await article.locator('.school-course-art').count(), 3);
  const body = await article.innerText();
  for (const course of ['普通科', '情報技術科', '総合実務科']) assert.ok(body.includes(course));
  assert.deepEqual(await article.locator('tbody th').allTextContents(), ['授業', '部活の例', '入試で見る点']);
  const commute = article.locator('section', { has: page.getByRole('heading', { name: '通学・アクセス' }) });
  const sharedRoute = await commute.innerText();
  assert.match(sharedRoute, /隣町駅.*駅前広場.*西の踏切.*正面入口/s);
  assert.equal(await article.evaluate(node => node.scrollWidth === node.clientWidth), true, 'the comparison fits the phone width');
  if (capture && shots) await page.screenshot({ path: `${shots}/desktop.png` });
  await select(webLink(page, guide + '/technical'), touch);
  assert.match(await article.innerText(), /プログラミング/);
  assert.equal(await article.locator('.school-course-photo canvas').count(), 1);
  assert.equal(await commute.innerText(), sharedRoute);
  await select(address, touch);
  assert.equal(await page.locator('.phone-web-address-full').innerText(), guide + '/technical');
  await select(address, touch);
  await select(webLink(page, voices + '/technical'), touch);
  assert.match(await article.innerText(), /ナギ・1年/);
  assert.equal(await address.textContent(), voices + '/technical');
  await select(page.locator('#phone-back'), touch);
  assert.equal(await address.textContent(), guide + '/technical');
  await select(webLink(page, admissions), touch);
  assert.equal(await address.textContent(), admissions);
  assert.match(await article.innerText(), /このページから出願はできません.*担任/s);
  assert.equal(await commute.innerText(), sharedRoute);
  await select(page.locator('#phone-back'), touch);
  assert.equal(await address.textContent(), guide + '/technical');
  await select(page.locator('#phone-back'), touch);
  assert.equal(await address.textContent(), guide);
  await select(page.locator('#phone-back'), touch);
  assert.equal(await page.locator('.phone-web-input').inputValue(), '隣町 高校');
  await closePhone(page, touch);
}

async function openApplication(page, touch) {
  await talk(page, touch, 'school.teacher');
  await choicePanel(page).waitFor({ state: 'visible' });
  // 合否は試験の提出で決まる。出願画面の合格見込みは「試験前の見込み」として3コース分だけ出る。
  assert.equal(await choicePanel(page).locator('.life-check-total').count(), 3);
  assert.match(await choicePanel(page).locator('[data-choice-id="academic"]').innerText(), /試験前の合格見込み.*%/s);
  assert.match(await choicePanel(page).innerText(), /試験を受ける前の見込みです。合否は、試験の答案を提出したときに決まります/);
  assert.doesNotMatch(await choicePanel(page).innerText(), /保存し直しても変わりません/);
  // The way back to preparation stays reachable.
  assert.equal(await choicePanel(page).locator('[data-choice-id="prepare-more"]').isVisible(), true);
}

async function resultMail(page, touch, subject, expectedText) {
  // The exam is followed by a "days later" scene before the result mail is read.
  const later = page.locator('#story-guide[data-kind="time"]');
  await later.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await later.isVisible()) {
    assert.match(await later.innerText(), /数日後/);
    await select(later.locator('.story-guide-primary'), touch);
    await later.waitFor({ state: 'hidden' });
  }
  await page.waitForFunction(() => window.__slg.game.player.areaId === 'home-family-interior' && !window.__slg.renderer.stats.fading);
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

async function verifyCareerLabels({ width, height }) {
  const touch = width < 500;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
  const slot = `${saveKey}.review.hs-career`;
  const career = 'story.hs.career';
  try {
    const page = await openReviewScene(await context.newPage(), touch, 'hs-career');
    await waitStep(page, career);
    await talk(page, touch, teacher, true);
    const confirmation = page.locator('.evidence-career-confirmation .life-check-total');
    const savedCheck = async () => (await checkpoint(page, slot))?.life?.progress?.checks.find(check => check.id === career);
    let applicationEstimate;
    for (const [route, candidate, label] of [
      ['university', 'apply-info', '合格見込み'], ['vocational', 'vocational', '合格見込み'], ['employment', 'employment', '成功率'],
    ]) {
      await select(page.locator(`[data-career-route="${route}"]`), touch);
      const option = page.locator(`[data-choice-id="${candidate}"]`);
      const estimate = await option.locator('.life-check-total').innerText();
      assert.match(estimate, new RegExp(`^${label} \\d+%$`));
      await select(option, touch);
      assert.equal(await confirmation.innerText(), estimate);
      assert.equal(await savedCheck(), undefined, 'previewing is not submitting an application');
      if (route === 'university') applicationEstimate = estimate;
      await select(page.locator('[data-career-cancel]'), touch);
    }
    await select(page.locator('[data-career-route="university"]'), touch);
    await select(page.locator('[data-choice-id="apply-info"]'), touch);
    await select(page.locator('[data-career-confirm="apply-info"]'), touch);
    await choicePanel(page).waitFor({ state: 'hidden' });
    await readDialogue(page, touch, { timeCards: true });
    await waitStep(page, 'story.hs.career-exam');
    assert.equal(await savedCheck(), undefined, 'Submitting an application does not resolve the examination');
    await readyToSave(page, touch);
    await select(page.locator('#btn-save'), touch);
    await select(page.locator('[data-save-action="save"]'), touch);
    await page.locator('.save-status', { hasText: '保存しました' }).waitFor();
    assert.equal((await checkpoint(page, slot)).story.choices[career], 'apply-info');
    await page.reload();
    await ready(page, touch);
    await waitStep(page, 'story.hs.career-exam');
    assert.equal(await savedCheck(), undefined, 'Reloading the submitted application preserves the pending examination');
    await readDialogue(page, touch, { timeCards: true });
    await talk(page, touch, teacher, true);
    await choose(page, touch, 'apply-info');
    const committed = await savedCheck();
    assert.ok(committed, 'Taking the examination records its result');
    assert.equal(committed.choiceId, 'apply-info');
    assert.equal(`合格見込み ${committed.probability}%`, applicationEstimate);
    await resultMail(page, touch, /選考結果が届きました/, /先日受けた試験・面接の結果/);
    const resultId = `story.hs.career-result.1.${committed.routeId}`;
    await page.waitForFunction(id => window.__slgStory.stepsDone.includes(id), resultId);
    await readyToSave(page, touch);
    await select(page.locator('#btn-save'), touch);
    await select(page.locator('[data-save-action="save"]'), touch);
    await page.locator('.save-status', { hasText: '保存しました' }).waitFor();
    await page.reload();
    await ready(page, touch);
    assert.deepEqual(await savedCheck(), committed);
    const saved = await checkpoint(page, slot);
    assert.equal(saved.life.history.filter(entry => entry.eventId === 'story.hs.career-exam').length, 1);
    assert.ok(saved.story.stepsDone.includes(resultId));
    console.log(`PASS ${width}×${height}: career previews, submitted application reload, examination, result mail and stable saved result`);
  } finally { await context.close(); }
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
      page = await openReviewScene(initialPage, touch, scenario.review);
      slot = `${saveKey}.review.${scenario.review}`;
    } else {
      await seedOrdinarySave(page, null);
      await page.goto(base.href);
      await continueGame(page, touch);
    }

    const start = performance.now();
    await waitStep(page, application);
    assert.equal(await page.locator('#story-hud .story-tasks li').count(), 0, 'preparation is not announced before the teacher consultation');
    await talk(page, touch, 'school.teacher'); // first visit is a consultation, not an application
    assert.equal(await choicePanel(page).isVisible(), false);
    await compareSchoolGuide(page, touch, scenario.name === 'normal-pass');
    assert.equal(await choicePanel(page).isVisible(), false); // reading a site never opens an application
    await talk(page, touch, 'school.classmate');
    await choose(page, touch, 'divide');

    await openApplication(page, touch);
    if (shots && ['normal-pass', 'review-pass'].includes(scenario.name)) await page.screenshot({ path: `${shots}/${touch ? 'mobile' : 'desktop'}-application.png` });
    if (scenario.name === 'normal-pass') {
      await choose(page, touch, 'prepare-more');
      await waitStep(page, application);
      await talk(page, touch, 'school.admissions.practice');
      await choose(page, touch, 'evidence');
      assert.equal((await checkpoint(page, slot)).life.progress.checks.length, 0);
      await openApplication(page, touch);
    }
    await choose(page, touch, 'academic');
    await waitStep(page, ticket);
    assert.deepEqual((await checkpoint(page, slot)).life.progress.checks, [], 'The application does not resolve the result');

    await talk(page, touch, 'school.teacher');
    await waitStep(page, reception);
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.assets.items.some(
      item => item.itemId === 'exam-ticket' && item.quantity === 1), slot);
    await page.reload();
    if (scenario.review) await ready(page, touch);
    else await continueGame(page, touch);
    await waitStep(page, reception);
    assert.deepEqual((await checkpoint(page, slot)).life.progress.checks, []);
    await talk(page, touch, teacher);
    if (shots && ['normal-pass', 'review-pass'].includes(scenario.name)) await page.screenshot({ path: `${shots}/${touch ? 'mobile' : 'desktop'}-reception.png` });
    await walkToExamSeat(page, touch);
    if (shots && ['normal-pass', 'review-pass'].includes(scenario.name)) await page.screenshot({ path: `${shots}/${touch ? 'mobile' : 'desktop'}-exam.png` });
    const passed = scenario.outcome === 'pass';
    // Answering all correctly never lowers the chance, so passes pass; the others answer wrongly, as no answers score.
    await takeExam(page, touch, 1, passed);
    const first = (await checkpoint(page, slot)).life.progress.checks.find(check => check.id === checkId && check.attempt === 1);
    assert.equal(first.succeeded, passed);
    assert.match(first.choiceId, /^submit-academic-\d$/);
    await page.reload();
    if (scenario.review) await ready(page, touch);
    else await continueGame(page, touch);
    assert.deepEqual((await checkpoint(page, slot)).life.progress.checks, [first], 'Reloading keeps the submitted result');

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
        await walkToExamSeat(page, touch);
        await takeExam(page, touch, 2, true);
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
    // 卒業のあと「2ヶ月後」の時間の札を閉じてから高校が始まる（#290）。
    const timeCard = page.locator('#story-guide[data-kind="time"]');
    await page.waitForFunction(id => window.__slgStory?.currentStep?.eventId === id ||
      !!document.querySelector('#story-guide[data-kind="time"]:not([hidden])'), schoolStep + '.meet');
    if (await timeCard.isVisible()) {
      assert.match(await timeCard.innerText(), /2ヶ月後/);
      await select(timeCard.locator('.story-guide-primary'), touch);
      await timeCard.waitFor({ state: 'hidden' });
    }
    await waitStep(page, schoolStep + '.meet');
    assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), 'town-neighbor');
    await talk(page, touch, schoolStep + '.meet', true);
    await waitStep(page, schoolStep + '.classroom');
    const cutscenes = [];
    await talk(page, touch, 'high-school.class-list', false, undefined, { cutscenes });
    const captureSeat = ['normal-pass', 'review-pass'].includes(scenario.name)
      ? `${touch ? 'mobile' : 'desktop'}-classroom-seated` : undefined;
    await finishEntranceCeremony(page, touch, captureSeat, cutscenes);
    await page.waitForFunction(id => window.__slgStory.stepsDone.includes(id), schoolStep + '.classroom');
    await waitStep(page, 'story.hs.entrance');
    await talk(page, touch, 'school.high.friend');
    await page.waitForFunction(() => window.__slgStory.stepsDone.includes('story.hs.entrance'));
    await waitStep(page, 'story.hs.first-night');
    if (scenario.review) assert.equal(await checkpoint(page, saveKey), null);
    assert.deepEqual(errors, []);
    assert.deepEqual(outgoing, []);
    console.log(`PASS ${scenario.name} ${scenario.width}×${scenario.height}: ${(performance.now() - start).toFixed(0)} ms through the short entrance movie, seated homeroom, classmate and dismissal (position assistance)`);
  } finally { await context.close(); }
}

try {
  const selected = new Set(process.argv.slice(2));
  for (const scenario of cases) if (!selected.size || selected.has(scenario.name)) {
    await runCase(scenario);
    if (scenario.outcome === 'pass') await verifyCareerLabels(scenario);
  }
  if (selected.size && !selected.has('legacy')) process.exitCode = 0;
  else {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await seedOrdinarySave(page, 'stuck');
    await page.goto(base.href);
    await continueGame(page, true);
    await readDialogue(page, true);
    await page.waitForFunction(() => window.__slgStory.phase === 'milestone');
    const saved = await checkpoint(page, saveKey);
    assert.equal(saved.story.choices['story.jh.exam'], 'stuck');
    assert.equal(saved.story.choices[application], undefined);
    assert.ok(!saved.life.progress.checks.some(record => record.id === checkId));
    assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('exam-ticket')), 0);
    console.log('PASS ordinary legacy save after the exam resumes at the milestone');
  } finally { await context.close(); }
  }
} finally { await browser.close(); }
