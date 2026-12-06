/** University review. Use the actual game canvas and panels with an isolated registration fixture. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const gameRoot = fileURLToPath(new URL('../', import.meta.url));
const reviewRoot = resolve(gameRoot, '../docs/review');
const mainFile = resolve(gameRoot, 'src/main.ts');

const fixtureImports = `
import { WEB_PROTOTYPE } from './data/web-prototype';
import { activeExperiencePlacements as fixturePlacements, beginExperienceScene, experienceEventDefinitions,
  experienceWindowOpen as fixtureWindowOpen, findExperienceScene,
  installExperiencePlacements as installFixturePlacements } from './story/experience/registry';
import { experiencePhoneSignal as fixturePhoneSignal } from './story/experience/scene';
import { activeUnivExperienceEvent, recordUnivWebVisit as recordFixtureWebVisit,
  UNIV_EXPERIENCE, univStage } from './story/experience/univ-registration';
import { nextUnivCareerEvent, UNIV_CAREER } from './story/experience/univ-career';
import { UNIV_DAILY, univLivingUsesNeighborHome } from './story/experience/univ-daily';
import { UNIV_FATHER_EXPERIENCE } from './story/experience/univ-father';
import { UNIV_SECURITY } from './story/experience/univ-security';
import { renderUnivChoiceContent as renderFixtureChoice } from './story/experience/univ-controls';
import { STORY_STAGES } from './story/config';
import { meetsCondition } from './story/director';
import { evaluateLife } from './story/score';
import { NEIGHBOR_HOME_START } from './world/neighbor-living';
const reviewParams = new URLSearchParams(location.search);
const univMode = reviewParams.get('univSlice');
const univRoute = reviewParams.get('univRoute') || 'university';
const univModules = univMode === 'father' ? [UNIV_EXPERIENCE, UNIV_FATHER_EXPERIENCE] : [UNIV_EXPERIENCE];
const univScenes = univModules.flatMap(module => module.scenes ?? []);
let univFixture;
if (univMode) WEB_PROTOTYPE.pages.push(...UNIV_EXPERIENCE.webPages);
`;

const fixtureSetup = `
if (univMode) {
  const positions = {
    career: UNIV_CAREER.briefing,
    phishing: UNIV_SECURITY.phishing,
    living: UNIV_DAILY.living,
    father: UNIV_DAILY.living,
    pc: UNIV_SECURITY.sharedPc,
    cafe: UNIV_DAILY.cafeOrder,
    ticket: UNIV_SECURITY.captcha,
  };
  const position = { stageId: 'university', stepId: positions[univMode] };
  const stage = univStage(STORY_STAGES.find(item => item.id === position.stageId), univRoute);
  const followUps = {
    [UNIV_SECURITY.captcha]: stage.steps.find(step => step.eventId === UNIV_SECURITY.pcInfected),
    [UNIV_SECURITY.sharedPc]: stage.steps.find(step => step.eventId === UNIV_SECURITY.sharedPcAftermath),
    [UNIV_SECURITY.phishing]: stage.steps.find(step => step.eventId === UNIV_SECURITY.cardFraud),
  };
  let restorePlacements;
  function refresh() {
    restorePlacements?.();
    const placements = fixturePlacements(UNIV_EXPERIENCE.placements, position, lifeState);
    restorePlacements = installFixturePlacements(world, placements);
    for (const { at, ...mail } of UNIV_EXPERIENCE.mail ?? []) {
      if (fixtureWindowOpen(at, position, lifeState)) game.phone.deliverMail({ ...mail, atMs: Date.now() });
    }
  }
  function moveNext(stepId) { position.stepId = stepId; refresh(); }
  function start(signal, origin) {
    const entry = findExperienceScene(univScenes, position, lifeState, signal);
    if (!entry) return;
    const started = beginExperienceScene(entry, position, lifeEvents, game.assets, origin);
    if (started.kind === 'unavailable') return;
    if (started.kind === 'started' && !started.awaitsChoice && entry.mode === 'required' && position.stepId === UNIV_CAREER.briefing) {
      moveNext(UNIV_CAREER.apply);
    }
    return started.dialogue;
  }
  function finish(outcome) {
    if (outcome.deferred || outcome.replayed) return;
    const money = outcome.choice.score?.moneyYen;
    if (money) game.assets.changeMoney(Math.max(money, -game.assets.moneyYen));
    const followUp = followUps[outcome.event.id];
    if (followUp) {
      const history = { [outcome.event.id]: outcome.choice.id };
      moveNext(meetsCondition(followUp.when, history) ? followUp.eventId : undefined);
      return;
    }
    if (outcome.event.id === UNIV_DAILY.living && univLivingUsesNeighborHome(outcome.choice.id)) {
      game.warp(NEIGHBOR_HOME_START);
    }
    if (outcome.event.id === UNIV_DAILY.cafeOrder) moveNext(UNIV_DAILY.partTime);
    else if (outcome.event.id === UNIV_DAILY.partTime) moveNext(UNIV_SECURITY.captcha);
    else if (outcome.event.id === UNIV_CAREER.apply || outcome.event.id === UNIV_CAREER.review ||
        outcome.event.id === UNIV_CAREER.retry || outcome.event.id === UNIV_CAREER.alternative) {
      moveNext(nextUnivCareerEvent(lifeState));
    } else if (outcome.event.id === position.stepId) moveNext(undefined);
  }
  function tick() {
    if (!(univMode === 'ticket' && position.stepId === UNIV_SECURITY.captcha) && !Object.values(followUps).some(step => step.eventId === position.stepId)) return;
    if (
        game.dialog || game.phone.isOpen || lifeEvents.pending) return;
    const dialogue = lifeEvents.begin(position.stepId, { areaId: game.player.areaId });
    if (dialogue) game.say(dialogue.speaker ?? '', dialogue.lines);
  }
  function face({ areaId, key }) {
    const actor = world.areas.get(areaId)?.interactions.find(target => target.eventKey === key);
    if (!actor) return false;
    const nearby = [
      { x: actor.x, y: actor.y + (actor.h || 1), facing: 'up' },
      { x: actor.x, y: actor.y - 1, facing: 'down' },
      { x: actor.x - 1, y: actor.y, facing: 'right' },
      { x: actor.x + (actor.w || 1), y: actor.y, facing: 'left' },
    ];
    if (actor.kind === 'npc') nearby.push({ x: actor.x, y: actor.y + 2, facing: 'up' });
    return nearby.some(tile => game.warp({ areaId, ...tile }) && game.facingInteraction()?.eventKey === key);
  }
  const location = univMode === 'living' || univMode === 'father' ? { areaId: 'home-family-interior', x: 6, y: 11 }
    : univMode === 'cafe' ? { areaId: 'neighbor-shop-cafe-interior', x: 8, y: 12 }
    : { areaId: 'university-interior', x: 11, y: 14 };
  game.warp({ ...location, facing: 'up' });
  game.phone.setOwned(true);
  refresh();
  let phoneSignal;
  game.phone.onChange(() => {
    if (game.phone.isOpen) {
      const signal = fixturePhoneSignal(game.phone);
      if (signal?.type === 'web') recordFixtureWebVisit(signal.target, position, lifeState);
      if (signal && findExperienceScene(univScenes, position, lifeState, signal)) phoneSignal = signal;
    } else if (phoneSignal) {
      const signal = phoneSignal;
      phoneSignal = undefined;
      const dialogue = start(signal, { areaId: game.player.areaId });
      if (dialogue) game.say(dialogue.speaker ?? '', dialogue.lines);
    }
  });
  function evaluation() {
    const choices = Object.fromEntries(lifeState.history.flatMap(entry => entry.choiceId ? [[entry.eventId, entry.choiceId]] : []));
    return evaluateLife(choices, game.assets.moneyYen, experienceEventDefinitions(STORY_EVENTS, univModules));
  }
  univFixture = { start, finish, tick, face, position, state: lifeState, evaluation };
  window.__univFixture = univFixture;
}
`;

function patchMain(source) {
  const panelRenderer = '}, () => dialogLogPanel.isOpen';
  const hasGameRenderer = source.includes(`${panelRenderer}, `);
  const rendererChange = hasGameRenderer
    ? [`${panelRenderer}, `, `${panelRenderer}, univMode ? renderFixtureChoice : `]
    : [`${panelRenderer});`, `${panelRenderer}, univMode ? renderFixtureChoice : undefined);`];
  const changes = [
    ['const world = buildWorld(undefined, schoolReview);', fixtureImports + '\nconst world = buildWorld(undefined, schoolReview);'],
    ['const lifeState = ', "const lifeState = univMode ? new LifeState({ rollSeed: Number(reviewParams.get('univSeed') || 1) }) : "],
    ['const lifeEvents = new LifeEventDirector(', `const lifeEvents = univMode
      ? new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS,
        ...experienceEventDefinitions(STORY_EVENTS, univModules).map(event =>
          activeUnivExperienceEvent(event.id, univRoute) ?? event)], lifeState)
      : new LifeEventDirector(`],
    ['onMapEvent: event => (typeof story', "onMapEvent: event => (event.type === 'interact' ? univFixture?.start(event, event) : undefined) ?? (typeof story"],
    ['if (review.temporary && !schoolReview) applyBagReviewFixture(game.assets);', 'if (review.temporary && !schoolReview && !univMode) applyBagReviewFixture(game.assets);\n' + fixtureSetup],
    ['const lifeEventPanel = new LifeEventPanel(game, lifeEvents, outcome => {',
      'const lifeEventPanel = new LifeEventPanel(game, lifeEvents, outcome => {\n  univFixture?.finish(outcome);'],
    rendererChange,
    ['lifeEventPanel.update();', 'univFixture?.tick();\n    lifeEventPanel.update();'],
  ];
  for (const [from, to] of changes) {
    assert.ok(source.includes(from), `Update this isolated fixture for the changed game entry: ${from}`);
    source = source.replace(from, to);
  }
  return source;
}

const server = await createServer({
  root: gameRoot,
  server: { host: '127.0.0.1', port: 0, open: false },
  plugins: [{ name: 'university-slice-review', enforce: 'pre', transform(source, id) {
    return id === mainFile ? patchMain(source) : undefined;
  } }],
});
await server.listen();
const base = new URL(server.resolvedUrls.local[0]);
const browser = await chromium.launch({ headless: true });
const sizes = {
  pc: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
};
const failures = [];
const external = [];

async function withPlaytest(mode, device, run, { route = 'university', seed = '1' } = {}) {
  const context = await browser.newContext({ ...sizes[device], serviceWorkers: 'block' });
  await context.route('**/*', request => {
    if (new URL(request.request().url()).origin !== base.origin) {
      external.push(request.request().url());
      return request.abort();
    }
    return request.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(String(error)));
  const url = new URL(base);
  for (const [key, value] of Object.entries({ review: '1', skipOpening: '1', univSlice: mode, univRoute: route, univSeed: seed })) {
    url.searchParams.set(key, value);
  }
  try {
    await page.goto(url.href);
    await page.waitForFunction(() => window.__univFixture && window.__slg?.game);
    const started = performance.now();
    const press = async target => device === 'phone' ? target.tap() : target.click();
    const by = selector => page.locator(selector);
    const click = selector => press(by(selector));
    const shot = async (topic, name) => {
      if (process.env.SLG_UNIV_NO_SHOTS) return;
      const path = resolve(reviewRoot, `univ-${topic}-20261202/${device}-${name}.png`);
      await mkdir(dirname(path), { recursive: true });
      await page.screenshot({ path });
    };
    async function finishDialogue() {
      for (let i = 0; i < 20; i++) {
        const advanced = await page.evaluate(() => {
          if (!window.__slg.game.dialog || !document.querySelector('#life-choice').hidden) return false;
          document.querySelector('#dialog').click();
          return true;
        });
        if (!advanced) return;
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      }
      throw new Error('Dialogue did not reach a choice or end');
    }
    async function interact(areaId, key) {
      assert.equal(await page.evaluate(input => window.__univFixture.face(input), { areaId, key }), true, key);
      await page.keyboard.press('KeyZ');
      await by('#dialog').waitFor({ state: 'visible' });
      await finishDialogue();
    }
    const openApp = async app => {
      if (!await by('#phone-device').isVisible()) await click('#btn-phone');
      await click(`[data-app="${app}"]`);
    };
    const search = async query => {
      await by('.phone-web-input').fill(query);
      await by('.phone-web-input').press('Enter');
      await by('.phone-web-result-title').first().waitFor();
    };
    const choose = async id => { await click(`[data-choice-id="${id}"]`); await finishDialogue(); };
    await run({ page, by, click, press, interact, finishDialogue, openApp, search, choose, shot });
    console.log(`PASS ${mode} ${device} ${route} ${((performance.now() - started) / 1000).toFixed(1)}s scripted input`);
  } finally {
    await context.close();
  }
}

