import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const shots = process.env.SLG_SHOTS;
const key = 'slg-map-save-v1';
const project = 'story.optional.jh.park-project';
const notebook = 'story.optional.jh.park-notebook';
const mapId = 'story.optional.hs.park-map';
const guideId = 'story.optional.hs.park-guide';
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, width, height, mobile, route] of [
    ['desktop', 1280, 800, false, 'map'],
    ['phone', 390, 844, true, 'organize'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      // A new browser context and a review-only save, never the user's game save.
      await page.goto(new URL('/review.html', base).href);
      await page.evaluate(async key => {
        const { createReviewSave } = await import('/src/app/local-review-fixtures.ts');
        const { buildWorld } = await import('/src/world/index.ts');
        const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
        const { newStoryState, EXPERIENCE_STEP_LAYOUT } = await import('/src/story/state.ts');
        const saved = createReviewSave(buildWorld(), 'junior-high');
        saved.story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
          phase: 'stage', stageIndex: 0, bikeChoice: 'site-a', errandsDone: saved.story.errandsDone };
        saved.assets = { moneyYen: 1000, items: [{ itemId: 'notebook', quantity: 1 }] };
        saved.areaId = 'home-family-2f'; saved.x = 56; saved.y = 47; saved.facing = 'down';
        localStorage.setItem(key, JSON.stringify(saved));
      }, key);
      const open = async () => {
        await page.goto(new URL('/?skipOpening=1', base).href);
        await page.waitForFunction(() => !!window.__slgStory && !window.__slg.renderer.stats.fading);
        if (mobile && !(await page.locator('#touch').evaluate(node => node.classList.contains('on')))) {
          await page.locator('#btn-touch').tap();
        }
      };
      const select = locator => mobile ? locator.tap() : locator.click();
      const panel = page.locator('#life-choice');
      const read = async () => {
        for (let i = 0; i < 30; i++) {
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          if (await panel.isVisible() || !(await page.locator('#dialog').isVisible())) return;
          await select(page.locator('#dialog'));
        }
        throw new Error('Dialogue did not finish');
      };
      const face = async (areaId, eventKey) => {
        assert.ok(await page.evaluate(({ areaId, eventKey }) => {
          const game = window.__slg.game;
          const area = game.world.areas.get(areaId);
          const actor = area.interactions.find(item => item.eventKey === eventKey);
          if (!actor) return false;
          for (let y = Math.max(1, actor.y - 4); y < Math.min(area.height - 1, actor.y + 5); y++) {
            for (let x = Math.max(1, actor.x - 4); x < Math.min(area.width - 1, actor.x + 5); x++) {
              if (area.solid[y * area.width + x] || area.portalAt.has(y * area.width + x)) continue;
              for (const facing of ['up', 'right', 'down', 'left']) {
                game.player = { areaId, x: x * 16 + 8, y: y * 16 + 15, facing };
                if (game.facingInteraction()?.id === actor.id) return true;
              }
            }
          }
          return false;
        }, { areaId, eventKey }), 'Could not face ' + eventKey);
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      };
      const talk = async (areaId, eventKey) => {
        await face(areaId, eventKey);
        await read();
        if (mobile) await select(page.locator('#touch [data-act]'));
        else { await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
        await read();
      };
      const pending = () => page.evaluate(() => window.__slgStory.lifeEvents.pending?.event.id);
      const capture = async label => {
        if (shots) await page.screenshot({ path: join(shots, name + '-' + label + '.png') });
      };
      const choose = async choice => {
        await select(panel.locator('[data-choice-id="' + choice + '"]'));
        await read();
      };
      const awaitChoice = (id, choice) => page.waitForFunction(({ key, id, choice }) =>
        JSON.parse(localStorage.getItem(key))?.story?.choices?.[id] === choice, { key, id, choice });
      await open(); await read();
      await talk('town-main', 'park.friend');
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.experienced(id), notebook), true);
      assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('notebook')), 1);
      await talk('town-main', 'park.friend');
      assert.equal(await pending(), project);
      await capture('junior-choice');
      await choose('later');
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.experienced(id), project), false);
      await talk('town-main', 'park.friend');
      assert.equal(await pending(), project);
      await select(panel.locator('[data-park-route="' + route + '"]'));
      const confirm = panel.locator('[data-choice-id="' + route + '"]');
      assert.equal(await confirm.isDisabled(), true);
      const values = route === 'map' ? ['川沿いの道', 'ベンチ'] : ['お絵描き', '鬼ごっこ', 'ひと休み'];
      for (const value of values) await select(panel.locator('[data-park-item="' + value + '"]'));
      assert.equal(await confirm.isEnabled(), true);
      await select(panel.locator('[data-park-undo]'));
      assert.equal(await confirm.isDisabled(), true);
      await select(panel.locator('[data-park-item="' + values.at(-1) + '"]'));
      assert.equal(await confirm.isEnabled(), true);
      await capture('junior-plan');
      await choose(route); await awaitChoice(project, route);
      // Reload a real committed choice, then advance only the test fixture's stage
      // to avoid traversing unrelated required events in this targeted test.
      await open(); await read();
      assert.equal(await page.evaluate(id => window.__slgStory.choices[id], project), route);
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.history.filter(h => h.eventId === id).length, project), 1);
      await page.evaluate(async key => {
        const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
        const saved = JSON.parse(localStorage.getItem(key));
        const stage = STORY_EXPERIENCES.layout.stages[1];
        const before = stage.steps.findIndex(step => step.eventId === 'story.hs.festival');
        saved.story = { ...saved.story, stageIndex: 1, phase: 'stage',
          stepsDone: stage.steps.slice(0, before).map(step => step.eventId), stepElapsed: 0 };
        saved.areaId = 'home-family-2f'; saved.x = 56; saved.y = 47; saved.facing = 'down';
        localStorage.setItem(key, JSON.stringify(saved));
      }, key);
      await open(); await read();
      const event = route === 'map' ? mapId : guideId;
      const target = route === 'map' ? ['shop-bookstore-interior', 'optional.bookstore.friend'] : ['high-school-interior', 'school.high.club'];
      // At a current story step that automatically starts in the school, use
      // the interaction immediately; move only, without writing story state.
      await talk(...target);
      assert.equal(await pending(), event);
      const option = route === 'map' ? 'landmarks' : 'pair';
      const alternate = route === 'map' ? 'walkable' : 'setup';
      const preview = panel.locator('[data-park-preview="' + option + '-1"]');
      await select(preview);
      assert.equal(await preview.getAttribute('aria-pressed'), 'true');
      assert.match(await panel.locator('.park-followup-detail').first().innerText(), route === 'map' ? /交差点/ : /先輩/);
      await select(panel.locator('[data-park-preview="' + alternate + '-1"]'));
      assert.match(await panel.locator('.park-followup-detail').last().innerText(), route === 'map' ? /休める/ : /道具/);
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.experienced(id), event), false);
      await capture('high-school-plan');
      // Deferring after comparing both plans must not record an outcome.
      await choose('later');
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.experienced(id), event), false);
      await talk(...target);
      assert.equal(await pending(), event);
      await capture('high-school-choice');
      await choose(option); await awaitChoice(event, option);
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.experienced(id), route === 'map' ? guideId : mapId), false);
      await open(); await read();
      assert.equal(await page.evaluate(id => window.__slgStory.choices[id], event), option);
      assert.equal(await page.evaluate(id => window.__slgStory.lifeEvents.state.history.filter(h => h.eventId === id).length, event), 1);
      assert.equal(await page.evaluate(() => window.__slg.game.assets.quantity('notebook')), 1);
      assert.deepEqual(errors, []);
      console.log('PASS ' + name + ': ' + route + ', deferred choice, actual notebook, high-school branch and save reload');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
