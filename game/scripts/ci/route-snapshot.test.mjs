import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForRouteSnapshot } from '../lib/route-snapshot.mjs';

const blocked = { route: null, staticReachable: true };
const disconnected = { route: null, staticReachable: false };
const clear = { route: [{ x: 1, y: 1 }, { x: 2, y: 1 }], staticReachable: true };

test('waits for a fresh route when moving actors temporarily occupy the path', async () => {
  const snapshots = [blocked, blocked, clear], waits = [], reports = [];
  const result = await waitForRouteSnapshot(async () => snapshots.shift(), async ms => waits.push(ms), { onBlocked: s => reports.push(s) });
  assert.deepEqual(result, clear);
  assert.deepEqual(waits, [250, 250]);
  assert.deepEqual(reports, [blocked]);
});
test('a static disconnection is not retried or bypassed', async () => {
  assert.equal(await waitForRouteSnapshot(async () => disconnected, async () => assert.fail('must not wait')), disconnected);
});
test('an existing route is used immediately', async () => {
  assert.equal(await waitForRouteSnapshot(async () => clear, async () => assert.fail('must not wait')), clear);
});
test('persistent dynamic obstruction still fails the caller route assertion after a bounded wait', async () => {
  let plans = 0, waits = 0;
  const result = await waitForRouteSnapshot(async () => { plans++; return blocked; }, async () => { waits++; }, { attempts: 3 });
  assert.equal(result.route, null);
  assert.equal(plans, 4);
  assert.equal(waits, 3);
});
test('if a static route disappears during the wait, it fails without further retries', async () => {
  const snapshots = [blocked, disconnected]; let waits = 0;
  const result = await waitForRouteSnapshot(async () => snapshots.shift(), async () => { waits++; });
  assert.equal(result, disconnected);
  assert.equal(waits, 1);
});
