import assert from 'node:assert/strict';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { FullLifeControls } from './lib/full-life-controls.mjs';
import { startWorldDirection as baseStartWorldDirection } from './lib/world-input.mjs';
import { waitForRouteSnapshot } from './lib/route-snapshot.mjs';

// A gentle thumb position stays below automatic-dash strength. This is the
// same visible touch stick as a player uses, with actual browser touch events.
async function startWorldDirection(page, direction, options = {}) {
  if (!options.touch) return baseStartWorldDirection(page, direction, options);
  const box = await page.locator('#touch-stick').boundingBox();
  assert.ok(box, 'Visible touch stick');
  const vectors = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const [x, y] = vectors[direction];
  const iso = await page.evaluate(() => window.__slg.renderer.stats.projection === 'isometric');
  const vector = iso ? [x - y, (x + y) / 2] : [x, y];
  const length = Math.hypot(...vector), radius = box.width / 7;
  const session = options.cdp;
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{
    x: box.x + box.width / 2 + vector[0] / length * radius,
    y: box.y + box.height / 2 + vector[1] / length * radius,
    id: 1, radiusX: 2, radiusY: 2,
  }] });
  return () => session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

// Only the initial isolated high-school save is seeded. After loading it, all
// progression, movement, phone actions and save/reload use ordinary controls.
/** Finish the visible intermediate steps before the event's final saved choice. */
async function prepareHighSchoolControls(page, click, preferences) {
  const panel = page.locator('#life-choice');
  const press = async selector => click(panel.locator(selector).first());
  for (let step = 0; step < 24; step++) {
    const career = panel.locator('[data-career-stage]');
    if (await career.count()) {
      const phase = await career.getAttribute('data-career-stage');
      if (phase === 'arrival') await click(panel.getByRole('button', { name: '会場に入る', exact: true }));
      else if (phase === 'task') {
        await press('[data-answer-id]');
        await click(panel.getByRole('button', { name: '回答を見直す', exact: true }));
      } else if (phase === 'compare') {
        const requested = preferences.find(id => id.startsWith('apply-')) ?? 'apply-university';
        const candidate = panel.locator('[data-career-candidate="' + requested + '"]');
        await click(await candidate.count() ? candidate : panel.locator('[data-career-candidate]').first());
      } else return;
      continue;
    }
    const school = panel.locator('[data-hs-school-step]');
    if (await school.count()) {
      if (await panel.locator('[data-school-action="finish"]').count()) return;
      const phase = await school.getAttribute('data-hs-school-step');
      const selectors = {
        'lesson-method': '[data-school-action="lesson-' + (preferences[0] ?? 'solve') + '"]',
        'lesson-work': '[data-school-action="lesson-answer-profit"], [data-school-action="lesson-answer-condition"]',
        'activity-list': '[data-school-action="activity-preview-' + (preferences[0] ?? 'light-music') + '"]',
        'activity-trial': '[data-school-action^="activity-try-"]',
        'club-preparation': '[data-school-action^="club-prepare-"]',
        'club-practice': '[data-school-action^="club-practice-"]',
        'club-practice-result': '[data-school-action="club-performance"]',
        'club-performance': '[data-school-action^="club-perform-"]',
        'work-confirmed': '[data-school-action="work-change"]',
        'work-first-shift': '[data-school-action="work-payday"]',
        'festival-role': '[data-school-action="festival-role-' + (preferences[0] ?? 'role') + '"]',
        'festival-work': '[data-school-action="festival-work-correct"]',
      };
      if (phase === 'work-check') {
        await press('[data-school-action="work-inspect-shelf"]');
        await press('[data-school-action="work-inspect-register"]');
        await press('[data-school-action^="work-approach-"]:enabled');
      } else {
        assert.ok(selectors[phase], 'Unrecognised school interaction: ' + phase);
        await press(selectors[phase]);
      }
      continue;
    }
    const trip = panel.locator('[data-hs-experience="trip"]');
    if (await trip.count()) {
      const phase = await trip.getAttribute('data-trip-stage');
      if (phase === 'return') return;
      if (!phase) {
        await press('[data-choice-id]');
        const skip = panel.locator('[data-cutscene-skip]');
        if (await skip.isVisible()) await click(skip);
        await panel.locator('[data-trip-stage="1"]').waitFor();
      } else await press('[data-hs-experience="trip"] button:enabled');
      continue;
    }
    return;
  }
  throw new Error('High-school interaction did not reach its final action');
}


const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5198');
const url = new URL('/?localReview=hs-start&skipOpening=1', base).href;
const root = resolve(process.env.SLG_SHOTS ?? fileURLToPath(new URL('../../docs/review/high-school-flow-20261208', import.meta.url)));
// Mobile is an opt-in diagnostic until the touch-route driver is stable.
const devices = process.env.SLG_DEVICE ? [process.env.SLG_DEVICE] : ['pc'];
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}) });
const results = [];

