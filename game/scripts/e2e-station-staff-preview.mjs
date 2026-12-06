import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const origin = process.env.SLG_URL ?? 'http://127.0.0.1:5531';
const shots = process.env.SLG_SHOTS ?? browserOutputDirectory('e2e-station-staff-preview');
await mkdir(shots, { recursive: true });

const position = page => page.evaluate(() => ({ ...window.__slg.game.player }));
const visibleDialog = page => page.evaluate(() => window.__slg.game.dialog);
const action = (page, touch) => touch ? page.locator('#touch [data-act]').tap() : page.keyboard.press('KeyZ');
const select = (locator, touch) => touch ? locator.tap() : locator.click();
const panel = page => page.locator('#train-travel-panel');
const directions = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const capture = (page, name) => page.screenshot({ path: path.join(shots, name + '.png') });

async function hold(page, touch, direction, runFrames) {
  if (!touch) {
    await page.keyboard.down(directions[direction]);
    try { await runFrames(); } finally { await page.keyboard.up(directions[direction]); }
    return;
  }
  const arrow = await page.locator(`#touch [data-dir="${direction}"]`).boundingBox();
  assert.ok(arrow);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: arrow.x + arrow.width / 2, y: arrow.y + arrow.height / 2 }] });
  try { await runFrames(); } finally {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

async function walk(page, touch, goal, destination) {
  const { route, areaId } = await page.evaluate(async target => {
    const { findPath } = await import('/src/world/index.ts');
    const { ROAD_SCENE } = await import('/src/world/ambient-life.ts');
    const { game } = window.__slg, area = game.area, solid = area.solid.slice();
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    const goalIndex = target.y * area.width + target.x;
    for (const cell of area.portalAt.keys()) if (cell !== goalIndex) solid[cell] = 1;
    if (area.def.id === 'town-main') {
      const north = Math.min(...ROAD_SCENE.lanes.map(lane => lane.row));
      const south = Math.max(...ROAD_SCENE.lanes.map(lane => lane.row));
      for (let y = north; y <= south; y++) for (let x = 0; x < area.width; x++) {
        if (x < ROAD_SCENE.crossingWest || x > ROAD_SCENE.crossingEast) solid[y * area.width + x] = 1;
      }
    }
    return { route: findPath({ ...area, solid }, from, target), areaId: area.def.id };
  }, goal);
  assert.ok(route, `No route in ${areaId} to ${JSON.stringify(goal)}`);
  const turns = route.filter((point, index) => {
    if (index === 0) return false;
    if (index === route.length - 1) return true;
    const previous = route[index - 1], next = route[index + 1];
    return previous.x !== next.x && previous.y !== next.y;
  });
  await page.locator('#view').focus();
  for (const point of turns) {
    const current = await position(page);
    if (current.areaId !== areaId) break;
    const x = point.x * 16 + 8, y = point.y * 16 + 14;
    const axis = Math.abs(x - current.x) > Math.abs(y - current.y) ? 'x' : 'y';
    const target = axis === 'x' ? x : y;
    const sign = Math.sign(target - current[axis]);
    const direction = axis === 'x' ? (sign > 0 ? 'right' : 'left') : (sign > 0 ? 'down' : 'up');
    let reached = false;
    await hold(page, touch, direction, async () => {
      for (let elapsed = 0; elapsed < 45_000;) {
        const player = await position(page);
        const remaining = (target - player[axis]) * sign;
        if (player.areaId !== areaId || remaining <= 1.5) { reached = true; return; }
        const step = Math.max(16, Math.min(750, (remaining - 0.5) / (touch ? 128 : 72) * 1000));
        await page.clock.runFor(step);
        elapsed += step;
      }
    });
    assert.ok(reached, `Blocked walking ${direction} in ${areaId} to ${JSON.stringify(point)} from ${JSON.stringify(await position(page))}`);
  }
  const player = await position(page);
  if (destination) {
    assert.equal(player.areaId, destination, `Portal from ${areaId}`);
    await page.clock.runFor(300);
  } else {
    assert.equal(player.areaId, areaId);
    assert.deepEqual({ x: Math.floor(player.x / 16), y: Math.floor((player.y - 4) / 16) }, { x: goal.x, y: goal.y });
  }
}

async function use(page, input, target, id) {
  await walk(page, input, target);
  await hold(page, input, 'up', () => page.clock.runFor(32));
  assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.id), id);
  await action(page, input);
  await page.clock.runFor(36);
}

async function stationWindow(page, input, station, name) {
  const { id, eventKey, x, y } = station.staff;
  assert.equal(eventKey, station.index === 0 ? 'station.staff' : 'neighbor.station.staff');
  await use(page, input, { x, y: y + 2 }, id);
  const dialog = await visibleDialog(page);
  assert.equal(dialog?.speaker, '駅員さん');
  assert.match(dialog.lines[0], /券売機/);
  await capture(page, name + '-window');
  for (let line = 0; line < dialog.lines.length; line++) {
    if (input) await page.locator('#dialog').tap();
    else await page.keyboard.press('KeyZ');
    await page.clock.runFor(48);
  }
  assert.equal(await visibleDialog(page), null);
}

