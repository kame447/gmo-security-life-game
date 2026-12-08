import assert from 'node:assert/strict';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { FullLifeControls } from './lib/full-life-controls.mjs';

// One real playthrough. No fabricated progress, player assignment, time scaling,
// collision overrides, or calls to story/event completion methods are allowed.
const url = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const out = resolve(process.env.SLG_SHOTS ?? '/tmp/gmo-full-life');
const resume = process.argv.includes('--continue');
await mkdir(out, { recursive: true });
const launch = { headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] };
const profile = process.env.SLG_LIFE_PROFILE;
const browser = profile ? null : await chromium.launch(launch);
const context = profile ? await chromium.launchPersistentContext(profile, { ...launch, viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  : await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const errors = [], log = [], started = Date.now();
let lastStep, lastStage, iteration = 0, sameStepIterations = 0;
page.on('pageerror', error => errors.push(error.stack ?? error.message));
const record = (kind, details) => {
  const row = { ms: Date.now() - started, kind, ...details };
  log.push(row);
  if (['step', 'choice', 'interact', 'portal', 'web', 'train', 'route-replan', 'finished', 'failure'].includes(kind)) console.log(kind.toUpperCase(), JSON.stringify(row));
};
const c = new FullLifeControls(page, record, { inputProjection: process.env.SLG_INPUT_PROJECTION });

async function checkpoint(name) {
  const safe = name.replace(/[^a-z0-9-]/gi, '-');
  await page.screenshot({ path: resolve(out, safe + '.png') });
  await writeFile(resolve(out, 'actions.json'), JSON.stringify(log, null, 2));
  const snapshot = await page.evaluate(() => ({ saved: localStorage.getItem('slg-map-save-v1'),
    story: window.__slgStory?.save(), player: window.__slg?.game.player,
    audit: window.__fullLifeAudit }));
  await writeFile(resolve(out, 'latest-state.json'), JSON.stringify(snapshot, null, 2));
}

async function inspect() {
  return page.evaluate(async () => {
    const story = window.__slgStory, game = window.__slg.game;
    const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
    const { experienceWindowOpen } = await import('/src/story/experience/registry.ts');
    const life = story.lifeEvents.state;
    const required = STORY_EXPERIENCES.scenes.filter(entry => entry.mode === 'required' &&
      entry.scene.event.id === story.currentStep?.eventId && experienceWindowOpen(entry.at, story.experiencePosition, life));
    const preparationFor = (entry, seen = new Set()) => {
      if (seen.has(entry.scene.event.id)) return;
      seen.add(entry.scene.event.id);
      for (const condition of entry.scene.event.when ?? []) {
        if (condition.kind !== 'experienced' || condition.value === false || life.experienced(condition.eventId)) continue;
        const preparation = STORY_EXPERIENCES.scenes.find(candidate => candidate.mode === 'preparation' &&
          candidate.scene.event.id === condition.eventId && experienceWindowOpen(candidate.at, story.experiencePosition, life));
        if (preparation) return life.meets(preparation.scene.event.when) ? preparation : preparationFor(preparation, seen);
      }
    };
    const scenes = required.filter(entry => life.meets(entry.scene.event.when));
    if (!scenes.length) {
      const preparation = required.map(entry => preparationFor(entry)).find(Boolean);
      if (preparation) scenes.push(preparation);
    }
    const current = story.currentStep;
    return { phase: story.phase, stage: story.stage.id, stageName: story.stage.name, step: current?.eventId,
      trigger: current?.trigger, scenes: scenes.map(entry => ({ trigger: entry.scene.trigger, handoff: entry.scene.handoff })),
      classList: story.schoolClassListTarget, entrance: story.schoolEntranceTarget,
      awaitingClubDay: story.awaitingClubDay, awaitingClubLesson: story.awaitingClubLesson, awaitingHighSchoolLesson: story.awaitingHighSchoolLesson, livesInNeighbor: story.livesInNeighbor,
      admissionsOrientationDone: life.experienced('story.jh.admissions.orientation'),
      parentsShopping: life.experienced('story.later.parents.greeting') && life.experienced('story.later.parents.rest') && !life.flag('later.parents.gift'),
      apples: game.assets.quantity('apple'),
      errands: story.errandsDone, choices: story.choices, canOrderBicycle: story.canOrderBicycle,
      pending: story.lifeEvents.pending && { id: story.lifeEvents.pending.event.id,
        title: story.lifeEvents.pending.event.title, choices: story.lifeEvents.pending.event.choices?.map(choice => ({ id: choice.id, defer: choice.defer })) },
      position: { ...game.player }, money: game.assets.moneyYen, status: story.status() };
  });
}

const preferred = {
  'story.advance': ['go'],
  'story.jh.admissions.school-life': ['research'],
  'story.jh.admissions.application': ['technical'],
  'story.jh.admissions.exam': ['mark'],
  'story.jh.admissions.next-opportunity': ['alternate'],
  'story.hs.lesson': ['solve'],
  'story.hs.activity': ['light-music'],
  'story.hs.club-light-music': ['prepare-ensemble'],
  'story.hs.trip-plan': ['plan'],
  'story.hs.festival': ['cafe-plan'],
  'story.hs.sns-profile': ['minimal'],
  'story.hs.trip-photo': ['ask'],
  'story.hs.photo': ['friends'],
  'story.hs.photo-followup': ['consult'],
  'story.hs.career-survey': ['university'],
  'story.hs.study': ['group', 'library'],
  'story.hs.career': ['apply-info'],
  'story.hs.career-exam': ['apply-info'],
  'story.hs.career-retry': ['apply-info'],
  'story.hs.career-retry-exam': ['apply-info'],
  'story.hs.career-alternate': ['apply-university'],
  'story.univ.living': ['home'],
  'story.univ.shared-pc': ['logout'],
  'story.univ.captcha': ['close'],
  'story.univ.phishing': ['check'],
  'story.univ.confession': ['date'],
  'story.work.account-sale': ['check'],
  'story.work.usb': ['report'],
  'story.work.partner': ['marry'],
  'story.work.job-offer': ['[data-header-action=offer-reply]', '[data-offer-decline]'],
  'story.work.invoice-aftermath': ['[data-aftermath-share]'],
  'story.work.invoice': ['call', 'check'],
  'story.later.retire': ['retire'],
  'story.later.refund-call': ['consult', 'check', 'hang-up'],
};

/** Finish the visible intermediate steps before the event's final saved choice. */
async function prepareHighSchoolControls(page, click, preferences) {
  const panel = page.locator('#life-choice');
  const press = async selector => click(panel.locator(selector).first());
  for (let step = 0; step < 24; step++) {
    const career = panel.locator('[data-career-stage]');
    if (await career.count()) {
      const phase = await career.getAttribute('data-career-stage');
      if (phase === 'arrival') await click(panel.getByRole('button', { name: '会場に入る', exact: true }));
      else if (phase === 'task') {
        await press('[data-answer-id]');
        await click(panel.getByRole('button', { name: '回答を見直す', exact: true }));
      } else if (phase === 'compare') {
        const requested = preferences.find(id => id.startsWith('apply-')) ?? 'apply-university';
        const candidate = panel.locator('[data-career-candidate="' + requested + '"]');
        await click(await candidate.count() ? candidate : panel.locator('[data-career-candidate]').first());
      } else return;
      continue;
    }
    const school = panel.locator('[data-hs-school-step]');
    if (await school.count()) {
      if (await panel.locator('[data-school-action="finish"]').count()) return;
      const phase = await school.getAttribute('data-hs-school-step');
      const selectors = {
        'lesson-method': '[data-school-action="lesson-' + (preferences[0] ?? 'solve') + '"]',
        'lesson-work': '[data-school-action="lesson-answer-profit"], [data-school-action="lesson-answer-condition"]',
        'activity-list': '[data-school-action="activity-preview-' + (preferences[0] ?? 'light-music') + '"]',
        'activity-trial': '[data-school-action^="activity-try-"]',
        'club-preparation': '[data-school-action^="club-prepare-"]',
        'club-practice': '[data-school-action^="club-practice-"]',
        'club-practice-result': '[data-school-action="club-performance"]',
        'club-performance': '[data-school-action^="club-perform-"]',
        'work-confirmed': '[data-school-action="work-change"]',
        'work-first-shift': '[data-school-action="work-payday"]',
        'festival-role': '[data-school-action="festival-role-' + (preferences[0] ?? 'role') + '"]',
        'festival-work': '[data-school-action="festival-work-correct"]',
      };
      if (phase === 'work-check') {
        await press('[data-school-action="work-inspect-shelf"]');
        await press('[data-school-action="work-inspect-register"]');
        await press('[data-school-action^="work-approach-"]:enabled');
      } else {
        assert.ok(selectors[phase], 'Unrecognised school interaction: ' + phase);
        await press(selectors[phase]);
      }
      continue;
    }
    const trip = panel.locator('[data-hs-experience="trip"]');
    if (await trip.count()) {
      const phase = await trip.getAttribute('data-trip-stage');
      if (phase === 'return') return;
      if (!phase) {
        await press('[data-choice-id]');
        const skip = panel.locator('[data-cutscene-skip]');
        if (await skip.isVisible()) await click(skip);
        await panel.locator('[data-trip-stage="1"]').waitFor();
      } else await press('[data-hs-experience="trip"] button:enabled');
      continue;
    }
    return;
  }
  throw new Error('High-school interaction did not reach its final action');
}


/** 本物のパソコン・スマホ画面で進む出来事の操作（安全な進め方）。 */
const SCREEN_SCRIPTS = {
  'story.univ.phishing': ['[data-handset-home]', '[data-handset-app=card]', '[data-card-call]', 'wait:1700', '[data-call-end]'],
  'story.univ.card-fraud': ['[data-handset-app=card]', '[data-row=statement-2]', '[data-card-report]', '[data-card-call]', 'wait:1700', '[data-call-stop]'],
  'story.univ.secret-question': ['[data-handset-app=chat]', '[data-row=haru]', '[data-chat-reply=warn]', '[data-handset-home]', '[data-handset-app=sns]', '[data-sns-recover]',
    '[data-recover-fill]', '[data-recover-send]', '[data-handset-home]', '[data-handset-app=mail]', '[data-row=code]', 'mailcode', '[data-recover-verify]',
    'type:[data-sns-new-password]=>Mugi-2026#Back', '[data-sns-save-password]', '[data-sns-sign-out-others]', '[data-sns-recovered]'],
  'story.univ.shared-pc-aftermath': ['[data-handset-home]', '[data-handset-app=sns]', '[data-sns-post-menu]', '[data-sns-delete-post]',
    '[data-header-action=sns-settings]', '[data-sns-sign-out-pc]', '[data-game-action=sns-done]'],
  'story.univ.captcha': ['[data-href="https://komorebi-band.example/live"]', '[data-href="https://komorebi-ticket.example/live"]',
    'select:[data-ticket-count]=>1', '[data-ticket-buy]'],
  'story.univ.pc-infected': ['[data-game-action=ask-helpdesk]'],
  'story.univ.footprint': ['[data-search-more]', '[data-search-removal]', '[data-handset-home]', '[data-handset-app=chat]', '[data-row=haru]',
    '[data-chat-reply=ask-delete]', '[data-game-action=footprint-done]'],
  'story.work.account-setup': ['type:[data-signin-password]=>Mn#4827-Tq', 'key:Enter', 'type:[data-new-password]=>Sora-2026#Desk',
    'type:[data-confirm-password]=>Sora-2026#Desk', '[data-change-password]', '[data-mfa-start]', '[data-auth-scan]', 'authcode', '[data-mfa-verify]',
    'wait:1300', '[data-game-action=finish-setup]'],
  'story.work.account-sale': ['[data-handset-home]', '[data-handset-app=web]', '[data-handset-home]', '[data-handset-app=mail]',
    '[data-header-action=mail-compose]', '[data-mail-send]', '[data-game-action=confirmed-hr]'],
  'story.work.account-frozen': ['[data-call-accept]', '[data-call-share]', '[data-game-action=share-record]'],
  'story.work.bank-fraud': ['[data-handset-app=bank]', '[data-row=bank-2]', '[data-bank-report]', '[data-bank-stop]'],
  'story.work.usb': ['[data-game-action=usb-leave]'],
  'story.work.account-takeover': ['[data-takeover-share]'],
  'story.work.job-offer': ['[data-header-action=offer-reply]', '[data-offer-decline]'],
  'story.work.invoice-aftermath': ['[data-aftermath-share]'],
  'story.work.invoice': ['[data-mail-id="work-invoice-aoba"]', '[data-game-action=invoice-call]', '[data-vendor-confirmed]'],
};

async function runScreenScript(page, steps) {
  const panel = page.locator('#life-choice');
  for (const step of steps) {
    if (step.startsWith('wait:')) await page.waitForTimeout(Number(step.slice(5)));
    else if (step.startsWith('key:')) await page.keyboard.press(step.slice(4));
    else if (step.startsWith('type:')) { const [selector, text] = step.slice(5).split('=>'); await panel.locator(selector).fill(text); }
    else if (step.startsWith('select:')) { const [selector, index] = step.slice(7).split('=>'); await panel.locator(selector).selectOption({ index: Number(index) }); }
    else if (step === 'authcode') await panel.locator('[data-mfa-code]').fill(await panel.locator('[data-auth-code]').getAttribute('data-auth-code'));
    else if (step === 'mailcode') {
      const code = /(\d{6})/.exec(await panel.locator('.hs-mail-body').innerText())[1];
      await panel.locator('[data-handset-home]').click(); await panel.locator('[data-handset-app=sns]').click();
      await panel.locator('[data-recover-code]').fill(code);
    } else await panel.locator(step).first().click();
  }
}

async function choose(info) {
  const id = info.pending?.id ?? info.step;
  if (await page.locator('#life-choice [data-cutscene-skip]').isVisible()) {
    await c.click('#life-choice [data-cutscene-skip]'); await c.read(); return;
  }
  const panel = page.locator('#life-choice');
  const press = async label => {
    await panel.getByRole('button', { name: label, exact: true }).click();
    record('choice-control', { event: id, label });
  };
  if (id?.startsWith('story.hs.')) {
    await prepareHighSchoolControls(page, element => element.click(), preferred[id] ?? []);
  }
  if (await panel.locator('[data-shift-day]').count()) {
    // カフェのシフト：授業のある月〜金に入れる（週5日）。
    for (const day of ['月', '火', '水', '木', '金']) await c.click(`#life-choice [data-shift-day="${day}"]`);
    record('choice-control', { event: id, label: '週5日のシフトを選ぶ' });
  }
  if (SCREEN_SCRIPTS[id] && await panel.locator('.desk-os, .hs-shell').isVisible()) {
    await runScreenScript(page, SCREEN_SCRIPTS[id]);
    record('choice-control', { event: id, label: 'パソコン・スマホの画面で操作' });
    await c.read(); return;
  }
  if (id === 'story.univ.shared-pc' && await panel.locator('.desk-os').isVisible()) {
    // 共用PC：ブラウザーの各タブで右上のアカウントメニューからログアウトしてから席を立つ。
    for (const [tab, service, item] of [['https://mail.minato-univ.example/inbox', 'みなと大学 Webメール', 'mail-sign-out'],
      ['https://picdays.example/home', 'PicDays', 'sns-sign-out']]) {
      await c.click(`#life-choice [data-web-tab="${tab}"]`);
      await c.click(`#life-choice [data-account-menu="${service}"]`);
      await c.click(`#life-choice [data-menu-item="${item}"]`);
    }
    record('choice-control', { event: id, label: 'WebメールとPicDaysからログアウトして席を立つ' });
    await c.click('#life-choice [data-game-action="leave-seat"]'); await c.read(); return;
  }
  if ((id === 'story.jh.admissions.exam' || id === 'story.jh.admissions.retry-exam') && await panel.locator('[data-jh-exam]').count()) {
    // 入試当日：4問すべてに誤りの選択肢で答える。0問正解の合否は従来の出願時の判定と同じなので、この流れの結果も従来どおりになる。
    // （正答の位置は JH_EXAM_QUESTIONS と対応：本番 [0,1,2,1]、二次募集 [1,0,2,2]）
    const correct = id === 'story.jh.admissions.exam' ? [0, 1, 2, 1] : [1, 0, 2, 2];
    for (const right of correct) {
      await c.click(`#life-choice [data-exam-option="${(right + 1) % 3}"]`);
      await c.click('#life-choice [data-exam-next]');
    }
    await c.click('#life-choice [data-exam-next="confirm"]');
    await c.click('#life-choice [data-exam-submit]');
    record('choice', { event: id, source: 'exam-answers', answers: 'all wrong (0 correct)' });
    await c.read(); return;
  }
  if (await panel.getByRole('button', { name: '店内の掲示を見る', exact: true }).isVisible()) {
    await press('店内の掲示を見る'); await press('マスターに接続名を聞く');
    await press('Wi-Fiを切り、いつもの銀行アプリを開く'); await c.read(); return;
  }
  if (await panel.getByRole('button', { name: '受け取り日から並べる', exact: true }).isVisible()) {
    await press('受け取り日から並べる'); await press('このメモを先輩に渡す'); await c.read(); return;
  }
  if (await page.locator('#evidence-nickname').isVisible()) {
    await page.locator('#evidence-nickname').fill('アキ');
    await page.locator('#evidence-profile-audience').selectOption('friends');
    await c.click('#life-choice .evidence-submit');
    record('choice', { event: id, source: 'profile-form', audience: 'friends', optionalFields: [] });
    await c.read(); return;
  }
  if (await page.locator('#evidence-audience').isVisible()) {
    for (const region of await page.locator('#life-choice [data-region]').all()) await region.click();
    await page.locator('#evidence-audience').selectOption('friends');
    await c.click('#life-choice .evidence-submit');
    record('choice', { event: id, source: 'photo-composer', audience: 'friends', covered: 'all offered regions' });
    await c.read(); return;
  }
  if (await page.locator('#life-choice .later-device-save').isVisible()) {
    await c.click('#life-choice [data-setting="approval"]');
    if (await page.locator('#life-choice [data-setting="card"]').count()) await c.click('#life-choice [data-setting="card"]');
    await c.click('#life-choice .later-device-save');
    record('choice', { event: id, source: 'device-settings', approval: 'on' });
    await c.read(); return;
  }
  if (await page.locator('#life-choice [data-club-choice]').count()) {
    await c.click('#life-choice [data-club-choice="drawing"]');
    await c.click('#life-choice [data-club-confirm]');
    record('choice', { event: id, source: 'club-confirmation' });
    await c.read(); return;
  }
  if (await page.locator('#life-choice [data-career-route="university"]').isVisible()) {
    await c.click('#life-choice [data-career-route="university"]');
  }
  let options = await page.locator('#life-choice [data-choice-id]:visible').evaluateAll(nodes => nodes.map(node => ({
    id: node.dataset.choiceId, disabled: node.disabled, text: node.textContent,
  })));
  const defer = new Set(info.pending?.choices?.filter(choice => choice.defer).map(choice => choice.id));
  const allowed = options.filter(option => !option.disabled && !defer.has(option.id) && !['prepare-more', 'prepare-later', 'later'].includes(option.id));
  const choice = (preferred[id] ?? []).map(key => allowed.find(option => option.id === key)).find(Boolean) ?? allowed[0];
  assert.ok(choice, 'No actionable visible choice: ' + JSON.stringify({ info, options }));
  await c.click(`#life-choice [data-choice-id="${choice.id}"]`);
  if (await page.locator('#life-choice [data-career-confirm]').isVisible()) await c.click(`#life-choice [data-career-confirm="${choice.id}"]`);
  record('choice', { event: id, id: choice.id, label: choice.text });
  await c.read();
}

async function begin() {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.locator(`#opening-menu [data-id="${resume ? 'continue' : 'new'}"]`).waitFor({ state: 'visible' });
  await page.locator(`#opening-menu [data-id="${resume ? 'continue' : 'new'}"]`).click();
  if (!resume) {
    await page.locator('#character-name').fill('アキ');
    const next = page.locator('#character-create').getByRole('button', { name: 'つぎへ' });
    await next.click(); await next.click();
    await page.locator('#character-create').getByRole('radio', { name: '好奇心旺盛' }).check();
    await next.click();
    await page.locator('#character-create').getByRole('button', { name: 'この主人公ではじめる' }).click();
  }
  await page.waitForFunction(() => !!window.__slg?.game && !!window.__slgStory);
  await page.evaluate(async () => {
    const [{ canStand }, { toRuntime }, { SCHOOL_ENTRANCES }, { createGroundAudit }] = await Promise.all([
      import('/src/map/explorer.ts'), import('/src/world/runtime.ts'),
      import('/src/story/experience/school-entrance.ts'), import('/scripts/lib/full-life-ground-audit.mjs'),
    ]);
    const groundStatus = createGroundAudit({ canStand, toRuntime, schools: SCHOOL_ENTRANCES });
    const audit = { frames: 0, walking: 0, running: 0, riding: 0, seated: 0, schoolSeatTransitions: 0,
      invalid: [], areas: [], events: [], stageTransitions: [], lastStage: null };
    window.__fullLifeAudit = audit;
    window.__slg.game.on(event => audit.events.push({ ...event, at: performance.now() }));
    const sample = () => {
      const game = window.__slg.game, story = window.__slgStory;
      audit.frames++;
      if (game.moving && !game.running && !game.riding) audit.walking++;
      if (game.running) audit.running++;
      if (game.riding) audit.riding++;
      if (game.seated) audit.seated++;
      if (!audit.areas.includes(game.player.areaId)) audit.areas.push(game.player.areaId);
      if (story.stage.id !== audit.lastStage) { audit.stageTransitions.push({ stage: story.stage.id, at: performance.now() }); audit.lastStage = story.stage.id; }
      const ground = groundStatus(game, story.schoolSequence, window.__slgSchoolProcession);
      if (ground === 'seat-transition') audit.schoolSeatTransitions++;
      if (ground === 'blocked' && audit.invalid.length < 40) {
        audit.invalid.push({ ...game.player, phase: story.phase, stage: story.stage.id, step: story.currentStep?.eventId,
          schoolSequence: story.schoolSequence, segment: window.__slgSchoolProcession?.segment, inputLocked: game.inputLocked });
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  record('begin', { resume, state: await c.state() });
  await c.read();
}

async function errands(info) {
  const pending = ['school', 'konbini', 'park', 'station'].find(id => !info.errands.includes(id));
  const keys = { school: 'school.route', konbini: 'shopping.konbini.clerk', park: 'park.friend', station: 'station.staff' };
  assert.ok(pending, 'Errands must expose a remaining task');
  await c.talk(keys[pending], pending === 'konbini' ? 'shop-konbini-interior' : undefined);
  if (pending === 'konbini') {
    const notebook = page.locator('.shop-product', { hasText: 'ノート' });
    await notebook.click();
    await page.keyboard.press('Enter');
    await page.locator('#shop-confirm').waitFor({ state: 'visible' });
    await c.click('#shop-confirm');
    await page.keyboard.press('Escape');
    if (await page.locator('#shop-panel').isVisible()) await page.keyboard.press('Escape');
    await c.read();
  }
}

async function orderBicycle(info) {
  if (!info.canOrderBicycle) await c.talk('home.mother', 'home-family-interior');
  await c.openPhone('web');
  await page.locator('.phone-web-input').fill('自転車');
  await page.locator('.phone-web-input').press('Enter');
  const offers = await page.locator('[data-web-result]').evaluateAll(nodes => nodes.map(node => ({ address: node.dataset.webResult, text: node.textContent })));
  const fair = offers.find(offer => offer.address === 'https://hayate-cycle.example/bicycle');
  assert.ok(fair, 'Real bicycle search offers');
  await c.click(`[data-web-result="${fair.address}"]`);
  await c.click('.phone-web-order-start'); await c.click('.phone-web-order-confirm');
  await c.closePhone();
}

async function exerciseLocomotion() {
  await c.goTo('town-main');
  const points = await page.evaluate(async () => {
    const { findPath } = await import('/src/world/path.ts');
    const { canStand } = await import('/src/map/explorer.ts');
    const game = window.__slg.game, area = game.area;
    const start = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3]]) {
      const target = { x: start.x + dx, y: start.y + dy }, path = findPath(area, start, target);
      if (path && path.length <= 5 && path.every(tile => !area.portalAt.has(tile.y * area.width + tile.x) &&
          canStand(area, tile.x * 16 + 8, tile.y * 16 + 14))) return { start, target };
    }
    return null;
  });
  assert.ok(points, 'A real outdoor lane for walking, running and bicycle use');
  await c.walk(points.target, { run: false });
  await c.walk(points.start);
  await page.keyboard.press('KeyB');
  assert.equal((await c.state()).riding, true, 'B mounts the normally purchased bicycle');
  await c.walk(points.target, { run: false });
  await checkpoint('bicycle-real-input');
  await page.keyboard.press('KeyB');
  assert.equal((await c.state()).riding, false, 'B dismounts the bicycle');
  record('locomotion', { points, state: await c.state() });
}

async function playMemoLinkWithHaru() {
  const progress = await page.evaluate(() => window.__slg.game.phone.memoLinkProgress);
  if (!progress.installed) {
    await c.openPhone('store');
    await c.click('[data-store-app="class-puzzle"]'); await c.click('[data-store-get="class-puzzle"]');
  }
  await c.openPhone('class-puzzle');
  if (await page.locator('[data-puzzle-setup]').count()) {
    await page.getByRole('button', { name: 'メールアプリで確認', exact: true }).click();
    await c.click('[data-mail-account-open]');
    await c.click('[data-mail-address-copy]');
    await c.click('#phone-home');
    await c.click('[data-app="class-puzzle"]');
    await c.click('[data-mail-address-paste]');
    await page.locator('[data-password-field="new"]').fill('fictional-memo-life-42');
    await page.locator('[data-password-field="confirm"]').fill('fictional-memo-life-42');
    await c.click('[data-password-submit]');
    await page.locator('[data-registration-code]').waitFor();
    await page.getByRole('button', { name: 'メールを確認', exact: true }).click();
    await page.locator('[data-mail^="login-code-class-puzzle-"]').filter({ hasText: 'アカウント登録認証コード' }).first().click();
    const code = (await page.locator('[data-mail-detail]').innerText()).match(/認証コード：([0-9]{6})/)?.[1];
    assert.ok(code, 'Registration code is available in the in-game email');
    await c.click('#phone-home'); await c.click('[data-app="class-puzzle"]');
    await page.locator('[data-login-code]').fill(code);
    await c.click('[data-code-submit]');
  }
  await page.locator('[data-puzzle-app]').waitFor();
  if (await page.locator('[data-memo-tutorial]').count()) await c.click('[data-memo-tutorial-skip]');
  await c.click('[data-match-friends]'); await c.click('[data-match-friend="haru"]');
  // Learn only the visible card faces. No inspection of hidden tiles or game mutations.
  const remembered = new Map();
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline && !await page.locator('.memo-result').count()) {
    const tiles = await page.locator('[data-puzzle-tile]').evaluateAll(nodes => nodes.map(node => ({
      id: node.dataset.puzzleTile, owner: node.dataset.owner, enabled: !node.disabled,
      first: node.classList.contains('memo-first-card'),
      face: node.classList.contains('revealed') ? node.getAttribute('aria-label')?.split('：')[1] : undefined,
    })));
    for (const tile of tiles) {
      if (tile.owner) remembered.delete(tile.id);
      else if (tile.face) remembered.set(tile.id, tile.face);
    }
    const available = tiles.filter(tile => tile.enabled);
    if (!available.length) { await page.waitForTimeout(150); continue; }
    const first = tiles.find(tile => tile.first);
    const unknown = available.find(tile => !remembered.has(tile.id));
    const target = first
      ? available.find(tile => remembered.get(tile.id) === remembered.get(first.id) && remembered.has(tile.id)) ?? unknown ?? available[0]
      : available.find(tile => remembered.has(tile.id) && available.some(other => other.id !== tile.id && remembered.get(other.id) === remembered.get(tile.id))) ?? unknown ?? available[0];
    await c.click('[data-puzzle-tile="' + target.id + '"]');
  }
  await page.locator('.memo-result').waitFor();
  await c.closePhone();
}

async function openPicDays() {
  const progress = await page.evaluate(() => window.__slg.game.phone.picDaysProgress);
  if (!progress.installed) {
    await c.openPhone('store'); await c.click('[data-store-app="picdays"]'); await c.click('[data-store-get="picdays"]');
  }
  await c.openPhone('picdays');
  if (!progress.signedIn) {
    await page.locator('[data-app-password]').waitFor();
    if (await page.locator('[data-password-submit]').isVisible()) {
      const creating = await page.locator('[data-app-password="create"]').isVisible();
      if (creating) await page.getByRole('button', { name: 'メールアプリで確認', exact: true }).click();
      else await c.openPhone('mail');
      await c.click('[data-mail-account-open]'); await c.click('[data-mail-address-copy]');
      await c.click('#phone-home'); await c.click('[data-app="picdays"]');
      await c.click('[data-mail-address-paste]');
      await page.locator('[data-password-field="new"]').fill('fictional-picdays-life-42');
      if (creating) await page.locator('[data-password-field="confirm"]').fill('fictional-picdays-life-42');
      await c.click('[data-password-submit]');
    }
    await page.waitForFunction(() => window.__slg.game.phone.picDaysProgress.signedIn || document.querySelector('[data-login-code]'));
    if (await page.locator('[data-login-code]').isVisible()) {
      await page.getByRole('button', { name: 'メールを確認', exact: true }).click();
      await page.locator('[data-mail^="login-code-picdays-"]').filter({ hasText: '認証コード' }).first().click();
      const code = (await page.locator('[data-mail-detail]').innerText()).match(/認証コード：([0-9]{6})/)?.[1];
      assert.ok(code, 'Read the PicDays verification code from the in-game mailbox');
      await c.click('#phone-home'); await c.click('[data-app="picdays"]');
      await page.locator('[data-login-code]').fill(code); await c.click('[data-code-submit]');
    }
  }
  await page.locator('[data-social-app]').waitFor();
  assert.equal(await page.evaluate(() => window.__slg.game.phone.picDaysProgress.signedIn), true);
}

async function playPicDays(info) {
  if (info.step === 'story.hs.sns-profile') {
    const contact = await page.evaluate(() => window.__slg.game.phone.friendAccounts.some(friend => friend.id === 'aoi'));
    if (!contact) await c.talk('school.high.friend', 'high-school-interior');
  }
  await openPicDays();
  if (info.step === 'story.hs.sns-profile') {
    const before = await page.evaluate(() => window.__slg.game.phone.picDaysProgress);
    if (!before.profileChoice) {
      await page.getByRole('button', { name: 'プロフィールを編集', exact: true }).click();
      for (const input of await page.locator('[data-picdays-profile-editor] input[type="checkbox"]').all()) await input.uncheck();
      await page.locator('[data-picdays-profile-audience]').selectOption('friends');
      await c.click('[data-picdays-profile-save]');
      if (!before.followedAoi) assert.equal((await inspect()).step, info.step, 'A profile alone does not complete the friend connection');
    }
    if (!before.followedAoi) {
      await c.click('[data-social-tab="friends"]');
      assert.equal(await page.locator('[data-friend-account="aoi"]').count(), 0, 'The guided connection starts with search');
      await page.locator('[data-friend-search-input]').fill('aoi_notes');
      await c.click('[data-friend-search] button[type="submit"]');
      await c.click('[data-friend-account="aoi"]');
      assert.equal(await page.evaluate(() => window.__slg.game.phone.picDaysProgress.followedAoi), false);
      await c.click('[data-friend-follow="aoi"]');
    }
  } else if (info.step === 'story.hs.trip-photo') {
    await page.locator('[data-picdays-trip-post]').waitFor();
    await page.getByRole('button', { name: 'ハルにトークで連絡する', exact: true }).click();
    await page.getByRole('button', { name: '写真の削除を頼む', exact: true }).click();
    await c.click('.phone-chat-send');
  } else if (info.step === 'story.hs.photo') {
    const progress = await page.evaluate(() => window.__slg.game.phone.picDaysProgress);
    if (!progress.festivalChoice) {
      await page.getByRole('button', { name: '文化祭の写真を投稿する', exact: true }).click();
      for (const region of await page.locator('[data-region]').all()) await region.click();
      await page.locator('#evidence-audience').selectOption('friends');
      await page.getByRole('button', { name: '投稿する', exact: true }).click();
      await page.getByText('文化祭の写真を投稿しました。', { exact: true }).waitFor();
    }
  } else {
    await c.click('[data-picdays-messages]');
    await page.locator('[data-picdays-inbox]').waitFor();
    const consult = page.getByRole('button', { name: 'メッセージを残し、担任と家族に相談する', exact: true });
    if (await consult.isVisible()) await consult.click();
    for (let action = 0; action < 5 && await page.locator('[data-picdays-safety-action]').count(); action++) {
      await c.click('[data-picdays-safety-action]');
    }
    await page.getByRole('button', { name: '対応の記録を確認して閉じる', exact: true }).click();
  }
  await c.closePhone();
  await page.waitForFunction(id => !!window.__slgStory.choices[id] && window.__slgStory.currentStep?.eventId !== id, info.step);
  record('choice', { event: info.step, source: 'PicDays app', id: (await inspect()).choices[info.step] });
}

async function playStep(info) {
  if (info.classList) { await c.talk(info.classList.eventKey); return; }
  if (info.entrance) {
    if (info.entrance.eventKey) await c.talk(info.entrance.eventKey);
    else {
      const areaId = await page.evaluate(ids => {
        const game = window.__slg.game;
        return ids?.includes(game.player.areaId) ? game.player.areaId : ids?.findLast(id => game.world.areas.has(id));
      }, info.entrance.areaIds);
      assert.ok(areaId, 'The school entrance has a real destination: ' + JSON.stringify(info.entrance));
      await c.goTo(areaId); await c.read();
    }
    return;
  }
  if (info.awaitingClubDay) { await c.talk('home.bed', 'home-family-2f'); return; }
  if (info.awaitingClubLesson) { await c.talk('school.classroom.seat', 'school-classroom-interior'); return; }
  if (info.awaitingHighSchoolLesson) { await c.talk('school.high.classroom.seat', 'high-school-interior'); return; }
  if (info.step === 'story.jh.club') { await c.talk('school.teacher', 'school-classroom-interior'); return; }
  if (info.step === 'story.jh.first-account') {
    if (!info.choices['story.jh.first-account']) {
      await c.openPhone('messages');
      const thread = await page.evaluate(async () => (await import('/src/story/experience/jh-account.ts')).JH_ACCOUNT_THREAD);
      await c.click(`[data-chat-thread="${thread}"]`);
      await page.getByRole('button', { name: '遊んでみる', exact: true }).click();
      await c.click('.phone-chat-send');
      await c.closePhone();
    }
    if (!await page.evaluate(() => window.__slg.game.phone.memoLinkProgress.playedWithHaru)) await playMemoLinkWithHaru();
    return;
  }
  if (['story.hs.sns-profile', 'story.hs.trip-photo', 'story.hs.photo', 'story.hs.photo-followup'].includes(info.step)) {
    await playPicDays(info); return;
  }
  // 母との買い物：八百屋でりんごを買い、家で母に渡すまで、最後の会話は始まらない。
  if (info.step === 'story.later.parents' && info.parentsShopping) {
    if (!info.apples) {
      const clerk = await page.evaluate(() => {
        for (const area of window.__slg.game.world.areas.values()) {
          const actor = area.def.id.includes('greengrocer') && area.interactions.find(item => /clerk/.test(item.eventKey ?? ''));
          if (actor) return { areaId: area.def.id, eventKey: actor.eventKey };
        }
      });
      assert.ok(clerk, 'The greengrocer clerk exists');
      await c.talk(clerk.eventKey, clerk.areaId);
      const apple = page.locator('.shop-product', { hasText: 'りんご' });
      await apple.click();
      if (!await page.locator('#shop-confirm').isVisible()) await page.keyboard.press('Enter');
      await page.locator('#shop-confirm').waitFor({ state: 'visible' });
      await c.click('#shop-confirm');
      await page.keyboard.press('Escape');
      if (await page.locator('#shop-panel').isVisible()) await page.keyboard.press('Escape');
      await c.read();
      return;
    }
    await c.talk('story.later.parents.give-apple.interaction', 'home-family-interior'); return;
  }
  // The first teacher conversation unlocks the preparation period and application.
  if (info.step === 'story.jh.admissions.application' && !info.admissionsOrientationDone) {
    await c.talk('school.teacher', 'school-classroom-interior'); return;
  }
  // Read the actual public school guide before submitting the application.
  if (info.step === 'story.jh.admissions.application' && !log.some(row => row.kind === 'web' && row.address?.endsWith('/courses'))) {
    await c.web('https://tonarimachi-hs.example/courses'); return;
  }
  const scene = info.step?.startsWith('story.hs.career-result.') || info.step?.startsWith('story.hs.career-alternate-result.')
    ? info.scenes.find(scene => scene.trigger.type === 'mail') ?? info.scenes[0]
    : info.scenes.find(scene => scene.trigger.type === 'interact') ?? info.scenes[0];
  if (scene) {
    const trigger = scene.trigger;
    if (trigger.type === 'interact') {
      const areaId = await page.evaluate(trigger => {
        const game = window.__slg.game;
        return [game.area, ...game.world.areas.values()].find(area => (!trigger.areaIds || trigger.areaIds.includes(area.def.id)) &&
          area.interactions.some(actor => actor.eventKey === trigger.eventKey))?.def.id;
      }, trigger);
      assert.ok(areaId, 'Missing active scene actor: ' + JSON.stringify({ info, trigger }));
      await c.talk(trigger.eventKey, areaId); return;
    }
    if (trigger.type === 'web') { await c.web(trigger.target); return; }
    if (trigger.type === 'mail') {
      await c.openPhone('mail'); await c.click(`[data-mail="${trigger.target}"]`); await c.closePhone(); return;
    }
  }
  if (info.trigger?.kind === 'place') {
    await c.goTo(info.trigger.place.areaIds[0]); await c.read(); return;
  }
  await page.waitForTimeout(1000);
}

try {
  await begin();
  while (iteration++ < 600) {
    const mode = await c.read(), info = await inspect();
    const key = `${info.phase}/${info.stage}/${info.step ?? ''}`;
    if (key !== lastStep) {
      record('step', { phase: info.phase, stage: info.stage, name: info.stageName, step: info.step, position: info.position });
      lastStep = key;
      sameStepIterations = 0;
      await appendFile(resolve(out, 'progress.jsonl'), JSON.stringify(log.at(-1)) + '\n');
    }
    assert.ok(++sameStepIterations <= 50, 'No story progress after 50 ordinary attempts: ' + JSON.stringify(info));
    if (info.stage !== lastStage) { lastStage = info.stage; await checkpoint('stage-' + lastStage); }
    if (mode === 'choice') { await choose(info); continue; }
    if (info.phase === 'finished') {
      await page.locator('#story-result').waitFor({ state: 'visible' });
      const audit = await page.evaluate(() => window.__fullLifeAudit);
      if (!resume) assert.deepEqual(audit.stageTransitions.map(row => row.stage), ['junior-high', 'high-school', 'university', 'work', 'later']);
      assert.deepEqual(audit.invalid, [], 'Every unseated frame stays on walkable ground or its verified school seat transition');
      if (!resume) {
        assert.ok(audit.events.some(event => event.type === 'portal'), 'Actual portal traversal recorded');
        assert.ok(log.some(row => row.kind === 'train'), 'Actual train UI journey recorded');
        assert.ok(audit.seated > 0, 'Actual seating frames recorded');
        assert.ok(audit.walking > 0 && audit.running > 0 && audit.riding > 0, 'Ordinary walk, run and bicycle frames recorded');
      }
      assert.deepEqual(errors, [], 'No browser errors');
      record('finished', { runMode: resume ? 'continued-diagnostic' : 'new-game', durationMs: Date.now() - started, state: info, audit });
      await checkpoint('finished');
      console.log(resume ? 'PASS continued diagnostic reached the ending through real input (not a fresh full-life acceptance)'
        : 'PASS complete real-input life: title, errands, five stages, conversations, choices, rail travel, home milestones and final reflection');
      break;
    }
    if (info.phase === 'meet-mother') await c.talk('home.mother', 'home-family-interior');
    else if (info.phase === 'errands') await errands(info);
    else if (info.phase === 'return-home') await orderBicycle(info);
    else if (info.phase === 'milestone') await c.talk(info.livesInNeighbor ? 'neighbor.home.bed' : 'home.bed', info.livesInNeighbor ? 'neighbor-home-interior' : 'home-family-2f');
    else if (info.phase === 'stage') {
      if (!resume && !log.some(row => row.kind === 'locomotion') && await page.evaluate(() => window.__slg.game.canRide)) await exerciseLocomotion();
      else await playStep(info);
    }
    else throw new Error('Unknown story phase: ' + JSON.stringify(info));
  }
  assert.ok(iteration <= 600, 'The full playthrough must finish');
} catch (error) {
  record('failure', { error: String(error), cause: String(error.cause ?? ''), state: await c.state().catch(() => null), errors });
  await checkpoint('failure').catch(() => {});
  throw error;
} finally {
  await writeFile(resolve(out, 'actions.json'), JSON.stringify(log, null, 2));
  await context.close(); await browser?.close();
}
