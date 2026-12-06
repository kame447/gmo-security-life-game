import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5392/');
base.searchParams.set('skipOpening', '1');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const label = mobile ? 'mobile' : 'desktop';
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile,
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const original = CanvasRenderingContext2D.prototype.fillText;
      window.__friendNamePaints = [];
      CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
        if (this.canvas.id === 'view' && ['ハル', 'アオイ'].includes(value)) window.__friendNamePaints.push(value);
        return original.call(this, value, ...args);
      };
    });
    await page.goto(base.href);
    await page.waitForFunction(() => !!window.__slg?.game);
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    const shot = async name => {
      if (shots) await page.screenshot({ path: shots + '/' + label + '-' + name + '.png' });
    };
    for (const [name, key] of [['ハル', 'park.friend'], ['アオイ', 'school.classmate']]) {
      // Targeted rendering check: position assistance only, not a story playthrough.
      const loc = await page.evaluate(key => {
        const game = window.__slg.game;
        for (const area of game.world.areas.values()) {
          const target = area.interactions.find(actor => actor.eventKey === key);
          if (!target) continue;
          for (let y = Math.max(0, target.y - 3); y < Math.min(area.height, target.y + 4); y++)
            for (let x = Math.max(0, target.x - 3); x < Math.min(area.width, target.x + 4); x++) {
              if (area.solid[y * area.width + x] || area.portalAt.has(y * area.width + x)) continue;
              for (const facing of ['up', 'right', 'down', 'left']) {
                game.player = { areaId: area.def.id, x: x * 16 + 8, y: y * 16 + 15, facing };
                if (game.facingInteraction()?.id === target.id) return { id: target.id, sourceName: target.name };
              }
            }
        }
        return null;
      }, key);
      assert.equal(loc?.id, key === 'park.friend' ? 'park-friend' : 'school-classmate');
      assert.notEqual(loc.sourceName, name, 'editor source is not mutated by UI labels');
      await page.waitForFunction(n => document.querySelector('#hint')?.textContent.includes(n) &&
        !window.__slg.renderer.stats.fading, name);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.deepEqual(await page.evaluate(() => window.__friendNamePaints), [], 'friends use ordinary map markers');
      await shot(key === 'park.friend' ? 'haru-marker' : 'aoi-marker');
      await press('#minimap-button');
      const full = page.locator('#full-map-canvas');
      await full.waitFor();
      const points = JSON.parse(await full.getAttribute('data-named-friends'));
      assert.ok(points.some(point => point.name === name));
      if (key === 'park.friend') assert.ok(points.some(point => point.name === 'アオイ（教室）'));
      await shot(key === 'park.friend' ? 'town-map' : 'school-map');
      await press('#full-map-close');
    }
    assert.deepEqual(errors, []);
    console.log('PASS ' + label + ': map names, facing hint, ordinary markers, full map');
    await context.close();
  }
} finally {
  await browser.close();
}