const campus = 'university-interior';
const office = 'office-interior';
const cafe = 'neighbor-shop-cafe-interior';

async function career({ page, by, click, press, interact, openApp, search, choose, shot }) {
  await interact(campus, 'univ.career.senior');
  await openApp('web');
  await search('隣町 就職');
  assert.equal(await by('.phone-web-result-title').count(), 4);
  await shot('job-hunt', 'company-comparison');
  await press(page.getByRole('button', { name: /まちのシステム工房の募集/ }));
  await press(page.getByRole('button', { name: '入社後の研修と先輩の話' }));
  assert.match(await by('.phone-web-title').textContent(), /研修と先輩の話/);
  await click('#phone-back');
  await click('#phone-back');
  await press(page.getByRole('button', { name: /みどり設備の募集/ }));
  await click('#phone-close');
  await interact(campus, 'univ.career.application');
  assert.equal(await by('.life-check-total').count(), 3);
  assert.equal(await by('#minimap-button').isVisible(), false, 'the minimap is hidden while choosing an application');
  assert.match(await by('[data-choice-id="apply-it"] .life-check-breakdown').textContent(), /複数の求人を比較\+5 pt/);
  await choose('prepare');
  await by('#minimap-button').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => window.__univFixture.state.checkResult('univ.job-hunt.offer')), undefined);
  await interact(campus, 'univ.career.notes');
  assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('notebook')), 1);
  await interact(campus, 'school.university.teacher');
  await interact(campus, 'univ.career.senior');
  await choose('example');
  await interact(campus, 'univ.career.application');
  assert.match(await by('[data-choice-id="apply-it"] .life-check-breakdown').textContent(), /先輩との模擬面接\+5 pt/);
  assert.match(await by('[data-choice-id="apply-it"] .life-check-breakdown').textContent(), /先生と質問を整理\+5 pt/);
  await shot('job-hunt', 'application-breakdown');
  await choose('apply-it');
  assert.match(await page.evaluate(() => window.__univFixture.state.checkResult('univ.job-hunt.offer').choiceId), /apply-it/);
  if (await page.evaluate(() => window.__univFixture.position.stepId) === 'story.univ.job-hunt.review') {
    await interact(campus, 'univ.career.senior');
    await choose('regional');
  }
}

