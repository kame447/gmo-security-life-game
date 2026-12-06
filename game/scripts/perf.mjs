import { gameplayUrl } from './lib/gameplay-url.mjs';
import { startWorldDirection } from './lib/world-input.mjs';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SourceMap } from 'node:module';
import { cpus, platform, release } from 'node:os';

const UNMEASURED = '未計測';
const SPEED = { walk: 72, run: 128 };
const KEYS = { arrows: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' },
  wasd: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' } };

export function statistics(values) {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const q = p => a[Math.min(a.length - 1, Math.ceil(a.length * p) - 1)];
  return { count: a.length, mean: a.reduce((s, x) => s + x, 0) / a.length,
    median: q(0.5), p95: q(0.95), p99: q(0.99), max: a.at(-1) };
}

export function inspectFrames(frames, areas, view) {
  const violations = {}, examples = {};
  let overTileFrames = 0, stopped = 0, blockedFrames = 0;
  const add = (kind, sample) => {
    violations[kind] = (violations[kind] ?? 0) + 1;
    (examples[kind] ??= []);
    if (examples[kind].length < 5) examples[kind].push(sample);
  };
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i], p = frames[i - 1];
    const currentView = { viewW: f.viewW ?? view.viewW, viewH: f.viewH ?? view.viewH, zoom: f.zoom ?? view.zoom };
    if (![f.camX, f.camY, currentView.viewW, currentView.viewH, currentView.zoom].every(Number.isInteger)) add('nonIntegerCamera', f);
    if ((f.chunksCached ?? 0) > 24) add('cacheLimit', f);
    if (!p || p.areaId !== f.areaId) { stopped = 0; continue; }
    const dx = f.px - p.px, dy = f.py - p.py;
    const distance = Math.hypot(dx, dy), expected = (f.run ? SPEED.run : SPEED.walk) * f.dt;
    const area = areas[f.areaId];
    const direction = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[f.dir];
    let blocked = false;
    if (area && direction) {
      const nx = f.px + direction[0], ny = f.py + direction[1];
      for (let y = Math.floor((ny - 8) / 16); y <= Math.ceil(ny / 16) - 1; y++) {
        for (let x = Math.floor((nx - 5) / 16); x <= Math.ceil((nx + 5) / 16) - 1; x++) {
          if (x < 0 || y < 0 || x >= area.width || y >= area.height || area.solid?.[y * area.width + x]) blocked = true;
        }
      }
    }
    if (blocked && distance + 1.5 < expected) blockedFrames++;
    if (distance > 16) overTileFrames++;
    if (f.dir && distance > expected + 1.5) add('movementExceedsProcessedTime', { i, distance, expected, frame: f });
    if (f.dir && f.dt > 0 && !blocked && Math.abs(distance - expected) > 1.5) add('movementDistanceMismatch', { i, distance, expected, frame: f });
    if (f.dir && f.dt > 0) {
      stopped = !blocked && distance < 0.001 ? stopped + 1 : 0;
      if (stopped >= 2) add('heldInputStopped', { i, frame: f });
    } else if (!f.dir) stopped = 0;
    if (!area) { add('unknownArea', f); continue; }
    const isometric = f.projection === 'isometric';
    if (isometric && ![f.projectedX, f.projectedY, p.projectedX, p.projectedY].every(Number.isFinite)) {
      add('missingProjectionSample', f); continue;
    }
    const sameView = f.projection === p.projection && currentView.viewW === (p.viewW ?? view.viewW)
      && currentView.viewH === (p.viewH ?? view.viewH) && currentView.zoom === (p.zoom ?? view.zoom);
    for (const [coord, screen, camera, size, viewport, offset, min, anchor] of [
      [isometric ? 'projectedX' : 'px', 'screenPx', 'camX', area.width * 16, f.cameraViewW ?? currentView.viewW, 0, 0, 0.5],
      [isometric ? 'projectedY' : 'py', 'screenPy', 'camY', area.height * 16, f.cameraViewH ?? currentView.viewH, 8, -(area.northOverhang ?? 0), 0.58],
    ]) {
      const max = size - viewport, delta = f[coord] - p[coord];
      const following = sameView && (isometric || (max > min && f[camera] > min && f[camera] < max && p[camera] > min && p[camera] < max));
      if (following && Math.abs((f[camera] - p[camera]) - delta) > 1.000001) add('cameraDiscontinuity', { i, coord, before: p, after: f });
      if (following && f.dir === p.dir && f.run === p.run && f.dir && f.moving && p.moving) {
        const previousPixel = p[screen] ?? Math.round(p[coord]) - p[camera];
        const pixel = f[screen] ?? Math.round(f[coord]) - f[camera];
        if (pixel !== previousPixel) add('renderedPlayerJitter', { i, coord, previousPixel, pixel,
          rawBefore: p[coord] - p[camera], rawAfter: f[coord] - f[camera] });
      }
      // Also check clamped/centered positions against the renderer's public rule.
      const expectedCamera = isometric ? Math.round(f[coord]) - Math.floor(viewport * anchor)
        : size - min <= viewport ? Math.min(min, area.kind === 'indoor' ? Math.floor((size - viewport) / 2) : Math.round((size - viewport) / 2))
          : Math.max(min, Math.min(max, Math.round(f[coord] - offset) - Math.floor(viewport / 2)));
      if (f[camera] !== expectedCamera) add('cameraPosition', { i, coord, expectedCamera, actual: f[camera] });
    }
  }
  return { count: Object.values(violations).reduce((s, n) => s + n, 0), violations, examples, overTileFrames, blockedFrames };
}

