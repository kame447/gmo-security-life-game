import assert from 'node:assert/strict';
import { chromium } from '../../../game/node_modules/playwright/index.mjs';

const base = process.env.SLG_URL ?? 'http://127.0.0.1:5317';
const key = 'slg-map-save-v1';
const browser = await chromium.launch();
try {
  for (const [name, event, stage, choice, width, height] of [
    ['exam-pc', 'story.jh.admissions.exam', 0, 'mark', 1280, 800],
    ['retry-mobile', 'story.jh.admissions.retry-exam', 0, 'outline', 390, 844],
    ['trip-pc', 'story.hs.trip', 1, 'plan', 1280, 800],
    ['trip-mobile', 'story.hs.trip', 1, 'follow', 390, 844],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base + '/review.html');
      const origin = await page.evaluate(async ({ key, event, stage, choice }) => {
        const { buildWorld } = await import('/src/world/index.ts');
        const { createJhAdmissionsReviewSave } = await import('/src/app/jh-admissions-review.ts');
        const { JH_APPLICATION, JH_RETRY_APPLICATION } = await import('/src/story/experience/jh-admissions-scenes.ts');
        const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
        const { EXPERIENCE_STEP_LAYOUT, newStoryState } = await import('/src/story/state.ts');
        const { STORY_PLACES } = await import('/src/story/config.ts');
        const { LifeState } = await import('/src/events/life-state.ts');
        const { positionAt, canStand } = await import('/src/map/explorer.ts');
        const world = buildWorld();
        const retry = event.endsWith('retry-exam');
        const save = createJhAdmissionsReviewSave(world, retry ? 'jh-admissions-retry' : 'jh-admissions-pass');
        const life = LifeState.from(save.life);
        if (stage === 0) {
          life.resolveCheck(JH_APPLICATION.choices[0].check, 'academic');
          life.record(JH_APPLICATION.id, 'academic');
          if (retry) {
            life.record('story.jh.admissions.exam', 'mark');
            life.record('story.jh.admissions.next-opportunity', 'retry');
            life.record('story.jh.admissions.retry-practice', 'conditions');
            life.resolveCheck(JH_RETRY_APPLICATION.choices[0].check, 'academic');
            life.record(JH_RETRY_APPLICATION.id, 'academic');
          }
        }
        life.record(event, choice);
        const steps = STORY_EXPERIENCES.layout.stages[stage].steps;
        const index = steps.findIndex(step => step.eventId === event);
        const areaId = stage === 0 ? STORY_PLACES.highSchool.areaIds[0] : STORY_PLACES.neighborStation.areaIds[0];
        const area = world.areas.get(areaId);
        const spawn = Array.from({ length: area.width * area.height }, (_, i) => ({
          areaId, x: i % area.width, y: Math.floor(i / area.width), facing: 'up'
        })).find(p => {
          const pos = positionAt(p);
          return canStand(area, pos.x, pos.y) && !area.portalAt.has(p.y * area.width + p.x);
        });
        Object.assign(save, positionAt(spawn));
        save.life = life.toJSON();
        save.story = { ...save.story, ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage',
          stageIndex: stage, bikeChoice: 'site-a', stepsDone: steps.slice(0, index + 1).map(s => s.eventId),
          choices: { [event]: choice }, pendingHomeReturn: event };
        localStorage.setItem(key, JSON.stringify(save));
        return areaId;
      }, { key, event, stage, choice });
      await page.goto(base + '/?skipOpening=1');
      const resume = page.locator('#opening-menu [data-id="continue"]');
      if (await resume.isVisible()) await resume.click();
      const card = page.locator('#story-guide[data-kind="time"]');
      await card.waitFor({ state: 'visible', timeout: 15000 });
      assert.match(await card.innerText(), stage === 0 ? /数日後/ : /3日後/);
      assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), origin);
      await page.screenshot({ path: new URL(name + '-time.png', import.meta.url).pathname });
      await card.locator('.story-guide-primary').click();
      await page.waitForFunction(() => window.__slg.game.player.areaId === 'home-family-interior' && !window.__slg.renderer.stats.fading);
      if (stage === 1) {
        await page.locator('#dialog').waitFor({state:'visible'});
        await page.locator('#dialog').click();
      }
      await page.waitForFunction(key => !JSON.parse(localStorage.getItem(key)).story.pendingHomeReturn, key);
      await page.screenshot({ path: new URL(name + '-home.png', import.meta.url).pathname });
      assert.deepEqual(errors, []);
      console.log('PASS ' + name + ': time card, return home, saved checkpoint');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
