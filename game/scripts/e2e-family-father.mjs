import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const url = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
url.search = '?skipOpening=1&story=1';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });

const browser = await chromium.launch({ headless: true });
try {
  for (const { id, viewport, hasTouch } of [
    { id: 'desktop', viewport: { width: 1280, height: 800 }, hasTouch: false },
    { id: 'mobile', viewport: { width: 390, height: 844 }, hasTouch: true },
  ]) {
    const context = await browser.newContext({ viewport, hasTouch, isMobile: hasTouch });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(url.href);
      await page.waitForFunction(() => window.__slg?.game.dialog?.lines[0]?.includes('朝だ'));
      await page.locator('#view').focus();
      const wakeLines = await page.evaluate(() => window.__slg.game.dialog.lines.length);
      for (let line = 0; line < wakeLines; line++) await page.keyboard.press('KeyZ');
      await page.locator('#dialog').waitFor({ state: 'hidden' });
      await page.locator('#story-fade').waitFor({ state: 'detached' });
      // The new first-run guide precedes ordinary exploration.
      await page.locator('#story-guide .story-guide-skip').waitFor({ state: 'visible' });
      if (hasTouch) await page.locator('#story-guide .story-guide-skip').tap();
      else await page.locator('#story-guide .story-guide-skip').click();
      await page.locator('#story-guide').waitFor({ state: 'hidden' });
      await page.locator('#view').focus();

      // Set the approach position; the conversation itself uses the game's real input.
      const actor = await page.evaluate(() => {
        const { game } = window.__slg;
        const areaId = 'home-family-interior';
        const area = game.world.areas.get(areaId);
        const father = area.interactions.find(item => item.eventKey === 'home.father');
        const { x, y } = father;
        game.player = { areaId, x: (x + 1) * 16 + 8, y: y * 16 + 15, facing: 'left' };
        return { id: game.facingInteraction()?.id, sprite: father.sprite,
          solid: area.solid[y * area.width + x], phase: window.__slgStory.phase };
      });
      assert.deepEqual(actor, { id: 'home-father', sprite: 'father', solid: 1, phase: 'meet-mother' });

      if (hasTouch) await page.locator('#touch [data-act]').tap();
      else await page.keyboard.press('KeyZ');
      await page.waitForFunction(() => document.querySelector('#dialog .text')?.textContent.includes('どの脚が浮くか'));
      assert.equal(await page.locator('#dialog .who').textContent(), 'お父さん');
      if (shots) {
        await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
        await page.screenshot({ path: join(shots, `father-${id}.png`) });
      }
      if (hasTouch) await page.locator('#dialog').tap();
      else await page.keyboard.press('KeyZ');
      await page.locator('#dialog').waitFor({ state: 'hidden' });
      assert.deepEqual(await page.evaluate(() => ({ phase: window.__slgStory.phase, phone: window.__slg.game.phone.isOwned })),
        { phase: 'meet-mother', phone: false });
      assert.deepEqual(errors, []);
      console.log(`PASS ${id}: father conversation and unchanged prologue`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