function summarize(frames, refreshMs) {
  const intervals = frames.map(f => f.interval).filter(n => n > 0);
  const fraction = threshold => intervals.length ? intervals.filter(n => n > threshold).length / intervals.length : null;
  const timingKeys = [...new Set(frames.flatMap(f => Object.keys(f.timings ?? {})))];
  return { frames: frames.length, intervalMs: statistics(intervals), over33_4Ratio: fraction(33.4),
    overRefresh1_5Ratio: refreshMs ? fraction(refreshMs * 1.5) : null,
    updateMs: statistics(frames.map(f => f.updateMs)), drawMs: statistics(frames.map(f => f.drawMs)),
    steps: statistics(frames.map(f => f.steps)), droppedMs: frames.reduce((s, f) => s + (f.droppedMs ?? 0), 0),
    bakedDrawMs: statistics(frames.filter(f => f.chunksBakedThisFrame > 0).map(f => f.drawMs)),
    steadyDrawMs: statistics(frames.filter(f => f.chunksBakedThisFrame === 0).map(f => f.drawMs)),
    drawBreakdownMs: Object.fromEntries(timingKeys.map(k => [k, statistics(frames.map(f => f.timings?.[k]))])),
    longFrameLowCpuCount: frames.filter(f => f.interval > 33.4 && f.updateMs + f.drawMs < f.interval * 0.1).length };
}

