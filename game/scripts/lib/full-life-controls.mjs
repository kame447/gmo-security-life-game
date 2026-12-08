import assert from 'node:assert/strict';
import { startWorldDirection } from './world-input.mjs';
import { waitForRouteSnapshot } from './route-snapshot.mjs';

/** Acceptance driver. Browser evaluations only inspect the game; all changes
 * come from ordinary keys, clicks, portals, seats and the game's travel UI. */
export class FullLifeControls {
  constructor(page, record = () => {}, inputOptions = {}) { this.page = page; this.record = record; this.inputOptions = inputOptions; }

  state() {
    return this.page.evaluate(() => ({
      ...window.__slg.game.player, seated: window.__slg.game.seated,
      riding: window.__slg.game.riding, phase: window.__slgStory?.phase,
      stage: window.__slgStory?.stage.id, step: window.__slgStory?.currentStep?.eventId,
      target: window.__slg.game.facingInteraction()?.eventKey,
    }));
  }

  async click(selector) {
    await this.page.locator(selector).click();
    this.record('click', { selector, state: await this.state() });
  }

  async read() {
    const page = this.page;
    for (let count = 0, quiet = 0; count < 1000; count++) {
      if (await page.locator('#story-guide').isVisible()) {
        await this.click('#story-guide .story-guide-primary'); quiet = 0; continue;
      }
      if (await page.locator('#story-cutscene').isVisible()) {
        await this.click('#story-cutscene [data-cutscene-skip]'); quiet = 0; continue;
      }
      if (await page.locator('#life-choice').isVisible()) return 'choice';
      if (await page.locator('#shop-panel').isVisible()) return 'shop';
      if (await page.locator('#train-travel-panel').isVisible()) return 'train';
      if (await page.locator('#office-elevator-panel').isVisible()) return 'elevator';
      if (await page.evaluate(() => !!window.__slg.game.phone.isOpen)) return 'phone';
      const dialog = await page.evaluate(() => {
        const d = window.__slg.game.dialog;
        return d && { speaker: d.speaker, index: d.index, text: d.lines[d.index] };
      });
      if (dialog) {
        this.record('dialog', dialog);
        await page.keyboard.press('KeyZ'); quiet = 0;
      } else if (await page.evaluate(() => !!window.__slgStory?.schoolSequence || !!window.__slgSchoolProcession?.active)) {
        quiet = 0;
      } else if (++quiet >= 5) return 'exploring';
      await page.waitForTimeout(60);
    }
    throw new Error('Dialog did not settle: ' + JSON.stringify(await this.state()));
  }

  async unseat() {
    if (!(await this.state()).seated) return;
    await this.page.locator('#view').focus();
    const release = await startWorldDirection(this.page, 'down', this.inputOptions);
    try { await this.page.waitForFunction(() => !window.__slg.game.seated); }
    finally { await release(); }
    this.record('stand-up', await this.state());
  }

  async walk(target, { run = true } = {}) {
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

  async walkRoute(target, { run = true } = {}) {
    const page = this.page;
    await this.read();
    await this.unseat();
    const start = await this.state();
    const snapshot = (correctionAxis = 'x') => page.evaluate(async ({ target, correctionAxis }) => {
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
      const firstAxis = occupiedStart && points?.[1] ? points[1].x !== from.x ? 'x' : 'y' : correctionAxis;
      return { route: occupiedStart ? points?.slice(1) : points, firstAxis, occupiedStart,
        staticReachable: !!points || !!findPath(area, from, target), from };
    }, { target, correctionAxis });
    const plan = (axis = 'x') => waitForRouteSnapshot(() => snapshot(axis), ms => page.waitForTimeout(ms), {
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
          const release = await startWorldDirection(page, direction, this.inputOptions);
          let result, failure;
          try {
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
          await this.walk(edge.from);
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

  async talk(eventKey, areaId) {
    await this.face(eventKey, areaId);
    await this.page.locator('#view').focus();
    await this.page.keyboard.press('KeyZ');
    this.record('interact', { eventKey, state: await this.state() });
    return this.read();
  }

  async train(destinationArea) {
    const route = await this.page.evaluate(async areaId => {
      const { TRAVEL_STATIONS } = await import('/src/travel/network.ts');
      const { getStationFlow } = await import('/src/world/station-flow.ts');
      const from = TRAVEL_STATIONS.find(s => s.boarding.areaId === window.__slg.game.player.areaId);
      const to = TRAVEL_STATIONS.find(s => s.arrival.areaId === areaId), flow = getStationFlow(from.id);
      return { from: from.id, to: to.id, areaId: from.boarding.areaId,
        machine: flow.machine.interaction.eventKey, gate: flow.gate.eventKey };
    }, destinationArea);
    await this.talk(route.machine, route.areaId);
    await this.click(`#train-travel-panel [data-action="select"][data-station-id="${route.to}"]`);
    await this.click('#train-travel-panel [data-action="confirm"]');
    await this.click('#train-travel-panel [data-action="back"]');
    await this.talk(route.gate, route.areaId);
    if (await this.page.locator('#train-travel-panel [data-action="select"]').count()) {
      await this.click(`#train-travel-panel [data-action="select"][data-station-id="${route.to}"]`);
    }
    await this.click('#train-travel-panel [data-action="confirm"]');
    await this.page.waitForFunction(id => window.__slg.game.player.areaId === id &&
      !document.querySelector('#stage').classList.contains('travel-open'), destinationArea, { timeout: 45000 });
    this.record('train', { ...route, state: await this.state() });
    await this.read();
  }

  async elevator(destinationArea) {
    const floor = Number(destinationArea.replace('office-elevator-', ''));
    assert.ok(floor >= 1 && floor <= 12, 'A real office lift destination');
    assert.equal(await this.talk('office.elevator.panel'), 'elevator');
    await this.click(`#office-elevator-panel [data-floor="${floor}"]`);
    await this.page.waitForFunction(id => window.__slg.game.player.areaId === id &&
      document.querySelector('#office-elevator-panel').hidden, destinationArea);
    this.record('elevator', { floor, state: await this.state() });
    await this.read();
  }

  async openPhone(app) {
    await this.read();
    if (!(await this.page.evaluate(() => window.__slg.game.phone.isOpen))) await this.click('#btn-phone');
    if (await this.page.locator('[data-pin-later]').isVisible()) await this.click('[data-pin-later]');
    const icon = this.page.locator(`[data-app="${app}"]`);
    if (!await icon.isVisible()) await this.click('#phone-home');
    await this.click(`[data-app="${app}"]`);
  }

  async closePhone() { await this.click('#phone-close'); return this.read(); }

  async web(address) {
    await this.openPhone('web');
    for (let back = 0; back < 20 && !await this.page.locator('.phone-web-input').isVisible(); back++) await this.click('#phone-back');
    await this.page.locator('.phone-web-input').fill(address);
    await this.page.locator('.phone-web-input').press('Enter');
    await this.click(`[data-web-result="${address}"]`);
    await this.page.waitForFunction(address => window.__slg.game.phone.webView.kind === 'page' &&
      window.__slg.game.phone.webView.page?.address === address, address);
    this.record('web', { address });
    await this.closePhone();
  }
}