async function phishing({ page, by, click, press, finishDialogue, openApp, search, choose, shot }) {
  await openApp('mail');
  await click('[data-mail="story.univ.card-statement-notice"]');
  assert.equal(await by('.phone-mail-detail-address').isVisible(), false);
  await click('.phone-mail-sender-toggle');
  assert.equal(await by('.phone-mail-detail-address').textContent(), 'notice@komorebi-card.example');
  await click('.phone-mail-link');
  assert.match(await by('.phone-mail-link-href-url').textContent(), /komorebi-card\.example/);
  await click('#phone-back');
  await click('[data-mail="story.univ.card-use-notice"]');
  assert.equal(await by('.phone-mail-detail-address').isVisible(), false);
  assert.equal(await by('.phone-mail-link-href-url').isVisible(), false);
  await click('.phone-mail-sender-toggle');
  await click('.phone-mail-link');
  assert.equal(await by('.phone-mail-detail-address').textContent(), 'notice@card-review.example');
  assert.equal(await by('.phone-mail-link-href-url').textContent(), 'https://card-review.example/account');
  await shot('phishing', 'sender-and-target');
  await click('#phone-home');
  await openApp('web');
  await search('こもれびカード');
  await press(page.getByRole('button', { name: /利用状況の確認方法/ }));
  assert.match(await by('.phone-web-title').textContent(), /利用状況の確認方法/);
  await shot('phishing', 'official-guide');
  await click('#phone-close');
  await finishDialogue();
  await choose('official');
  assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.phishing', 'official')), true);
}