async function measureMode(config, mode) {
  const args = mode === 'uncapped' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [];
  const browser = await chromium.launch({ headless: true, args,
    ...(config.executable ? { executablePath: config.executable } : config.channel === 'chrome' ? { channel: 'chrome' } : {}) });
  const result = { mode, environment: null, scenarios: [], errors: [] };
  try {
    const discovery = await browser.newPage({ viewport: config.viewport, deviceScaleFactor: config.dpr });
    await discovery.goto(gameplayUrl(config.url));
    await discovery.waitForFunction(() => !!window.__slg?.frames);
    const data = await discovery.evaluate(async () => {
      const [{ PERF_ROUTES }, { LANDMARKS }, { IndoorOcclusion }] = await Promise.all([
        import('/tests/fixtures/perf-routes.ts'), import('/src/world/index.ts'), import('/src/render/indoor-occlusion.ts')]);
      const g = window.__slg.game;
      const c = document.createElement('canvas'), gl = c.getContext('webgl');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      return { routes: PERF_ROUTES, landmarks: LANDMARKS, variantId: g.world.variant.id,
        areas: Object.fromEntries([...g.world.areas].map(([id, a]) => [id, { width: a.width, height: a.height,
          kind: a.def.kind, northOverhang: a.def.kind === 'indoor' ? new IndoorOcclusion(a).northOverhang : 0, solid: Array.from(a.solid) }])),
        environment: { userAgent: navigator.userAgent, devicePixelRatio,
          webglRenderer: gl ? gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : null } };
    });
    const idleIntervals = await discovery.evaluate(() => new Promise(resolve => {
      const values = []; let first, previous;
      function tick(t) {
        first ??= t;
        if (previous !== undefined) values.push(t - previous);
        previous = t;
        if (t - first >= 2000) resolve(values); else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }));
    const refresh = statistics(idleIntervals);
    result.environment = { ...data.environment, browserVersion: browser.version(), channel: config.channel,
      executable: config.executable ?? null, headlessKind: config.executable ? 'custom executable headless' : config.channel === 'chrome' ? 'Chrome new headless' : 'Chromium headless shell',
      args, viewport: config.viewport, machine: config.machine, idleIntervalMs: refresh,
      estimatedRefreshIntervalMs: refresh?.median ?? null, artifactsEnabled: !!config.out,
      note: 'Headless rAF cadence and video/screenshot overhead do not measure display-vsync experience.' };
    await discovery.close();
    const scenarios = Object.entries(data.routes).map(([id, route], index) => ({ id, ...route,
      run: index % 2 === 1, keys: index % 2 ? 'wasd' : 'arrows', type: 'route' }));
    for (const run of [false, true]) scenarios.push({ id: run ? 'speed-run' : 'speed-walk',
      points: [data.routes.straightRoad.points[0]], type: 'speed', run, keys: run ? 'wasd' : 'arrows' });
    for (const [id, landmark, areaId] of [
      ['home-transition', 'homeFront', 'home-family-interior'],
      ['school-transition', 'schoolDoorFront', 'school-corridor-1f'],
      ['konbini-transition', 'konbiniDoorFront', 'shop-konbini-interior'],
    ]) scenarios.push({ id, points: [data.landmarks[landmark]], areaId, type: 'transition', run: false, keys: 'arrows' });

    for (const scenario of scenarios) {
      const artifactDir = config.out ? join(config.out, mode, scenario.id) : null;
      if (artifactDir) await mkdir(artifactDir, { recursive: true });
      const context = await browser.newContext({ viewport: config.viewport, deviceScaleFactor: config.dpr,
        ...(artifactDir ? { recordVideo: { dir: artifactDir, size: config.viewport } } : {}) });
      // Reproducible save fixture positions only the initial state; all measured movement uses keyboard events.
      const first = scenario.points[0];
      const seed = { v: 1, variantId: data.variantId, areaId: 'town-main', x: first.x * 16 + 8, y: first.y * 16 + 14, facing: 'down' };
      await context.addInitScript(save => localStorage.setItem('slg-map-save-v1', JSON.stringify(save)), seed);
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(String(e)));
      let samples = [], timingSamples = [], heldDirection = null, releaseHeld = null;
      let scenarioError = null, speed = null, view = null;
      let captureTask = Promise.resolve([]);
      const state = () => page.evaluate(() => ({ ...window.__slg.game.player }));
      const heldKeys = new Map();
      const aliases = Object.fromEntries(Object.keys(KEYS.arrows).map(dir => [KEYS.arrows[dir], KEYS[scenario.keys][dir]]));
      const inputPage = { evaluate: page.evaluate.bind(page), keyboard: {
        async down(arrow) {
          const key = aliases[arrow], count = heldKeys.get(key) ?? 0;
          if (!count) await page.keyboard.down(key);
          heldKeys.set(key, count + 1);
        },
        async up(arrow) {
          const key = aliases[arrow], count = heldKeys.get(key) ?? 0;
          if (count <= 1) { await page.keyboard.up(key); heldKeys.delete(key); }
          else heldKeys.set(key, count - 1);
        },
      } };
      async function switchDirection(direction) {
        if (heldDirection === direction) return;
        // Keep shared chord keys down through a turn, including an outdoor/indoor transition.
        const releasePrevious = releaseHeld;
        releaseHeld = direction ? await startWorldDirection(inputPage, direction) : null;
        heldDirection = direction;
        await releasePrevious?.();
      }
      async function travel(target) {
        const path = await page.evaluate(async target => {
          const { findPath } = await import('/src/world/index.ts');
          const g = window.__slg.game;
          return findPath(g.area, { x: Math.floor(g.player.x / 16), y: Math.floor((g.player.y - 4) / 16) }, target);
        }, target);
        if (!path) throw new Error(`No route to ${JSON.stringify(target)}`);
        const corners = path.filter((p, i) => i === path.length - 1 || (i > 0 &&
          (p.x - path[i - 1].x !== path[i + 1].x - p.x || p.y - path[i - 1].y !== path[i + 1].y - p.y)));
        for (const corner of corners) {
          for (const axis of ['x', 'y']) {
            const goal = corner[axis] * 16 + (axis === 'x' ? 8 : 14);
            for (let correction = 0; correction < 6; correction++) {
              const p = await state(), delta = goal - p[axis];
              const tileCoordinate = axis === 'x' ? Math.floor(p.x / 16) : Math.floor((p.y - 4) / 16);
              if (Math.abs(delta) <= 2.5 || tileCoordinate === corner[axis]) break;
              const dir = axis === 'x' ? delta > 0 ? 'right' : 'left' : delta > 0 ? 'down' : 'up';
              const running = scenario.run && Math.abs(delta) > 32;
              if (running) await page.keyboard.down('Shift'); else await page.keyboard.up('Shift');
              await switchDirection(dir);
              await page.waitForFunction(({ axis, goal, sign, near }) =>
                (goal - window.__slg.game.player[axis]) * sign <= near,
              { axis, goal, sign: Math.sign(delta), near: running ? 24 : 1.5 }, { polling: 'raf', timeout: 30000 });
              await switchDirection(null);
              await page.keyboard.up('Shift');
            }
            const arrived = await state();
            const tileCoordinate = axis === 'x' ? Math.floor(arrived.x / 16) : Math.floor((arrived.y - 4) / 16);
            if (tileCoordinate !== corner[axis]) throw new Error(`Navigation did not reach ${axis} tile ${corner[axis]} (pixel ${arrived[axis]})`);
          }
        }
      }
      try {
        await page.goto(gameplayUrl(config.url));
        await page.waitForFunction(() => !!window.__slg?.frames && typeof window.__slg.game.update === 'function');
        await page.locator('#view').focus();
        view = await page.evaluate(async () => {
          const { projectWorld } = await import('/src/core/projection.ts');
          const { game, renderer } = window.__slg;
          const canvas = document.querySelector('#view');
          const xScale = canvas.width / canvas.clientWidth, yScale = canvas.height / canvas.clientHeight;
          if (game.player.areaId !== 'town-main') throw new Error('Invalid performance fixture');
          renderer.measureTimings = true;
          window.__perfDrawSamples = [];
          const draw = renderer.draw.bind(renderer);
          renderer.draw = (...args) => {
            draw(...args);
            const { projection, viewW, viewH, zoom, chunksCached } = renderer.stats;
            const point = projection === 'isometric' ? projectWorld(game.player.x, game.player.y) : game.player;
            const screen = renderer.areaToScreen(game.player.x, game.player.y);
            window.__perfDrawSamples.push({ t: performance.now(), timings: { ...renderer.stats.timings },
              projection, viewW, viewH, zoom, chunksCached, projectedX: point.x, projectedY: point.y,
              cameraViewW: renderer.stats.indoor ? Math.floor(canvas.width / zoom) : viewW,
              cameraViewH: renderer.stats.indoor ? Math.floor(canvas.height / zoom) : viewH,
              screenPx: Math.round(screen.x * xScale / zoom), screenPy: Math.round(screen.y * yScale / zoom) });
          };
          window.__slg.frames.start();
          return { viewW: renderer.stats.viewW, viewH: renderer.stats.viewH, zoom: renderer.stats.zoom };
        });
        if (artifactDir) captureTask = (async () => {
          const captures = [], start = Date.now();
          for (let i = 0; i < 10; i++) {
            const delay = start + i * 120 - Date.now();
            if (delay > 0) await new Promise(r => setTimeout(r, delay));
            const file = join(artifactDir, `frame-${String(i).padStart(2, '0')}.png`);
            await page.screenshot({ path: file });
            captures.push({ file, elapsedMs: Date.now() - start, targetElapsedMs: i * 120 });
          }
          return captures;
        })().catch(error => { scenarioError ??= String(error); return []; });
        if (scenario.type === 'route') {
          for (const target of scenario.points.slice(1)) await travel(target);
        } else if (scenario.type === 'speed') {
          // Audit wall-clock speed on an unobstructed road, independent of navigation tolerance.
          if (scenario.run) await page.keyboard.down('Shift');
          const before = await page.evaluate(() => ({ t: performance.now(), ...window.__slg.game.player }));
          await switchDirection('right');
          await page.waitForTimeout(4500);
          await switchDirection(null);
          await page.keyboard.up('Shift');
          const after = await page.evaluate(() => ({ t: performance.now(), ...window.__slg.game.player }));
          const seconds = (after.t - before.t) / 1000;
          const measured = Math.hypot(after.x - before.x, after.y - before.y) / seconds;
          const expected = scenario.run ? SPEED.run : SPEED.walk;
          speed = { wallSeconds: seconds, distancePx: Math.hypot(after.x - before.x, after.y - before.y),
            measuredPxPerSecond: measured, expectedPxPerSecond: expected, relativeError: (measured - expected) / expected,
            candidateTolerance: 0.05, pass: Math.abs(measured - expected) / expected <= 0.05 };
          if (after.areaId !== before.areaId) throw new Error('Speed audit crossed an area boundary');
        } else {
          await switchDirection('up');
          await page.waitForFunction(id => window.__slg.game.player.areaId === id, scenario.areaId, { polling: 'raf', timeout: 15000 });
          // Switch direction before releasing the previous key, keeping actual input held.
          await switchDirection('down');
          await page.waitForFunction(() => window.__slg.game.player.areaId === 'town-main', null, { polling: 'raf', timeout: 15000 });
          await switchDirection(null);
        }
      } catch (error) { scenarioError = String(error); }
      finally {
        await switchDirection(null).catch(() => {});
        await page.keyboard.up('Shift').catch(() => {});
        await captureTask.catch(e => { scenarioError ??= String(e); });
        const recorded = await page.evaluate(() => ({ frames: window.__slg.frames.stop(), draws: window.__perfDrawSamples })).catch(() => null);
        if (recorded) { samples = recorded.frames; timingSamples = recorded.draws; }
        // Draw and FrameSample are recorded in the same frame, in identical order.
        samples.forEach((f, i) => {
          const draw = timingSamples[i];
          if (draw) { const { t, ...sample } = draw; Object.assign(f, sample); }
        });
        // Do not replace the authoritative rAF timestamp with the timing wrapper's wall timestamp.
        const continuity = view ? inspectFrames(samples, data.areas, view) : { count: 1, violations: { unmeasured: 1 } };
        const report = { id: scenario.id, type: scenario.type, input: { keys: scenario.keys, run: scenario.run },
          error: scenarioError, pageErrors, speed, continuity, stats: summarize(samples, refresh?.median),
          artifacts: { video: artifactDir ? await page.video()?.path() : null,
            screenshots: artifactDir ? await captureTask.catch(() => []) : UNMEASURED }, frames: samples };
        report.status = scenarioError || pageErrors.length || continuity.count || speed?.pass === false ? 'FAIL'
          : report.stats.overRefresh1_5Ratio > 0.05 || continuity.overTileFrames > 0 || continuity.blockedFrames > 0 ? 'WARN' : 'PASS';
        result.scenarios.push(report);
        await context.close();
        if (artifactDir) await writeFile(join(artifactDir, 'scenario-result.json'), JSON.stringify(report, null, 2));
        console.log(`${mode} ${scenario.id}: ${report.status}, frames=${samples.length}, continuity=${continuity.count}`);
        if (report.status === 'FAIL') console.log(`FAIL-DETAIL ${mode} ${scenario.id} ${JSON.stringify({ error: scenarioError, pageErrors, violations: continuity.violations, examples: continuity.examples, speed })}`);
      }
    }
  } catch (error) { result.errors.push(String(error)); }
  finally { await browser.close(); }
  return result;
}

