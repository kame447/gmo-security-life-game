// Review both campuses through the game's movement controls.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';

const url = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5173');
const output = browserOutputDirectory('school-campus');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const errors = [];
const grades = [1, 2, 3];
const firstClass = 'school-classroom-interior';
const position = page => page.evaluate(() => ({ ...window.__slg.game.player }));
const ready = (page, areaId) => page.waitForFunction(id => window.__slg?.game.player.areaId === id &&
  document.querySelector('#minimap-button')?.dataset.areaId === id && !window.__slg.renderer.stats.fading, areaId);
const shot = (page, name) => page.screenshot({ path: join(output, name + '.png') });

async function directionControls(context, page, touch) {
  if (!touch) return async (dir, move) => {
    const key = 'Arrow' + dir[0].toUpperCase() + dir.slice(1);
    await page.keyboard.down(key);
    try { await move(); } finally { await page.keyboard.up(key); }
  };
  const cdp = await context.newCDPSession(page);
  if (!(await page.locator('#touch [data-dir="up"]').isVisible())) await page.locator('#btn-touch').tap();
  return async (dir, move) => {
    const button = await page.locator(`#touch [data-dir="${dir}"]`).boundingBox();
    assert.ok(button, 'Missing touch movement button ' + dir);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: button.x + button.width / 2, y: button.y + button.height / 2 }],
    });
    try { await move(); } finally { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  };
}

async function enter(page, input, destination) {
  const { route, fromArea } = await page.evaluate(async destination => {
    const { findPath } = await import('/src/world/index.ts');
    const { area, player } = window.__slg.game;
    const portal = area.def.portals.find(item => item.to.areaId === destination);
    if (!portal) throw new Error(`No door from ${area.def.id} to ${destination}`);
    const solid = area.solid.slice();
    for (const [cell, other] of area.portalAt) if (other !== portal) solid[cell] = 1;
    const start = { x: Math.floor(player.x / 16), y: Math.floor((player.y - 4) / 16) };
    return { route: findPath({ ...area, solid }, start, portal.from), fromArea: area.def.id };
  }, destination);
  assert.ok(route?.length > 1, `No walking route from ${fromArea} to ${destination}`);
  if (process.env.SLG_SCHOOL_TRACE === '1') console.log('ROUTE', fromArea, '->', destination, route.map(c => c.x + ',' + c.y).join(' '));
  // Hold through each straight segment. Changes in position always come from the UI.
  for (let i = 1; i < route.length; i++) {
    const previous = route[i - 1];
    const axis = route[i].x === previous.x ? 'y' : 'x';
    const sign = Math.sign(route[i][axis] - previous[axis]);
    while (i + 1 < route.length && route[i + 1][axis] - route[i][axis] === sign) i++;
    const goal = route[i][axis] * 16 + (axis === 'x' ? 8 : 14);
    const direction = axis === 'x' ? (sign > 0 ? 'right' : 'left') : (sign > 0 ? 'down' : 'up');
    const final = i === route.length - 1;
    try {
      await input(direction, () => page.waitForFunction(({ axis, sign, goal, fromArea, final }) => {
        const p = window.__slg.game.player;
        return p.areaId !== fromArea || (!final && (p[axis] - goal) * sign >= -1);
      }, { axis, sign, goal, fromArea, final }, { timeout: 8000 }));
    } catch (error) {
      console.error('STUCK', fromArea, '->', destination, 'segment', i, direction,
        'player=', await position(page), 'route=', JSON.stringify(route));
      throw error;
    }
    const current = await position(page);
    if (current.areaId !== fromArea) {
      assert.equal(current.areaId, destination, 'Only the selected doorway may trigger on the walking route');
      await ready(page, destination);
      return;
    }
    if (final) await ready(page, destination);
  }
}

async function visit({ highSchool, touch = false }) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  try {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(String(error)));
    const preview = new URL(url.href);
    preview.searchParams.set('review', '1');
    preview.searchParams.set('schoolReview', highSchool ? 'high-school' : 'junior-high');
    await page.goto(preview.href);
    const prefix = highSchool ? 'school-preview-high-school' : 'school';
    const corridor = grade => `${prefix}-corridor-${grade}f`;
    const room = (grade, section) => !highSchool && grade === 1 && section === 1 ? firstClass : `${prefix}-classroom-${grade}-${section}`;
    await ready(page, highSchool ? corridor(1) : 'town-main');
    const input = await directionControls(context, page, touch);
    const label = (highSchool ? 'high-school' : 'junior-high') + (touch ? '-mobile' : '-desktop');
    if (!highSchool) {
      await shot(page, label + '-exterior');
      await enter(page, input, corridor(1));
    }
    await shot(page, label + '-1f');
    if (!highSchool) {
      for (const facility of ['staff-room', 'toilets', 'gym']) {
        await enter(page, input, `school-${facility}-interior`);
        await shot(page, label + '-' + facility);
        await enter(page, input, corridor(1));
      }
    }

    for (const grade of touch ? [1, 2] : grades) {
      if (grade > 1) await enter(page, input, corridor(grade));
      if (grade === 2) await shot(page, label + '-2f');
      for (const section of touch ? [1] : grades) {
        await enter(page, input, room(grade, section));
        assert.match(await page.locator('#hud').innerText(), new RegExp(`${grade}年${section}組`));
        if ((grade === 1 && section === 1) || (touch && grade === 2 && section === 1) ||
            (grade === 3 && section === 3)) await shot(page, label + `-class-${grade}-${section}`);
        await enter(page, input, corridor(grade));
      }
    }
    if (!touch) await enter(page, input, corridor(2));
    await enter(page, input, corridor(1));
    if (!highSchool) await enter(page, input, 'town-main');
    assert.equal(await page.evaluate(() => localStorage.getItem('slg-map-save-v1')), null);
    console.log('PASS', label, touch ? 'touch movement through classrooms and stairs' : 'all 9 classrooms and both stair flights');
  } finally { await context.close(); }
}

try {
  if (process.env.SLG_SCHOOL_ONLY_HIGH !== '1') await visit({ highSchool: false });
  await visit({ highSchool: true });
  if (process.env.SLG_SCHOOL_ONLY_HIGH !== '1') {
    await visit({ highSchool: false, touch: true });
    await visit({ highSchool: true, touch: true });
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
