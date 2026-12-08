import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const output = browserOutputDirectory('e2e-work-life-timeline');
const reviewId = 'work-life-timeline';
const slot = `slg-map-save-v1.review.${reviewId}`;
const choiceSelector = '#life-choice .life-choice-option, #life-choice .app-screen-action[data-choice-id], #life-choice .work-payday-step';
const selectedCases = process.env.SLG_WORK_CASES?.split(',').map(name => name.trim()).filter(Boolean);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: process.env.SLG_BROWSER_ARGS?.split(' ').filter(Boolean) ?? [],
});

// Representative saved states, not a new-game playthrough. Only this fixture
// builder sets progress, inventory, elapsed time or position. Loaded cases use UI.
async function fixtures() {
  const page = await browser.newPage();
  try {
    await page.goto(gameplayUrl(`${origin}/?review=1`), { waitUntil: 'networkidle' });
    return await page.evaluate(async () => {
      const { Game } = await import('/src/session/game.ts');
      const { buildWorld } = await import('/src/world/index.ts');
      const { canStand } = await import('/src/map/explorer.ts');
      const { LifeState } = await import('/src/events/life-state.ts');
      const { LifeEventDirector } = await import('/src/events/director.ts');
      const { StoryDirector, meetsCondition } = await import('/src/story/director.ts');
      const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
      const { STORY_EXPERIENCES, experienceStepApplies } = await import('/src/story/experience/integration.ts');
      const { WORK_TIMELINE } = await import('/src/story/experience/work-timeline.ts');
      const { storyExperienceEvents } = await import('/src/story/events.ts');
      const { activeExperiencePlacements, installExperiencePlacements } = await import('/src/story/experience/registry.ts');
      const { WORK_FOUND_USB } = await import('/src/data/work-usb.ts');
      const cases = [
        { name: 'onboarding', id: WORK_TIMELINE.onboarding, area: 'office-interior', choice: 'contacts', delta: 0 },
        { name: 'account-setup', id: WORK_TIMELINE.accountSetup, area: 'office-interior', choice: 'unique', delta: 0 },
        { name: 'account-setup-reuse', id: WORK_TIMELINE.accountSetup, area: 'office-interior', choice: 'reuse', delta: 0 },
        { name: 'payday', id: WORK_TIMELINE.payday, area: 'office-floor-9', choice: 'save', delta: 100_000 },
        { name: 'project', id: WORK_TIMELINE.project, area: 'office-interior', choice: 'schedule', delta: 0 },
        { name: 'project-records', id: WORK_TIMELINE.project, area: 'office-interior', choice: 'records', delta: 0 },
        { name: 'payday-balance', id: WORK_TIMELINE.payday, area: 'office-floor-9', choice: 'balance', delta: 100_000 },
        { name: 'usb', id: 'story.work.usb', area: 'office-interior', choice: 'plug-report', delta: 0 },
        { name: 'bank-fraud', id: 'story.work.bank-fraud', area: 'office-interior', choice: 'stop-report', delta: -100_000 },
        { name: 'marriage-zero', id: 'story.work.partner', area: 'neighbor-shop-cafe-interior', choice: 'marry', money: 0, delta: 0 },
        { name: 'marriage-50000', id: 'story.work.partner', area: 'neighbor-shop-cafe-interior', choice: 'marry', money: 50_000, delta: -50_000 },
        { name: 'job-offer', id: 'story.work.job-offer', area: 'neighbor-shop-cafe-interior', choice: 'move', delta: 300_000 },
        { name: 'transfer', id: WORK_TIMELINE.nextTeam, area: 'office-floor-3', choice: 'people', delta: 0 },
        { name: 'training', id: 'story.later.training', area: 'office-floor-3', choice: 'review-procedure', delta: 0, stageId: 'later' },
      ];
      return cases.map(spec => {
        const stageId = spec.stageId ?? 'work';
        const life = new LifeState({ rollSeed: 15 });
        life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
        const state = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 3 };
        const skipped = [], preparations = [];
        const record = (eventId, choice = null) => {
          if (life.experienced(eventId)) return;
          life.record(eventId, choice);
          if (choice) state.choices[eventId] = choice;
        };
        record('story.univ.living', 'home');
        record('story.univ.confession', 'date');
        if (spec.name === 'bank-fraud') record('story.univ.free-wifi', 'login');
        const definitions = storyExperienceEvents(life);
        const prepare = eventId => {
          if (eventId === 'story.work.usb') {
            record('story.work.usb.pickup');
            preparations.push('USB pickup already completed in the starting save');
          }
          if (eventId === WORK_TIMELINE.project) {
            record('story.work.project.progress');
            preparations.push('Colleague progress check already completed in the starting save');
          }
          if (eventId === 'story.work.partner') {
            record('story.work.partner.greeting');
            record('story.work.partner.plans', 'weekdays');
            preparations.push('Aoi greeting and weekly-plan comparison already completed in the starting save');
          }
        };
        const completeBefore = (id, stopAt) => {
          state.stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === id);
          state.stepsDone = [];
          const stage = STORY_EXPERIENCES.layout.stages[state.stageIndex];
          const limit = stopAt ? stage.steps.findIndex(step => step.eventId === stopAt) : stage.steps.length;
          if (limit < 0) throw new Error(`Missing timeline step ${stopAt}`);
          for (const step of stage.steps.slice(0, limit)) {
            const event = definitions.find(item => item.id === step.eventId);
            const applies = (!step.when || meetsCondition(step.when, state.choices)) &&
              experienceStepApplies(step.eventId, state, life, eventId => life.meets(definitions.find(item => item.id === eventId)?.when));
            if (!applies) { skipped.push(step.eventId); continue; }
            prepare(step.eventId);
            const chosen = step.eventId === 'story.work.job-offer' ? 'move'
              : step.eventId === 'story.work.account-sale' ? 'check'
              : step.eventId === WORK_TIMELINE.accountSetup ? 'unique'
              : step.eventId === 'story.work.usb' ? (spec.name === 'training' ? 'plug-report' : 'report')
              : step.eventId === 'story.work.partner' ? 'career'
              : step.eventId === 'story.work.invoice' ? 'call'
              : event?.choices?.find(choice => !choice.defer)?.id;
            record(step.eventId, chosen ?? null);
            state.stepsDone.push(step.eventId);
          }
        };
        if (stageId === 'later') completeBefore('work');
        completeBefore(stageId, spec.id);
        prepare(spec.id);
        for (const id of skipped) {
          if (life.experienced(id) || state.choices[id]) throw new Error(`Skipped event gained fabricated history: ${id}`);
        }
        const director = StoryDirector.resume(state, new LifeEventDirector(definitions, life));
        if (director.currentStep?.eventId !== spec.id) throw new Error(`Fixture selects ${director.currentStep?.eventId}, expected ${spec.id}`);
        if (director.currentStep.trigger.kind === 'anywhere') state.stepElapsed = director.currentStep.trigger.afterSeconds;
        const world = buildWorld();
        installExperiencePlacements(world,
          activeExperiencePlacements(STORY_EXPERIENCES.placements, { stageId, stepId: spec.id }, life));
        const scene = STORY_EXPERIENCES.scenes.find(entry => entry.mode === 'required' && entry.scene.event.id === spec.id &&
          (!entry.scene.choiceIds || entry.scene.choiceIds.includes(spec.choice)));
        const area = world.areas.get(spec.area);
        const target = scene?.scene.trigger.type === 'interact'
          ? area.interactions.find(actor => actor.eventKey === scene.scene.trigger.eventKey) : undefined;
        if (scene?.scene.trigger.type === 'interact' && !target) throw new Error(`No ${spec.id} actor in ${spec.area}`);
        const game = new Game(world);
        let found = false;
        for (let y = 0; y < area.height && !found; y++) for (let x = 0; x < area.width && !found; x++) {
          if (!canStand(area, x * 16 + 8, y * 16 + 14) || area.portalAt.has(y * area.width + x)) continue;
          for (const facing of ['up', 'right', 'down', 'left']) {
            game.player = { areaId: spec.area, x: x * 16 + 8, y: y * 16 + 14, facing };
            if (!target || game.facingInteraction()?.id === target.id) { found = true; break; }
          }
        }
        if (!found) throw new Error(`No reachable interaction for ${spec.id}`);
        game.assets.changeMoney((spec.money ?? 700_000) - game.assets.moneyYen);
        if (spec.name === 'usb' && !game.assets.addItem(WORK_FOUND_USB.id, 1).ok) throw new Error('Could not prepare the held USB');
        const data = game.serialize();
        data.story = state;
        data.life = life.toJSON();
        if (data.phone) data.phone.owned = true;
        return { ...spec, stageId, data, interact: Boolean(target), actor: target?.id,
          fixture: { preparations, skipped, wallet: game.assets.moneyYen,
            heldUsb: game.assets.quantity(WORK_FOUND_USB.id), startsWithElapsedSeconds: state.stepElapsed } };
      });
    });
  } finally { await page.close(); }
}