async function computer({ page, by, click, interact, finishDialogue, shot }) {
  await interact(campus, 'univ.shared-pc.terminal');
  await click('button:text-is("ブラウザを閉じる（まだ席を譲らない）")');
  assert.equal(await by('button:text-is("メールのメニュー")').count(), 0);
  await click('button:text-is("ブラウザをもう一度開く")');
  assert.match(await by('#life-choice [role="status"]').textContent(), /メールとSNSにログイン中/);
  await click('button:text-is("メールのメニュー")');
  await click('button:text-is("メールからログアウト")');
  assert.match(await by('#life-choice [role="status"]').textContent(), /SNSにログイン中/);
  await click('button:text-is("ブラウザを閉じる（まだ席を譲らない）")');
  await click('button:text-is("ブラウザをもう一度開く")');
  assert.equal(await by('#life-choice [role="status"]').textContent(), '共用PC：SNSにログイン中');
  await click('button:text-is("SNSのメニュー")');
  await shot('shared-pc', 'logout');
  await click('button:text-is("SNSからログアウト")');
  await click('button:text-is("ブラウザを閉じて席を譲る")');
  await finishDialogue();
  assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.shared-pc', 'sign-out-both')), true);
}

async function partialOfficeLogout({ page, by, click, interact, finishDialogue, choose }, service) {
  const other = service === 'SNS' ? 'メール' : 'SNS';
  await interact(office, 'univ.shared-pc.terminal');
  await click(`button:text-is("${service}のメニュー")`);
  await click(`button:text-is("${service}からログアウト")`);
  assert.equal(await by('#life-choice [role="status"]').textContent(), `共用PC：${other}にログイン中`);
  await click('button:text-is("ブラウザを閉じて席を譲る")');
  await finishDialogue();
  const choiceId = service === 'SNS' ? 'leave-mail' : 'leave-sns';
  assert.equal(await page.evaluate(id => window.__univFixture.state.chose('story.univ.shared-pc', id), choiceId), true);
  assert.deepEqual(await page.evaluate(() => window.__univFixture.evaluation().securityMemories), [
    `共用パソコンで${service}からログアウトしたが、${other}のログイン状態が残った。`,
  ]);
  if (service === 'メール') {
    await by('#dialog').waitFor({ state: 'visible' });
    await finishDialogue();
    await choose('fix');
    assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.shared-pc-aftermath', 'fix')), true);
  } else {
    await page.waitForFunction(() => !window.__slg.game.dialog && window.__univFixture.position.stepId === undefined);
    assert.equal(await page.evaluate(() => window.__univFixture.state.experienced('story.univ.shared-pc-aftermath')), false);
    assert.equal(await page.evaluate(() => window.__univFixture.evaluation().damages), 0);
  }
}

