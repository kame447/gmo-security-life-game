import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { chromium } from 'playwright';
import { walkGameTo } from './lib/walk-game.mjs';

// This is a free-exploration check, separate from story E2E. Vite starts automatically unless SLG_URL is supplied.
// SLG_URL=http://127.0.0.1:5187 SLG_SHOTS=../docs/review/school-interior-doors-20261206 node scripts/audit-school-exploration.mjs
// SLG_DEVICES=desktop SLG_CAMPUSES=school narrows a local diagnosis; the report records this scope.
// SLG_PORTALS_ONLY=1 skips room inspection walks and screenshots while retaining every campus portal traversal.
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5187/';
let server;
if (!process.env.SLG_URL || process.env.SLG_START_SERVER === '1') {
  const { hostname, port } = new URL(base);
  const serverModule = new URL('../node_modules/vite/dist/node/index.js', import.meta.url).href;
  // Editing another file during an audit must not silently reload the page and reset the exploration.
  const serverCode = `import { createServer } from ${JSON.stringify(serverModule)};
    const server = await createServer({ root: ${JSON.stringify(new URL('..', import.meta.url).pathname)},
      server: { host: ${JSON.stringify(hostname)}, port: ${Number(port)}, strictPort: true, hmr: false, watch: { ignored: ['**/*'] } } });
    await server.listen();`;
  server = spawn(process.execPath, ['--input-type=module', '-e', serverCode],
    { cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'pipe'] });
  process.once('exit', () => server?.kill('SIGTERM'));
  let logs = '';
  server.stdout.on('data', data => { logs += data; });
  server.stderr.on('data', data => { logs += data; });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, `Vite did not start: ${logs}`);
}
const output = path.resolve(process.env.SLG_SHOTS ?? new URL('../../docs/review/school-interior-doors-20261206', import.meta.url).pathname);
const devices = (process.env.SLG_DEVICES ?? 'desktop,mobile').split(',');
const campuses = (process.env.SLG_CAMPUSES ?? 'school,high-school,school-preview-high-school,other-maps,rail-roundtrip,world-entrances').split(',');
const portalsOnly = process.env.SLG_PORTALS_ONLY === '1';
const report = { commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  scriptSha256: createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex'),
  inputHoldPolicy: 'Continuous keyboard/touch through the portal; stop 200ms after fade or 48px from the arrival. RAF monitors any second transition.',
  trackedDiffSha256: createHash('sha256').update(execFileSync('git', ['diff', 'HEAD', '--', 'game/src', 'game/public'])).digest('hex'),
  startedAt: new Date().toISOString(), mode: 'free exploration, real keyboard and touch events',
  setup: 'One warp to the exterior entry per campus; no warps between rooms.',
  devices, campuses, portalsOnly, worldAudit: null, runs: [], errors: [] };
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_CHROMIUM ? { executablePath: process.env.SLG_CHROMIUM } : {}),
  args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
report.browser = { name:'Chromium',version:browser.version(),desktopViewport:{width:1280,height:800},mobileViewport:{width:390,height:844},mobileMode:'Emulated viewport, real CDP touch events; not a physical phone' };

async function faceUsingKeyboard(page, facing) {
  const key={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[facing];
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(facing=>window.__slg.game.player.facing===facing,facing,{polling:'raf',timeout:2000});
  } finally { await page.keyboard.up(key); }
}

async function auditWorld(page) {
  return page.evaluate(async () => {
    const { buildWorld, validateWorld, stationGateLinks } = await import('/src/world/index.ts');
    const { TRAIN_NETWORK } = await import('/src/travel/network.ts');
    const { MapExplorer, canStand, positionAt } = await import('/src/map/explorer.ts');
    const world = buildWorld();
    const errors = validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() });
    const areas = [];
    const gates = stationGateLinks(world);
    const arrivals = [...world.areas.values()].flatMap(a => a.def.portals.map(p => p.to));
    for (const area of world.areas.values()) {
      const id = area.def.id;
      const entries = arrivals.filter(p => p.areaId === id);
      const details = { id, kind: area.def.kind, portals: area.def.portals.length, arrivals: entries.length,
        interactions: area.interactions.length, reachableFromEachArrival: null };
      if (area.def.kind === 'indoor') {
        const walkable = new Set();
        for (let tile = 0; tile < area.solid.length; tile++) {
          const p = positionAt({ areaId: id, x: tile % area.width, y: Math.floor(tile / area.width), facing: 'up' });
          if (canStand(area, p.x, p.y)) walkable.add(tile);
        }
        const extra = new Map();
        for (const link of gates.filter(link => link.from.areaId === id && link.to.areaId === id)) {
          const key = link.from.y * area.width + link.from.x;
          extra.set(key, [...(extra.get(key) ?? []), link.to.y * area.width + link.to.x]);
        }
        const explorer = new MapExplorer(world, positionAt({ areaId: id, x: 1, y: 1, facing: 'up' }), () => {});
        const approaches = new Map();
        for (const tile of walkable) {
          if (area.portalAt.has(tile)) continue;
          for (const facing of ['up', 'right', 'down', 'left']) {
            explorer.player = positionAt({ areaId: id, x: tile % area.width, y: Math.floor(tile / area.width), facing });
            const actor = explorer.facingInteraction();
            if (actor) approaches.set(actor.id, [...(approaches.get(actor.id) ?? []), tile]);
          }
        }
        let valid = true;
        for (const entry of entries) {
          const seed = entry.y * area.width + entry.x;
          if (!walkable.has(seed) || area.portalAt.has(seed)) { errors.push(`${id}: obstructed arrival (${entry.x},${entry.y})`); valid = false; }
          const seen = new Set([seed]), queue = [seed];
          for (let head = 0; head < queue.length; head++) {
            const p = queue[head];
            if (area.portalAt.has(p)) continue;
            const x = p % area.width, y = Math.floor(p / area.width);
            const adjacent = [[x - 1,y],[x + 1,y],[x,y - 1],[x,y + 1]]
              .filter(([x,y]) => x >= 0 && y >= 0 && x < area.width && y < area.height)
              .map(([x,y]) => y * area.width + x);
            for (const next of [...adjacent, ...(extra.get(p) ?? [])]) {
              if (!walkable.has(next) || seen.has(next)) continue;
              seen.add(next); queue.push(next);
            }
          }
          const isolated = [...walkable].filter(tile => !seen.has(tile));
          if (isolated.length) { errors.push(`${id}: ${isolated.length} floor cells unreachable from (${entry.x},${entry.y}): ${isolated.slice(0,8).map(p => `(${p % area.width},${Math.floor(p / area.width)})`).join(', ')}`); valid = false; }
          for (const actor of area.interactions) if (!(approaches.get(actor.id) ?? []).some(tile => seen.has(tile))) {
            errors.push(`${id}: ${actor.id} cannot be approached from (${entry.x},${entry.y})`); valid = false;
          }
        }
        details.walkableCells = walkable.size;
        details.reachableFromEachArrival = valid;
      }
      areas.push(details);
    }
    const portalIds = [...world.areas.values()].flatMap(area => area.def.portals.map(portal => portal.id)).sort();
    return { areas, errors, portalIds, normalAreas: areas.length, indoorAreas: areas.filter(a => a.kind === 'indoor').length,
      portals: areas.reduce((n,a) => n + a.portals, 0), interactions: areas.reduce((n,a) => n + a.interactions, 0) };
  });
}

