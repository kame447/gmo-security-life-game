import { gameplayUrl } from './lib/gameplay-url.mjs';
/** Exercise the merged main UI during the complete ride, including the destination animation. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { browserOutputDirectory } from './browser-output.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5297');
assert.ok(['http:', 'https:'].includes(base.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
assert.equal(base.search, '', 'Use the normal game with isolated storage');
const output = browserOutputDirectory('e2e-station-main-integration');
await mkdir(output, { recursive: true });
const report = { url: base.href, passed: [], errors: [], blocked: [] };
const browser = await chromium.launch({ headless: true });
const epoch = Date.parse('2026-11-15T00:00:00Z');
const state = page => page.evaluate(() => {
  const game = window.__slg.game;
  return { player: { ...game.player }, assets: game.assets.snapshot(), phone: game.phone.save(), appearance: { ...game.appearance } };
});
const stage = page => page.locator('#train-travel-panel').getAttribute('data-ride-stage');
const snapshot = (page, name) => page.screenshot({ path: resolve(output, `${name}.png`) });
const panel = page => page.locator('#train-travel-panel');
const tapOrClick = (locator, touch) => touch ? locator.tap() : locator.click();
const ticketQuantity = (assets, itemId) => assets.items.find(item => item.itemId === itemId)?.quantity ?? 0;

async function advanceUntil(page, predicate, message, timeout = 25_000, step = 80) {
  for (let elapsed = 0; elapsed < timeout; elapsed += step) {
    if (await predicate()) return;
    await page.clock.runFor(step);
  }
  assert.fail(message);
}

async function openInteraction(page, front, interactionId, touch) {
  const route = await page.evaluate(async target => {
    const { findPath } = await import('/src/world/index.ts');
    const game = window.__slg.game;
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    return findPath(game.area, from, target);
  }, front);
  assert.ok(route, `No path to ${interactionId}`);
  const position = () => page.evaluate(() => ({ ...window.__slg.game.player }));
  await page.locator('#view').focus();
  for (const [index, next] of route.entries()) {
    if (index === 0) continue;
    const previous = route[index - 1];
    const axis = next.x === previous.x ? 'y' : 'x';
    const sign = Math.sign(next[axis] - previous[axis]);
    const key = axis === 'x' ? (sign > 0 ? 'ArrowRight' : 'ArrowLeft') : (sign > 0 ? 'ArrowDown' : 'ArrowUp');
    const target = next[axis] * 16 + (axis === 'x' ? 8 : 14);
    await page.keyboard.down(key);
    try {
      await advanceUntil(page, async () => ((await position())[axis] - target) * sign >= -1, `Could not walk to ${interactionId}`, 1000, 16);
    } finally { await page.keyboard.up(key); }
  }
  await page.keyboard.down('ArrowUp');
  try { await page.clock.runFor(32); }
  finally { await page.keyboard.up('ArrowUp'); }
  assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.id), interactionId);
  if (touch) await page.locator('#touch [data-act]').tap();
  else await page.keyboard.press('KeyZ');
  assert.equal(await panel(page).isVisible(), true);
}

async function buyTicket(page, flow, fare, touch) {
  const before = (await state(page)).assets;
  await openInteraction(page, flow.machine.front, flow.machine.interaction.id, touch);
  assert.equal(await panel(page).locator('h2').textContent(), '券売機');
  const select = panel(page).locator(`[data-action="select"][data-station-id="${fare.destinationId}"]`);
  assert.match(await select.textContent(), new RegExp(`${fare.priceYen}円`));
  await tapOrClick(select, touch);
  assert.deepEqual((await state(page)).assets, before);
  const confirm = panel(page).locator('[data-action="confirm"]');
  assert.equal(await confirm.textContent(), '切符を買う');
  await tapOrClick(confirm, touch);
  assert.match(await panel(page).locator('p').textContent(), /切符を1枚買いました/);
  const bought = (await state(page)).assets;
  assert.equal(bought.moneyYen, before.moneyYen - fare.priceYen);
  assert.equal(ticketQuantity(bought, fare.itemId), 1);
  assert.deepEqual(bought.items.filter(item => item.itemId !== fare.itemId), before.items);
  await tapOrClick(panel(page).locator('[data-action="back"]'), touch);
  await panel(page).waitFor({ state: 'hidden' });
  return bought;
}

async function assertLocked(page, expected, touch, label) {
  const exclusive = await page.locator('#stage').evaluate(node => node.classList.contains('modal-open'));
  const phoneDisabled = await page.locator('#btn-phone').isDisabled();
  const avatarDisabled = await page.locator('#btn-avatar').isDisabled();
  await page.locator('#view').focus();
  await page.keyboard.press('KeyP');
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyZ');
  await page.keyboard.down('ArrowLeft');
  await page.clock.runFor(160);
  await page.keyboard.up('ArrowLeft');
  assert.deepEqual((await state(page)).player, expected.player, `${label}: keyboard cannot move the player before alighting finishes`);
  // Check all contextual openers, even when their launch buttons are hidden during the ride.
  await page.evaluate(() => {
    for (const id of ['btn-avatar', 'btn-phone', 'btn-reset', 'minimap-button', 'btn-touch']) document.getElementById(id)?.click();
  });
  if (touch) {
    const box = await page.locator('#touch [data-dir="down"]').boundingBox();
    assert.ok(box);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await page.clock.runFor(160);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }
  assert.deepEqual((await state(page)).player, expected.player, `${label}: no movement or reset during travel`);
  assert.equal(await page.evaluate(() => window.__slg.game.dialog), null);
  assert.equal(await page.evaluate(() => window.__slg.game.phone.isOpen), false);
  assert.equal(await page.locator('#stage').evaluate(node => node.classList.contains('map-open')), false);
  assert.equal(exclusive, true, `${label}: travel stays exclusive until the actor is outside the gate`);
  assert.equal(phoneDisabled, true);
  assert.equal(avatarDisabled, true);
}

try {
  for (const size of [
    { name: 'desktop', width: 1280, height: 800, touch: false },
    { name: 'portrait', width: 390, height: 844, touch: true },
    { name: 'landscape', width: 844, height: 390, touch: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height },
      isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: false });
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === base.origin || url.protocol === 'data:') return route.continue();
        report.blocked.push(url.origin); return route.abort();
      });
      await context.routeWebSocket('**', socket => {
        if (new URL(socket.url()).origin === base.origin.replace(/^http/, 'ws')) return socket.connectToServer();
        report.blocked.push(new URL(socket.url()).origin); void socket.close();
      });
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(String(error)));
      page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
      await page.clock.install({ time: new Date(epoch) });
      await page.goto(gameplayUrl(base.href), { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slg?.game);
      await page.clock.pauseAt(new Date(epoch + 60_000));
      await page.clock.runFor(400);
      // Initial fixture setup only. Every trip and conflicting input below uses the actual UI.
      const { flows, fares } = await page.evaluate(async () => {
        const { getStationFlow } = await import('/src/world/index.ts');
        const { positionAt } = await import('/src/map/explorer.ts');
        const { STATION_FARES } = await import('/src/travel/fares.ts');
        const game = window.__slg.game;
        game.player = positionAt(getStationFlow('station').front);
        game.assets.changeMoney(321);
        game.assets.addItem('notebook', 3);
        game.setAppearance({ ...game.appearance, hairColor: 'gold', outfitColor: 'purple' });
        return { flows: [getStationFlow('station'), getStationFlow('station-neighbor')], fares: STATION_FARES };
      });
      // Let the running app save the fixture so its stale-writer guard keeps ownership of the record.
      await page.clock.runFor(3000);
      const initial = await state(page);
      await page.evaluate(() => { window.__arrivals = []; window.__slg.game.on(event => { if (event.type === 'area-enter') window.__arrivals.push({ ...event }); }); });

      for (const [index, from, to] of [[0, flows[0], flows[1]], [1, flows[1], flows[0]]]) {
        const fare = fares.find(item => item.originId === from.stationId && item.destinationId === to.stationId);
        assert.ok(fare, `Missing fare from ${from.stationId} to ${to.stationId}`);
        const bought = await buyTicket(page, from, fare, size.touch);
        await openInteraction(page, from.gate.front, from.gate.interactionId, size.touch);
        const confirm = panel(page).locator('[data-action="confirm"]');
        assert.equal(await confirm.textContent(), '切符を使って乗る');
        assert.deepEqual((await state(page)).assets, bought);
        await snapshot(page, `${size.name}-${index}-boarding-confirmation`);
        await tapOrClick(confirm, size.touch);
        const spent = (await state(page)).assets;
        assert.equal(spent.moneyYen, bought.moneyYen);
        assert.equal(ticketQuantity(spent, fare.itemId), 0);
        assert.deepEqual(spent.items, initial.assets.items);
        await page.clock.runFor(160);
        assert.equal(await stage(page), 'origin');
        await assertLocked(page, await state(page), size.touch, `${size.name} ${index} origin`);
        await advanceUntil(page, async () => (await stage(page)) === 'destination', 'Arrival animation did not start');
        await snapshot(page, `${size.name}-${index}-destination-start`);
        const arrival = await state(page);
        await assertLocked(page, arrival, size.touch, `${size.name} ${index} destination`);
        await advanceUntil(page, () => page.locator('#stage').evaluate(node => !node.classList.contains('travel-open')),
          'Control was not restored outside the gate');
        const expected = { areaId: to.outside.areaId, x: to.outside.x * 16 + 8, y: to.outside.y * 16 + 14, facing: to.outside.facing };
        assert.deepEqual((await state(page)).player, expected);
        const after = await state(page);
        assert.deepEqual(after.assets, spent, 'Arrival preserves the wallet and remaining items');
        for (const field of ['phone', 'appearance']) assert.deepEqual(after[field], initial[field], `${field} persists across the ride`);
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('slg-map-save-v1')));
        for (const field of ['areaId', 'x', 'y', 'facing']) assert.equal(saved[field], expected[field]);
        assert.deepEqual(saved.assets, spent, 'The arrival save records the reduced balance and used ticket');
        assert.equal(await page.evaluate(() => window.__arrivals.length), index + 1);
        await snapshot(page, `${size.name}-${index}-outside-control-returned`);
        // Finish the departing train before the reverse trip, keeping the idle animation out of setup.
        await advanceUntil(page, async () => (await stage(page)) === 'done', 'The arrival train did not leave');
        report.passed.push(`${size.name} ${from.stationId} -> ${to.stationId}: purchase, ticket use, full-ride exclusivity, one arrival, state and save`);
      }
      const beforeReload = await state(page);
      await page.reload({ waitUntil: 'networkidle' });
      await page.clock.runFor(400);
      await page.waitForFunction(() => !!window.__slg?.game);
      assert.deepEqual(await state(page), beforeReload);
      await page.locator('#view').focus();
      await page.keyboard.press('KeyP');
      assert.equal(await page.evaluate(() => window.__slg.game.phone.isOpen), true, 'Phone is usable after reloading the arrival');
      report.passed.push(`${size.name}: arrival reload restores state and phone opens`);
    } finally { await context.close(); }
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.blocked, []);
  console.log(`SUMMARY ${report.passed.length}/${report.passed.length} PASS`);
} catch (error) {
  report.failure = String(error.stack || error);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(resolve(output, 'summary.json'), `${JSON.stringify(report, null, 2)}\n`);
}