async function cafeShift({ page, click, by, interact, finishDialogue, choose, shot }) {
  await interact(cafe, 'univ.cafe.aoi');
  await shot('part-time', 'customer-order');
  await choose('tea');
  await interact(cafe, 'shopping.cafe.clerk');
  await choose('few');
  await interact(cafe, 'shopping.cafe.menu-board');
  await click('button:text-is("店内の掲示を見る")');
  assert.match(await by('#life-choice [role="status"]').first().textContent(), /Komorebi-Guest/);
  await click('button:text-is("マスターに接続名を聞く")');
  await click('button:text-is("FREE_CAFE_WIFI")');
  await click('button:text-is("接続先のウェブ案内を開く")');
  await click('#life-choice .phone-web-address');
  assert.match(await by('#life-choice .phone-web-address-full').textContent(), /^http:\/\//);
  await shot('free-wifi', 'full-address');
  await click('button:text-is("接続先を選び直す")');
  await click('button:text-is("Komorebi-Guest")');
  await click('button:text-is("接続先のウェブ案内を開く")');
  await click('#life-choice .phone-web-address');
  assert.match(await by('#life-choice .phone-web-address-full').textContent(), /^https:\/\//);
  await click('button:text-is("Wi-Fiを切り、いつもの銀行アプリを開く")');
  await finishDialogue();
  assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.free-wifi', 'mobile')), true);
}

async function ticketPurchase({ page, by, click, finishDialogue }, risky) {
  await by('#dialog').waitFor({ state: 'visible' });
  await finishDialogue();
  await click('button:text-is("空席案内を開く")');
  await click('button:text-is("販売元を確かめる")');
  assert.equal(await page.evaluate(() => window.__univFixture.state.experienced('story.univ.captcha')), false);
  if (risky) {
    await click('button:text-is("空席案内へ戻る")');
    await click('button:text-is("購入前の確認に進む")');
    await click('button:text-is("ゲーム内で確認手順を進める")');
    await finishDialogue();
    await by('[data-choice-id="ask"]').waitFor();
    await click('[data-choice-id="ask"]');
    await finishDialogue();
    assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.pc-infected', 'ask')), true);
  } else {
    await click('button:text-is("公式の販売窓口を開く")');
    await click('button:text-is("この窓口で購入へ進む")');
    await finishDialogue();
  }
  assert.equal(await page.evaluate(choice => window.__univFixture.state.chose('story.univ.captcha', choice), risky ? 'follow' : 'close'), true);
}

async function runBasePlaytest() {
  for (const device of Object.keys(sizes)) {
    await withPlaytest('ticket', device, play => ticketPurchase(play, false));
    await withPlaytest('ticket', device, play => ticketPurchase(play, true));
    await withPlaytest('career', device, career);
    await withPlaytest('phishing', device, phishing);
    await withPlaytest('living', device, async ({ by, interact, shot, choose }) => {
      await interact('home-family-interior', 'home.mother');
      assert.match(await by('.life-choice-wallet').textContent(), /所持金/);
      assert.equal(await by('#minimap-button').isVisible(), false, 'the minimap is hidden during regular choices');
      await shot('living', 'budget');
      await choose('home');
      await by('#minimap-button').waitFor({ state: 'visible' });
    });
    await withPlaytest('pc', device, computer);
    await withPlaytest('cafe', device, cafeShift);
  }
  await withPlaytest('pc', 'phone', play => partialOfficeLogout(play, 'SNS'), { route: 'employment' });
  await withPlaytest('pc', 'pc', play => partialOfficeLogout(play, 'メール'), { route: 'employment' });
  for (const [route, device, move, memory] of [
    ['employment', 'phone', 'move-for-work', '就職を機に、隣町で一人暮らしを始めた。'],
    ['vocational', 'pc', 'move-for-school', '専門学校に通うため、隣町で一人暮らしを始めた。'],
  ]) {
    await withPlaytest('living', device, async ({ page, interact, choose }) => {
      await interact('home-family-interior', 'home.mother');
      await choose(move);
      assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), 'neighbor-home-interior');
      assert.deepEqual(await page.evaluate(() => window.__univFixture.evaluation().dailyMemories), [memory]);
    }, { route });
  }
  await withPlaytest('career', 'pc', async ({ page, interact, choose }) => {
    await interact(campus, 'univ.career.senior');
    await interact(campus, 'univ.career.application');
    await choose('apply-local');
    await interact(campus, 'univ.career.senior');
    await choose('retry');
    await interact(campus, 'univ.career.senior');
    await choose('apply-service');
    await interact(campus, 'univ.career.senior');
    await choose('regional');
    const checkHistory = await page.evaluate(() => [1, 2].map(attempt => window.__univFixture.state.checkResult('univ.job-hunt.offer', attempt)));
    assert.deepEqual(checkHistory.map(check => [check.attempt, check.succeeded, check.choiceId]), [
      [1, false, 'apply-local'], [2, false, 'apply-service'],
    ]);
  }, { seed: '8' });
  for (const device of Object.keys(sizes)) {
    await withPlaytest('career', device, async ({ page, by, interact, choose, shot }) => {
      await interact(campus, 'univ.career.senior');
      await interact(campus, 'univ.career.application');
      await choose('apply-local');
      await interact(campus, 'univ.career.senior');
      await choose('retry');
      await interact(campus, 'univ.career.senior');
      assert.equal(await by('[data-choice-id="stay"]').count(), 1);
      await shot('career-retry-after', 'options');
      await choose('stay');
      assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.job-hunt.retry', 'stay')), true);
      assert.equal(await page.evaluate(() => window.__univFixture.state.checkResult('univ.job-hunt.offer', 2)), undefined);
      assert.notEqual(await page.evaluate(() => window.__univFixture.position.stepId), 'story.univ.job-hunt.alternative');
      await shot('career-retry-after', 'completed');
    }, { route: 'employment', seed: '8' });
  }
  await withPlaytest('career', 'phone', async ({ page, interact, choose }) => {
    await interact(campus, 'univ.career.senior');
    await interact(campus, 'univ.career.application');
    await choose('stay');
    assert.equal(await page.evaluate(() => window.__univFixture.state.checkResult('univ.job-hunt.offer')), undefined);
  }, { route: 'employment' });
  await withPlaytest('phishing', 'phone', async ({ page, by, click, openApp, choose, finishDialogue }) => {
    const before = await page.evaluate(() => window.__slg.game.assets.moneyYen);
    await openApp('mail');
    await click('[data-mail="story.univ.card-use-notice"]');
    await click('#phone-close');
    await finishDialogue();
    await choose('link');
    await by('#dialog').waitFor({ state: 'visible' });
    await finishDialogue();
    const balance = await page.evaluate(() => window.__slg.game.assets.moneyYen);
    await click('button:text-is("利用明細の詳細を開く")');
    assert.match(await by('#life-choice').textContent(), /50,000円/);
    await click('button:text-is("カード裏面の窓口を確認する")');
    await click('button:text-is("明細へ戻る")');
    assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.card-fraud', 'call')), false);
    assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), balance);
    await click('button:text-is("カード裏面の窓口を確認する")');
    await choose('call');
    assert.equal(await page.evaluate(() => window.__univFixture.state.chose('story.univ.card-fraud', 'call')), true);
    assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), Math.max(before - 50_000, 0) + 30_000);
  });
}