async function run(device, campus) {
  if (campus === 'other-maps') return exploreOtherMaps();
  if (campus === 'world-entrances') return exploreOtherMaps(true);
  if (campus === 'rail-roundtrip') return exploreRail();
  const mobile = device === 'mobile';
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  const run = { device, campus, visitedAreas: [], traversedPortals: [], screenshots: [], consoleErrors: [] };
  report.runs.push(run);
  page.on('pageerror', error => run.consoleErrors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') run.consoleErrors.push(message.text()); });
  const cdp = mobile ? await context.newCDPSession(page) : null;
  const url = new URL(base);
  url.searchParams.set('skipOpening', '1'); url.searchParams.set('review', '1');
  url.searchParams.set('schoolReview', 'high-school');
  await page.goto(url.href);
  await page.waitForFunction(() => Boolean(window.__slg?.game) && !window.__slg.renderer.stats.fading);
  await page.evaluate(() => {
    window.__schoolPortalAudit = [];
    window.__slg.game.on(event => {
      if (event.type === 'portal') window.__schoolPortalAudit.push({ ...event,
        atMs: performance.now(), arrival: { ...window.__slg.game.player } });
    });
  });
  if (!report.worldAudit) report.worldAudit = await auditWorld(page);
  if (mobile && !await page.locator('#touch').evaluate(el => el.classList.contains('on'))) await page.locator('#btn-touch').tap();
  await page.locator('#view').focus();
  const position = () => page.evaluate(() => ({ ...window.__slg.game.player }));
  const areaOf = id => campus === 'school'
    ? id.startsWith('school-') && !id.startsWith('school-preview-')
    : id.startsWith(`${campus}-`);
  const graph = await page.evaluate(() => [...window.__slg.game.world.areas.values()].map(a => ({ id: a.def.id, name: a.def.name, portals: a.def.portals })));
  const school = graph.filter(area => areaOf(area.id));
  assert.ok(school.length >= 12, `${campus} has all three floors and nine classes`);
  const graphById = new Map(graph.map(a => [a.id, a]));
  const unvisited = new Set(school.flatMap(a => a.portals.filter(p => areaOf(p.to.areaId)).map(p => p.id)));
  const captured = new Set();
  const start = await page.evaluate(campus => {
    const game = window.__slg.game;
    if (campus === 'school-preview-high-school') return { ...game.player };
    const portal = [...game.world.areas.values()].flatMap(a => a.def.portals.map(p => ({ ...p, source: a.def.id })))
      .find(p => p.id === (campus === 'school' ? 'school-enter' : 'high-school-enter'));
    if (!portal) throw new Error('Missing exterior entry');
    const spawn = { areaId: portal.source, x: portal.from.x, y: portal.from.y + 1, facing: 'up' };
    if (!game.warp(spawn)) throw new Error('Invalid exterior entry setup');
    return { ...game.player, portal };
  }, campus);
  run.expectedAreas = school.map(area => area.id).sort();
  run.expectedPortals = [...school.flatMap(area => area.portals.map(portal => portal.id)),
    ...(start.portal ? [start.portal.id] : [])].sort();

  async function press(dir, until, running = true) {
    const key = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[dir];
    if (cdp) {
      const box = await page.locator(`#touch [data-dir="${dir}"]`).boundingBox();
      assert.ok(box, `visible touch control ${dir}`);
      const touches = [{ id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }];
      if (running) {
        const dash = await page.locator('#touch [data-run]').boundingBox();
        assert.ok(dash, 'visible dash control');
        touches.push({ id: 2, x: dash.x + dash.width / 2, y: dash.y + dash.height / 2 });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches });
    } else {
      if (running) await page.keyboard.down('Shift');
      await page.keyboard.down(key);
    }
    try { await until(); }
    finally {
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else { await page.keyboard.up(key); await page.keyboard.up('Shift'); }
    }
  }

  async function routeTo(target, portalId) {
    return page.evaluate(async ({ target, portalId }) => {
      const { findPath } = await import('/src/world/path.ts');
      const game = window.__slg.game, area = game.area, solid = area.solid.slice();
      // Stop at the chosen portal cell; never plan a path through its other cells.
      for (const [tile,p] of area.portalAt) if (p.id !== portalId || tile !== target.y * area.width + target.x) solid[tile] = 1;
      const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
      return findPath({ ...area, solid }, from, target);
    }, { target, portalId });
  }

  async function walk(target, portalId) {
    const initial = await position();
    const route = await routeTo(target, portalId);
    assert.ok(route, `${initial.areaId}: no route to ${portalId ?? JSON.stringify(target)}`);
    // Combine straight segments, retaining feedback at corners. Input remains in charge of movement.
    for (let i = 1; i < route.length;) {
      const prev = route[i - 1], next = route[i];
      const axis = next.x === prev.x ? 'y' : 'x';
      const sign = Math.sign(next[axis] - prev[axis]);
      let end = i;
      while (end + 1 < route.length && route[end + 1][axis === 'x' ? 'y' : 'x'] === prev[axis === 'x' ? 'y' : 'x']
        && Math.sign(route[end + 1][axis] - route[end][axis]) === sign) end++;
      const value = route[end][axis] * 16 + (axis === 'x' ? 8 : 14);
      if (portalId && end === route.length - 1) {
        const dir = axis === 'x' ? (sign > 0 ? 'right' : 'left') : (sign > 0 ? 'down' : 'up');
        // One uninterrupted input spans the doorway, fade and arrival. A release
        // followed by a second press would not reproduce the reported bounce.
        // Bound the distance after arrival: holding longer can legitimately enter
        // a different door across the hall and must not be mistaken for a bounce.
        let heldInput;
        await press(dir, async () => {
          const result = await page.waitForFunction(({ origin, state }) => {
            const { game, renderer } = window.__slg, player = game.player, now = performance.now();
            if (!state.arrival && player.areaId !== origin) state.arrival = { ...player, at: now };
            if (!state.arrival) return false;
            if (player.areaId !== state.arrival.areaId) {
              throw new Error(`Held input changed area again: ${origin} -> ${state.arrival.areaId} -> ${player.areaId}`);
            }
            if (!renderer.stats.fading && state.fadeEndedAt === undefined) state.fadeEndedAt = now;
            const distance = Math.hypot(player.x - state.arrival.x, player.y - state.arrival.y);
            if (state.fadeEndedAt !== undefined && (now - state.fadeEndedAt >= 200 || distance >= 48)) {
              return { arrivalArea: state.arrival.areaId, durationMs: now - state.arrival.at,
                afterFadeMs: now - state.fadeEndedAt, distancePx: distance, maxDistancePx: 48 };
            }
            return false;
          }, { origin: initial.areaId, state: {} }, { timeout: 20000, polling: 'raf' });
          heldInput = await result.jsonValue();
          await result.dispose();
        });
        return heldInput;
      }
      for (let pulse = 0; pulse < 100; pulse++) {
        const before = await position();
        assert.equal(before.areaId, initial.areaId,
          `${initial.areaId}: unexpected area transition before the planned portal segment for ${portalId ?? JSON.stringify(target)}`);
        const delta = value - before[axis];
        if (Math.abs(delta) < 1.7) break;
        const dir = axis === 'x' ? (delta > 0 ? 'right' : 'left') : (delta > 0 ? 'down' : 'up');
        const duration = Math.max(12, Math.min(180, Math.abs(delta) / 128 * 1000 - 8));
        await press(dir, () => page.waitForTimeout(duration));
        if (pulse === 99) assert.fail(`${initial.areaId}: movement stalled toward ${portalId ?? JSON.stringify(target)}`);
      }
      i = end + 1;
    }
    assert.equal((await position()).areaId, initial.areaId, `${initial.areaId}: normal walking stays in the same area`);
  }

  async function capture(label = '') {
    await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
    const current = await position();
    const name = `exploration-${device}-${current.areaId}${label}.png`;
    await page.screenshot({ path: path.join(output, name) });
    run.screenshots.push(name);
  }

  async function inspectRoom() {
    const current = await position();
    if (!areaOf(current.areaId)) return;
    if (!run.visitedAreas.includes(current.areaId)) run.visitedAreas.push(current.areaId);
    if (portalsOnly) return;
    if (captured.has(current.areaId)) return;
    captured.add(current.areaId);
    const spots = await page.evaluate(async mobile => {
      const { findPath } = await import('/src/world/path.ts');
      const game = window.__slg.game, area = game.area, solid = area.solid.slice();
      for (const tile of area.portalAt.keys()) solid[tile] = 1;
      const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
      const candidates = [];
      for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
        if (!solid[y * area.width + x] && findPath({ ...area, solid }, from, { x,y })) candidates.push({ x,y });
      }
      const classroom = area.objects.some(o => o.kind === 'sdesk');
      const aims = mobile && classroom ? [[4,5,'-front'],[area.width - 5,5,'-rear'],[area.width - 5,area.height - 4,'-rear-doors'],[4,area.height - 4,'-front-doors']]
        : classroom ? [[area.width / 2,5,'-front'],[area.width / 2,area.height - 4,'-doors']]
          : [[area.width / 2,area.height / 2,'']];
      if (!classroom && !area.def.id.includes('corridor') && (area.height >= 18 || (mobile && area.height > 10))) {
        aims.push([3,3,'-north'],[area.width - 4,area.height - 4,'-south']);
      }
      if (area.def.id.includes('corridor')) {
        const steps = mobile ? 9 : 22;
        for (let x = 5; x < area.width - 3; x += steps) aims.push([x,4,`-hall-${x}`]);
        aims.unshift([from.x,from.y,'-arrival']);
      }
      return aims.map(([x,y,label]) => ({ ...candidates.slice().sort((a,b) => Math.abs(a.x-x)+Math.abs(a.y-y)-Math.abs(b.x-x)-Math.abs(b.y-y))[0], label }));
    }, mobile);
    for (const spot of spots) { await walk(spot); await capture(spot.label); }
  }

  async function traverse(portal) {
    const before = await position();
    const eventStart = await page.evaluate(() => window.__schoolPortalAudit.length);
    const heldInput = await walk(portal.from, portal.id);
    assert.ok(heldInput && typeof heldInput === 'object'
      && [heldInput.durationMs, heldInput.afterFadeMs, heldInput.distancePx].every(Number.isFinite),
    `${portal.id}: measured continuous input is required`);
    assert.equal(heldInput.arrivalArea, portal.to.areaId, `${portal.id}: held input reaches the planned area`);
    assert.equal((await position()).areaId, portal.to.areaId, `${portal.id}: correct destination`);
    await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
    const events = await page.evaluate(start => window.__schoolPortalAudit.slice(start), eventStart);
    assert.deepEqual(events.map(event => event.portalId), [portal.id], `${portal.id}: exactly the planned real portal event`);
    const portalEvent = events[0];
    assert.equal(portalEvent.fromAreaId, before.areaId, `${portal.id}: event source`);
    assert.equal(portalEvent.toAreaId, portal.to.areaId, `${portal.id}: event destination`);
    unvisited.delete(portal.id);
    run.traversedPortals.push({ id: portalEvent.portalId, plannedId: portal.id,
      from: portalEvent.fromAreaId, to: portalEvent.toAreaId, portalEvent, heldInput });
    console.log(`PASS ${device} ${portal.id} -> ${portal.to.areaId}`);
    await inspectRoom();
  }

  try {
    if (start.portal) await traverse(start.portal); else await inspectRoom();
    while (unvisited.size) {
      const here = (await position()).areaId;
      const local = graphById.get(here).portals.filter(p => unvisited.has(p.id));
      if (local.length) {
        const ranked = await Promise.all(local.map(async portal => ({ portal, length: (await routeTo(portal.from, portal.id))?.length ?? Infinity })));
        ranked.sort((a,b) => a.length - b.length);
        await traverse(ranked[0].portal);
      } else {
        const queue = [{ id: here, route: [] }], seen = new Set([here]);
        let next;
        for (let head = 0; head < queue.length && !next; head++) {
          const entry = queue[head];
          for (const portal of graphById.get(entry.id).portals.filter(p => areaOf(p.to.areaId))) {
            if (seen.has(portal.to.areaId)) continue;
            const route = [...entry.route, portal]; seen.add(portal.to.areaId);
            if (graphById.get(portal.to.areaId).portals.some(p => unvisited.has(p.id))) { next = route; break; }
            queue.push({ id: portal.to.areaId, route });
          }
        }
        assert.ok(next, `remaining portals are connected: ${[...unvisited].join(',')}`);
        for (const portal of next) await traverse(portal);
      }
    }
    const exit = school.flatMap(area => area.portals.map(p => ({ ...p, source: area.id }))).find(p => !areaOf(p.to.areaId));
    if (exit) {
      // Return through the actual stairs and entrance, not a scenario reset.
      while ((await position()).areaId !== exit.source) {
        const here = (await position()).areaId;
        const queue = [{ id: here, route: [] }], seen = new Set([here]);
        let route;
        for (let head = 0; head < queue.length && !route; head++) for (const p of graphById.get(queue[head].id).portals) {
          if (!areaOf(p.to.areaId) || seen.has(p.to.areaId)) continue;
          const steps = [...queue[head].route,p]; seen.add(p.to.areaId);
          if (p.to.areaId === exit.source) { route = steps; break; }
          queue.push({ id: p.to.areaId, route: steps });
        }
        assert.ok(route, 'can return to entrance');
        for (const portal of route) await traverse(portal);
      }
      await traverse(exit);
    }
    assert.deepEqual(new Set(run.visitedAreas), new Set(school.map(a => a.id)), 'all campus maps visited');
    assert.deepEqual(new Set(run.traversedPortals.map(portal => portal.id)), new Set(run.expectedPortals), 'all directed campus portals traversed');
    assert.deepEqual(await page.evaluate(() => window.__schoolPortalAudit.map(event => event.portalId)),
      run.traversedPortals.map(portal => portal.id), 'every observed campus transition is accounted for');
    assert.deepEqual(run.consoleErrors, [], 'no browser errors');
    run.result = 'passed';
  } catch (error) {
    run.result = 'failed'; run.error = String(error); await capture('-failure');
    console.error(`FAIL ${device} ${campus}: ${error}`); throw error;
  } finally { await context.close(); }
}