function showSummary(result) {
  const modes = result.modes;
  console.log(`SUMMARY environment machine=${result.config.machine || UNMEASURED} viewport=${result.config.viewport.width}x${result.config.viewport.height} dpr=${result.config.dpr} channel=${result.config.channel}`);
  for (const mode of modes) {
    const f = mode.scenarios.flatMap(s => s.frames);
    const s = summarize(f, mode.environment?.estimatedRefreshIntervalMs);
    const n = value => Number.isFinite(value) ? value.toFixed(2) : UNMEASURED;
    const i = s.intervalMs;
    const violations = mode.scenarios.reduce((sum, r) => sum + r.continuity.count, 0);
    const status = mode.errors.length || mode.scenarios.some(r => r.status === 'FAIL') ? 'FAIL'
      : mode.scenarios.some(r => r.status === 'WARN') ? 'WARN' : 'PASS';
    console.log(`SUMMARY ${mode.mode} ${status} interval ms avg/median/p95/p99/max=${[i?.mean, i?.median, i?.p95, i?.p99, i?.max].map(n).join('/')} over33.4=${n(s.over33_4Ratio === null ? null : s.over33_4Ratio * 100)}% idleMedian=${n(mode.environment?.estimatedRefreshIntervalMs)}`);
    console.log(`SUMMARY ${mode.mode} update median/p95/max=${[s.updateMs?.median, s.updateMs?.p95, s.updateMs?.max].map(n).join('/')} draw=${[s.drawMs?.median, s.drawMs?.p95, s.drawMs?.max].map(n).join('/')} steps median=${n(s.steps?.median)} droppedMs=${n(s.droppedMs)} lowCpuLongFrames=${s.longFrameLowCpuCount}`);
    console.log(`SUMMARY ${mode.mode} wallSpeed walk/run=${mode.scenarios.filter(r => r.speed).map(r => `${n(r.speed.measuredPxPerSecond)}/${r.speed.expectedPxPerSecond}(${r.speed.pass ? 'PASS' : 'FAIL'})`).join(' ')} continuity=${violations} over16pxWarnings=${mode.scenarios.reduce((sum, r) => sum + (r.continuity.overTileFrames ?? 0), 0)} wallContactFrames=${mode.scenarios.reduce((sum, r) => sum + (r.continuity.blockedFrames ?? 0), 0)}`);
    for (const error of mode.errors) console.log(`SUMMARY ${mode.mode} FAIL ${error.split('\n')[0]}`);
  }
  console.log('SUMMARY thresholds are candidates: wall speed ±5%, p95 <= idle interval ×1.5, continuity=0; frame time alone only warns. Display-vsync experience is unmeasured.');
}

