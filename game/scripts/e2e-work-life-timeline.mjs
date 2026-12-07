import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const output = browserOutputDirectory('e2e-work-life-timeline');
const reviewId = 'work-life-timeline';
const slot = `slg-map-save-v1.review.${reviewId}`;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: process.env.SLG_BROWSER_ARGS?.split(' ').filter(Boolean) ?? [],
});

// These are representative saved states, not a claim to have played from a new game.
// Only fixture creation sets progress or position. Loaded cases use the real dialog/choice/save UI.
async function fixtures() {
  const page = await browser.newPage();
  try {
    await page.goto(gameplayUrl(`${origin}/?review=1`), { waitUntil: 'networkidle' });
    return await page.evaluate(async () => {
      const { Game } = await import('/src/session/game.ts');
      const { buildWorld } = await import('/src/world/index.ts');
      const { canStand } = await import('/src/map/explorer.ts');
      const { LifeState } = await import('/src/events/life-state.ts');
      const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
      const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
      const { WORK_TIMELINE } = await import('/src/story/experience/work-timeline.ts');
      const { storyExperienceEvents } = await import('/src/story/events.ts');
      const { activeExperiencePlacements, installExperiencePlacements } = await import('/src/story/experience/registry.ts');
      const cases = [
        ['onboarding', WORK_TIMELINE.onboarding, 'office-interior'],
        ['payday', WORK_TIMELINE.payday, 'office-floor-9'],
        ['transfer', WORK_TIMELINE.nextTeam, 'office-floor-3'],
      ];
      const stage = STORY_EXPERIENCES.layout.stages.find(item => item.id === 'work');
      return cases.map(([name, id, expectedArea]) => {
        const index = stage.steps.findIndex(step => step.eventId === id);
        if (index < 0) throw new Error(`Missing timeline step ${id}`);
        const life = new LifeState({ rollSeed: 15 });
        const choices = { 'story.univ.living': 'home', 'story.univ.confession': 'date' };
        life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
        for (const [eventId, choice] of Object.entries(choices)) life.record(eventId, choice);
        const definitions = storyExperienceEvents(life);
        const stepsDone = stage.steps.slice(0, index).map(step => step.eventId);
        for (const eventId of stepsDone) {
          const event = definitions.find(item => item.id === eventId);
          const choice = eventId === 'story.work.job-offer' ? 'move'
            : eventId === 'story.work.account-sale' ? 'check'
            : eventId === WORK_TIMELINE.accountSetup ? 'unique'
            : eventId === 'story.work.usb' ? 'report'
            : eventId === 'story.work.partner' ? 'marry'
            : eventId === 'story.work.invoice' ? 'call'
            : event?.choices?.find(option => !option.defer)?.id;
          life.record(eventId, choice ?? null);
          if (choice) choices[eventId] = choice;
        }
        const state = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
          phase: 'stage', stageIndex: 3, stepsDone, choices };
        const world = buildWorld();
        installExperiencePlacements(world,
          activeExperiencePlacements(STORY_EXPERIENCES.placements, { stageId: 'work', stepId: id }, life));
        const scene = STORY_EXPERIENCES.scenes.find(entry => entry.mode === 'required' && entry.scene.event.id === id);
        if (scene?.scene.trigger.type !== 'interact') throw new Error(`No actor for ${id}`);
        const area = world.areas.get(expectedArea);
        const target = area.interactions.find(actor => actor.eventKey === scene.scene.trigger.eventKey);
        if (!target) throw new Error(`No ${id} actor in ${expectedArea}`);
        const game = new Game(world);
        let found = false;
        for (let y = 0; y < area.height && !found; y++) for (let x = 0; x < area.width && !found; x++) {
          if (!canStand(area, x * 16 + 8, y * 16 + 14) || area.portalAt.has(y * area.width + x)) continue;
          for (const facing of ['up', 'right', 'down', 'left']) {
            game.player = { areaId: expectedArea, x: x * 16 + 8, y: y * 16 + 14, facing };
            if (game.facingInteraction()?.id === target.id) { found = true; break; }
          }
        }
        if (!found) throw new Error(`No reachable interaction for ${id}`);
        game.assets.changeMoney(700_000 - game.assets.moneyYen);
        const data = game.serialize();
        data.story = state;
        data.life = life.toJSON();
        if (data.phone) data.phone.owned = true;
        return { name, id, expectedArea, data };
      });
    });
  } finally { await page.close(); }
}

