import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

async function installReview(page) {
  await page.goto(gameplayUrl(new URL('/?review=1', base).href));
  await page.waitForFunction(() => !!window.__slg?.game);
  return page.evaluate(async () => {
    const [{ LifeEventDirector }, { LifeState }, { LifeEventPanel }, { lifePerson }, { HS_FATHER_REGISTRATION },
      { findExperienceScene, beginExperienceScene }] = await Promise.all([
      import('/src/events/director.ts'), import('/src/events/life-state.ts'), import('/src/ui/life-event-panel.ts'),
      import('/src/life/people.ts'), import('/src/story/experience/hs-father.ts'), import('/src/story/experience/registry.ts'),
    ]);
    const { game } = window.__slg;
    const areaId = 'home-family-interior';
    const area = game.world.areas.get(areaId);
    const father = area.interactions.find(actor => actor.eventKey === 'home.father');
    const missing = [];
    if (!father) missing.push('#134 (home.father placement)');
    if (!lifePerson('family.father')) missing.push('#135 (family.father catalog entry)');
    if (missing.length) return { missing };
    const life = new LifeState();
    const director = new LifeEventDirector(HS_FATHER_REGISTRATION.events, life);
    const position = { stageId: 'high-school', stepId: 'story.hs.festival-materials' };
    const mainSink = game.sink.onMapEvent.bind(game.sink);
    game.sink.onMapEvent = event => {
      if (event.type !== 'interact') return mainSink(event);
      const entry = findExperienceScene(HS_FATHER_REGISTRATION.scenes, position, life, event);
      if (!entry) return mainSink(event);
      const started = beginExperienceScene(entry, position, director, game.assets, event);
      return started.kind === 'unavailable' ? mainSink(event) : started.dialogue;
    };
    document.querySelector('#life-choice').remove();
    const panel = new LifeEventPanel(game, director);
    const tick = () => { panel.update(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    if (!game.warp({ areaId, x: father.x + 1, y: father.y, facing: 'left' })) {
      throw new Error('The father placement has no accessible tile on its right.');
    }
    game.dialog = null;
    const initialQuantity = game.assets.quantity('notebook');
    if (initialQuantity) game.assets.removeItem('notebook', initialQuantity);
    window.__hsFather = {
      addNotebook: () => game.assets.addItem('notebook', 1).ok,
      openCareer: () => { position.stepId = 'story.hs.career'; },
      state: () => ({
        choices: life.history,
        notebook: game.assets.quantity('notebook'),
        memories: life.relationship('family.father').memories.map(memory => memory.id),
        stepId: position.stepId,
      }),
    };
    return { actor: { id: game.facingInteraction()?.id, sprite: father.sprite } };
  });
}

const browser = await chromium.launch({ headless: true });
try {
  for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 390, 844, true]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    const errors = [];
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === base.origin) return route.continue();
      errors.push(`Unexpected external request: ${route.request().url()}`);
      return route.abort();
    });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      const review = await installReview(page);
      if (review.missing) {
        const reason = `High-school father review requires ${review.missing.join(' and ')}.`;
        if (shots || process.env.SLG_REQUIRE_HS_FATHER === '1') throw new Error(reason);
        console.log(`SKIP: ${reason}`);
        break;
      }
      assert.deepEqual(review.actor, { id: 'home-father', sprite: 'father' });
      const action = () => mobile ? page.locator('#touch [data-act]').tap() : page.keyboard.press('KeyZ');
      const dialogue = page.locator('#dialog');
      const line = text => dialogue.getByText(text);
      const advance = () => mobile ? dialogue.tap() : page.keyboard.press('KeyZ');
      const state = () => page.evaluate(() => window.__hsFather.state());
      const capture = async scene => {
        if (!shots) return;
        await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
        await page.screenshot({ path: join(shots, `${name}-${scene}.png`) });
      };
      await page.locator('#view').focus();

      await action();
      await line(/ノートがあれば/).waitFor({ state: 'visible' });
      assert.deepEqual((await state()).choices, []);
      await advance();
      await dialogue.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => window.__hsFather.addNotebook()), true);
      await action();
      await line(/まず離れたところから読んでみよう/).waitFor({ state: 'visible' });
      await advance();
      await line(/矢印.*見えにくい/).waitFor({ state: 'visible' });
      await advance();
      await line(/描き直した矢印なら/).waitFor({ state: 'visible' });
      await capture('festival');
      const festival = await state();
      assert.equal(festival.notebook, 1);
      assert.deepEqual(festival.choices, [{ eventId: 'story.optional.hs.father-festival', choiceId: null }]);
      for (let i = 0; i < 8 && await page.evaluate(() => !!window.__slg.game.dialog); i++) await advance();
      await dialogue.waitFor({ state: 'hidden' });
      console.log(`PASS ${name}: father interaction, notebook check and shared festival work`);

      await page.evaluate(() => window.__hsFather.openCareer());
      await action();
      await line(/大学も、専門学校も、就職も/).waitFor({ state: 'visible' });
      await advance();
      const panel = page.locator('#life-choice');
      await panel.waitFor({ state: 'visible' });
      await capture('career');
      const id = mobile ? 'rehearse-first-day' : 'compare-weekdays';
      if (mobile) await panel.locator(`[data-choice-id="${id}"]`).tap();
      else await page.keyboard.press('KeyZ');
      const final = await state();
      assert.equal(final.stepId, 'story.hs.career');
      assert.deepEqual(final.choices.at(-1), { eventId: 'story.optional.hs.father-career', choiceId: id });
      assert.deepEqual(final.memories, ['hs.father.festival-board', 'hs.father.career-planning']);
      assert.deepEqual(errors, []);
      console.log(`PASS ${name}: father career preparation and recorded choice`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
