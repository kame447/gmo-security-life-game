import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5531';
const shots = process.env.SLG_SHOTS ?? browserOutputDirectory('e2e-school-signs');
const baseline = process.env.SLG_BASELINE === '1';
const keys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const position = page => page.evaluate(() => ({ ...window.__slg.game.player }));
const dialog = page => page.evaluate(() => window.__slg.game.dialog);
const tap = (locator, touch) => touch ? locator.tap() : locator.click();
await mkdir(shots, { recursive: true });

async function hold(page, touch, direction, move) {
  if (!touch) {
    await page.keyboard.down(keys[direction]);
    try { await move(); } finally { await page.keyboard.up(keys[direction]); }
    return;
  }
  const arrow = await page.locator(`#touch [data-dir="${direction}"]`).boundingBox();
  assert.ok(arrow);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: arrow.x + arrow.width / 2, y: arrow.y + arrow.height / 2 }] });
  try { await move(); } finally {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

async function walk(page, touch, target, destination) {
  const start = await position(page);
  const route = await page.evaluate(async target => {
    const { findPath } = await import('/src/world/index.ts');
    const { game } = window.__slg, area = game.area, solid = area.solid.slice();
    for (const cell of area.portalAt.keys()) if (cell !== target.y * area.width + target.x) solid[cell] = 1;
    const source = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    return findPath({ ...area, solid }, source, target);
  }, target);
  assert.ok(route, `No route in ${start.areaId} to (${target.x},${target.y})`);
  await page.locator('#view').focus();
  for (let i = 1; i < route.length; i++) {
    const previous = route[i - 1], point = route[i], next = route[i + 1];
    if (next && (previous.x === next.x || previous.y === next.y)) continue;
    const player = await position(page);
    if (player.areaId !== start.areaId) break;
    const axis = previous.x === point.x ? 'y' : 'x';
    const end = point[axis] * 16 + (axis === 'x' ? 8 : 14);
    const sign = Math.sign(end - player[axis]);
    const direction = axis === 'x' ? (sign > 0 ? 'right' : 'left') : (sign > 0 ? 'down' : 'up');
    await hold(page, touch, direction, async () => {
      let elapsed = 0;
      for (;;) {
        const current = await position(page);
        const remaining = (end - current[axis]) * sign;
        if (current.areaId !== start.areaId || remaining <= 1.5) return;
        assert.ok(elapsed < 45_000, `Blocked walking ${direction} in ${start.areaId} to ${JSON.stringify(point)}`);
        const step = Math.max(17, Math.min(500, (remaining - 0.5) / (touch ? 128 : 72) * 1000));
        await page.clock.runFor(step);
        elapsed += step;
      }
    });
  }
  const stop = await position(page);
  assert.equal(stop.areaId, destination ?? start.areaId);
  if (!destination) {
    assert.equal(Math.floor(stop.x / 16), target.x);
    assert.equal(Math.floor((stop.y - 4) / 16), target.y);
  }
  await page.clock.runFor(350);
}

async function goThrough(page, touch, portalId) {
  const portal = await page.evaluate(id => window.__slg.game.area.def.portals.find(portal => portal.id === id), portalId);
  assert.ok(portal, portalId);
  await walk(page, touch, portal.from, portal.to.areaId);
}

async function approach(page, touch, key, offset = { x: 0, y: 1, facing: 'up' }) {
  const sign = await page.evaluate(key => window.__slg.game.area.interactions.find(item => item.eventKey === key), key);
  assert.ok(sign, key);
  await walk(page, touch, { x: sign.x + offset.x, y: sign.y + offset.y });
  await hold(page, touch, offset.facing, () => page.clock.runFor(32));
  assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), key);
}

async function interact(page, touch) {
  if (touch) await page.locator('#touch [data-act]').tap();
  else await page.keyboard.press('KeyZ');
  await page.clock.runFor(90);
}

async function readAll(page, touch) {
  for (let i = 0, quiet = 0; i < 60; i++) {
    await page.clock.runFor(125);
    if (await page.locator('#story-guide').isVisible()) {
      await tap(page.locator('#story-guide .story-guide-primary'), touch);
    } else if (await dialog(page)) {
      if (touch) await page.locator('#dialog').tap();
      else await page.keyboard.press('KeyZ');
    } else {
      if (++quiet === 4) return;
      continue;
    }
    quiet = 0;
  }
  assert.fail('Dialog did not finish');
}

async function saveAndResume(page, touch, url) {
  const before = await position(page);
  await tap(page.locator('#btn-save'), touch);
  await tap(page.locator('#save-panel [data-save-action="save"]'), touch);
  assert.match(await page.locator('#save-panel [role="status"]').textContent(), /保存しました/);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.clock.runFor(350);
  assert.deepEqual(await position(page), before);
}

const browser = await chromium.launch({ headless: true });
try {
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    for (const school of ['junior-high', 'high-school']) {
      const context = await browser.newContext({ viewport, hasTouch: device === 'mobile', isMobile: device === 'mobile' });
      const page = await context.newPage();
      const touch = device === 'mobile' ? await context.newCDPSession(page) : null;
      const shot = suffix => page.screenshot({ path: `${shots}/${device}-${school}-${suffix}.png` });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        const now = new Date('2026-12-06T00:00:00Z');
        await page.clock.install({ time: now });
        const query = school === 'junior-high' ? '?story=1' : '?localReview=high-school';
        const url = gameplayUrl(origin + '/' + query);
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory);
        await page.clock.pauseAt(new Date(+now + 60_000));
        await readAll(page, touch);

        if (school === 'junior-high') {
          const downstairs = await page.evaluate(() => window.__slg.game.area.def.portals
            .find(portal => portal.to.areaId === 'home-family-interior').id);
          await goThrough(page, touch, downstairs);
          await approach(page, touch, 'home.mother', { x: 1, y: 0, facing: 'left' });
          await interact(page, touch);
          await readAll(page, touch);
          await goThrough(page, touch, 'home-exit');
          if (baseline) {
            // The original board is inside the grounds. The story stops you at the gate first.
            await walk(page, touch, { x: 99, y: 36 });
            await hold(page, touch, 'right', () => page.clock.runFor(220));
            await readAll(page, touch);
          }
          await approach(page, touch, 'school.route');
          await shot(baseline ? 'before' : 'after');
          await interact(page, touch);
          await readAll(page, touch);
          assert.deepEqual(await page.evaluate(() => window.__slgStory.errandsDone), ['school']);
          await saveAndResume(page, touch, gameplayUrl(origin));
          assert.deepEqual(await page.evaluate(() => window.__slgStory.errandsDone), ['school']);
        } else {
          await goThrough(page, touch, 'high-school-classroom-door');
          await goThrough(page, touch, 'high-school-exit');
          await approach(page, touch, 'campus.high-school.sign');
          await shot(baseline ? 'before' : 'after');
          await interact(page, touch);
          assert.equal((await dialog(page))?.lines[0] ?? '', baseline
            ? '隣町高校。正面の入口から入れる。'
            : '隣町高校。正面の入口から入れる。 来校した方は、玄関の掲示をご覧ください。');
          await readAll(page, touch);
          await saveAndResume(page, touch, url);
          await goThrough(page, touch, 'high-school-enter');
        }
        assert.deepEqual(errors, []);
        console.log(`PASS ${device} ${school}: approach, read guidance and save/resume`);
      } catch (error) {
        await shot('failure');
        throw error;
      } finally { await context.close(); }
    }
  }
} finally { await browser.close(); }
