import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl, recordAmbientSeed } from './lib/gameplay-url.mjs';

const url = new URL(gameplayUrl(process.env.SLG_URL || 'http://127.0.0.1:5173'));
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();

async function check(name, mobile) {
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const touch = mobile ? await page.context().newCDPSession(page) : null;
  const start = new Date('2026-11-29T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));

  try {
    await page.goto(url.href);
    await page.waitForFunction(() => !!window.__slg?.game && !!window.__slg?.renderer);
    assert.equal(await page.evaluate(() => window.__slg.game.ambientSeed), 'classic');
    let elapsed = 0;
    const run = async ms => { await page.clock.runFor(ms); elapsed += ms; };
    await run(64);
    await page.locator('#view').focus();
    const player = () => page.evaluate(() => ({ ...window.__slg.game.player }));
    const initial = await player();
    assert.equal(initial.areaId, 'town-main');
    if (mobile) assert.equal(await page.locator('#touch').isVisible(), true);

    async function move(dir, key, ms) {
      if (!touch) {
        await page.keyboard.down(key);
        try { await run(ms); } finally { await page.keyboard.up(key); }
        return;
      }
      const pos = await page.locator('#touch-stick').boundingBox();
      assert.ok(pos, 'touch stick is visible');
      const [dx, dy] = {up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[dir];
      // Stay below the auto-dash threshold: compare the same walking speed as keyboard input.
      const offset = pos.width / 3 * .55;
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x: pos.x + pos.width / 2 + dx * offset, y: pos.y + pos.height / 2 + dy * offset }],
      });
      try { await run(ms); } finally { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    }
    // Approach the stop lines from the family home using the game's input.
    await move('down', 'ArrowDown', Math.round((606 - initial.y) / 72 * 1000));
    const sidewalk = await player();
    assert.ok(Math.abs(sidewalk.y - 606) < 4, 'Reached the north sidewalk');
    await move('right', 'ArrowRight', Math.round((704 - initial.x) / 72 * 1000));
    const atJunction = await player();
    assert.ok(Math.abs(atJunction.x - 704) < 4, 'Walked to the junction');

    const sample = await page.evaluate(async () => {
      const { ROAD_SCENE, CAR_WIDTH, stopLine, carTop, signalPosition } = await import('/src/world/ambient-life.ts');
      const { TILE } = await import('/src/core/coords.ts');
      return ROAD_SCENE.lanes.map(lane => {
        const { direction } = lane;
        const { x: sx, y: sy } = signalPosition(lane);
        const center = stopLine(lane) - direction * (CAR_WIDTH / 2 + 2);
        const left = center - CAR_WIDTH / 2, mirror = x => direction === 1 ? x : CAR_WIDTH - 1 - x;
        return {
          green: [sx + 3, sy + 3],
          amber: [sx + 8, sy + 3],
          red: [sx + 13, sy + 3],
          driver: [left + mirror(21), carTop(lane) + 4],
          brake: [left + mirror(2), carTop(lane) + 8],
        };
      });
    });
    const read = points => page.evaluate(points => {
      const canvas = document.querySelector('#view');
      const context = canvas.getContext('2d'), rect = canvas.getBoundingClientRect();
      const { camX, camY, zoom } = window.__slg.renderer.stats;
      return points.map(([wx, wy]) => {
        const x = (wx - camX) * zoom, y = (wy - camY) * zoom;
        const hit = document.elementFromPoint(rect.x + (x + 0.5) * rect.width / canvas.width,
          rect.y + (y + 0.5) * rect.height / canvas.height);
        return { rgb: [...context.getImageData(x, y, 1, 1).data].slice(0, 3), onPlayfield: hit === canvas };
      });
    }, points);
    async function both(key, color) {
      for (const pixel of await read(sample.map(points => points[key]))) {
        assert.deepEqual(pixel.rgb, color, `${name}: ${key} canvas pixel`);
        assert.equal(pixel.onPlayfield, true, `${name}: ${key} is clear of the page controls`);
      }
    }
    const shot = phase => shots && page.screenshot({ path: `${shots}/${name}-${phase}.png` });

    await both('red', [255, 133, 109]);
    await both('driver', [244, 196, 150]);
    await both('brake', [255, 116, 79]);
    await run(700);
    await both('driver', [244, 196, 150]);
    await shot('red');

    await run(7100 - elapsed);
    await both('green', [114, 227, 177]);
    for (const pixel of await read(sample.map(points => points.driver))) {
      assert.notDeepEqual(pixel.rgb, [244, 196, 150], `${name}: car left the red stop position`);
    }
    await shot('green');

    // With solid cars, crossing can require waiting for a vehicle already alongside
    // to leave. Keep the same input and check that the crossing remains possible.
    for (let i = 0; i < 8 && (await player()).y <= 668; i++) await move('down', 'ArrowDown', 230);
    const crossed = await player();
    assert.ok(crossed.y > 668 && crossed.x === atJunction.x, 'Walked across the road without a collision or detour: ' + JSON.stringify(crossed));
    assert.equal(crossed.areaId, 'town-main');
    assert.equal(await page.evaluate(() => window.__slg.game.dialog), null);
    await run(13_300 - elapsed);
    await both('amber', [255, 225, 127]);
    // Isolated reproduction of the endpoint deadlock (fixture positioning only).
    // Once positioned, pass the NPC exclusively through normal key/touch input.
    const endpoint = await page.evaluate(() => {
      const w = window.__slg.game.ambientLife.walkers[0];
      return w.route.end * 16 + 8;
    });
    // Advance the fixture clock to the next endpoint of the longer route.
    // Real key/touch input is used for the actual pass below.
    await page.evaluate(end => {
      const life = window.__slg.game.ambientLife;
      for (let i = 0; i < 15000 && Math.abs(life.walkers[0].x - end) > 0.01; i++) {
        life.advanceBy(1 / 60, { x: 0, y: 0 });
      }
    }, endpoint);
    assert.ok(await page.evaluate(end => Math.abs(window.__slg.game.ambientLife.walkers[0].x - end) < 0.01, endpoint));
    await page.evaluate(end => {
      const game = window.__slg.game;
      game.player = { areaId: 'town-main', x: end - 10, y: 604.86666666667, facing: 'right' };
    }, endpoint);
    await run(32);
    await shot('pedestrian-endpoint-before');
    for (let i = 0; i < 20 && (await player()).x < endpoint + 2; i++) {
      await move('right', 'ArrowRight', 150);
      const safe = await page.evaluate(() => {
        const g = window.__slg.game, p = g.player;
        return p.y - 8 >= 37 * 16 - 1e-8 && p.y <= 38 * 16 + 1e-8 &&
          !g.ambientLife.blocksPlayer(p, p);
      });
      assert.equal(safe, true, 'Sidewalk pass remains collision-free without stepping into the road');
    }
    assert.ok((await player()).x >= endpoint + 2, 'Pass the pedestrian at the endpoint');
    await shot('pedestrian-endpoint-after');
    console.log(`PASS ${name}: endpoint pedestrian pass with real input, no overlap or road detour`);
    // Position beside a real car, then attempt to enter its body using normal input.
    const carFixture = await page.evaluate(async () => {
      const { carTop, stopLine, CAR_WIDTH } = await import('/src/world/ambient-life.ts');
      const game = window.__slg.game, life = game.ambientLife;
      for (let i = 0; i < 960 && life.phase !== 'red'; i++) life.advanceBy(1 / 60, { x: 0, y: 0 });
      const car = life.cars[0];
      const y = carTop(car.lane);
      // Place the car at its red-light stop, not in moving traffic.
      car.x = stopLine(car.lane) - car.lane.direction * (CAR_WIDTH / 2 + 2);
      car.speed = 0;
      game.player = { areaId: 'town-main', x: car.x, y, facing: 'down' };
      return { x: car.x, y };
    });
    await run(64);
    await move('down', 'ArrowDown', 220);
    assert.ok((await player()).y <= carFixture.y + 0.01, 'A stopped car has a solid visible body');
    await shot('car-collision');
    await move('up', 'ArrowUp', 150);
    assert.ok((await player()).y < carFixture.y, 'Player can leave the car safely');
    assert.deepEqual(errors, []);
    console.log(`PASS ${name}: real movement, both cars hold on red, drivers visible, green departure, amber, uninterrupted crossing`);
  } finally {
    await page.close();
  }
}

