import assert from 'node:assert/strict';
import { pressWorldDirection } from './world-input.mjs';

/** Keep real key input active through a scheduled rail closure. */
export async function gameWaypointWaiter(page) {
  const rules = await page.evaluateHandle(async () => {
    const { canTakeCrossingStep, crossingState, getCrossings } = await import('/src/town-train/crossings.ts');
    const { crossingTime } = await import('/src/town-train/crossing-clock.ts');
    const { TOWN_TRAIN_PROTOTYPE } = await import('/src/town-train/config.ts');
    const { MAX_ACCUMULATED } = await import('/src/app/loop.ts');
    return {
      timeout: (TOWN_TRAIN_PROTOTYPE.intervalSeconds + 8) * 1000,
      frameCap: MAX_ACCUMULATED * 1000,
      blocked(game, axis, sign) {
        const time = crossingTime();
        const from = game.player;
        const next = { ...from, [axis]: from[axis] + sign * 2 };
        return time !== null && getCrossings(game.area).some(crossing =>
          !canTakeCrossingStep(crossing, { blocked: true }, from, next) &&
          crossingState(game.area, crossing, time).blocked);
      },
    };
  });
  const timeout = await rules.evaluate(rules => rules.timeout);

  return {
    wait(axis, value, sign, areaId, tolerance) {
      return page.waitForFunction(({ rules, step }) => {
        const { game } = window.__slg, player = game.player;
        const progress = (player[step.axis] - step.value) * step.sign;
        if (player.areaId !== step.areaId || progress >= -step.tolerance) return true;

        const now = performance.now();
        const interval = Math.min(now - (step.lastFrame ?? now), rules.frameCap);
        step.lastFrame = now;
        if (progress > step.best) {
          step.best = progress;
          step.stalled = 0;
        } else if (rules.blocked(game, step.axis, step.sign)) {
          step.stalled = 0;
        } else {
          step.stalled += interval;
        }
        if (step.stalled < 4000) return false;
        throw new Error(`Walking stalled at ${player.areaId} (${player.x}, ${player.y}) towards ${step.axis}=${step.value}`);
      }, { rules, step: { axis, value, sign, areaId, tolerance, best: -Infinity, lastFrame: null, stalled: 0 } },
      { polling: 'raf', timeout });
    },
    dispose: () => rules.dispose(),
  };
}

/** Route planning for the browser tests only. Real keys, collisions and portals
 * remain in charge of player movement. Prefer crossing the active traffic scene
 * at the zebra crossing, not walking lengthwise between solid cars. */
export async function walkGameTo(page, target) {
  const startArea = await page.evaluate(() => window.__slg.game.player.areaId);
  const route = await page.evaluate(async target => {
    const { findPath } = await import('/src/world/index.ts');
    const { ROAD_SCENE } = await import('/src/world/ambient-life.ts');
    const game = window.__slg.game, area = game.area;
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    if (area.def.id !== 'town-main') return findPath(area, from, target);
    const solid = area.solid.slice();
    const north = Math.min(...ROAD_SCENE.lanes.map(lane => lane.row));
    const south = Math.max(...ROAD_SCENE.lanes.map(lane => lane.row));
    for (let y = north; y <= south; y++) for (let x = 0; x < area.width; x++) {
      if ((x < ROAD_SCENE.crossingWest || x > ROAD_SCENE.crossingEast) &&
          !(x === from.x && y === from.y) && !(x === target.x && y === target.y)) solid[y * area.width + x] = 1;
    }
    return findPath({ ...area, solid }, from, target) ?? findPath(area, from, target);
  }, target);
  assert.ok(route, 'No walking route to ' + JSON.stringify(target));
  for (const tile of route) for (const axis of ['x', 'y']) {
    const value = tile[axis] * 16 + (axis === 'x' ? 8 : 14);
    let reached = false;
    for (let step = 0; step < 100; step++) {
      const player = await page.evaluate(() => ({ ...window.__slg.game.player }));
      if (player.areaId !== startArea) {
        await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
        return;
      }
      const delta = value - player[axis];
      if (Math.abs(delta) <= 2) { reached = true; break; }
      const key = axis === 'x' ? (delta > 0 ? 'ArrowRight' : 'ArrowLeft') : (delta > 0 ? 'ArrowDown' : 'ArrowUp');
      // Short, feedback-controlled input avoids overshoot on a slow CI runner.
      await pressWorldDirection(page, key, Math.min(65, Math.max(16, (Math.abs(delta) - 1) / 72 * 1000)));
    }
    assert.ok(reached, 'Game walk stalled: ' + JSON.stringify({ tile, axis, target, player: await page.evaluate(() => window.__slg.game.player) }));
  }
  const player = await page.evaluate(() => ({ ...window.__slg.game.player }));
  assert.equal(Math.floor(player.x / 16), target.x);
  assert.equal(Math.floor((player.y - 4) / 16), target.y);
}