const results = [];
try {
  const scenarios = await fixtures();
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    for (const scenario of scenarios) {
      const label = `${device}-${scenario.name}`;
      const context = await browser.newContext({ viewport, hasTouch: device === 'mobile', deviceScaleFactor: 1,
        storageState: { cookies: [], origins: [{ origin: new URL(origin).origin,
          localStorage: [{ name: slot, value: JSON.stringify(scenario.data) }] }] } });
      const page = await context.newPage();
      const errors = [], spoken = [];
      page.on('pageerror', error => errors.push(error.message));
      const tapOrClick = async locator => device === 'mobile' ? locator.tap() : locator.click();
      try {
        await page.goto(gameplayUrl(`${origin}/?localReview=${reviewId}`), { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
        assert.equal(await page.evaluate(() => window.__slgStory.currentStep?.eventId), scenario.id);
        assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), scenario.expectedArea);
        await page.screenshot({ path: `${output}/${label}-before.png` });
        await page.locator('#view').focus();
        // Keyboard initiates the same map action on both viewports; mobile choices are then actual taps.
        await page.keyboard.press('KeyZ');
        for (let step = 0; step < 50 && !await page.locator('#life-choice').isVisible(); step++) {
          const dialog = await page.evaluate(() => window.__slg.game.dialog);
          if (dialog) {
            const line = dialog.lines[dialog.index];
            if (spoken.at(-1) !== line) spoken.push(line);
            if (device === 'mobile') await page.locator('#dialog').tap();
            else await page.keyboard.press('KeyZ');
          }
          await page.waitForTimeout(50);
        }
        await page.locator('#life-choice').waitFor({ state: 'visible', timeout: 5000 });
        const buttons = page.locator('#life-choice .life-choice-option');
        assert.ok(await buttons.count() >= 2, 'Each daily activity keeps a real choice');
        const box = await buttons.first().boundingBox();
        assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1,
          'The first choice fits the viewport');
        const beforeMoney = await page.evaluate(() => window.__slg.game.assets.moneyYen);
        await page.screenshot({ path: `${output}/${label}-choice.png` });
        await tapOrClick(buttons.first());
        await page.waitForFunction(id => window.__slgStory.stepsDone.includes(id), scenario.id);
        const choice = await page.evaluate(id => window.__slgStory.choices[id], scenario.id);
        assert.ok(choice, 'The real UI records the choice');
        const afterMoney = await page.evaluate(() => window.__slg.game.assets.moneyYen);
        if (scenario.name === 'payday') assert.equal(afterMoney - beforeMoney, 100_000);
        for (let line = 0; line < 35 && await page.evaluate(() => !!window.__slg.game.dialog); line++) {
          if (device === 'mobile') await page.locator('#dialog').tap();
          else await page.keyboard.press('KeyZ');
          await page.waitForTimeout(40);
        }
        await page.screenshot({ path: `${output}/${label}-after.png` });
        await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory);
        const resumed = await page.evaluate(id => ({ choice: window.__slgStory.choices[id],
          money: window.__slg.game.assets.moneyYen, next: window.__slgStory.currentStep?.eventId,
          phase: window.__slgStory.phase }), scenario.id);
        assert.equal(resumed.choice, choice);
        assert.equal(resumed.money, afterMoney, 'Reload never repeats salary or other monetary effects');
        assert.notEqual(resumed.next, scenario.id, 'Reload does not return to the completed time period');
        if (scenario.name === 'transfer') assert.equal(resumed.phase, 'milestone');
        assert.deepEqual(errors, []);
        results.push({ case: label, step: scenario.id, actorArea: scenario.expectedArea, spoken, choice,
          walletBefore: beforeMoney, walletAfter: afterMoney, resumed });
        console.log(`PASS ${label}`);
      } finally { await context.close(); }
    }
  }
  await writeFile(`${output}/report.json`, JSON.stringify({
    description: 'Representative saved-state UI checks; not a new-game playthrough. Fixture setup chooses the starting state and position. Actions and choices after loading use keyboard/touch UI.',
    results,
  }, null, 2));
} finally { await browser.close(); }