async function runFatherPlaytest() {
  for (const [device, route, choice] of [
    ['pc', 'employment', 'pack'],
    ['phone', 'vocational', 'walk-through'],
  ]) {
    await withPlaytest('father', device, async ({ page, by, interact, choose, shot }) => {
      const home = 'home-family-interior';
      assert.equal(await page.evaluate(areaId => window.__slg.game.world.areas.get(areaId).interactions
        .find(actor => actor.id === 'home-father')?.sprite, home), 'father', 'use the existing #134 father');
      const before = await page.evaluate(() => window.__slg.game.assets.quantity('notebook'));
      await interact(home, 'home.father');
      assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('notebook')), before + 1);
      await interact(home, 'home.father');
      assert.equal(await by('#life-choice [data-choice-id]').count(), 2);
      await shot('father', 'first-day-plan');
      await choose(choice);
      assert.deepEqual(await page.evaluate(() => window.__univFixture.state.relationship('family.father').memories.map(memory => memory.id)),
        ['post-school.father-first-day']);
      assert.equal(await page.evaluate(() => window.__univFixture.position.stepId), 'story.univ.living');
      assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('notebook')), before + 1);
      await interact(home, 'home.mother');
      await choose('home');
    }, { route });
  }
}

try {
  if (process.env.SLG_UNIV_FATHER_REVIEW === '1') await runFatherPlaytest();
  else await runBasePlaytest();
  assert.deepEqual(external, []);
  assert.deepEqual(failures, []);
  console.log('SUMMARY university slice E2E PASS');
} finally {
  await browser.close();
  await server.close();
}