async function ride(page, input, station, to, name) {
  const { machine, gate } = station.flow;
  const wallet = () => page.evaluate(() => window.__slg.game.assets.moneyYen);
  const before = await wallet();
  await use(page, input, machine.front, machine.interaction.id);
  assert.equal(await panel(page).locator('h2').textContent(), '券売機');
  await select(panel(page).locator(`[data-action="select"][data-station-id="${to.flow.stationId}"]`), input);
  await select(panel(page).locator('[data-action="confirm"]'), input);
  assert.match(await panel(page).locator('p').textContent(), /切符を1枚買いました/);
  assert.equal(await wallet(), before - 200);
  await select(panel(page).locator('[data-action="back"]'), input);
  await page.clock.runFor(100);

  await use(page, input, gate.front, gate.interactionId);
  const confirm = panel(page).locator('[data-action="confirm"]');
  assert.equal(await confirm.textContent(), '切符を使って乗る');
  await select(confirm, input);
  await page.clock.runFor(160);
  assert.equal(await panel(page).getAttribute('data-ride-stage'), 'origin');
  let arrived = false;
  for (let i = 0; i < 36; i++) {
    await page.clock.runFor(500);
    if ((await panel(page).getAttribute('data-ride-stage')) === 'done') { arrived = true; break; }
  }
  assert.ok(arrived);
  const { areaId, x, y, facing } = to.flow.outside;
  assert.deepEqual(await position(page), { areaId, x: x * 16 + 8, y: y * 16 + 14, facing });
  assert.equal(await wallet(), before - 200);
  await capture(page, name + '-alighted');
}

async function visitNeighborBookstore(page, input, name) {
  const { entrance, exit, clerk } = await page.evaluate(() => {
    const { game } = window.__slg;
    const entrance = game.area.def.portals.find(portal => portal.id === 'neighbor-shop-bookstore-enter');
    const room = game.world.areas.get(entrance.to.areaId);
    return { entrance, exit: room.def.portals[0], clerk: room.interactions.find(item => item.eventKey === 'shopping.bookstore.clerk') };
  });
  await walk(page, input, exit.to);
  await capture(page, name + '-bookstore-entrance');
  await walk(page, input, entrance.from, entrance.to.areaId);
  await capture(page, name + '-bookstore-mat');
  const before = await page.evaluate(() => window.__slg.game.assets.snapshot());
  await use(page, input, { x: clerk.x, y: clerk.y + 2 }, clerk.id);
  assert.equal(await page.locator('#shop-panel').isVisible(), true);
  const pencil = page.locator('#shop-products [data-action="product"]').filter({ hasText: 'えんぴつ' });
  if (input) await pencil.tap();
  else { await pencil.click(); await pencil.click(); }
  await select(page.locator('#shop-confirm'), input);
  await page.clock.runFor(48);
  assert.equal(await page.locator('#shop-panel').getAttribute('data-phase'), 'receipt');
  const after = await page.evaluate(() => window.__slg.game.assets.snapshot());
  assert.equal(after.moneyYen, before.moneyYen - 80);
  assert.equal(after.items.find(item => item.itemId === 'pencil')?.quantity, 1);
  await capture(page, name + '-bookstore-checkout');
  await select(page.locator('#shop-exit'), input);
  await page.clock.runFor(80);
  assert.equal(await page.locator('#shop-panel').isVisible(), false);
  await walk(page, input, exit.from, exit.to.areaId);
}

const browser = await chromium.launch({ headless: true });
try {
  const viewports = [
    { name: 'desktop', viewport: { width: 1280, height: 800 }, touch: false },
    { name: 'portrait', viewport: { width: 390, height: 844 }, touch: true },
    { name: 'landscape', viewport: { width: 844, height: 390 }, touch: true },
  ].filter(size => !process.env.SLG_VIEWPORT || process.env.SLG_VIEWPORT === size.name);
  assert.ok(viewports.length, 'SLG_VIEWPORT did not match a viewport');
  for (const { name, viewport, touch } of viewports) {
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const page = await context.newPage();
    const input = touch ? await context.newCDPSession(page) : null;
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    try {
      const epoch = new Date('2026-11-15T00:00:00Z');
      await page.clock.install({ time: epoch });
      await page.goto(gameplayUrl(origin), { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slg?.game);
      await page.clock.pauseAt(new Date(+epoch + 60_000));
      const stations = await page.evaluate(async () => {
        const { getStationFlow } = await import('/src/world/station-flow.ts');
        const { world } = window.__slg.game;
        const mainStaff = [...world.areas.values()].flatMap(area => area.interactions.filter(item => item.eventKey === 'station.staff'));
        if (mainStaff.length !== 1) throw new Error('station.staff must be unique');
        return ['station', 'station-neighbor'].map((id, index) => {
          const flow = getStationFlow(id), room = world.areas.get(flow.gate.areaId);
          const staff = room.interactions.find(item => item.sprite === 'staff');
          const exit = room.def.portals.find(item => item.facilityId === id);
          const entrance = world.areas.get(exit.to.areaId).def.portals.find(item => item.facilityId === id);
          return { index, flow, staff, exit, entrance };
        });
      });
      const [main, neighbor] = stations;
      await walk(page, input, main.exit.to);
      await capture(page, name + '-main-entrance');
      await walk(page, input, main.entrance.from, main.flow.gate.areaId);
      await stationWindow(page, input, main, name + '-main');
      await ride(page, input, main, neighbor, name + '-neighbor');
      await stationWindow(page, input, neighbor, name + '-neighbor');
      await walk(page, input, neighbor.exit.from, neighbor.exit.to.areaId);
      await visitNeighborBookstore(page, input, name);
      await walk(page, input, neighbor.entrance.from, neighbor.flow.gate.areaId);
      await ride(page, input, neighbor, main, name + '-main');
      await walk(page, input, main.exit.from, main.exit.to.areaId);
      assert.deepEqual(errors, []);
      console.log(`PASS ${name}: walked from home, spoke at both windows, bought tickets, rode both ways, and entered, bought a pencil and exited at the neighbor bookstore`);
    } catch (error) {
      await capture(page, name + '-failure');
      throw error;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