async function exploreOtherMaps(portalsOnly=false) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  const run = { device: 'desktop', campus: portalsOnly?'world-entrances':'other-maps',
    setup: portalsOnly?'One setup warp to an authored arrival in each of the two towns. Walk to every exterior entrance, enter it, and return through the corresponding interior exit.':'One setup warp to an authored arrival per map; all inspection movement and exits use real keyboard input.',
    visitedAreas: [], traversedPortals: [], screenshots: [], areas: [], consoleErrors: [] };
  report.runs.push(run);
  page.on('pageerror', error => run.consoleErrors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') run.consoleErrors.push(message.text()); });
  const url = new URL(base);
  url.searchParams.set('skipOpening','1'); url.searchParams.set('review','1'); url.searchParams.set('trainInterval','30');
  await page.goto(url.href);
  await page.waitForFunction(() => Boolean(window.__slg?.game) && !window.__slg.renderer.stats.fading);
  if (!report.worldAudit) report.worldAudit = await auditWorld(page);
  const areas = await page.evaluate(portalsOnly => [...window.__slg.game.world.areas.values()]
    .filter(a => !a.def.id.startsWith('school-') && !a.def.id.startsWith('high-school-'))
    .filter(a=>!portalsOnly||a.def.kind==='outdoor')
    .map(a => ({ id: a.def.id, kind: a.def.kind })),portalsOnly);
  async function capture(id, suffix = '') {
    await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
    const name = `exploration-desktop-${portalsOnly?'world-entrances-':''}${id}${suffix}.png`;
    await page.screenshot({ path: path.join(output,name) }); run.screenshots.push(name);
  }
  try {
    for (const area of areas) {
      const detail = { id: area.id, kind: area.kind, visitedTargets: [], inaccessibleWithoutAction: [], screenshots: [] };
      run.areas.push(detail);
      const targets = await page.evaluate(async id => {
        const { findPath } = await import('/src/world/path.ts');
        const { MapExplorer, positionAt, canStand } = await import('/src/map/explorer.ts');
        const game = window.__slg.game, area = game.world.areas.get(id);
        const arrivals = [...game.world.areas.values()].flatMap(a => a.def.portals.map(p => p.to)).filter(p => p.areaId === id);
        if (game.world.start.areaId === id) arrivals.unshift(game.world.start);
        const arrival = arrivals.find(p => canStand(area, positionAt(p).x, positionAt(p).y) && !area.portalAt.has(p.y * area.width + p.x));
        if (!arrival || !game.warp(arrival)) throw new Error(`No safe authored arrival for ${id}`);
        const solid = area.solid.slice(); for (const tile of area.portalAt.keys()) solid[tile] = 1;
        const explorer = new MapExplorer(game.world, positionAt(arrival), () => {});
        const targets = [];
        const options = (footprint, actorId) => {
          const found = [];
          const offsets = [[0,1,'up'],[1,0,'left'],[0,-1,'down'],[-1,0,'right']];
          // The real interaction rules allow talking across a shop counter.
          if (actorId) offsets.push([0,2,'up'],[2,0,'left'],[0,-2,'down'],[-2,0,'right']);
          for (let dy = 0; dy < (footprint.h ?? 1); dy++) for (let dx = 0; dx < (footprint.w ?? 1); dx++) {
            for (const [ox,oy,facing] of offsets) {
              const p = { x: footprint.x + dx + ox, y: footprint.y + dy + oy, facing };
              if (!findPath({ ...area,solid },arrival,p)) continue;
              if (actorId) {
                explorer.player = positionAt({ ...p,areaId:id });
                if (explorer.facingInteraction()?.id !== actorId) continue;
              }
              found.push(p);
            }
          }
          return found;
        };
        for (const interaction of area.interactions) targets.push({ id: interaction.id, kind: 'interaction', options: options(interaction,interaction.id) });
        for (const portal of area.def.portals) targets.push({ id: portal.id, kind: 'portal-approach', options: options(portal.from) });
        return targets;
      },area.id);
      await page.locator('#view').focus();
      await capture(area.id,'-entry');
      if(!run.visitedAreas.includes(area.id))run.visitedAreas.push(area.id);
      const relevant=targets.filter(target=>!portalsOnly||target.kind==='portal-approach');
      const pending = relevant.filter(target => target.options.length);
      detail.inaccessibleWithoutAction = relevant.filter(target => !target.options.length).map(({ id,kind }) => ({ id,kind,
        reason: 'No direct walking path from the entrance; e.g. station platform behind a controlled gate. Covered separately by world graph validation.' }));
      while (pending.length) {
        const at = await page.evaluate(() => ({ x: Math.floor(window.__slg.game.player.x / 16), y: Math.floor((window.__slg.game.player.y - 4) / 16) }));
        for (const target of pending) {
          target.options.sort((a,b) => Math.abs(a.x-at.x)+Math.abs(a.y-at.y)-Math.abs(b.x-at.x)-Math.abs(b.y-at.y));
          target.distance = Math.abs(target.options[0].x-at.x)+Math.abs(target.options[0].y-at.y);
        }
        pending.sort((a,b) => a.distance-b.distance);
        const target = pending.shift(), spot = target.options[0];
        await walkGameTo(page,spot);
        assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), area.id, `${area.id}: stayed inside while approaching ${target.id}`);
        if (target.kind === 'interaction') {
          await faceUsingKeyboard(page,spot.facing);
          assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.id),target.id,`${target.id}: can be faced from the route`);
        }
        detail.visitedTargets.push({ id: target.id,kind:target.kind,at:spot });
        if (area.kind === 'outdoor' || area.id.startsWith('station-') || detail.visitedTargets.length === 1) await capture(area.id,`-point-${target.id}`);
        if(portalsOnly){
          const enter=await page.evaluate(id=>window.__slg.game.area.def.portals.find(p=>p.id===id),target.id);
          await walkGameTo(page,enter.from);
          assert.equal(await page.evaluate(()=>window.__slg.game.player.areaId),enter.to.areaId,`${enter.id}: enter the real interior`);
          run.traversedPortals.push({id:enter.id,from:area.id,to:enter.to.areaId});
          if(!run.visitedAreas.includes(enter.to.areaId))run.visitedAreas.push(enter.to.areaId);
          await capture(enter.to.areaId,'-entered');
          const back=await page.evaluate(id=>window.__slg.game.area.def.portals.find(p=>p.to.areaId===id),area.id);
          assert.ok(back,`${enter.id}: matching return exit`);
          await walkGameTo(page,back.from);
          assert.equal(await page.evaluate(()=>window.__slg.game.player.areaId),area.id,`${back.id}: return to the same town`);
          run.traversedPortals.push({id:back.id,from:enter.to.areaId,to:area.id});
          console.log(`PASS exterior ${enter.id} -> ${enter.to.areaId} -> ${back.id}`);
        }
      }
      await capture(area.id);
      if(portalsOnly){
        assert.deepEqual(detail.inaccessibleWithoutAction,[],`${area.id}: every exterior entrance reachable`);
        continue;
      }
      const exit = await page.evaluate(async () => {
        const { findPath } = await import('/src/world/path.ts');
        const game = window.__slg.game,area = game.area;
        const from = { x: Math.floor(game.player.x/16),y:Math.floor((game.player.y-4)/16) };
        return area.def.portals.map(portal => ({ portal,length:findPath(area,from,portal.from)?.length ?? Infinity }))
          .filter(item => Number.isFinite(item.length)).sort((a,b) => a.length-b.length)[0]?.portal;
      });
      assert.ok(exit,`${area.id}: reachable exit`);
      await walkGameTo(page,exit.from);
      assert.equal(await page.evaluate(() => window.__slg.game.player.areaId),exit.to.areaId,`${exit.id}: real exit transition`);
      run.traversedPortals.push({ id:exit.id,from:area.id,to:exit.to.areaId });
      console.log(`PASS desktop other-map ${area.id}: ${detail.visitedTargets.length} targets, exit ${exit.id}`);
    }
    assert.equal(portalsOnly?run.areas.length:run.visitedAreas.length,areas.length);
    assert.deepEqual(run.consoleErrors,[]);
    run.result = 'passed';
  } catch (error) {
    run.result = 'failed'; run.error = String(error);
    const current = await page.evaluate(() => window.__slg?.game.player.areaId);
    if (current) await capture(current,'-failure');
    console.error(`FAIL desktop ${run.campus}: ${error}`);
    throw error;
  } finally { await context.close(); }
}