export async function main() {
  const viewportMatch = /^(\d+)x(\d+)$/.exec(process.env.SLG_VIEWPORT ?? '1280x800');
  if (!viewportMatch) throw new Error('SLG_VIEWPORT must be WIDTHxHEIGHT');
  const config = { url: process.env.SLG_URL ?? 'http://127.0.0.1:5173',
    viewport: { width: Number(viewportMatch[1]), height: Number(viewportMatch[2]) }, dpr: Number(process.env.SLG_DPR ?? 1),
    channel: process.env.SLG_CHANNEL ?? 'chromium', executable: process.env.SLG_EXECUTABLE || undefined,
    machine: process.env.SLG_MACHINE ?? UNMEASURED, out: process.env.SLG_OUT ? resolve(process.env.SLG_OUT) : null };
  if (!['chromium', 'chrome'].includes(config.channel) || !Number.isFinite(config.dpr) || config.dpr <= 0) throw new Error('Invalid channel/DPR');
  const result = { config, startedAt: new Date().toISOString(), modes: [] };
  for (const mode of ['default', 'uncapped']) {
    try { result.modes.push(await measureMode(config, mode)); }
    catch (error) { result.modes.push({ mode, environment: null, scenarios: [], errors: [String(error)] }); }
  }
  showSummary(result);
  if (config.out) {
    await mkdir(config.out, { recursive: true });
    await writeFile(join(config.out, 'perf-result.json'), JSON.stringify(result, null, 2));
  }
  if (result.modes.some(m => m.errors.length || m.scenarios.some(r => r.status === 'FAIL'))) process.exitCode = 1;
  return result;
}

const RUNTIME_DEVICES = [
  { id: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, cpuRate: 1 },
  { id: 'mobile', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, cpuRate: 4, hasTouch: true, isMobile: true },
];
const RUNTIME_SCENES = [
  { id: 'town', tile: [51, 37], direction: 'right' },
  { id: 'station', direction: 'up', destination: 'station-main-interior' },
  { id: 'store', direction: 'up', destination: 'shop-konbini-interior' },
  { id: 'phone', tile: [35, 32], button: '#btn-phone' },
  { id: 'editor', button: '#zoom-in' },
];

