import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5533';
const shots = process.env.SLG_SHOTS ?? browserOutputDirectory('e2e-neighbor-town');
const baseline = process.env.SLG_BASELINE === '1';
const keys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const position = page => page.evaluate(() => ({ ...window.__slg.game.player }));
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
    const previous = route[i - 1], next = route[i + 1], point = route[i];
    if (next && (previous.x === next.x || previous.y === next.y)) continue;
    const player = await position(page);
    if (player.areaId !== start.areaId) break;
    const axis = previous.x === point.x ? 'y' : 'x';
    const end = point[axis] * 16 + (axis === 'x' ? 8 : 14);
    const sign = Math.sign(end - player[axis]);
    const direction = axis === 'x' ? (sign > 0 ? 'right' : 'left') : (sign > 0 ? 'down' : 'up');
    await hold(page, touch, direction, async () => {
      for (let elapsed = 0;;) {
        const current = await position(page);
        const remaining = (end - current[axis]) * sign;
        if (current.areaId !== start.areaId || remaining <= 1.5) return;
        assert.ok(elapsed < 45_000, `Blocked walking ${direction} in ${start.areaId} to ${JSON.stringify(point)}`);
        const step = Math.max(17, Math.min(500, (remaining - .5) / (touch ? 128 : 72) * 1000));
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

async function through(page, touch, id) {
  const portal = await page.evaluate(id => window.__slg.game.area.def.portals.find(portal => portal.id === id), id);
  assert.ok(portal, id);
  await walk(page, touch, portal.from, portal.to.areaId);
}

async function readPlaque(page, touch, facility, shot) {
  const eventKey = `campus.${facility}.sign`;
  const plaque = await page.evaluate(key => window.__slg.game.area.interactions.find(item => item.eventKey === key), eventKey);
  assert.ok(plaque, facility);
  await walk(page, touch, { x: plaque.x, y: plaque.y + 1 });
  await hold(page, touch, 'up', () => page.clock.runFor(34));
  await shot();
  assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), eventKey);
  if (touch) await tap(page.locator('#touch [data-act]'), touch);
  else await page.keyboard.press('KeyZ');
  await page.clock.runFor(120);
  assert.equal(await page.evaluate(() => window.__slg.game.dialog?.lines[0]), plaque.lines[0]);
  for (const _line of plaque.lines) {
    if (touch) await tap(page.locator('#dialog'), touch);
    else await page.keyboard.press('KeyZ');
    await page.clock.runFor(120);
  }
}

const browser = await chromium.launch();
try {
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    const mobile = device === 'mobile';
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile });
    const page = await context.newPage();
    const touch = mobile ? await context.newCDPSession(page) : null;
    const shot = stage => page.screenshot({ path: `${shots}/${device}-${stage}-${baseline ? 'before' : 'after'}.png` });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      const time = new Date('2026-12-06T00:00:00Z');
      await page.clock.install({ time });
      const url = gameplayUrl(origin + '/?localReview=high-school');
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory);
      await page.clock.pauseAt(new Date(+time + 60_000));
      await through(page, touch, 'high-school-classroom-door');
      await through(page, touch, 'high-school-exit');
      await through(page, touch, 'neighbor-station-enter');
      await through(page, touch, 'neighbor-station-exit');
      await shot('station');
      await tap(page.locator('#minimap-button'), touch);
      const map = page.locator('#full-map-canvas');
      const accessibility = await map.getAttribute('aria-label');
      for (const label of ['隣町高校', '隣町大学', '会社']) assert.ok(accessibility.includes(label), label);
      await shot('map');
      await tap(page.locator('#full-map-close'), touch);
      const routes = baseline ? {
        school: [{ x: 13, y: 45 }, { x: 13, y: 36 }, { x: 13, y: 25 }, { x: 7, y: 25 }],
        university: [], river: [],
      } : await page.evaluate(async () => {
        const { NEIGHBOR_PLAN: plan, NEIGHBOR_PLACES: places } = await import('/src/world/towns/neighbor-plan.ts');
        const x = plan.landmarks.westCrossing.x;
        return {
          school: [{ x, y: plan.rail.y + plan.rail.rows + 3 }, { x, y: plan.rail.y - 3 }, places.highSchool.front],
          university: [plan.landmarks.schoolGate, { x, y: plan.avenues[0] - 1 }, plan.landmarks.universityGate],
          river: [plan.landmarks.riverBridge, plan.landmarks.riverPark],
        };
      });
      for (const point of routes.school) {
        await walk(page, touch, point);
      }
      await through(page, touch, 'high-school-enter');
      await through(page, touch, 'high-school-exit');
      for (const point of routes.university) await walk(page, touch, point);
      await readPlaque(page, touch, 'university', () => shot('university'));
      await readPlaque(page, touch, 'office', () => shot('office'));
      const bookstore = await page.evaluate(() => window.__slg.game.area.def.portals
        .find(portal => portal.facilityId === 'neighbor-shop-bookstore'));
      await walk(page, touch, { x: bookstore.from.x, y: bookstore.from.y + 1 });
      await shot('bookstore');
      if (!baseline) {
        for (const point of routes.river) await walk(page, touch, point);
        await shot('river');
      }
      const before = await position(page);
      await tap(page.locator('#btn-save'), touch);
      await tap(page.locator('#save-panel [data-save-action="save"]'), touch);
      assert.match(await page.locator('#save-panel [role="status"]').textContent(), /保存しました/);
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.clock.runFor(350);
      assert.deepEqual(await position(page), before);
      assert.deepEqual(errors, []);
      console.log(`PASS ${device}: station, west crossing, high school, university, office, map, save and resume`);
    } catch (error) {
      await shot('failure');
      throw error;
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