async function exploreRail() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference', serviceWorkers: 'block' });
  const page = await context.newPage();
  const run = { device: 'desktop', campus: 'rail-roundtrip',
    setup: 'Temporary review inventory (2480 yen). One warp to the first exterior station entry for the normal round trip. Separate legacy-save checks start once inside each platform; no platform warp is used during the normal round trip.',
    visitedAreas: [], traversedPortals: [], screenshots: [], consoleErrors: [], legs: [], legacyPlatformChecks: [] };
  report.runs.push(run);
  page.on('pageerror', error => run.consoleErrors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') run.consoleErrors.push(message.text()); });
  const url = new URL(base); url.searchParams.set('skipOpening','1'); url.searchParams.set('review','1');
  await page.goto(url.href);
  await page.waitForFunction(() => Boolean(window.__slg?.game) && !window.__slg.renderer.stats.fading);
  if (!report.worldAudit) report.worldAudit = await auditWorld(page);
  const flows = await page.evaluate(async () => (await import('/src/travel/stations.ts')).readStationFlows());
  const state = () => page.evaluate(() => ({ ...window.__slg.game.player, assets: window.__slg.game.assets.snapshot() }));
  const markArea = async () => { const id = (await state()).areaId; if (!run.visitedAreas.includes(id)) run.visitedAreas.push(id); };
  const capture = async suffix => {
    const name = `exploration-desktop-rail-${suffix}.png`;
    await page.screenshot({ path: path.join(output,name) }); run.screenshots.push(name);
  };
  const closed = () => page.waitForFunction(() => !document.querySelector('#train-travel-panel')?.parentElement.classList.contains('travel-open'));
  async function actAt(spot, id) {
    await page.locator('#view').focus(); await walkGameTo(page,spot);
    await faceUsingKeyboard(page,spot.facing);
    assert.equal(await page.evaluate(() => window.__slg.game.facingInteraction()?.id),id);
    await page.keyboard.press('z');
  }
  async function portal(portal) {
    const from = (await state()).areaId;
    await page.locator('#view').focus(); await walkGameTo(page,portal.from);
    assert.equal((await state()).areaId,portal.to.areaId);
    run.traversedPortals.push({ id:portal.id,from,to:portal.to.areaId }); await markArea();
  }
  const entryFor = id => page.evaluate(id => [...window.__slg.game.world.areas.values()]
    .flatMap(area => area.def.portals.map(portal => ({ ...portal,source:area.def.id })))
    .find(portal => portal.to.areaId === id && window.__slg.game.world.areas.get(portal.source).def.kind === 'outdoor'),id);
  const exitStation = async () => {
    const exit = await page.evaluate(() => window.__slg.game.area.def.portals[0]);
    await portal(exit); return exit;
  };
  try {
    const firstEntry = await entryFor(flows[0].gate.areaId);
    run.initialState = await page.evaluate(entry => {
      const game=window.__slg.game, spawn={areaId:entry.source,x:entry.from.x,y:entry.from.y+1,facing:'up'};
      if (!game.warp(spawn)) throw new Error('Station exterior setup failed');
      return { spawn,assets:game.assets.snapshot() };
    },firstEntry);
    await markArea(); await portal(firstEntry);
    for (let index=0; index<2; index++) {
      const origin=flows[index], destination=flows[1-index];
      if (index) await portal(await entryFor(origin.gate.areaId));
      const before=await state(), fare=await page.evaluate(({from,to}) => import('/src/travel/fares.ts').then(m=>m.stationFare(from,to)),{from:origin.stationId,to:destination.stationId});
      const leg={origin:origin.stationId,destination:destination.stationId,fareYen:fare.priceYen}; run.legs.push(leg);
      await actAt(origin.machine.front,origin.machine.interaction.id);
      await page.locator(`#train-travel-panel [data-action="select"][data-station-id="${destination.stationId}"]`).click();
      await page.locator('#train-travel-panel [data-action="confirm"]').click();
      const purchased=await state();
      assert.equal(purchased.assets.moneyYen,before.assets.moneyYen-fare.priceYen);
      assert.equal(purchased.assets.items.find(item=>item.itemId===fare.itemId)?.quantity,1);
      await capture(`${origin.stationId}-ticket`);
      await page.locator('#train-travel-panel [data-action="back"]').click(); await closed();
      await actAt(origin.gate.front,origin.gate.interactionId);
      await page.locator('#train-travel-panel [data-action="confirm"]').waitFor({state:'visible'});
      await capture(`${origin.stationId}-gate`);
      await page.evaluate(async ({origin,destination}) => {
        const { stationScene }=await import('/src/town-train/station-scene.ts');
        const feet=p=>({x:p.x*16+8,y:p.y*16+14});
        const audit={active:true,current:null,observed:[],paths:[],lastKey:'',targets:[
          {id:'origin-gate-inside',areaId:origin.gate.areaId,...feet(origin.gate.inside),minDistance:Infinity},
          {id:'boarding',areaId:origin.gate.areaId,...feet(origin.platform.doorFront),minDistance:Infinity},
          {id:'alighting',areaId:destination.gate.areaId,...feet(destination.platform.doorFront),minDistance:Infinity},
          {id:'destination-gate-inside',areaId:destination.gate.areaId,...feet(destination.gate.inside),minDistance:Infinity},
        ]};
        window.__railExploration=audit;
        const tick=()=>{
          for (const flow of [origin,destination]) {
            const scene=stationScene.get(flow.gate.areaId),actor=scene?.actor;
            if (!actor?.visible) continue;
            audit.current={areaId:flow.gate.areaId,...actor};
            for (const target of audit.targets.filter(t=>t.areaId===flow.gate.areaId)) {
              target.minDistance=Math.min(target.minDistance,Math.hypot(target.x-actor.x,target.y-actor.y));
              if (target.minDistance<=4 && !audit.observed.includes(target.id)) audit.observed.push(target.id);
            }
            const key=`${flow.gate.areaId}:${Math.floor(actor.x/16)},${Math.floor((actor.y-4)/16)}:${actor.facing}`;
            if(key!==audit.lastKey){audit.paths.push({...audit.current,t:Number(document.querySelector('#train-travel-panel').dataset.rideT)});audit.lastKey=key;}
          }
          if(audit.active)requestAnimationFrame(tick);
        };requestAnimationFrame(tick);
      },{origin,destination});
      await page.locator('#train-travel-panel [data-action="confirm"]').click();
      await page.waitForFunction(()=>window.__railExploration.observed.includes('boarding'),null,{timeout:20000});
      await capture(`${origin.stationId}-boarding`);
      await page.waitForFunction(()=>window.__railExploration.observed.includes('alighting'),null,{timeout:20000});
      await capture(`${destination.stationId}-alighting`);
      await closed(); await markArea();
      leg.animation=await page.evaluate(()=>{window.__railExploration.active=false;const {targets,observed,paths}=window.__railExploration;return {targets,observed,paths};});
      assert.deepEqual(new Set(leg.animation.observed),new Set(['origin-gate-inside','boarding','alighting','destination-gate-inside']));
      const arrived=await state();
      assert.equal(arrived.areaId,destination.gate.areaId);
      assert.equal(Math.floor(arrived.x/16),destination.gate.outside.x);
      assert.equal(Math.floor((arrived.y-4)/16),destination.gate.outside.y);
      assert.equal(arrived.assets.items.find(item=>item.itemId===fare.itemId)?.quantity??0,0);
      leg.arrival={areaId:arrived.areaId,x:arrived.x,y:arrived.y};
      await capture(`${destination.stationId}-outside-gate`);
      leg.exteriorExit=(await exitStation()).id;
      console.log(`PASS rail ${origin.stationId} -> ${destination.stationId}: purchase, gate, boarding, alighting, exterior exit`);
    }
    // These signs are for old saves on the platform. Normal gate use boards the
    // train immediately, so exercise this recovery path as a separate fixture.
    for (const flow of flows) {
      const check={station:flow.stationId,setup:'Legacy save restored on the platform side of the gate',signs:[]};run.legacyPlatformChecks.push(check);
      const signs=await page.evaluate(flow=>{
        const game=window.__slg.game;
        if(!game.warp({areaId:flow.gate.areaId,...flow.gate.inside}))throw new Error('Legacy station setup failed');
        return game.area.interactions.filter(i=>/(boarding|alighting)$/.test(i.id));
      },flow);
      for(const sign of signs){
        const spot=await page.evaluate(async sign=>{
          const {findPath}=await import('/src/world/path.ts');const {MapExplorer,positionAt}=await import('/src/map/explorer.ts');
          const game=window.__slg.game,area=game.area,from={x:Math.floor(game.player.x/16),y:Math.floor((game.player.y-4)/16)};
          const explorer=new MapExplorer(game.world,{...game.player},()=>{});
          return [[0,1,'up'],[1,0,'left'],[0,-1,'down'],[-1,0,'right']].map(([dx,dy,facing])=>({x:sign.x+dx,y:sign.y+dy,facing}))
            .filter(p=>{explorer.player=positionAt({...p,areaId:area.def.id});return explorer.facingInteraction()?.id===sign.id&&findPath(area,from,p);})[0];
        },sign);
        assert.ok(spot,`${sign.id}: platform approach`);await actAt(spot,sign.id);
        assert.ok(await page.evaluate(()=>Boolean(window.__slg.game.dialog)),`${sign.id}: real dialogue`);
        await capture(`${sign.id}-legacy-sign`);
        for(let i=0;i<10&&await page.evaluate(()=>Boolean(window.__slg.game.dialog));i++){await page.keyboard.press('z');await page.waitForTimeout(80);}
        assert.equal(await page.evaluate(()=>Boolean(window.__slg.game.dialog)),false);
        check.signs.push({id:sign.id,approach:spot});
      }
      await actAt({...flow.gate.inside,facing:'down'},flow.gate.interactionId);
      // The recovery exit has no selection overlay; wait for its animated walk
      // to commit the real position rather than for an already-hidden panel.
      await page.waitForFunction(({areaId,y})=>window.__slg.game.player.areaId===areaId&&Math.floor((window.__slg.game.player.y-4)/16)===y,
        {areaId:flow.gate.areaId,y:flow.gate.outside.y});
      const arrived=await state();assert.equal(Math.floor((arrived.y-4)/16),flow.gate.outside.y);
      check.exit=(await exitStation()).id;
      console.log(`PASS rail legacy ${flow.stationId}: ${check.signs.length} signs, gate exit, exterior exit`);
    }
    assert.equal(run.legacyPlatformChecks.flatMap(c=>c.signs).length,4);
    assert.deepEqual(run.consoleErrors,[]);run.result='passed';
  }catch(error){run.result='failed';run.error=String(error);await capture('failure');console.error(`FAIL rail: ${error}`);throw error;}
  finally{await context.close();}
}