async function runtimeAction(page, cdp, touch, { direction, button, destination, editor = false }) {
  const selector = button ?? (touch ? '#touch-stick' : '#view');
  const target = page.locator(selector);
  if (!touch && !button) await target.focus();
  await page.evaluate(({ selector, eventType, destination, editor, button }) => {
    const player = window.__slg?.game.player;
    const start = player && { x: player.x, y: player.y };
    const zoom = window.__worldEditor?.camera.zoom;
    window.__runtimeInput = new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error(`No response to ${eventType} on ${selector}`)), 5000);
      let pointerAt = null;
      function pointerDown(event) {
        if (event.isTrusted && event.target.closest?.(selector)) pointerAt = event.timeStamp;
      }
      function input(event) {
        if (!event.isTrusted || !event.target.closest?.(selector)) return;
        window.removeEventListener(eventType, input, true);
        window.removeEventListener('pointerdown', pointerDown, true);
        const eventAtMs = event.timeStamp;
        const queueMs = performance.now() - eventAtMs;
        const pointerToEventMs = pointerAt === null ? null : eventAtMs - pointerAt;
        let inputMs;
        function frame() {
          const current = window.__slg?.game.player;
          const changed = editor ? window.__worldEditor.camera.zoom !== zoom
            : button ? !document.querySelector('#phone-overlay').hidden
              : current.x !== start.x || current.y !== start.y;
          if (changed) inputMs ??= performance.now() - event.timeStamp;
          if (inputMs !== undefined && (!destination || (current.areaId === destination && !window.__slg.renderer.stats.fading))) {
            clearTimeout(deadline);
            resolve({ inputMs, eventAtMs, queueMs, pointerToEventMs,
              transitionMs: destination || button ? performance.now() - eventAtMs : null });
          } else if (performance.now() - event.timeStamp < 5000) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }
      if (button) window.addEventListener('pointerdown', pointerDown, true);
      window.addEventListener(eventType, input, true);
    });
    // The driver awaits the promise after dispatch. Suppress early unhandled-rejection events.
    window.__runtimeInput.catch(() => {});
  }, { selector, eventType: button ? 'click' : touch ? 'pointerdown' : 'keydown', destination, editor, button });

  if (button) {
    await (touch ? target.tap() : target.click());
    return page.evaluate(() => window.__runtimeInput);
  }
  const release = await startWorldDirection(page, direction, { touch, editor, cdp });
  try { return await page.evaluate(() => window.__runtimeInput); }
  finally { await release(); }
}

async function runtimeProfileSummary(profile) {
  const nodes = new Map(profile.nodes.map(node => [node.id, node]));
  const parents = new Map(profile.nodes.flatMap(node => (node.children ?? []).map(id => [id, node.id])));
  const maps = new Map();
  const counts = new Map();
  for (const [index, id] of profile.samples.entries()) {
    if (nodes.get(id)?.callFrame.functionName === '(idle)') continue;
    const ms = profile.timeDeltas[index] / 1000;
    for (let nodeId = id; nodeId !== undefined; nodeId = parents.get(nodeId)) {
      const { callFrame: frame } = nodes.get(nodeId);
      if (frame.functionName === '(root)') continue;
      const key = JSON.stringify(frame);
      const count = counts.get(key) ?? { frame, selfMs: 0, totalMs: 0 };
      if (nodeId === id) count.selfMs += ms;
      count.totalMs += ms;
      counts.set(key, count);
    }
  }
  async function annotate({ frame, selfMs, totalMs }) {
    if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/.*\.js$/.test(frame.url) && !maps.has(frame.url)) {
      const response = await fetch(`${frame.url}.map`);
      maps.set(frame.url, response.ok && response.headers.get('content-type')?.includes('json') ? new SourceMap(await response.json()) : null);
    }
    const entry = maps.get(frame.url)?.findEntry(frame.lineNumber, frame.columnNumber);
    const source = entry?.originalSource ?? frame.url;
    const line = (entry?.originalLine ?? frame.lineNumber) + 1;
    return { name: entry?.name ?? frame.functionName, source, line, selfMs, totalMs };
  }
  const functions = [...counts.values()];
  const top = (field) => functions.toSorted((a, b) => b[field] - a[field]).slice(0, 15);
  const self = [], total = [];
  for (const count of top('selfMs')) self.push(await annotate(count));
  for (const count of top('totalMs')) total.push(await annotate(count));
  return { self, total };
}