async function snapshot(page, id) {
  return page.evaluate(eventId => ({ choice: window.__slgStory.choices[eventId],
    money: window.__slg.game.assets.moneyYen, next: window.__slgStory.currentStep?.eventId,
    phase: window.__slgStory.phase, area: window.__slg.game.player.areaId,
    heldUsb: window.__slg.game.assets.quantity('work-found-usb'), evaluation: window.__slgStory.evaluate(),
  }), id);
}

const results = [];
let failures = 0;
const report = () => writeFile(`${output}/report.json`, JSON.stringify({
  description: 'Representative saved-state UI checks, not a new-game playthrough. Only fixture creation sets starting progress, preparations, inventory, elapsed time and position. After loading, choices and saving use keyboard/click/touch UI; game hooks are read-only assertions.',
  failures, results,
}, null, 2));
try {
  const allScenarios = await fixtures();
  const scenarios = selectedCases ? allScenarios.filter(scenario => selectedCases.includes(scenario.name)) : allScenarios;
  if (selectedCases) assert.deepEqual(scenarios.map(scenario => scenario.name).sort(), [...new Set(selectedCases)].sort(), 'All requested cases exist');
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    for (const scenario of scenarios) {
      const label = `${device}-${scenario.name}`;
      const context = await browser.newContext({ viewport, hasTouch: device === 'mobile', deviceScaleFactor: 1,
        storageState: { cookies: [], origins: [{ origin: new URL(origin).origin,
          localStorage: [{ name: slot, value: JSON.stringify(scenario.data) }] }] } });
      const page = await context.newPage();
      const errors = [], spoken = [], cards = [];
      page.on('pageerror', error => errors.push(error.message));
      const tapOrClick = async locator => device === 'mobile' ? locator.tap() : locator.click();
      const advanceDialogue = async () => {
        const dialog = await page.evaluate(() => window.__slg.game.dialog);
        if (!dialog) return false;
        const line = dialog.lines[dialog.index];
        if (spoken.at(-1) !== line) spoken.push(line);
        // The choice UI can open between reading the line and sending the input.
        // A pointer scoped to the dialog cannot confirm the newly opened choice.
        await tapOrClick(page.locator('#dialog'));
        return true;
      };
      const closeCard = async () => {
        const guide = page.locator('#story-guide');
        if (!await guide.isVisible()) return false;
        cards.push({ kind: await guide.getAttribute('data-kind'), verdict: await guide.getAttribute('data-verdict'), text: await guide.innerText() });
        await tapOrClick(guide.locator('.story-guide-primary'));
        return true;
      };
      try {
        await page.goto(gameplayUrl(`${origin}/?localReview=${reviewId}`), { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
        assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), scenario.id);
        assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), scenario.area);
        const before = await snapshot(page, scenario.id);
        await page.screenshot({ path: `${output}/${label}-before.png` });
        if (scenario.interact) {
          await page.locator('#view').focus();
          // Map interaction uses Z on both viewports; mobile choices/saving use real taps.
          await page.keyboard.press('KeyZ');
        }
        for (let step = 0; step < 80 && !await page.locator('#life-choice').isVisible(); step++) {
          if (!await closeCard()) await advanceDialogue();
          await page.waitForTimeout(60);
        }
        await page.locator('#life-choice').waitFor({ state: 'visible', timeout: 5000 });
        if (scenario.name === 'payday-balance') {
          // 貯金を減らし、趣味と人と会う予算へ1万円ずつ回して配り直す。
          for (const [category, dir] of [['saving', 'less'], ['saving', 'less'], ['hobby', 'more'], ['people', 'more']]) {
            await tapOrClick(page.locator(`#life-choice [data-category="${category}"][data-step="${dir}"]`));
          }
        }
        // パソコン・スマホの画面で進む出来事は、画面を操作して決める（選択肢のボタンは無い）。
        const screenSteps = {
          'account-setup': ['type:[data-signin-password]=>Mn#4827-Tq', 'key:Enter', 'type:[data-new-password]=>Sora-2026#Desk',
            'type:[data-confirm-password]=>Sora-2026#Desk', '[data-change-password]', '[data-mfa-start]', '[data-auth-scan]', 'authcode',
            '[data-mfa-verify]', 'wait:1300', '[data-game-action=finish-setup]'],
          'account-setup-reuse': ['type:[data-signin-password]=>Mn#4827-Tq', 'key:Enter', 'type:[data-new-password]=>Hiyoko2020!',
            'type:[data-confirm-password]=>Hiyoko2020!', '[data-change-password]', '[data-reuse-continue]', '[data-mfa-skip]', 'wait:1300', '[data-game-action=finish-setup]'],
          usb: ['[data-game-action=usb-plug]', '[data-file="会議資料_2026.pdf"]', '[data-file="会議資料_2026.pdf"]', 'wait:1800', '[data-game-action=usb-stop]'],
          'job-offer': ['[data-offer-conditions]', 'snap-comparison', '[data-handset-back]', '[data-header-action=offer-reply]', '[data-offer-accept]'],
          'bank-fraud': ['[data-handset-app=bank]', '[data-row=bank-2]', '[data-bank-report]', '[data-bank-stop]'],
        }[scenario.name];
        let available = [];
        let choiceText = '';
        if (screenSteps) {
          assert.ok(await page.locator('#life-choice .desk-os, #life-choice .hs-shell').isVisible(), 'The event opens a real screen');
          if (scenario.name === 'bank-fraud') assert.ok((await page.locator('#life-choice').innerText()).includes('200,000円'), 'The notice agrees with the 200,000 yen incident');
          await page.screenshot({ path: `${output}/${label}-choice.png` });
          const panel = page.locator('#life-choice');
          for (const step of screenSteps) {
            if (step.startsWith('wait:')) await page.waitForTimeout(Number(step.slice(5)));
            else if (step.startsWith('key:')) await page.keyboard.press(step.slice(4));
            else if (step.startsWith('type:')) { const [selector, text] = step.slice(5).split('=>'); await panel.locator(selector).fill(text); }
            else if (step === 'snap-comparison') {
              assert.deepEqual(await page.locator('#life-choice table thead th').allTextContents(), ['項目', '現職', '内定先']);
              assert.equal(await page.locator('#life-choice table tbody tr').count(), 6);
              assert.ok((await page.locator('#life-choice').innerText()).includes('300,000円（一度のみ）'));
              await page.screenshot({ path: `${output}/${label}-comparison.png` });
            }
            else if (step === 'authcode') await panel.locator('[data-mfa-code]').fill(await panel.locator('[data-auth-code]').getAttribute('data-auth-code'));
            else await tapOrClick(panel.locator(step).first());
          }
        } else {
        const buttons = page.locator(choiceSelector);
        assert.ok(await buttons.count() >= 2, 'The activity presents a real choice');
        available = await buttons.evaluateAll(nodes => nodes.map(node => node.dataset.choiceId));
        const selected = page.locator(`#life-choice .life-choice-option[data-choice-id="${scenario.choice}"], #life-choice .app-screen-action[data-choice-id="${scenario.choice}"], #life-choice .work-payday-save[data-choice-id="${scenario.choice}"]`);
        assert.equal(await selected.count(), 1, `Expected one actionable ${scenario.choice}`);
        choiceText = await page.locator('#life-choice').innerText();
        if (scenario.name === 'payday') {
          assert.ok(choiceText.includes('200,000円') && choiceText.includes('100,000円'));
          assert.equal(await page.locator('#life-choice table tbody tr').count(), 3);
        }
        if (scenario.name === 'job-offer') {
          assert.deepEqual(await page.locator('#life-choice table thead th').allTextContents(), ['項目', '現職', '内定先']);
          assert.equal(await page.locator('#life-choice table tbody tr').count(), 6);
          assert.ok(choiceText.includes('毎月の給与') && choiceText.includes('300,000円（一度のみ）'));
          await page.screenshot({ path: `${output}/${label}-comparison.png` });
        }
        if (scenario.name.startsWith('marriage-')) assert.ok((await selected.innerText()).includes(`今回の支度 ${before.money.toLocaleString('ja-JP')}円`));
        await selected.scrollIntoViewIfNeeded();
        const box = await selected.boundingBox();
        assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1,
          'The selected action is readable and reachable in the viewport');
        const panelWidth = await page.locator('#life-choice').evaluate(node => ({ content: node.scrollWidth, viewport: node.clientWidth }));
        assert.ok(panelWidth.content <= panelWidth.viewport + 1, 'The choice panel does not require horizontal scrolling');
        await page.screenshot({ path: `${output}/${label}-choice.png` });
        await tapOrClick(selected);
        }
        await page.waitForFunction(id => window.__slgStory.stepsDone.includes(id), scenario.id);
        const after = await snapshot(page, scenario.id);
        assert.equal(after.choice, scenario.choice);
        assert.equal(after.money - before.money, scenario.delta, 'Only the intended monetary effect is applied');
        let quiet = 0;
        for (let step = 0; step < 80 && quiet < 3; step++) {
          assert.equal(await page.locator('#life-choice').isVisible(), false, 'No unrelated decision is silently completed');
          if (await closeCard() || await advanceDialogue()) quiet = 0;
          else quiet++;
          await page.waitForTimeout(60);
        }
        assert.equal(quiet, 3, 'Result dialogue and feedback cards finish');
        if (scenario.name === 'usb') {
          assert.equal(before.heldUsb, 1); assert.equal(after.heldUsb, 0);
          assert.equal(after.evaluation.damages - before.evaluation.damages, 1);
          assert.equal(after.evaluation.responses - before.evaluation.responses, 1);
          assert.equal(after.evaluation.judgments.risky - before.evaluation.judgments.risky, 1);
          assert.ok(!available.includes('plug'), 'The legacy uncredited response is not offered');
        }
        if (scenario.name === 'bank-fraud') {
          assert.equal(after.evaluation.responses - before.evaluation.responses, 1);
          assert.equal(after.evaluation.damages - before.evaluation.damages, 1);
          assert.ok(after.evaluation.securityMemories.at(-1).includes('原因の確定を待たず'));
          if (!screenSteps) assert.deepEqual(available, ['delay-review', 'stop-report']);
        }
        if (scenario.name === 'training') {
          assert.deepEqual([...available].sort(), ['defer-review', 'review-procedure'],
            'Only the single integrated pair is offered; practice/improve/avoid/learn are not presented');
          assert.equal(after.evaluation.responses, before.evaluation.responses, 'Optional improvement is not another incident response');
          assert.equal(after.evaluation.judgments.safe - before.evaluation.judgments.safe, 1);
          assert.ok(cards.some(card => card.kind === 'security' && card.verdict === 'safe'));
        }
        if (scenario.name.startsWith('marriage-')) {
          assert.equal(after.money, 0);
          assert.ok(!spoken.join('\n').includes('失った'), 'The agreed preparation budget is not described as a loss');
          assert.ok(spoken.join('\n').includes(before.money === 0 ? '今回は支出をせず' : '今回の支度に使うのは50,000円'));
          assert.ok(spoken.some(line => line.includes('アオイとの思い出「カフェでこれからのことを話した」')));
          assert.ok(!spoken.join('\n').match(/アオイとの関係が「(?:顔見知り|気軽に話せる)」/),
            'A long-standing relationship is not announced as a new acquaintance');
        }
        await page.screenshot({ path: `${output}/${label}-after.png` });
        await page.keyboard.press('KeyO');
        await page.locator('#save-panel').waitFor({ state: 'visible', timeout: 3000 });
        await tapOrClick(page.locator('#save-panel [data-save-action="save"]'));
        assert.equal(await page.locator('#save-panel .save-status').getAttribute('data-failed'), 'false');
        await tapOrClick(page.locator('#save-panel .save-close'));
        const persisted = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), slot);
        assert.equal(persisted.story.choices[scenario.id], scenario.choice);
        assert.equal(persisted.life.history.filter(entry => entry.eventId === scenario.id).length, 1);
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
        const resumed = await snapshot(page, scenario.id);
        assert.equal(resumed.choice, after.choice);
        assert.equal(resumed.money, after.money, 'Reload never repeats salary, spending or a signing grant');
        assert.equal(resumed.heldUsb, after.heldUsb, 'Reload never returns a consumed USB');
        assert.deepEqual(resumed.evaluation, after.evaluation, 'The saved evaluation agrees with the chosen action');
        assert.notEqual(resumed.next, scenario.id, 'Reload does not return to the completed event');
        if (scenario.name === 'transfer') assert.equal(resumed.phase, 'milestone');
        assert.deepEqual(errors, []);
        results.push({ case: label, status: 'passed', step: scenario.id, actorArea: scenario.area, actor: scenario.actor,
          fixture: scenario.fixture, available, choiceText, spoken, cards, before, after, resumed });
        console.log(`PASS ${label}`);
      } catch (error) {
        failures++;
        await page.screenshot({ path: `${output}/${label}-failed.png` }).catch(() => {});
        const state = await snapshot(page, scenario.id).catch(problem => ({ unavailable: String(problem) }));
        results.push({ case: label, status: 'failed', step: scenario.id, fixture: scenario.fixture,
          error: String(error?.stack ?? error), errors, spoken, cards, state });
        console.error(`FAIL ${label}: ${error.message}`);
      } finally {
        await report();
        await context.close();
      }
    }
  }
  assert.equal(failures, 0, `${failures} working-life UI cases failed; see ${output}/report.json`);
} finally { await browser.close(); }