try {
  for (const device of devices) {
    assert.ok(['pc', 'mobile'].includes(device), 'SLG_DEVICE is pc or mobile');
    const mobile = device === 'mobile';
    const directory = resolve(root, device);
    await mkdir(directory, { recursive: true });
    await writeFile(resolve(directory, 'progress.jsonl'), '');
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [], actions = [], stepOrder = [], captured = new Set();
    const started = Date.now();
    let currentStep, repetitions = 0, applicationReloaded = false, finished = false;
    const record = (kind, detail = {}) => {
      const row = { ms: Date.now() - started, kind, ...detail };
      actions.push(row);
      if (['step', 'choice', 'train', 'time-card', 'finished', 'failure', 'reload'].includes(kind)) console.log(device, kind, JSON.stringify(row));
    };
    page.on('pageerror', error => errors.push(error.stack ?? error.message));
    const press = async target => {
      const element = typeof target === 'string' ? page.locator(target) : target;
      if (mobile) await element.tap(); else await element.click();
    };
    const shot = async name => {
      const safe = name.replace(/[^a-z0-9-]/gi, '-');
      if (captured.has(safe)) return;
      captured.add(safe);
      await page.screenshot({ path: resolve(directory, safe + '.png') });
    };

    class Controls extends FullLifeControls {
      async click(selector) {
        await press(selector);
        record('click', { selector, state: await this.state() });
      }
      async read() {
        for (let attempt = 0, quiet = 0; attempt < 1000; attempt++) {
          if (await page.locator('#story-guide').isVisible()) {
            record('time-card', { text: await page.locator('#story-guide').innerText() });
            await shot('time-' + (await this.state()).step);
            await this.click('#story-guide .story-guide-primary'); quiet = 0; continue;
          }
          if (await page.locator('#story-cutscene').isVisible()) {
            await shot('movie-' + (await this.state()).step);
            await this.click('#story-cutscene [data-cutscene-skip]'); quiet = 0; continue;
          }
          if (await page.locator('#life-choice').isVisible()) return 'choice';
          if (await page.locator('#train-travel-panel').isVisible()) return 'train';
          if (await page.locator('#shop-panel').isVisible()) return 'shop';
          if (await page.evaluate(() => window.__slg.game.phone.isOpen)) return 'phone';
          const dialog = await page.evaluate(() => {
            const d = window.__slg.game.dialog;
            return d && { speaker: d.speaker, index: d.index, text: d.lines[d.index] };
          });
          if (dialog) {
            record('dialog', dialog);
            if (mobile) await press('#dialog'); else await page.keyboard.press('KeyZ');
            quiet = 0;
          } else if (await page.evaluate(() => !!window.__slgStory?.schoolSequence || !!window.__slgSchoolProcession?.active)) quiet = 0;
          else if (++quiet >= 5) return 'exploring';
          await page.waitForTimeout(60);
        }
        throw new Error('Dialogue did not settle: ' + JSON.stringify(await this.state()));
      }
      async goTo(areaId) {
        for (let transitions = 0; transitions < 30; transitions++) {
          await this.read();
          if ((await this.state()).areaId === areaId) return;
          const edge = await this.page.evaluate(async target => {
            const { TRAIN_NETWORK } = await import('/src/travel/network.ts');
            const { officeLiftConnections } = await import('/src/world/office-lift-network.ts');
            const game = window.__slg.game, start = game.player.areaId, queue = [{ id: start, first: null }], seen = new Set([start]);
            const rail = TRAIN_NETWORK.railLinks();
            const lifts = officeLiftConnections(game.world);
            for (let i = 0; i < queue.length; i++) {
              const { id, first } = queue[i], area = game.world.areas.get(id);
              const edges = [...new Set(area.portalAt.values())].filter(p => window.__slgStory?.canUsePortal(p) !== false)
                .map(p => ({ kind: 'portal', areaId: p.to.areaId, from: p.from, portalId: p.id }));
              for (const link of rail.filter(l => l.from.areaId === id)) edges.push({ kind: 'rail', areaId: link.to.areaId });
              for (const link of lifts.filter(l => l.from.areaId === id)) edges.push({ kind: 'lift', areaId: link.to.areaId });
              for (const edge of edges) {
                if (seen.has(edge.areaId)) continue;
                const next = first ?? edge;
                if (edge.areaId === target) return next;
                seen.add(edge.areaId); queue.push({ id: edge.areaId, first: next });
              }
            }
            return null;
          }, areaId);
          assert.ok(edge, 'No open area route to ' + areaId + ': ' + JSON.stringify(await this.state()));
          if (edge.kind === 'rail') await this.train(edge.areaId);
          else if (edge.kind === 'lift') await this.elevator(edge.areaId);
          else {
            await this.walk(edge.from);
            if ((await this.state()).areaId !== edge.areaId) {
              const mode = await this.read();
              assert.equal(mode, 'exploring', 'An event interrupted portal traversal: ' + edge.portalId);
              // The route belongs to the current area. Re-plan instead of
              // applying an old area's portal coordinates after a transition.
              this.record('route-area-replan', { expected: edge.areaId, actual: (await this.state()).areaId, portalId: edge.portalId });
              continue;
            }
            assert.equal((await this.state()).areaId, edge.areaId, 'Entered ' + edge.portalId);
          }
        }
        throw new Error('Area route exceeded 30 portals: ' + areaId);
      }

      async face(eventKey, areaId) {
        if (areaId) await this.goTo(areaId);
        else {
          const destination = await this.page.evaluate(key => {
            const game = window.__slg.game;
            return [game.area, ...game.world.areas.values()].find(a => a.interactions.some(i => i.eventKey === key))?.def.id;
          }, eventKey);
          assert.ok(destination, 'Missing interaction ' + eventKey);
          await this.goTo(destination);
        }
        await this.read(); await this.unseat();
        const approach = await this.page.evaluate(async key => {
          const { findPath } = await import('/src/world/path.ts');
          const { interactionFacing } = await import('/src/world/runtime.ts');
          const { canStand } = await import('/src/map/explorer.ts');
          const game = window.__slg.game, area = game.area, targets = area.interactions.filter(i => i.eventKey === key);
          const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) }, options = [];
          const solid = area.solid.slice();
          for (const cell of area.portalAt.keys()) solid[cell] = 1;
          const walkingArea = { ...area, solid };
          for (const target of targets) for (let y = Math.max(0, target.y - 4); y < Math.min(area.height, target.y + (target.h ?? 1) + 4); y++) {
            for (let x = Math.max(0, target.x - 4); x < Math.min(area.width, target.x + (target.w ?? 1) + 4); x++) {
              if (area.portalAt.has(y * area.width + x) || !canStand(area, x * 16 + 8, y * 16 + 14) ||
                  game.ambientLife.blocksPlayer(game.player, { x: x * 16 + 8, y: y * 16 + 14 })) continue;
              for (const facing of ['up', 'right', 'down', 'left']) {
                if (interactionFacing(area, x, y, facing)?.id !== target.id) continue;
                const route = findPath(walkingArea, from, { x, y });
                if (route) options.push({ x, y, facing, id: target.id, cost: route.length });
              }
            }
          }
          options.sort((a, b) => a.cost - b.cost);
          return options[0];
        }, eventKey);
        assert.ok(approach, 'No reachable approach to ' + eventKey + ': ' + JSON.stringify(await this.state()));
        await this.walk(approach);
        const release = await startWorldDirection(this.page, approach.facing, this.inputOptions);
        try { await this.page.waitForFunction(facing => window.__slg.game.player.facing === facing, approach.facing, { polling: 'raf', timeout: 3000 }); }
        finally { await release(); }
        assert.equal(await this.page.evaluate(() => window.__slg.game.facingInteraction()?.id), approach.id, 'Faces ' + eventKey);
        this.record('face', { eventKey, approach, state: await this.state() });
      }

      async talk(key, area) {
        await this.face(key, area);
        if (mobile) await press('#touch [data-act]');
        else { await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
        record('interact', { key, state: await this.state() });
        return this.read();
      }
      async touchAxis(axis, value, areaId, rules) {
        let best = Infinity, lastProgress = Date.now();
        for (let pulse = 0; pulse < 2000; pulse++) {
          const sample = await page.evaluate(({ axis, value, rules }) => {
            const game = window.__slg.game, p = game.player;
            const sign = Math.sign(value - p[axis]);
            const visible = selector => { const el = document.querySelector(selector); return el && !el.hidden; };
            return { ...p, dialog: !!game.dialog || visible('#story-guide') || visible('#story-cutscene') || visible('#life-choice'),
              railBlocked: rules.railBlocked(game, axis, sign),
              dynamicBlocked: game.ambientLife.blocksPlayer(p, { ...p, [axis]: p[axis] + sign * 2 }) };
          }, { axis, value, rules });
          if (sample.areaId !== areaId) return 'arrived';
          if (sample.dialog) return 'dialog';
          const delta = value - sample[axis], distance = Math.abs(delta);
          if (distance < 3.5) return 'arrived';
          if (distance < best - 0.2 || sample.railBlocked) { best = distance; lastProgress = Date.now(); }
          if (Date.now() - lastProgress > 4000) throw new Error('Walking stalled: ' + JSON.stringify({ player: sample,
            axis, value, dynamicBlocked: sample.dynamicBlocked }));
          const direction = axis === 'x' ? delta > 0 ? 'right' : 'left' : delta > 0 ? 'down' : 'up';
          const release = await startWorldDirection(page, direction, this.inputOptions);
          try { await page.waitForTimeout(Math.min(70, Math.max(0, (distance - 5) * 1000 / 72))); }
          finally { await release(); }
          await page.waitForTimeout(10);
        }
        throw new Error('Touch movement did not converge: ' + JSON.stringify({ axis, value, areaId }));
      }
      async walk(target, { run = false } = {}) {
        // A frame stall lets a held key carry the player a few pixels past the
        // target tile. Re-walk from where the player really is, like a person
        // stepping back; the arrival assertions below stay unchanged.
        for (let correction = 0; ; correction++) {
          const start = await this.state();
          if (await this.walkRoute(target, { run }) !== 'completed') return;
          const arrived = await this.state();
          if (arrived.areaId !== start.areaId || correction >= 3 ||
              (Math.floor(arrived.x / 16) === target.x && Math.floor((arrived.y - 4) / 16) === target.y)) break;
        }
        const arrived = await this.state();
        assert.equal(Math.floor(arrived.x / 16), target.x, 'Reached target column');
        assert.equal(Math.floor((arrived.y - 4) / 16), target.y, 'Reached target row');
      }

      async walkRoute(target, { run = false } = {}) {
        const page = this.page;
        await this.read();
        await this.unseat();
        const start = await this.state();
        const snapshot = (correctionAxis = 'route') => page.evaluate(async ({ target, correctionAxis }) => {
          const { findPath } = await import('/src/world/path.ts');
          const { ROAD_SCENE } = await import('/src/world/ambient-life.ts');
          const game = window.__slg.game, area = game.area, life = game.ambientLife;
          const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
          // A snapshot for this driver's route only. The live collision grid and
          // every actor remain unchanged while real keys follow the proposed path.
          const occupied = area.solid.slice();
          for (const cell of area.portalAt.keys()) {
            const x = cell % area.width, y = Math.floor(cell / area.width);
            if ((x !== target.x || y !== target.y) && (x !== from.x || y !== from.y)) occupied[cell] = 1;
          }
          for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
            if (!occupied[y * area.width + x] && life.blocksPlayer(game.player, { x: x * 16 + 8, y: y * 16 + 14 })) occupied[y * area.width + x] = 1;
          }
          const occupiedStart = !!occupied[from.y * area.width + from.x];
          occupied[from.y * area.width + from.x] = area.solid[from.y * area.width + from.x];
          const open = { ...area, solid: occupied };
          let planned = open;
          if (area.def.id === 'town-main') {
            const solid = occupied.slice();
            const north = Math.min(...ROAD_SCENE.lanes.map(l => l.row));
            const south = Math.max(...ROAD_SCENE.lanes.map(l => l.row));
            for (let y = north; y <= south; y++) for (let x = 0; x < area.width; x++) {
              if ((x < ROAD_SCENE.crossingWest || x > ROAD_SCENE.crossingEast) &&
                  !(x === from.x && y === from.y) && !(x === target.x && y === target.y)) solid[y * area.width + x] = 1;
            }
            planned = { ...area, solid };
          }
          const points = findPath(planned, from, target) ?? findPath(open, from, target);
          // The player can share a tile with the edge of an actor without their
          // feet overlapping. Leave that tile instead of steering into its centre.
          const firstAxis = (occupiedStart || correctionAxis === 'route') && points?.[1] ? points[1].x !== from.x ? 'x' : 'y' : correctionAxis === 'route' ? 'x' : correctionAxis;
          return { route: points && points.length > 1 ? points.slice(1) : points, firstAxis, occupiedStart,
            staticReachable: !!points || !!findPath(area, from, target), from };
        }, { target, correctionAxis });
        const plan = (axis = 'route') => waitForRouteSnapshot(() => snapshot(axis), ms => page.waitForTimeout(ms), {
          onBlocked: state => this.record('route-occupied', { target, from: state.from, occupiedStart: state.occupiedStart }),
        });
        let { route, firstAxis } = await plan(), index = 0, replans = 0;
        assert.ok(route, 'No route: ' + JSON.stringify({ start, target }));
        this.record('route-plan', { from: start, target, firstAxis, via: route.slice(0, 6) });
        const rules = await page.evaluateHandle(async () => {
          const { canTakeCrossingStep, crossingState, getCrossings } = await import('/src/town-train/crossings.ts');
          const { crossingTime } = await import('/src/town-train/crossing-clock.ts');
          const { TOWN_TRAIN_PROTOTYPE } = await import('/src/town-train/config.ts');
          const { MAX_ACCUMULATED } = await import('/src/app/loop.ts');
          return { timeout: (TOWN_TRAIN_PROTOTYPE.intervalSeconds + 8) * 1000, frameCap: MAX_ACCUMULATED * 1000,
            railBlocked(game, axis, sign) {
              const time = crossingTime(), from = game.player, next = { ...from, [axis]: from[axis] + sign * 2 };
              return time !== null && getCrossings(game.area).some(c =>
                !canTakeCrossingStep(c, { blocked: true }, from, next) && crossingState(game.area, c, time).blocked);
            } };
        });
        const timeout = await rules.evaluate(r => r.timeout);
        await page.locator('#view').focus();
        try {
          while (index < route.length) {
            const tile = route[index], axes = index === 0 ? [firstAxis, firstAxis === 'x' ? 'y' : 'x'] : ['x', 'y'];
            let replan = false;
            for (const axis of axes) {
              const before = await this.state();
              if (before.areaId !== start.areaId) return;
              const value = tile[axis] * 16 + (axis === 'x' ? 8 : 14), delta = value - before[axis];
              if (Math.abs(delta) < 2.5) continue;
              const direction = axis === 'x' ? delta > 0 ? 'right' : 'left' : delta > 0 ? 'down' : 'up';
              if (run) await page.keyboard.down('Shift');
              const release = mobile ? async () => {} : await startWorldDirection(page, direction, this.inputOptions);
              let result, failure;
              try {
                if (mobile) result = await this.touchAxis(axis, value, before.areaId, rules);
                else {
                const handle = await page.waitForFunction(({ rules, step }) => {
                  const game = window.__slg.game, p = game.player;
                  if (p.areaId !== step.areaId || (p[step.axis] - step.value) * step.sign >= -1.5) return 'arrived';
                  const visible = selector => { const el = document.querySelector(selector); return el && !el.hidden; };
                  if (game.dialog || visible('#story-guide') || visible('#story-cutscene') || visible('#life-choice')) return 'dialog';
                  const progress = (p[step.axis] - step.value) * step.sign, now = performance.now();
                  const elapsed = Math.min(now - (step.lastFrame ?? now), rules.frameCap); step.lastFrame = now;
                  if (progress > step.best || rules.railBlocked(game, step.axis, step.sign)) { step.best = Math.max(step.best, progress); step.stalled = 0; }
                  else step.stalled += elapsed;
                  if (step.stalled >= 4000) {
                    const life = game.ambientLife, nearby = actor => Math.abs(actor.x - p.x) < 48 && Math.abs(actor.y - p.y) < 48;
                    throw new Error('Walking stalled: ' + JSON.stringify({ player: p, axis: step.axis, value: step.value,
                      dynamicBlocked: life.blocksPlayer(p, { ...p, [step.axis]: p[step.axis] + step.sign * 2 }),
                        // Indoor wanderers move their static solid cell after the route was planned.
                        solidAhead: (() => { const a = game.area, x = Math.floor((p.x + (step.axis === 'x' ? step.sign * 8 : 0)) / 16), y = Math.floor((p.y - 4 + (step.axis === 'y' ? step.sign * 8 : 0)) / 16); return !!a.solid[y * a.width + x]; })(),
                      pedestrians: life.journeys.walkers.filter(actor => actor.visible && nearby(actor)),
                      walkers: life.walkers.filter(nearby),
                      cars: life.cars.filter(car => Math.abs(car.x - p.x) < 64 && Math.abs(car.lane.row * 16 - p.y) < 48) }));
                  }
                  return false;
                }, { rules, step: { areaId: before.areaId, axis, value, sign: Math.sign(delta), best: -Infinity, lastFrame: null, stalled: 0 } },
                { polling: 'raf', timeout });
                result = await handle.jsonValue(); await handle.dispose();
                }
              } catch (error) { failure = error; }
              finally { await release(); await page.keyboard.up('Shift'); }
              const after = await this.state();
              if (after.areaId !== before.areaId) {
                this.record('portal', { from: before.areaId, to: after.areaId, target });
                await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
                return;
              }
              if (result === 'dialog') {
                const mode = await this.read();
                if (mode !== 'exploring') return;
                ({ route, firstAxis } = await plan(axis)); assert.ok(route); index = 0; replan = true; break;
              }
              if (failure) {
                const across = axis === 'x' ? 'y' : 'x', center = tile[across] * 16 + (across === 'x' ? 8 : 14);
                const actorBlocked = /"(dynamicBlocked|solidAhead)":true/.test(String(failure));
                if (/Walking stalled/.test(String(failure)) && (actorBlocked || Math.abs(after[across] - center) >= 2.5) && replans < 4) {
                  ({ route, firstAxis } = await plan(across)); assert.ok(route);
                  this.record('route-replan', { target, tile, axis, before, after, via: route.slice(0, 3) });
                  // Restore the lateral lane before retrying the blocked forward step.
                  index = 0; replans++; replan = true; break;
                }
                throw new Error('Real-input route failed: ' + JSON.stringify({ target, tile, axis, before, after }), { cause: failure });
              }
            }
            if (!replan) index++;
          }
          const arrived = await this.state();
          this.record('walk', { from: start, target, arrived });
          return 'completed';
        } finally { await page.keyboard.up('Shift'); await rules.dispose(); }
      }

    }
    const cdp = mobile ? await context.newCDPSession(page) : undefined;
    const c = new Controls(page, record, { touch: mobile, cdp });

    async function inspect() {
      return page.evaluate(async () => {
        const story = window.__slgStory, game = window.__slg.game, life = story.lifeEvents.state;
        const { STORY_EXPERIENCES } = await import('/src/story/experience/integration.ts');
        const { experienceWindowOpen } = await import('/src/story/experience/registry.ts');
        const step = story.currentStep;
        const scenes = STORY_EXPERIENCES.scenes.filter(entry => entry.mode === 'required' &&
          entry.scene.event.id === step?.eventId && experienceWindowOpen(entry.at, story.experiencePosition, life) && life.meets(entry.scene.event.when));
        return { phase: story.phase, stage: story.stage.id, step: step?.eventId, trigger: step?.trigger,
          scenes: scenes.map(entry => entry.scene.trigger), classList: story.schoolClassListTarget,
          entrance: story.schoolEntranceTarget, awaitingClubDay: story.awaitingClubDay,
          awaitingHighSchoolLesson: story.awaitingHighSchoolLesson,
          choices: story.choices, position: { ...game.player }, status: story.status(),
          history: life.history, firstResult: life.checkResult('story.hs.career'), secondResult: life.checkResult('story.hs.career', 2),
          routes: ['university', 'vocational', 'employment'].filter(route => life.flag('hs.route.' + route)),
          picdays: game.phone.picDaysProgress,
          pending: story.lifeEvents.pending && { id: story.lifeEvents.pending.event.id,
            choices: story.lifeEvents.pending.event.choices?.map(choice => ({ id: choice.id, defer: choice.defer })) },
        };
      });
    }
    async function checkpoint(name) {
      await shot(name);
      await writeFile(resolve(directory, 'actions.json'), JSON.stringify(actions, null, 2));
      await writeFile(resolve(directory, 'latest-state.json'), JSON.stringify(await inspect(), null, 2));
    }
    async function reloadApplication() {
      const before = await inspect();
      assert.equal(before.firstResult, undefined, 'Submitting an application has not decided its result');
      await press('#btn-save');
      await press('#save-panel [data-save-action="save"]');
      assert.match(await page.locator('#save-panel [role="status"]').innerText(), /保存しました/);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory);
      if (mobile && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await press('#btn-touch');
      await c.read();
      const after = await inspect();
      assert.equal(after.step, before.step);
      assert.deepEqual(after.history, before.history);
      assert.equal(after.firstResult, undefined);
      applicationReloaded = true;
      record('reload', { step: after.step, application: after.choices['story.hs.career'], prematureResult: false });
      await checkpoint('application-resumed');
    }

    async function registerPicDays() {
      await page.locator('[data-app-password="create"]').waitFor();
      await press(page.getByRole('button', { name: 'メールアプリで確認', exact: true }));
      await press('[data-mail-account-open]');
      await press('[data-mail-address-copy]');
      await press('#phone-home'); await press('[data-app="picdays"]');
      await press('[data-mail-address-paste]');
      await page.locator('[data-password-field="new"]').fill('fictional-hs-picdays-42');
      await page.locator('[data-password-field="confirm"]').fill('fictional-hs-picdays-42');
      await press('[data-password-submit]');
      await page.locator('[data-registration-code]').waitFor();
      await press(page.getByRole('button', { name: 'メールを確認', exact: true }));
      await press(page.locator('[data-mail^="login-code-picdays-"]').filter({ hasText: 'アカウント登録認証コード' }).first());
      const code = (await page.locator('[data-mail-detail]').innerText()).match(/認証コード：([0-9]{6})/)?.[1];
      assert.ok(code, 'Read the generated verification code in the actual in-game mail');
      await press('#phone-home'); await press('[data-app="picdays"]');
      await page.locator('[data-login-code]').fill(code); await press('[data-code-submit]');
      await page.locator('[data-social-app]').waitFor();
      record('registration', { app: 'picdays', actualMailbox: true });
    }
    async function profile() {
      await c.openPhone('messages');
      await press('[data-chat-thread="aoi"]');
      await page.locator('.phone-chat-bubble').filter({ hasText: 'PicDays' }).first().waitFor();
      await shot('sns-invitation');
      await c.openPhone('store');
      await press('[data-store-app="picdays"]'); await press('[data-store-get="picdays"]');
      await c.openPhone('picdays');
      if (!(await page.evaluate(() => window.__slg.game.phone.picDaysProgress.signedIn))) await registerPicDays();
      await press(page.getByRole('button', { name: 'プロフィールを編集', exact: true }));
      await page.locator('[data-picdays-profile-audience]').selectOption('friends');
      await shot('sns-profile');
      await press('[data-picdays-profile-save]');
      assert.equal((await inspect()).step, 'story.hs.sns-profile', 'Saving a profile still leaves the friend-follow action');
      await press('[data-social-tab="friends"]');
      assert.equal(await page.locator('[data-friend-account="aoi"]').count(), 0);
      await page.locator('[data-friend-search-input]').fill('アオイ');
      await press('[data-friend-search] button[type="submit"]');
      await press('[data-friend-account="aoi"]');
      assert.equal(await page.evaluate(() => window.__slg.game.phone.picDaysProgress.followedAoi), false);
      await press('[data-friend-follow="aoi"]');
      await shot('sns-followed-aoi');
      await c.closePhone();
      await page.waitForFunction(() => window.__slgStory.choices['story.hs.sns-profile'] === 'minimal');
    }
    async function tripPhoto() {
      await c.openPhone('picdays');
      await page.locator('[data-picdays-trip-post]').waitFor();
      await shot('trip-photo-in-picdays');
      await press(page.getByRole('button', { name: 'ハルにトークで連絡する', exact: true }));
      await press(page.getByRole('button', { name: mobile ? '旅行の話を続ける' : '写真の削除を頼む', exact: true }));
      await press('.phone-chat-send');
      await shot('trip-photo-reply');
      await c.closePhone();
    }
    async function festivalPhoto() {
      await c.openPhone('picdays');
      await press(page.getByRole('button', { name: '文化祭の写真を投稿する', exact: true }));
      const regions = mobile ? await page.locator('[data-region]').all() : [page.locator('[data-region="name-tag"]')];
      for (const region of regions) await press(region);
      await page.locator('#evidence-audience').selectOption(mobile ? 'friends' : 'public');
      await shot('festival-photo-composer');
      await press(page.getByRole('button', { name: '投稿する', exact: true }));
      await page.getByText('文化祭の写真を投稿しました。', { exact: true }).waitFor();
      await shot('festival-photo-published');
      await c.closePhone();
    }
    async function directMessage() {
      await c.openPhone('picdays'); await press('[data-picdays-messages]');
      await page.locator('[data-picdays-inbox]').waitFor();
      await shot('photo-followup');
      const consult = page.getByRole('button', { name: 'メッセージを残し、担任と家族に相談する', exact: true });
      if (await consult.isVisible()) await press(consult);
      for (let action = 0; action < 5 && await page.locator('[data-picdays-safety-action]').count(); action++) {
        await press('[data-picdays-safety-action]');
      }
      await press(page.getByRole('button', { name: '対応の記録を確認して閉じる', exact: true }));
      await c.closePhone();
    }

    const activity = mobile ? 'free' : 'badminton';
    const application = mobile ? 'employment' : 'apply-info';
    const preferred = {
      'story.advance': ['go'], 'story.hs.lesson': [mobile ? 'discuss' : 'solve'],
      'story.hs.activity': [activity], 'story.hs.free-time': ['walk'], 'story.hs.club-badminton': ['prepare-practice'],
      'story.hs.trip-plan': [mobile ? 'follow' : 'plan'],
      'story.hs.trip': [mobile ? 'follow' : 'plan'], 'story.hs.festival': [mobile ? 'play-plan' : 'cafe-plan'],
      'story.hs.festival-materials': ['stock'], 'story.hs.festival-day': [mobile ? 'help' : 'role'],
      'story.hs.career-survey': [mobile ? 'undecided' : 'university'], 'story.hs.study': ['group'],
      'story.hs.career': [application], 'story.hs.career-exam': [application],
      'story.hs.career-review': [mobile ? 'alternate' : 'second-round'],
      'story.hs.career-prepare-again': ['practice'], 'story.hs.career-retry': [application],
      'story.hs.career-retry-exam': [application], 'story.hs.career-alternate': [mobile ? 'apply-employment' : 'apply-university'],
    };
    async function choose(info) {
      const id = info.pending?.id ?? info.step;
      await shot('choice-' + id);
      if (await page.locator('#life-choice [data-cutscene-skip]').isVisible()) {
        await press('#life-choice [data-cutscene-skip]'); await c.read(); return;
      }
      await prepareHighSchoolControls(page, press, preferred[id] ?? []);
      const route = mobile ? 'employment' : 'university';
      if (await page.locator('#life-choice [data-career-route="' + route + '"]').isVisible()) {
        await press('#life-choice [data-career-route="' + route + '"]');
        await shot('career-candidates-' + id);
      }
      const options = await page.locator('#life-choice [data-choice-id]:visible').evaluateAll(nodes => nodes.map(node => ({
        id: node.dataset.choiceId, disabled: node.disabled, text: node.textContent,
      })));
      const deferred = new Set(info.pending?.choices?.filter(choice => choice.defer).map(choice => choice.id));
      const allowed = options.filter(option => !option.disabled && !deferred.has(option.id));
      const option = (preferred[id] ?? []).map(key => allowed.find(row => row.id === key)).find(Boolean) ?? allowed[0];
      assert.ok(option, 'No actionable visible choice: ' + JSON.stringify({ info, options }));
      await press('#life-choice [data-choice-id="' + option.id + '"]');
      if (await page.locator('#life-choice [data-career-confirm]').isVisible()) {
        await shot('career-confirm-' + id);
        await press('#life-choice [data-career-confirm="' + option.id + '"]');
      }
      record('choice', { event: id, id: option.id, label: option.text });
      await c.read();
    }
    async function playStep(info) {
      if (info.classList) return c.talk(info.classList.eventKey);
      if (info.entrance) {
        if (info.entrance.eventKey) return c.talk(info.entrance.eventKey);
        await c.goTo(info.entrance.areaIds[0]); await c.read(); return;
      }
      if (info.awaitingClubDay) return c.talk('home.bed', 'home-family-2f');
      // The first lesson starts when the player sits at the own desk, not on class announcement.
      if (info.awaitingHighSchoolLesson) return c.talk('school.high.classroom.seat', 'high-school-interior');
      if (info.step === 'story.hs.sns-profile') return profile();
      if (info.step === 'story.hs.trip-photo') return tripPhoto();
      if (info.step === 'story.hs.photo') return festivalPhoto();
      if (info.step === 'story.hs.photo-followup') return directMessage();
      if (info.step === 'story.hs.career-exam' && !applicationReloaded) return reloadApplication();
      const scene = info.step?.startsWith('story.hs.career-result.') || info.step?.startsWith('story.hs.career-alternate-result.')
        ? info.scenes.find(scene => scene.type === 'mail') ?? info.scenes[0]
        : info.scenes.find(scene => scene.type === 'interact') ?? info.scenes[0];
      if (scene?.type === 'interact') {
        const area = await page.evaluate(trigger => {
          const game = window.__slg.game;
          return [game.area, ...game.world.areas.values()].find(area => (!trigger.areaIds || trigger.areaIds.includes(area.def.id)) &&
            area.interactions.some(person => person.eventKey === trigger.eventKey))?.def.id;
        }, scene);
        assert.ok(area, 'Missing active actor: ' + JSON.stringify({ info, scene }));
        return c.talk(scene.eventKey, area);
      }
      if (scene?.type === 'web') return c.web(scene.target);
      if (scene?.type === 'mail') {
        assert.match(info.position.areaId, /^home-family/, 'The result is read after returning home');
        await c.openPhone('mail'); await press('[data-mail="' + scene.target + '"]');
        await shot('career-result'); await c.closePhone(); return;
      }
      if (info.trigger?.kind === 'place') { await c.goTo(info.trigger.place.areaIds[0]); await c.read(); return; }
      await page.waitForTimeout(500);
    }

    try {
      await page.goto(new URL('/review.html', base).href, { waitUntil: 'networkidle' });
      const seeded = await page.evaluate(async () => {
        const [{ buildWorld }, { createDevStartSave }, { LifeState }, { PhoneModel }, { PHONE_CONTENT }, { LocalSaveStore }] = await Promise.all([
          import('/src/world/index.ts'), import('/src/app/dev-start.ts'), import('/src/events/life-state.ts'),
          import('/src/phone/model.ts'), import('/src/phone/content.ts'), import('/src/app/local-save.ts'),
        ]);
        const save = createDevStartSave(buildWorld(), 'hs-start');
        save.story.choices['story.jh.first-account'] = 'friend-play';
        save.life.history = save.life.history.map(row => row.eventId === 'story.jh.first-account' ? { ...row, choiceId: 'friend-play' } : row);
        const life = LifeState.from(save.life); save.life = life.toJSON();
        const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved: save.phone });
        phone.exchangeFriendContact('aoi'); phone.exchangeFriendContact('haru'); save.phone = phone.save();
        const stored = new LocalSaveStore('slg-map-save-v1.review.hs-start').save(save);
        if (!stored.ok) throw new Error('Cannot seed isolated save: ' + JSON.stringify(stored));
        return { story: save.story, life: save.life, startingArea: save.areaId };
      });
      await writeFile(resolve(directory, 'initial-fixture.json'), JSON.stringify(seeded, null, 2));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !!window.__slgStory && !!window.__slg?.game);
      if (mobile && !await page.locator('#touch').evaluate(node => node.classList.contains('on'))) await press('#btn-touch');
      for (let iteration = 0; iteration < 180; iteration++) {
        const mode = await c.read(), info = await inspect();
        const key = info.phase + '/' + info.stage + '/' + (info.step ?? '');
        if (key !== currentStep) {
          currentStep = key; repetitions = 0;
          if (info.step && stepOrder.at(-1) !== info.step) stepOrder.push(info.step);
          record('step', { phase: info.phase, stage: info.stage, step: info.step, status: info.status, position: info.position });
          await appendFile(resolve(directory, 'progress.jsonl'), JSON.stringify(actions.at(-1)) + '\n');
          await checkpoint('step-' + (info.step ?? info.phase));
        }
        assert.ok(++repetitions <= 8, 'No progress after repeated ordinary actions: ' + JSON.stringify(info));
        assert.ok(Date.now() - started < 25 * 60_000, 'High-school playthrough exceeded 25 minutes');
        if (info.stage === 'university') {
          for (const id of ['story.hs.entrance', 'story.hs.lesson', 'story.hs.activity', 'story.hs.sns-profile',
            'story.hs.trip-plan', 'story.hs.trip', 'story.hs.trip-photo', 'story.hs.festival', 'story.hs.festival-materials',
            'story.hs.festival-day', 'story.hs.photo', 'story.hs.career-survey', 'story.hs.study', 'story.hs.career', 'story.hs.career-exam']) {
            assert.equal(info.history.filter(row => row.eventId === id).length, 1, id + ' completed exactly once');
          }
          assert.equal(info.choices['story.hs.activity'], activity);
          assert.equal(info.history.some(row => row.eventId === (mobile ? 'story.hs.free-time' : 'story.hs.club-badminton')), true);
          assert.equal(info.history.some(row => row.eventId === 'story.hs.club-culture'), false, 'Middle-school culture does not override the high-school choice');
          assert.equal(info.choices['story.hs.trip-photo'], mobile ? 'leave' : 'ask');
          assert.equal(info.choices['story.hs.photo'], mobile ? 'friends' : 'public-partial');
          assert.equal(applicationReloaded, true);
          assert.equal(info.routes.length, 1);
          assert.deepEqual(errors, []);
          const result = { device, viewport: await page.viewportSize(), durationMs: Date.now() - started,
            activity, application, stepOrder, choices: info.choices, routes: info.routes, applicationReloaded,
            input: mobile ? 'touch stick and taps' : 'keyboard and clicks', initialFixture: 'high-school start with representative middle-school history', errors };
          record('finished', result); results.push(result);
          await checkpoint('graduated'); finished = true; break;
        }
        if (mode === 'choice') await choose(info);
        else if (info.phase === 'milestone') await c.talk('home.bed', 'home-family-2f');
        else if (info.phase === 'stage') await playStep(info);
        else throw new Error('Unexpected phase in high-school playthrough: ' + JSON.stringify(info));
      }
      assert.equal(finished, true, 'Reached the post-high-school stage through the graduation flow');
    } catch (error) {
      record('failure', { error: String(error), cause: String(error.cause ?? ''), errors });
      await checkpoint('failure').catch(() => {});
      throw error;
    } finally {
      await writeFile(resolve(directory, 'actions.json'), JSON.stringify(actions, null, 2));
      await context.close();
    }
  }
  await writeFile(resolve(root, 'result' + (process.env.SLG_DEVICE ? '-' + process.env.SLG_DEVICE : '') + '.json'), JSON.stringify(results, null, 2) + '\n');
} finally { await browser.close(); }
