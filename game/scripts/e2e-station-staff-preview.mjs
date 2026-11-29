import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5531';
const shots = process.env.SLG_SHOTS ?? '../docs/review/station-staff-20261129';
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const [name, viewport, touch] of [
    ['desktop', { width: 1280, height: 800 }, false],
    ['portrait', { width: 390, height: 844 }, true],
    ['landscape', { width: 844, height: 390 }, true],
  ]) {
    const context = await browser.newContext({ viewport, hasTouch: touch });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    try {
      await page.goto(origin + '/?review=1&skipOpening=1', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__slg?.game && window.__slg?.renderer));
      const state = await page.evaluate(async () => {
        const game = window.__slg.game;
        const station = game.world.areas.get('station-main-interior');
        const outdoor = game.world.areas.get('town-main');
        const staff = station.interactions.find(item => item.eventKey === 'station.staff');
        const duplicates = Array.from(game.world.areas.values()).flatMap(area =>
          area.interactions.filter(item => item.eventKey === 'station.staff'));
        if (!staff || duplicates.length !== 1 || outdoor.interactions.some(item => item.eventKey === 'station.staff'))
          throw new Error('station.staff must exist in the station only');
        const { feetAtTile } = await import('/src/core/coords.ts');
        game.player = { areaId: station.def.id, ...feetAtTile(staff.x, staff.y + 1), facing: 'up' };
        return { staff: { id: staff.id, x: staff.x, y: staff.y }, area: station.def.id };
      });
      await page.waitForTimeout(550);
      const activeArea = await page.evaluate(() => window.__slg.game.area.def.id);
      assert.equal(activeArea, 'station-main-interior');
      await page.screenshot({ path: path.join(shots, 'station-staff-' + name + '.png') });
      console.log('PASS ' + name + ': indoor staff rendered at (' + state.staff.x + ',' + state.staff.y + '), no outdoor duplicate');
    } finally {
      await context.close();
    }
    assert.deepEqual(errors, []);
  }
  console.log('SUMMARY 3/3 PASS station NPC placement');
} finally {
  await browser.close();
}