async function runtimeScene(browser, url, device, scene, profileEnabled, profileDir) {
  const { id: deviceId, cpuRate, ...emulation } = device;
  const editor = scene.id === 'editor';
  const storageState = scene.tile && { cookies: [], origins: [{ origin: new URL(url).origin, localStorage: [
    { name: 'slg-map-save-v1', value: JSON.stringify({ v: 1, variantId: 'childhood', areaId: 'town-main',
      x: scene.tile[0] * 16 + 8, y: scene.tile[1] * 16 + 14, facing: 'up' }) },
  ] }] };
  const context = await browser.newContext({ ...emulation, storageState, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    await page.addInitScript(editor => {
      const app = () => editor ? window.__worldEditor : window.__slg;
      window.__runtimeReady = new Promise(resolve => {
        function frame() {
          if (app()?.renderer.stats.chunksDrawn > 0) resolve(performance.now());
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }, editor);
    if (profileEnabled) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
      await cdp.send('Profiler.start');
    }
    async function finishProfile(phase) {
      const { profile } = await cdp.send('Profiler.stop');
      if (profileDir) await writeFile(join(profileDir, `${deviceId}-${scene.id}-${phase}.cpuprofile`), JSON.stringify(profile));
      return runtimeProfileSummary(profile);
    }
    await page.goto(editor ? new URL('world-editor.html', url).href : gameplayUrl(url), { waitUntil: 'commit' });
    await page.waitForFunction(editor => (editor ? window.__worldEditor : window.__slg)?.renderer.stats.chunksDrawn > 0, editor);
    const startupMs = await page.evaluate(() => window.__runtimeReady);
    const startupProfile = profileEnabled ? await finishProfile('startup') : null;
    const state = await page.evaluate(() => {
      const game = window.__slg?.game;
      return game && { area: game.player.areaId, x: Math.floor(game.player.x / 16), y: Math.floor(game.player.y / 16),
        cars: game.ambientLife.cars.length, walkers: game.ambientLife.walkers.length + game.ambientLife.journeys.walkers.length };
    });
    if (scene.tile && (state?.area !== 'town-main' || state.x !== scene.tile[0] || state.y !== scene.tile[1])) throw new Error('Runtime save fixture failed to load');
    if (scene.id === 'town' && !(state.cars > 0 && state.walkers > 0)) throw new Error('Runtime town is missing ambient cars or pedestrians');
    // Sample the station with a passing train before entering; the store sample is inside.
    const isStation = scene.id === 'station';
    const act = () => runtimeAction(page, cdp, device.hasTouch, { ...scene, editor });
    let action = isStation ? null : await act();
    // The performance workflow uses the regular 90-second timetable.
    if (isStation) await page.waitForFunction(() => window.__slg.renderer.stats.trains.length > 0, null, { timeout: 95000 });
    if (profileEnabled) await cdp.send('Profiler.start');
    const samples = await page.evaluate(editor => new Promise(resolve => {
      const intervals = [];
      let first, previous, trainFrames = 0;
      const renderer = (editor ? window.__worldEditor : window.__slg).renderer;
      if (!editor) window.__slg.frames.start();
      function frame(now) {
        first ??= now;
        if (previous !== undefined) intervals.push(now - previous);
        previous = now;
        if (renderer.stats.trains.length) trainFrames++;
        // Long enough to include normal recurring saves in gameplay, with no screenshots/video.
        if (now - first < 4500) requestAnimationFrame(frame);
        else resolve({ intervals, trainFrames, frames: editor ? [] : window.__slg.frames.stop() });
      }
      requestAnimationFrame(frame);
    }), editor);
    const steadyProfile = profileEnabled ? await finishProfile('steady') : null;
    if (scene.id === 'station' && samples.trainFrames < 10) throw new Error('Runtime station did not sample a passing train');
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    if (isStation) action = await act();
    const resources = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name, initiatorType, duration, transferSize }) =>
      ({ path: new URL(name).pathname, initiatorType, duration, transferSize })));
    if (errors.length) throw new Error(errors.join('\n'));
    const frameMs = statistics(samples.intervals);
    return { startupMs, inputMs: action.inputMs, inputQueueMs: action.queueMs, pointerToEventMs: action.pointerToEventMs,
      firstFrameToInputMs: action.eventAtMs - startupMs, navToResponseMs: action.eventAtMs + action.inputMs,
      transitionMs: editor ? null : action.transitionMs, heapMiB: usedSize / 2 ** 20, frameMs,
      updateMs: statistics(samples.frames.map(frame => frame.updateMs)), drawMs: statistics(samples.frames.map(frame => frame.drawMs)),
      framesWithTrain: samples.trainFrames, state, resources, startupProfile, steadyProfile };
  } finally { await context.close(); }
}

