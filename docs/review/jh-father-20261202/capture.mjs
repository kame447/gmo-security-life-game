import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const shots = process.env.SLG_SHOTS;
const key = 'slg-map-save-v1';
const eventId = 'story.optional.jh.father-bike';
const application = 'story.jh.admissions.application';
if (shots) await mkdir(shots, { recursive: true });

async function snapshot(page) {
  return page.evaluate(key => {
    const { story, life, assets } = JSON.parse(localStorage.getItem(key));
    const father = life.progress.relationships['family.father'];
    return { choices: story.choices, steps: story.stepsDone, bikeChoice: story.bikeChoice,
      step: window.__slgStory.currentStep?.eventId, profile: life.profile, assets,
      checks: life.progress.checks, abilities: life.progress.abilities, history: life.history,
      points: father?.points ?? 0, memories: father?.memories ?? [] };
  }, key);
}

const browser = await chromium.launch();
try {
  for (const [name, width, height, touch, choiceId, ability, memoryId] of [
    ['desktop', 1280, 800, false, 'check-tires', 'living', 'jh.father.bike-tires'],
    ['mobile', 390, 844, true, 'check-light', 'communication', 'jh.father.bike-light'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(new URL('/review.html', base).href);
      await page.evaluate(async ({ key, legacy }) => {
        const { buildWorld } = await import('/src/world/index.ts');
        const { positionAt } = await import('/src/map/explorer.ts');
        const { createJhAdmissionsReviewSave } = await import('/src/app/jh-admissions-review.ts');
        const world = buildWorld();
        const save = createJhAdmissionsReviewSave(world, 'jh-admissions-pass');
        const areaId = 'home-family-interior';
        const father = world.areas.get(areaId).interactions.find(item => item.eventKey === 'home.father');
        Object.assign(save, positionAt({ areaId, x: father.x + 1, y: father.y, facing: 'left' }));
        if (legacy) delete save.life;
        else save.life.profile = { gender: 'male', personality: 'balanced' };
        localStorage.setItem(key, JSON.stringify(save));
      }, { key, legacy: touch });

      const select = locator => touch ? locator.tap() : locator.click();
      const resume = async () => {
        await page.goto(base.href);
        await select(page.locator('#opening-menu [data-id="continue"]'));
        await page.waitForFunction(id => window.__slgStory?.currentStep?.eventId === id, application);
        if (touch && !await page.locator('#touch').evaluate(pad => pad.classList.contains('on'))) {
          await page.locator('#btn-touch').tap();
        }
        await page.locator('#view').focus();
        assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.id), 'home-father');
      };
      const dialog = page.locator('#dialog');
      const action = () => touch ? page.locator('#touch [data-act]').tap() : page.keyboard.press('KeyZ');
      const advance = () => select(dialog);
      const panel = page.locator('#life-choice');
      const choose = id => select(panel.locator(`[data-choice-id="${id}"]`));
      const openChoice = async () => {
        await action();
        await dialog.getByText(/こっちで車体を支える/).waitFor();
        await advance();
        await panel.waitFor({ state: 'visible' });
      };
      await resume();
      assert.equal(await page.locator('#character-create').isVisible(), false);
      const before = await snapshot(page);
      await openChoice();
      await choose('later');
      await panel.waitFor({ state: 'hidden' });
      await dialog.getByText(/時間があるときに声をかけて/).waitFor();
      await advance();
      await dialog.waitFor({ state: 'hidden' });
      assert.deepEqual(await snapshot(page), before);
      await openChoice();
      if (shots) {
        await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
        await page.locator('#toast').waitFor({ state: 'hidden' });
        await page.screenshot({ path: join(shots, `${name}.png`) });
      }
      await choose(choiceId);
      await page.waitForFunction(({ key, eventId, choiceId }) =>
        JSON.parse(localStorage.getItem(key))?.story.choices[eventId] === choiceId, { key, eventId, choiceId });
      const complete = await snapshot(page);
      assert.deepEqual(complete, {
        ...before, choices: { ...before.choices, [eventId]: choiceId },
        history: [...before.history, { eventId, choiceId }],
        abilities: { ...before.abilities, [ability]: (before.abilities[ability] ?? 0) + 1 },
        points: before.points + 1, memories: complete.memories,
      });
      assert.deepEqual(complete.memories.map(memory => memory.id), [memoryId]);

      await resume();
      await action();
      await dialog.getByText(/いすの脚/).waitFor();
      assert.equal(await panel.isVisible(), false);
      assert.deepEqual(await snapshot(page), complete);
      assert.deepEqual(errors, []);
      console.log(`PASS ${name}: postpone, save, resume, one effect and unchanged admissions step`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