async function measureEntrances(page, seed) {
  return page.evaluate(async seed => {
    const { AmbientLife, carBlocks, walkerBlocks } = await import('/src/world/ambient-life.ts');
    const { pedestrianOverlap } = await import('/src/world/pedestrian-journeys.ts');
    const { TILE, feetAtTile } = await import('/src/core/coords.ts');
    return ['town-main', 'town-neighbor'].map(id => {
      const area = window.__slg.game.world.areas.get(id);
      const life = new AmbientLife(area, seed);
      const doors = [
        ...area.def.portals.flatMap(({ from }) =>
          Array.from({ length: from.w ?? 1 }, (_, i) => feetAtTile(from.x + i, from.y + 1))),
        ...life.journeys.network.places.filter(place => place.kind === 'home')
          .map(({ tile }) => feetAtTile(tile.x, tile.y)),
      ];
      const paused = life.journeys.walkers.map(() => 0);
      let peak = 0, longestPause = 0, overlaps = 0;
      for (let tick = 0; tick < 360 * 60; tick++) {
        const before = life.journeys.walkers.map(({ x, y, visible }) => ({ x, y, visible }));
        life.advanceBy(1 / 60, { x: -100, y: -100 });
        const visible = life.journeys.walkers.filter(walker => walker.visible);
        for (const door of doors) {
          peak = Math.max(peak, visible.filter(walker => Math.hypot(walker.x - door.x, walker.y - door.y) <= 2 * TILE).length);
        }
        life.journeys.walkers.forEach((walker, i) => {
          const prev = before[i];
          const stationary = walker.visible && prev.visible && walker.x === prev.x && walker.y === prev.y
            && doors.some(door => Math.hypot(walker.x - door.x, walker.y - door.y) <= 2 * TILE);
          paused[i] = stationary ? paused[i] + 1 : 0;
          longestPause = Math.max(longestPause, paused[i]);
          if (!walker.visible) return;
          if (life.cars.some(car => carBlocks(car, walker, walker)) ||
              life.walkers.some(dog => walkerBlocks(dog, walker, walker)) ||
              visible.some(other => other !== walker && pedestrianOverlap(walker, other) > 1e-7)) overlaps++;
        });
      }
      return { id, peak, longestPause, overlaps };
    });
  }, seed);
}