try {
  const queue = devices.flatMap(device => campuses.filter(campus => !['other-maps','rail-roundtrip','world-entrances'].includes(campus) || device === 'desktop').map(campus => ({ device,campus })));
  const parallel = Math.max(1, Math.min(Number(process.env.SLG_PARALLEL ?? 2), queue.length));
  const failures = [];
  await Promise.allSettled(Array.from({ length: parallel }, async () => {
    while (queue.length) {
      const next = queue.shift();
      try { await run(next.device,next.campus); } catch (error) { failures.push(error); }
    }
  }));
  if (failures.length) throw new AggregateError(failures, failures.map(String).join('; '));
  assert.deepEqual(report.worldAudit.errors, [], 'all existing maps pass connectivity checks');
  const normal = new Set(report.worldAudit.areas.map(area => area.id));
  const visited = new Set(report.runs.flatMap(run => run.visitedAreas).filter(id => normal.has(id)));
  report.normalAreaCoverage = { expected: [...normal].sort(), visited: [...visited].sort(), missing: [...normal].filter(id => !visited.has(id)).sort() };
  const normalPortals = new Set(report.worldAudit.portalIds);
  const traversed = new Set(report.runs.flatMap(run => run.traversedPortals.map(portal => portal.id)).filter(id => normalPortals.has(id)));
  report.normalDirectedPortalCoverage = { expected: [...normalPortals].sort(), traversed: [...traversed].sort(),
    missing: [...normalPortals].filter(id => !traversed.has(id)).sort() };
  if (['school','high-school','other-maps'].every(id => campuses.includes(id)) && devices.includes('desktop')) {
    assert.deepEqual(report.normalAreaCoverage.missing, [], 'every normal map has an actual input exploration record');
  }
  if (['school','high-school','other-maps','rail-roundtrip','world-entrances'].every(campus =>
    report.runs.some(run => run.device === 'desktop' && run.campus === campus && run.result === 'passed'))) {
    assert.deepEqual(new Set(report.normalDirectedPortalCoverage.traversed), normalPortals,
      'all directed normal-world portals are included in the completed exploration runs');
  }
} catch (error) {
  report.errors.push(String(error)); process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(output, process.env.SLG_REPORT_NAME ?? 'exploration-report.json'), JSON.stringify(report, null, 2) + '\n');
  // A contact sheet is a review artifact; source screenshots remain unchanged alongside it.
  const sheets = report.runs.map(run => ({ ...run, detail:false }));
  const outdoors=report.runs.find(run=>run.campus==='other-maps');
  if(outdoors)sheets.push({device:'desktop',campus:'outdoors',detail:true,
    screenshots:outdoors.screenshots.filter(name=>/^exploration-desktop-town-(main|neighbor)-point-/.test(name))});
  for (const { device,campus,screenshots,detail } of sheets) {
    const images = screenshots
      .filter(name => detail || (!name.includes('-rear') && !name.includes('-doors') && !name.includes('-hall-') && !name.includes('-arrival')
        && !name.includes('-north') && !name.includes('-south') && !name.includes('-entry') && !name.includes('-point-') && !name.includes('-failure')));
    if (!images.length) continue;
    const sheet = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const cards = await Promise.all(images.map(async name => `<figure><img src="data:image/png;base64,${(await readFile(path.join(output,name))).toString('base64')}"><figcaption>${name.replace('exploration-'+device+'-','').replace('.png','')}</figcaption></figure>`));
    await sheet.setContent(`<style>body{margin:12px;background:#eee;font:14px sans-serif}main{display:grid;grid-template-columns:repeat(${device === 'mobile' ? 5 : 3},1fr);gap:10px}figure{margin:0;background:white}img{display:block;width:100%}figcaption{padding:6px;word-break:break-all}</style><h1>${device} ${campus} exploration</h1><main>${cards.join('')}</main>`);
    await sheet.screenshot({ path: path.join(output,`exploration-${device}-${campus}-contact-sheet.png`), fullPage: true });
    await sheet.close();
  }
  await browser.close();
  server?.kill('SIGTERM');
  console.log(JSON.stringify({ result: report.errors.length ? 'failed' : 'passed', runs: report.runs.map(({ device,campus,result,visitedAreas,traversedPortals }) => ({ device,campus,result,areas:visitedAreas.length,portals:traversedPortals.length })), world: report.worldAudit && { areas: report.worldAudit.normalAreas, errors: report.worldAudit.errors }, errors: report.errors },null,2));
}