async function measureRuntime() {
  const urls = { ...(process.env.SLG_BASE_URL ? { baseline: process.env.SLG_BASE_URL } : {}), head: process.env.SLG_URL ?? 'http://127.0.0.1:4173/' };
  const profile = process.argv.includes('--profile');
  const repeats = profile ? 1 : Number(process.env.SLG_RUNTIME_REPEATS ?? 3);
  if (!Number.isInteger(repeats) || repeats < 1) throw new Error('SLG_RUNTIME_REPEATS must be a positive integer');
  const only = process.env.SLG_RUNTIME_SCENARIO;
  const cases = RUNTIME_DEVICES.flatMap(device => RUNTIME_SCENES.map(scene => ({ device, scene })))
    .filter(({ device, scene }) => !only || only === `${device.id}/${scene.id}`);
  if (!cases.length) throw new Error('SLG_RUNTIME_SCENARIO must name a valid device/scene pair');
  const out = process.env.SLG_OUT;
  if (out) await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ headless: true,
    ...(process.env.SLG_EXECUTABLE ? { executablePath: process.env.SLG_EXECUTABLE } : {}) });
  const environment = { browser: browser.version(), node: process.version, machine: process.env.SLG_MACHINE,
    os: `${platform()} ${release()}`, cpu: cpus()[0]?.model, devices: RUNTIME_DEVICES, scenario: only ?? null, repeats, profile };
  console.log(`Runtime environment ${JSON.stringify(environment)}`);
  const results = [];
  const errors = [];
  const fmt = value => Number.isFinite(value) ? value.toFixed(2) : '—';
  try {
    const fronts = {};
    for (const [target, url] of Object.entries(urls)) {
      const discovery = await browser.newPage();
      try {
        await discovery.goto(gameplayUrl(url));
        await discovery.waitForFunction(() => !!window.__slg?.game.world);
        fronts[target] = await discovery.evaluate(scenes => Object.fromEntries(scenes.filter(scene => scene.destination).map(scene => {
          const exit = window.__slg.game.world.areas.get(scene.destination)?.def.portals.find(portal => portal.to.areaId === 'town-main');
          if (!exit) throw new Error(`No public return portal for ${scene.destination}`);
          return [scene.id, [exit.to.x, exit.to.y]];
        })), RUNTIME_SCENES);
      } finally { await discovery.close(); }
    }
    for (let repeat = 0; repeat < repeats; repeat++) {
      const targets = Object.entries(urls);
      if (repeat % 2) targets.reverse();
      for (const { device, scene } of cases) for (const [target, url] of targets) {
        const label = `${target} ${device.id} ${scene.id} #${repeat + 1}`;
        try {
          const profileDir = profile && out ? join(out, target) : null;
          if (profileDir) await mkdir(profileDir, { recursive: true });
          const locatedScene = fronts[target][scene.id] ? { ...scene, tile: fronts[target][scene.id] } : scene;
          const sample = await runtimeScene(browser, url, device, locatedScene, profile, profileDir);
          results.push({ target, device: device.id, scene: scene.id, repeat: repeat + 1, ...sample });
          console.log(`${label} frame p50/p95=${fmt(sample.frameMs.median)}/${fmt(sample.frameMs.p95)} ms; input=${fmt(sample.inputMs)} ms; startup=${fmt(sample.startupMs)} ms; transition=${fmt(sample.transitionMs)} ms; heap=${fmt(sample.heapMiB)} MiB`);
        } catch (error) {
          errors.push({ label, error: String(error) });
          console.error(`${label} FAIL ${error.stack}`);
        }
      }
    }
  } finally { await browser.close(); }
  const table = [
    '| Target | Device | Scene | Runs | Frame p50 / p95 (ms) | Update p50 (ms) | Draw p50 (ms) | Input (ms) | Startup (ms) | Transition (ms) | JS heap (MiB) |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const target of Object.keys(urls)) for (const { device, scene } of cases) {
    const rows = results.filter(row => row.target === target && row.device === device.id && row.scene === scene.id);
    const median = select => fmt(statistics(rows.map(select))?.median);
    table.push(`| ${target} | ${device.id} | ${scene.id} | ${rows.length} | ${median(r => r.frameMs.median)} / ${median(r => r.frameMs.p95)} | ${median(r => r.updateMs?.median)} | ${median(r => r.drawMs?.median)} | ${median(r => r.inputMs)} | ${median(r => r.startupMs)} | ${median(r => r.transitionMs)} | ${median(r => r.heapMiB)} |`);
  }
  const summary = `${table.join('\n')}\n`;
  console.log(summary);
  if (out) {
    await writeFile(join(out, 'summary.md'), summary);
    await writeFile(join(out, 'runtime-perf.json'), JSON.stringify({ environment, results, errors }, null, 2));
  }
  if (errors.length) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--runtime')) {
    await measureRuntime().catch(error => { console.error(error.stack); process.exitCode = 1; });
  } else if (process.argv.includes('--matrix')) {
    let failed = false;
    const summaries = [];
    const variants = [
      { name: 'chromium', channel: 'chromium', executable: '' },
      { name: process.env.SLG_EXECUTABLE ? 'custom' : 'chrome', channel: 'chrome', executable: process.env.SLG_EXECUTABLE ?? '' },
    ];
    for (const variant of variants) for (const viewport of ['1280x720', '640x360']) {
      const label = `${variant.name}-${viewport}`;
      const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, SLG_CHANNEL: variant.channel, SLG_EXECUTABLE: variant.executable, SLG_VIEWPORT: viewport,
          ...(process.env.SLG_OUT ? { SLG_OUT: join(process.env.SLG_OUT, label) } : {}) } });
      // Keep the final matrix SUMMARY under twenty lines, while retaining detailed child output.
      process.stdout.write((child.stdout ?? '').replace(/^SUMMARY /gm, 'DETAIL '));
      process.stderr.write(child.stderr ?? '');
      const lines = (child.stdout ?? '').split('\n');
      for (const mode of ['default', 'uncapped']) {
        const modeLines = lines.filter(line => line.startsWith(`SUMMARY ${mode} `));
        summaries.push(`SUMMARY ${label} ${modeLines.map(line => line.replace(/^SUMMARY /, '')).join(' | ') || 'FAIL 未計測'}`);
      }
      if (child.status !== 0) failed = true;
    }
    summaries.forEach(line => console.log(line));
    process.exitCode = failed ? 1 : 0;
  } else {
    await main().catch(error => { console.error(`SUMMARY FAIL ${error.stack}`); process.exitCode = 1; });
  }
}
