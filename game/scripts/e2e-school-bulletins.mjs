import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5532';
const shots = process.env.SLG_SHOTS ?? browserOutputDirectory('e2e-school-bulletins');
const baseline = process.env.SLG_BASELINE === '1';
const keys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const position = page => page.evaluate(() => ({ ...window.__slg.game.player }));
const tile = player => ({ x: Math.floor(player.x / 16), y: Math.floor((player.y - 4) / 16) });
const tap = (locator, touch) => touch ? locator.tap() : locator.click();
await mkdir(shots, { recursive: true });

async function move(page, touch, direction, duration) {
  if (!touch) {
    const key = keys[direction];
    await page.keyboard.down(key);
    try { await page.clock.runFor(duration); } finally { await page.keyboard.up(key); }
    return;
  }
  const arrow = await page.locator(`#touch [data-dir="${direction}"]`).boundingBox();
  assert.ok(arrow);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: arrow.x + arrow.width / 2, y: arrow.y + arrow.height / 2 }] });
  try { await page.clock.runFor(duration); } finally {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

async function readWalkDialogue(page, touch) {
  const opening = await page.evaluate(() => window.__slg.game.dialog);
  if (!opening) return;
  // A nearby classmate can introduce themselves automatically along the new aisle.
  // Read that conversation through the same controls before continuing the walk.
  for (let line = 0; line < 20; line++) {
    if (!await page.evaluate(() => window.__slg.game.dialog)) {
      console.log(`READ walking dialogue: ${opening.speaker}`);
      return;
    }
    assert.ok(await page.locator('#life-choice').isHidden(), 'Unexpected choice while walking to a bulletin');
    if (touch) await tap(page.locator('#dialog'), touch);
    else await page.keyboard.press('KeyZ');
    await page.clock.runFor(160);
  }
  assert.fail(`Walking dialogue did not finish: ${opening.speaker}`);
}

async function walk(page, touch, target, destination) {
  const start = await position(page);
  const route = await page.evaluate(async ({ target, from }) => {
    const { findPath } = await import('/src/world/index.ts');
    const area = window.__slg.game.area, solid = area.solid.slice();
    for (const cell of area.portalAt.keys()) if (cell !== target.y * area.width + target.x) solid[cell] = 1;
    return findPath({ ...area, solid }, from, target);
  }, { target, from: tile(start) });
  assert.ok(route, JSON.stringify({ start, target }));
  await page.locator('#view').focus();
  for (const step of route) {
    for (const axis of ['x', 'y']) {
      const target = step[axis] * 16 + (axis === 'x' ? 8 : 14);
      let reached = false;
      for (let i = 0; i < 20; i++) {
        await readWalkDialogue(page, touch);
        const player = await position(page);
        if (player.areaId !== start.areaId) {
          assert.equal(player.areaId, destination);
          await page.clock.runFor(350);
          return;
        }
        const delta = target - player[axis];
        if (Math.abs(delta) < 2) { reached = true; break; }
        const direction = axis === 'x' ? (delta > 0 ? 'right' : 'left') : (delta > 0 ? 'down' : 'up');
        await move(page, touch, direction, Math.max(17, (Math.abs(delta) - 1) / (touch ? 128 : 72) * 1000));
      }
      assert.ok(reached, `Walk stopped: ${JSON.stringify({ step, axis, start, player: await position(page),
        dialog: await page.evaluate(() => window.__slg.game.dialog) })}`);
    }
  }
  assert.equal(destination, undefined);
  assert.deepEqual(tile(await position(page)), { x: target.x, y: target.y });
}

async function useBoard(page, touch, key, shot) {
  const found = await page.evaluate(async key => {
    const { findPath } = await import('/src/world/index.ts');
    const { interactionFacing } = await import('/src/world/runtime.ts');
    const game = window.__slg.game, area = game.area;
    const board = area.interactions.find(item => item.eventKey === key);
    if (!board) return null;
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    const solid = area.solid.slice();
    for (const cell of area.portalAt.keys()) solid[cell] = 1;
    for (let dy = 0; dy < (board.h ?? 1); dy++) for (let dx = 0; dx < (board.w ?? 1); dx++) {
      for (const [ox, oy, facing] of [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']]) {
        const front = { x: board.x + dx + ox, y: board.y + dy + oy };
        if (interactionFacing(area, front.x, front.y, facing)?.id === board.id && findPath({ ...area, solid }, from, front)) {
          return { board, front, facing };
        }
      }
    }
    return null;
  }, key);
  assert.ok(found, `Reachable approach to ${key}`);
  const { board, front, facing } = found;
  await walk(page, touch, front);
  for (let steps = 0; steps < 4; steps++) {
    await move(page, touch, facing, 100);
    const after = tile(await position(page));
    if (after.x !== front.x || after.y !== front.y) break;
  }
  const after = tile(await position(page));
  if (baseline) {
    assert.ok(after.x >= board.x && after.x < board.x + (board.w ?? 1)
      && after.y >= board.y && after.y < board.y + (board.h ?? 1));
    await shot();
    return;
  }
  assert.deepEqual(after, front);
  assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.eventKey), key);
  await shot();
  if (touch) await tap(page.locator('#touch [data-act]'), touch);
  else await page.keyboard.press('KeyZ');
  await page.clock.runFor(160);
  assert.equal(await page.evaluate(() => window.__slg.game.dialog?.lines[0]), board.lines[0]);
  for (const _line of board.lines) {
    if (touch) await tap(page.locator('#dialog'), touch);
    else await page.keyboard.press('KeyZ');
    await page.clock.runFor(160);
  }
  assert.equal(await page.evaluate(() => window.__slg.game.dialog), null);
}

const browser = await chromium.launch({
  ...(process.env.SLG_CHROMIUM ? { executablePath: process.env.SLG_CHROMIUM } : {}),
});
try {
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    for (const school of ['junior-high', 'high-school']) {
      const mobile = device === 'mobile';
      const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile });
      const page = await context.newPage();
      const touch = mobile ? await context.newCDPSession(page) : null;
      const shot = room => page.screenshot({ path: `${shots}/${device}-${school}-${room}-${baseline ? 'before' : 'after'}.png` });
      try {
        const initial = new Date('2026-12-06T00:00:00Z');
        await page.clock.install({ time: initial });
        const url = gameplayUrl(origin + '/?localReview=' + school);
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!window.__slgStory);
        await page.clock.pauseAt(new Date(+initial + 60_000));
        if (school === 'junior-high') {
          await useBoard(page, touch, 'school-classroom-interior.notice', () => shot('classroom'));
        }
        const exit = await page.evaluate(() => window.__slg.game.area.def.portals[0]);
        await walk(page, touch, exit.from, exit.to.areaId);
        const key = school === 'junior-high' ? 'school.class-list' : 'high-school.class-list';
        await useBoard(page, touch, key, () => shot('corridor'));
        if (!baseline) {
          const before = await position(page);
          await tap(page.locator('#btn-save'), touch);
          await tap(page.locator('#save-panel [data-save-action="save"]'), touch);
          assert.match(await page.locator('#save-panel [role="status"]').textContent(), /保存しました/);
          await page.goto(url, { waitUntil: 'networkidle' });
          await page.clock.runFor(350);
          assert.deepEqual(await position(page), before);
          await useBoard(page, touch, key, async () => {});
        }
        console.log(`PASS ${device} ${school}: ${baseline ? 'walk-through reproduced' : 'collision, guidance, save and resume'}`);
      } finally { await context.close(); }
    }
  }
} finally { await browser.close(); }