async function checkSeed(seed, mobile) {
  const name = mobile ? 'mobile' : 'desktop';
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 } });
  const target = new URL(url);
  target.searchParams.set('ambientSeed', String(seed));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const touch = mobile ? await page.context().newCDPSession(page) : null;
  const start = new Date('2026-12-06T00:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  const position = () => page.evaluate(() => ({ ...window.__slg.game.player }));
  try {
    await page.goto(gameplayUrl(target.href));
    await page.waitForFunction(() => !!window.__slg?.game);
    const usedSeed = await page.evaluate(() => window.__slg.game.ambientSeed);
    recordAmbientSeed(usedSeed);
    assert.equal(usedSeed, seed);
    if (process.argv.includes('--measure')) {
      const results = await measureEntrances(page, seed);
      for (const { peak, longestPause, overlaps } of results) {
        assert.ok(peak > 0 && peak <= 2);
        assert.ok(longestPause <= 28);
        assert.equal(overlaps, 0);
      }
      assert.deepEqual(errors, []);
      console.log(`PASS ${name} seed ${seed}: six-minute entrance metrics ${JSON.stringify(results)}`);
      return;
    }
    await page.clock.runFor(64);
    await page.locator('#view').focus();
    const move = async (direction, ms) => {
      if (touch) {
        const stick = await page.locator('#touch-stick').boundingBox();
        assert.ok(stick);
        const offset = stick.width / 3 * 0.55;
        const x = stick.x + stick.width / 2 + (direction === 'right' ? offset : 0);
        const y = stick.y + stick.height / 2 + (direction === 'down' ? offset : 0);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        try { await page.clock.runFor(ms); }
        finally { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      } else {
        const key = direction === 'right' ? 'ArrowRight' : 'ArrowDown';
        await page.keyboard.down(key);
        try { await page.clock.runFor(ms); } finally { await page.keyboard.up(key); }
      }
    };
    const initial = await position();
    await move('down', Math.round((606 - initial.y) / 72 * 1000));
    assert.ok(Math.abs((await position()).y - 606) < 4);
    await move('right', Math.round((704 - initial.x) / 72 * 1000));
    const atJunction = await position();
    assert.ok(Math.abs(atJunction.x - 704) < 4);

    // Watch live game frames until a car reaches the camera, without changing
    // the protagonist, car, or save to place it on screen.
    let onScreen;
    for (let second = 0; second < 125; second++) {
      await page.clock.runFor(1000);
      onScreen = await page.evaluate(() => {
        const { game, renderer } = window.__slg;
        const { camX, camY, viewW, viewH } = renderer.stats;
        const car = game.ambientLife.cars.find(car => car.speed > 0 && car.x > camX + 24 && car.x < camX + viewW - 24 &&
          car.lane.row * 16 > camY && car.lane.row * 16 + 16 < camY + viewH);
        return car && { row: car.lane.row, x: Math.round(car.x), body: car.body, color: car.color };
      });
      if (onScreen) break;
    }
    assert.ok(onScreen, `seed ${seed}: car reached the main avenue camera`);
    if (shots) await page.screenshot({ path: `${shots}/${name}-seed-${seed}.png` });
    for (let i = 0; i < 40 && (await position()).y <= 668; i++) await move('down', 230);
    const crossed = await position();
    assert.ok(crossed.y > 668 && crossed.x === atJunction.x, 'the player crosses the avenue through traffic');
    await page.reload();
    await page.waitForFunction(() => !!window.__slg?.game);
    await page.clock.runFor(64);
    assert.deepEqual(await position(), crossed, 'outdoor location and facing survive reload');
    assert.ok(await page.evaluate(() => window.__slg.game.ambientLife.cars.every(car => car.x <= 0 || car.x >= 128 * 16)));
    assert.deepEqual(errors, []);
    console.log(`PASS ${name} seed ${seed}: input, moving traffic, reload ${JSON.stringify(onScreen)}`);
    return onScreen;
  } finally {
    await page.close();
  }
}

try {
  if (process.argv.includes('--measure')) {
    for (const mobile of [false, true]) {
      for (const seed of [101, 202, 303]) await checkSeed(seed, mobile);
    }
  } else if (process.argv.includes('--seeded')) {
    for (const mobile of [false, true]) {
      const vehicles = [];
      for (const seed of [101, 202, 303, 404]) vehicles.push(await checkSeed(seed, mobile));
      assert.ok(new Set(vehicles.map(car => car.body)).size > 1);
      assert.ok(new Set(vehicles.map(car => car.color)).size > 1);
    }
  } else {
    await check('desktop', false);
    await check('mobile', true);
  }
} finally {
  await browser.close();
}
