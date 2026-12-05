import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const url = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5386/');
assert.equal(url.hostname, '127.0.0.1');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390]]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(new URL('/?review=1&skipOpening=1', url).href);
      await page.waitForFunction(() => !!window.__slg?.game);
      await page.waitForTimeout(200);
      const geometry = await page.evaluate(() => {
        const rect = s => document.querySelector(s).getBoundingClientRect().toJSON();
        return { stick: rect('#touch-stick'), bag: rect('.bag-quick-hud'), act: rect('#touch [data-act]') };
      });
      for (const r of Object.values(geometry)) {
        assert.ok(r.left >= 0 && r.top >= 0 && r.right <= width && r.bottom <= height, JSON.stringify(r));
      }
      const overlap = (a, b) => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
      assert.ok(!overlap(geometry.stick, geometry.bag) && !overlap(geometry.act, geometry.bag));
      assert.ok(!overlap(geometry.stick, geometry.act));
      const help = page.locator('#touch-help');
      assert.equal(await help.getAttribute('open'), null);
      await help.locator('summary').tap();
      assert.notEqual(await help.getAttribute('open'), null);
      await help.locator('summary').tap();
      assert.equal(await help.getAttribute('open'), null);
      if (shots) await page.screenshot({ path: `${shots}/after-${width}x${height}.png` });
      // Observe real game input; do not reposition the player or replace the movement algorithm.
      await page.evaluate(() => {
        const game = window.__slg.game, update = game.update.bind(game);
        window.__stickSample = null;
        game.update = (dt, input) => { window.__stickSample = { ...input }; update(dt, input); };
      });
      const session = await context.newCDPSession(page);
      const { stick } = geometry;
      const cx = stick.x + stick.width / 2, cy = stick.y + stick.height / 2, r = stick.width / 3;
      const touch = (type, dx, dy) => session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x: cx + dx * r, y: cy + dy * r, id: 1 }] });
      const expectInput = (dir, run) => page.waitForFunction(([dir, run]) => window.__stickSample?.dir === dir && window.__stickSample?.run === run, [dir, run], { timeout: 3000 });
      const before = await page.evaluate(() => ({ ...window.__slg.game.player }));
      await touch('touchStart', 0, .65);
      await expectInput('down', false);
      await page.waitForFunction(before => window.__slg.game.player.areaId === before.areaId &&
        window.__slg.game.player.y > before.y + 3, before);
      await touch('touchEnd');
      await expectInput(null, false);
      await touch('touchStart', 0, 0);
      await expectInput(null, false);
      await touch('touchMove', 0, -.48);
      await expectInput('up', false);
      await touch('touchMove', 0, -1);
      await expectInput('up', false);
      await expectInput('up', true);
      if (shots && width === 390) await page.screenshot({ path: `${shots}/after-hold-dash.png` });
      await touch('touchMove', .65, 0);
      await expectInput('right', false);
      await touch('touchMove', .05, 0);
      await expectInput(null, false);
      await touch('touchMove', -1, 0);
      await expectInput('left', false);
      await touch('touchCancel');
      await expectInput(null, false);
      await touch('touchStart', 0, 1);
      await expectInput('down', false);
      await touch('touchEnd');
      await expectInput(null, false);
      assert.deepEqual(errors, []);
      await session.detach();
      console.log(`PASS ${width}x${height}: drag, hold, turn, neutral, cancel, release, layout`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
