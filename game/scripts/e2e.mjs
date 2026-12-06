import { gameplayUrl } from './lib/gameplay-url.mjs';
import { gameWaypointWaiter } from './lib/walk-game.mjs';
import { startWorldDirection, pressWorldDirection } from './lib/world-input.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

// Terminal 1 (from game/): npm run dev -- --host 127.0.0.1 --port 5181 --strictPort
// Terminal 2 (from game/): SLG_URL=http://127.0.0.1:5181 SLG_SHOTS=../docs/review/wall-clipping-20261129 npm run test:e2e -- --wall-clipping
// Run both in a local terminal if the Mac sandbox denies the loopback listener or Chromium's Mach port.
const url = process.env.SLG_URL || 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
const wallClipping = process.argv.includes('--wall-clipping');
if (shots) await mkdir(shots, { recursive: true });
// Functional checks use unrestricted headless frames; perf.mjs also tests the default low-rate mode.
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: process.env.SLG_BROWSER_ARGS ? JSON.parse(process.env.SLG_BROWSER_ARGS) : ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const state = () => page.evaluate(() => ({ ...window.__slg.game.player }));
async function ready() {
  await page.waitForFunction(() => !!window.__slg?.game);
  await page.locator('#view').focus();
}
async function shot(name) {
  if (shots) { await page.waitForTimeout(100); await page.screenshot({ path: `${shots}/${name}.png` }); }
}
async function writeCanvasShots(captures) {
  if (!shots) return;
  for (const [name, data] of Object.entries(captures)) {
    await writeFile(`${shots}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
  }
}
async function walkTo(target) {
  const plan = async () => page.evaluate(async target => {
    const { findPath } = await import('/src/world/index.ts');
    const game = window.__slg.game;
    return findPath(game.area, { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) }, target);
  }, target);
  let route = await plan();
  assert.ok(route, `No walkable route to ${JSON.stringify(target)}`);
  // Follow the BFS route with real keyboard events. No player teleporting.
  const waypoints = await gameWaypointWaiter(page);
  let index = 0, replans = 0, firstAxis = 'x';
  try {
    await page.keyboard.down('Shift');
    while (index < route.length) {
      const tile = route[index], axes = index === 0 ? [firstAxis, firstAxis === 'x' ? 'y' : 'x'] : ['x', 'y'];
      let replanned = false;
      for (const axis of axes) {
        const value = tile[axis] * 16 + (axis === 'x' ? 8 : 14);
        const before = await state();
        const delta = value - before[axis];
        if (Math.abs(delta) < 2.5) continue;
        const key = axis === 'x' ? (delta > 0 ? 'ArrowRight' : 'ArrowLeft') : (delta > 0 ? 'ArrowDown' : 'ArrowUp');
        const release = await startWorldDirection(page, key);
        let failure;
        try {
          await waypoints.wait(axis, value, Math.sign(delta), before.areaId, 1.5);
        } catch (cause) {
          failure = cause;
        } finally { await release(); }
        const after = await state();
        if (after.areaId !== before.areaId) return;
        if (failure) {
          const across = axis === 'x' ? 'y' : 'x', center = tile[across] * 16 + (across === 'x' ? 8 : 14);
          if (/Walking stalled/.test(String(failure)) && Math.abs(after[across] - center) >= 2.5 && replans < 3) {
            // NPC passing can shift the player sideways. Return to the current
            // tile's centre with real input, then follow a fresh collision route.
            // Reversing the stalled axis first leaves room beside the obstacle.
            route = await plan();
            assert.ok(route, `No recovery route from ${JSON.stringify(after)} to ${JSON.stringify(target)}`);
            console.log('REPLAN displaced route', JSON.stringify({ target, tile, axis, before, after, via: route.slice(0, 3) }));
            index = 0; firstAxis = axis; replans++; replanned = true;
            break;
          }
          throw new Error(`Route input failed: ${JSON.stringify({ target, tile, axis, before, after })}`, { cause: failure });
        }
      }
      if (!replanned) index++;
    }
    const arrived = await state();
    assert.equal(Math.floor(arrived.x / 16), target.x, 'Route reaches the target column');
    assert.equal(Math.floor((arrived.y - 4) / 16), target.y, 'Route reaches the target row');
  } finally {
    await page.keyboard.up('Shift');
    await waypoints.dispose();
  }
}
async function portalTo(destination) {
  const from = await page.evaluate(areaId => window.__slg.game.area.def.portals.find(p => p.to.areaId === areaId).from, destination);
  return observePortal(destination, () => walkTo(from));
}
async function observePortal(destination, move) {
  const arrival = await page.evaluateHandle(destination => {
    const game = window.__slg.game, record = { player: null, stop: null };
    // Observe the public event without changing controls or player position.
    // Two real key-up events may span a frame after the portal has placed us.
    record.stop = game.on(event => {
      if (event.type === 'portal' && event.toAreaId === destination) record.player = { ...game.player };
    });
    return record;
  }, destination);
  try {
    await move();
    assert.equal((await state()).areaId, destination);
    await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
    const player = await arrival.evaluate(record => record.player);
    assert.ok(player, `A real portal event reaches ${destination}`);
    return player;
  } finally {
    await arrival.evaluate(record => record.stop());
    await arrival.dispose();
  }
}
async function hold(key, ms) {
  await pressWorldDirection(page, key, ms);
}
async function untilKey(key, predicate, arg) {
  const release = await startWorldDirection(page, key);
  try { await page.waitForFunction(predicate, arg, { polling: 'raf', timeout: 10000 }); }
  finally { await release(); }
}
async function enter(key, areaId) {
  return observePortal(areaId, () => untilKey(key, areaId => window.__slg.game.player.areaId === areaId, areaId));
}
async function blackOutside() {
  const result = await page.evaluate(async () => {
    const { interiorProjectedBounds } = await import('/src/render/isometric-interior.ts');
    const { unprojectWorld } = await import('/src/core/projection.ts');
    const canvas = document.querySelector('#view'), c = canvas.getContext('2d');
    const { game, renderer } = window.__slg;
    const w = canvas.width, h = canvas.height;
    const bounds = interiorProjectedBounds(game.area), { zoom, camX, camY, projection } = renderer.stats;
    const width = game.area.width * 16, depth = game.area.height * 16;
    // A vertical room is a floor diamond extruded upwards, not a rectangle from
    // areaToScreen(0, 0). Include the wall/furniture headroom and outline margin.
    const padding = 8, maxHeight = -bounds.y + padding;
    const outside = (x, y) => {
      const point = unprojectWorld(camX + (x + .5) / zoom, camY + (y + .5) / zoom);
      const lowest = Math.max(0, -padding - point.x, -padding - point.y);
      const highest = Math.min(maxHeight, width + padding - point.x, depth + padding - point.y);
      return lowest > highest;
    };
    const samples = [];
    for (let row = 0; row <= 6; row++) for (let col = 0; col <= 8; col++) {
      const x = Math.round((w - 1) * col / 8), y = Math.round((h - 1) * row / 6);
      if (outside(x, y)) samples.push({ x, y, rgba: [...c.getImageData(x, y, 1, 1).data] });
    }
    return { projection, bounds, points: samples };
  });
  assert.equal(result.projection, 'isometric', 'Indoor gameplay uses the shared projection');
  assert.ok(result.points.length >= 4, 'Black exterior has nonempty samples beyond the projected floor and walls');
  for (const p of result.points) assert.deepEqual(p.rgba, [0, 0, 0, 255], `Black indoor exterior at ${p.x},${p.y}`);
  console.log('PASS indoor outside is black', JSON.stringify({ area: (await state()).areaId, ...result }));
}
async function talk(eventKey) {
  const interaction = await page.evaluate(async eventKey => {
    const { findPath } = await import('/src/world/index.ts');
    const game = window.__slg.game;
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    const targets = game.area.interactions.filter(item => !eventKey || item.eventKey === eventKey);
    for (const item of targets) for (const [dx, dy, key] of [[0, 1, 'ArrowUp'], [0, -1, 'ArrowDown'], [1, 0, 'ArrowLeft'], [-1, 0, 'ArrowRight']]) {
      const tile = { x: item.x + dx, y: item.y + dy };
      if (findPath(game.area, from, tile)) return { ...tile, key, id: item.id, eventKey: item.eventKey };
    }
  }, eventKey);
  assert.ok(interaction);
  await walkTo(interaction);
  await untilKey(interaction.key, key => {
    const faces = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    return window.__slg.game.player.facing === faces[key];
  }, interaction.key);
  await page.keyboard.press('KeyZ');
  if (interaction.eventKey === 'shopping.konbini.clerk') {
    await page.locator('#shop-panel[data-phase="catalog"]').waitFor({ state: 'visible' });
    // The bar greets with the clerk's first sentence only.
    assert.equal(await page.locator('#shop-conversation .shop-speaker').innerText(), await page.evaluate(() => `${window.__slg.game.facingInteraction().name}：`));
    assert.equal(await page.locator('#shop-line').innerText(), await page.evaluate(() => window.__slg.game.facingInteraction().lines[0].match(/^[^。！？]*[。！？]?/)[0]));
    const duringShop = await state();
    await hold('ArrowDown', 180);
    assert.deepEqual(await state(), duringShop, 'Clerk conversation blocks movement');
    await page.keyboard.press('Escape');
    await page.locator('#shop-panel').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#view').evaluate(e => document.activeElement === e), true);
    console.log('PASS indoor clerk greeting, movement lock and in-room return', JSON.stringify({ interaction, duringShop }));
    return;
  }
  await page.locator('#dialog').waitFor({ state: 'visible' });
  assert.ok(await page.evaluate(() => window.__slg.game.dialog));
  assert.equal(await page.locator('#btn-avatar').isDisabled(), true);
  const duringDialog = await state();
  await hold('ArrowDown', 180);
  assert.deepEqual(await state(), duringDialog, 'Dialog blocks movement');
  for (let i = 0; i < 20 && await page.evaluate(() => !!window.__slg.game.dialog); i++) await page.keyboard.press('KeyZ');
  await page.locator('#dialog').waitFor({ state: 'hidden' });
  console.log('PASS dialog opens, blocks movement, and closes', JSON.stringify({ interaction, duringDialog, closed: await page.evaluate(() => window.__slg.game.dialog === null) }));
}
async function characterPixels() {
  await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page.evaluate(async () => {
    const { projectedPlayerSprite, projectedCharacterSprite } = await import('/src/render/people/isometric.ts');
    const { facingToHeading, worldVectorToHeading } = await import('/src/core/projection.ts');
    const { game, renderer } = window.__slg, s = renderer.stats;
    const canvas = document.querySelector('#view'), c = canvas.getContext('2d');
    const densityX = canvas.width / parseFloat(canvas.style.width), densityY = canvas.height / parseFloat(canvas.style.height);
    const hash = (sprite, x, y) => {
      const anchor = renderer.areaToScreen(x, y);
      // Renderer rounds the projected foot position before adding the upright sprite's pixel offsets.
      const sx = (Math.round(anchor.x * densityX / s.zoom) + sprite.ox) * s.zoom;
      const sy = (Math.round(anchor.y * densityY / s.zoom) + sprite.oy) * s.zoom;
      const bytes = c.getImageData(sx, sy, sprite.canvas.width * s.zoom, sprite.canvas.height * s.zoom).data;
      let value = 2166136261;
      for (const byte of bytes) value = Math.imul(value ^ byte, 16777619);
      return value >>> 0;
    };
    const npc = game.area.interactions.find(i => i.id === 'neighbor-grandma');
    const vector = game.visualFacingVector ?? game.facingVector;
    const heading = vector ? worldVectorToHeading(vector.x, vector.y, facingToHeading(game.player.facing)) : facingToHeading(game.player.facing);
    const pose = { action: 'idle', frame: 0, stage: renderer.lifeStage, areaId: game.area.def.id };
    return { player: hash(projectedPlayerSprite(game.appearance, { ...pose, heading, actorId: 'player' }), game.player.x, game.player.y),
      npc: hash(projectedCharacterSprite(npc.sprite, { ...pose, heading: facingToHeading(npc.facing || 'down'), actorId: npc.id }), npc.x * 16 + 8, npc.y * 16 + 14),
      appearance: { ...game.appearance } };
  });
}
async function appearanceUI() {
  const before = await characterPixels();
  await shot('appearance-before');
  await page.locator('#btn-avatar').click();
  await page.locator('#avatar-panel').waitFor({ state: 'visible' });
  const stationary = await state();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  for (const field of ['hairColor', 'outfit', 'outfitColor']) await page.locator(`[data-field="${field}"] [data-step="1"]`).click();
  assert.deepEqual(await state(), stationary, 'Appearance panel blocks direction keys');
  await page.locator('#avatar-ok').click();
  await page.waitForFunction(() => document.querySelector('#avatar-panel').hidden);
  // Wait until a game frame has drawn the final selection.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await characterPixels();
  assert.notEqual(after.player, before.player, 'Player canvas pixels change with appearance');
  assert.equal(after.npc, before.npc, 'NPC canvas pixels are unchanged');
  await shot('appearance-after');
  const changed = after.appearance;
  await page.reload(); await ready();
  assert.deepEqual(await page.evaluate(() => window.__slg.game.appearance), changed);
  await page.locator('#btn-reset').click();
  assert.deepEqual(await page.evaluate(() => window.__slg.game.appearance), changed);
  await page.locator('#btn-avatar').click();
  await page.locator('[data-field="outfitColor"] [data-step="1"]').click();
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => window.__slg.game.appearance), changed, 'Escape cancels draft');
  await page.locator('#btn-avatar').click();
  await page.locator('[data-field="hairColor"] [data-step="1"]').click();
  await page.locator('#avatar-cancel').click();
  assert.deepEqual(await page.evaluate(() => window.__slg.game.appearance), changed, 'Cancel button restores original');
  console.log('PASS appearance UI, player/NPC pixels, persistence, reset, cancel, movement lock', JSON.stringify({ before, after }));
}
async function renderInvariants() {
  const result = await page.evaluate(async capture => {
    const { Game } = await import('/src/session/game.ts');
    const { Renderer } = await import('/src/render/renderer.ts');
    const { characterSprite, playerSprite } = await import('/src/render/sprites.ts');
    const { canStand, HITBOX, MapExplorer, positionAt, RUN_SPEED } = await import('/src/map/explorer.ts');
    const { feetAtTile, TILE } = await import('/src/core/coords.ts');
    const { toRuntime } = await import('/src/world/runtime.ts');
    const { createNeighborStation, createNeighborTown } = await import('/src/world/towns/neighbor.ts');
    const game = new Game(window.__slg.game.world);
    const canvas = document.createElement('canvas'), renderer = new Renderer(canvas);
    renderer.resize(1280, 800, 1);
    const c = canvas.getContext('2d'), areas = [];
    const captures = {}, save = name => { if (capture) captures[name] = canvas.toDataURL(); };
    renderer.draw(game, 0);
    let time = 0;
    for (const areaId of ['home-family-interior', 'school-classroom-interior', 'shop-konbini-interior']) {
      time++;
      game.player = { areaId, x: 104, y: 142, facing: 'down' };
      renderer.draw(game, time);
      const startsFading = renderer.stats.fading;
      const startsBlack = [...c.getImageData(640, 400, 1, 1).data].slice(0, 3).every(v => v === 0);
      renderer.draw(game, time + 0.1); const middleFading = renderer.stats.fading;
      renderer.draw(game, time + 0.21);
      areas.push({ areaId, startsFading, startsBlack, middleFading, endsFading: !renderer.stats.fading,
        indoor: renderer.stats.indoor, sharedProjection: renderer.stats.projection === 'isometric' });
    }
    // Keep the partition and bookshelf as an explicit rendering fixture even
    // when the playable home's arrangement changes. Use the real painters.
    const { T } = await import('/src/world/tiles.ts');
    const sourceHome = game.world.areas.get('home-family-interior');
    const ground = sourceHome.ground.slice();
    for (let y = 1; y <= 3; y++) ground[y * sourceHome.width + 7] = T.WALL_TOP;
    const home = toRuntime({ ...sourceHome.def, ground, objects: sourceHome.def.objects.map(object =>
      object.kind === 'bookshelf' ? { ...object, x: 6, y: 1 } : object) });
    const fixtureWorld = { ...game.world, areas: new Map(game.world.areas) };
    fixtureWorld.areas.set(home.def.id, home);
    // Hide only the player for background comparisons so the wall art stays fixed.
    // The editor still supports the original plan view. Keep its exact wall-mask
    // and bitmap regressions separate from the isometric gameplay checks above.
    const view = (x, y, hidePlayer = false, area = home) => ({ area, player: { x, y, facing: 'up' },
      appearance: game.appearance, moving: false, walkTime: 0, dialog: {}, instant: true, hidePlayer, projection: 'orthographic' });
    const sprite = playerSprite(game.appearance, 'up', 0);
    const inPartition = (x, y) => x >= 7 * 16 && x < 8 * 16 && y >= 16 && y < 5 * 16;
    const spriteImage = (x, y, art = sprite) => {
      const anchor = renderer.areaToScreen(x, y), { zoom } = renderer.stats;
      const densityX = canvas.width / parseFloat(canvas.style.width), densityY = canvas.height / parseFloat(canvas.style.height);
      return c.getImageData((Math.round(anchor.x * densityX / zoom) + art.ox) * zoom,
        (Math.round(anchor.y * densityY / zoom) + art.oy) * zoom, art.canvas.width * zoom, art.canvas.height * zoom);
    };
    const checkInk = (x, y, include = () => true, background, art = sprite) => {
      const ink = art.canvas.getContext('2d').getImageData(0, 0, art.canvas.width, art.canvas.height);
      const actual = spriteImage(x, y, art), zoom = renderer.stats.zoom;
      const result = { checked: 0, wrong: 0, contrastsBackground: 0 };
      for (let sy = 0; sy < ink.height; sy++) for (let sx = 0; sx < ink.width; sx++) {
        const source = (sy * ink.width + sx) * 4;
        if (ink.data[source + 3] !== 255 || !include(x + art.ox + sx, y + art.oy + sy)) continue;
        result.checked++;
        const pixel = (sy * zoom * actual.width + sx * zoom) * 4;
        const expected = background ? background.data : ink.data, offset = background ? pixel : source;
        if ([0, 1, 2, 3].some(channel => actual.data[pixel + channel] !== expected[offset + channel])) result.wrong++;
        if (background && [0, 1, 2, 3].some(channel => ink.data[source + channel] !== background.data[pixel + channel])) result.contrastsBackground++;
      }
      return result;
    };
    renderer.draw(view(56, 24), 6);
    const north = { feetSafe: canStand(home, 56, 24), full: checkInk(56, 24),
      headOnWall: checkInk(56, 24, (_x, y) => y >= 0 && y < 11),
      aboveMap: checkInk(56, 24, (_x, y) => y < 0) };

    renderer.draw(view(107, 62), 6);
    const beside = { feetSafe: canStand(home, 107, 62), full: checkInk(107, 62),
      overPartition: checkInk(107, 62, inPartition), feet: checkInk(107, 62, (_x, y) => y >= 58) };
    save('home-beside-partition');
    const step = { ...view(107, 62), player: { x: 107, y: 62, facing: 'right' }, moving: true, walkTime: 0.2 };
    const stepArt = playerSprite(game.appearance, 'right', 2);
    const insideWallAtFeet = (x, y) => inPartition(x, y) && y >= 58;
    renderer.draw({ ...step, hidePlayer: true }, 6);
    const stepBackground = spriteImage(107, 62, stepArt);
    renderer.draw(step, 6);
    const stepAtPartition = { visible: checkInk(107, 62, (x, y) => !insideWallAtFeet(x, y), undefined, stepArt),
      hidden: checkInk(107, 62, insideWallAtFeet, stepBackground, stepArt) };

    renderer.draw(view(120, 88), 6);
    const front = { feetSafe: canStand(home, 120, 88), full: checkInk(120, 88),
      headOnWall: checkInk(120, 88, (_x, y) => y < 75), body: checkInk(120, 88, (_x, y) => y >= 75) };
    save('home-in-front-of-partition');

    const edgeCheck = (name, area, x, y, outside) => {
      const visible = (px, py) => !outside(px, py) && area.def.portals.every(({ from }) => {
        // Portal arrows are drawn after actors. Ignore their small bounding boxes.
        const ax = from.x * TILE + (from.w ?? 1) * TILE / 2, ay = from.y * TILE + 10;
        return px < ax - 3 || px >= ax + 4 || py < ay - 6 || py >= ay + 1;
      });
      renderer.draw(view(x, y, true, area), 6);
      const background = spriteImage(x, y);
      renderer.draw(view(x, y, false, area), 6);
      save(name);
      return { name, feetSafe: canStand(area, x, y), visible: checkInk(x, y, visible),
        hidden: checkInk(x, y, outside, background), feet: checkInk(x, y, (px, py) => py >= y - 4 && visible(px, py)) };
    };
    const near = TILE + HITBOX.halfW, northY = TILE + HITBOX.h;
    const classroom = game.world.areas.get('school-classroom-interior'), classroomEast = (classroom.width - 1) * TILE;
    const station = toRuntime(createNeighborStation()), stationEast = (station.width - 1) * TILE;
    const exit = station.def.portals[0], matLeft = exit.from.x * TILE, matTop = exit.from.y * TILE;
    const edgeChecks = [
      edgeCheck('classroom-northwest', classroom, near, northY, x => x < TILE),
      edgeCheck('classroom-northeast', classroom, classroomEast - HITBOX.halfW, northY, x => x >= classroomEast),
      edgeCheck('neighbor-station-west', station, near, (station.height - 2) * TILE + 14, x => x < TILE),
      edgeCheck('neighbor-station-east', station, stationEast - HITBOX.halfW, (station.height - 2) * TILE + 14, x => x >= stationEast),
      edgeCheck('neighbor-station-south-mat', station, matLeft + HITBOX.halfW, matTop + 14,
        (x, y) => y >= matTop && x < matLeft),
    ];
    const outdoors = toRuntime(createNeighborTown());
    const events = [];
    const map = { ...game.world, areas: new Map([[station.def.id, station], [outdoors.def.id, outdoors]]) };
    const traveler = new MapExplorer(map, positionAt({ areaId: station.def.id, x: exit.from.x, y: exit.from.y - 1, facing: 'down' }),
      event => events.push(event.type));
    for (let i = 0; i < TILE && traveler.area === station; i++) traveler.update(1 / RUN_SPEED, { dir: 'down', run: true });
    const exitPosition = { ...traveler.player };
    for (let i = 0; i < 2 * TILE && traveler.area === outdoors; i++) traveler.update(1 / RUN_SPEED, { dir: 'up', run: true });
    const portal = { exitPosition, expectedExit: positionAt(exit.to), entryPosition: traveler.player,
      expectedEntry: positionAt(outdoors.def.portals[0].to), events };

    const facing = 'down';
    // A test-only sprite extends one opaque pixel beyond the tile-center
    // silhouette, so a foreground-wall test cannot pass with zero overlap.
    const probeSprite = 'wall-probe-test';
    const npcArt = characterSprite(probeSprite, facing, 0);
    const probeContext = npcArt.canvas.getContext('2d');
    probeContext.fillStyle = '#ff00ff';
    probeContext.fillRect(0, 13, 1, 1);
    const npcArea = toRuntime({ ...station.def, ground: station.ground.slice(),
      interactions: [{ id: 'wall-probe', kind: 'npc', name: 'NPC', x: 1, y: station.height - 2, facing, sprite: probeSprite, lines: [] }] });
    const npcFeet = feetAtTile(1, station.height - 2);
    const npcView = view(near, npcFeet.y, true, station);
    renderer.draw(npcView, 6);
    const npcBackground = spriteImage(npcFeet.x, npcFeet.y, npcArt);
    renderer.draw({ ...npcView, area: npcArea }, 6);
    const npc = { visible: checkInk(npcFeet.x, npcFeet.y, x => x >= TILE, undefined, npcArt),
      hidden: checkInk(npcFeet.x, npcFeet.y, x => x < TILE, npcBackground, npcArt) };

    const collisions = [[56, 62, 24, 'north wall'], [120, 110, 88, 'partition'], [104, 62, 40, 'bookshelf']]
      .map(([x, y, expectedY, target]) => {
        const probe = new Game(fixtureWorld);
        probe.player = { areaId: home.def.id, x, y, facing: 'up' };
        let feetSafe = canStand(home, x, y);
        for (let i = 0; i < 100; i++) {
          probe.update(1 / RUN_SPEED, { dir: 'up', run: true });
          feetSafe &&= canStand(home, probe.player.x, probe.player.y);
        }
        const stopped = { ...probe.player };
        probe.update(1, { dir: 'up', run: true });
        return { target, expectedY, x: stopped.x, y: stopped.y, feetSafe,
          nextPixelBlocked: !canStand(home, stopped.x, stopped.y - 1),
          heldInputStable: probe.player.x === stopped.x && probe.player.y === stopped.y };
      });
    const sizes = [];
    for (const [w, h, dpr] of [[1280, 800, 1], [1280, 800, 1.25], [390, 844, 2], [844, 390, 2], [600, 192, 1]]) {
      renderer.resize(w, h, dpr); renderer.draw(view(56, 24), 7);
      const s = renderer.stats;
      sizes.push({ w, h, dpr, zoom: s.zoom, viewW: s.viewW, viewH: s.viewH, camX: s.camX, camY: s.camY,
        smoothing: c.imageSmoothingEnabled, full: checkInk(56, 24), aboveMap: checkInk(56, 24, (_x, y) => y < 0) });
    }
    renderer.resize(844, 390, 2);
    const narrowCamera = [24, 25, 26, 100].map(y => {
      renderer.draw(view(56, y), 8);
      return renderer.stats.camY;
    });
    return { areas, north, beside, stepAtPartition, front, edgeChecks, portal, npc, collisions, sizes, narrowCamera, captures };
  }, Boolean(shots));
  for (const area of result.areas) for (const [key, value] of Object.entries(area)) if (key !== 'areaId') assert.equal(value, true, `${area.areaId}: ${key}`);
  const visible = (pixels, label) => {
    assert.ok(pixels.checked > 0, `${label}: nonempty opaque reference`);
    assert.equal(pixels.wrong, 0, `${label}: every opaque reference pixel is visible`);
  };
  assert.equal(result.north.feetSafe, true);
  for (const [part, pixels] of Object.entries(result.north)) if (part !== 'feetSafe') visible(pixels, `North wall ${part}`);
  console.log('PASS north wall displays the full player, wall-overlapping head and above-map ink', JSON.stringify(result.north));
  assert.equal(result.beside.feetSafe, true);
  for (const [part, pixels] of Object.entries(result.beside)) if (part !== 'feetSafe') visible(pixels, `Partition side ${part}`);
  console.log('PASS player beside partition keeps the full head, body and feet', JSON.stringify(result.beside));
  visible(result.stepAtPartition.visible, 'Walking next to the partition keeps the floor-side sprite');
  assert.ok(result.stepAtPartition.hidden.checked > 0, 'Walking frame has foot ink over the partition');
  assert.equal(result.stepAtPartition.hidden.wrong, 0, 'The foot cannot paint over the partition');
  assert.equal(result.front.feetSafe, true);
  for (const [part, pixels] of Object.entries(result.front)) if (part !== 'feetSafe') visible(pixels, `Partition front ${part}`);
  console.log('PASS player in front of partition keeps the full head and body', JSON.stringify(result.front));
  for (const entry of result.edgeChecks) {
    assert.equal(entry.feetSafe, true, entry.name);
    visible(entry.visible, entry.name);
    visible(entry.feet, `${entry.name}: feet`);
    assert.ok(entry.hidden.checked > 0 && entry.hidden.contrastsBackground > 0, `${entry.name}: opaque ink over a foreground wall`);
    assert.equal(entry.hidden.wrong, 0, `${entry.name}: foreground wall pixels match the empty frame`);
  }
  visible(result.npc.visible, 'NPC beside wall');
  assert.ok(result.npc.hidden.checked > 0 && result.npc.hidden.contrastsBackground > 0,
    'NPC reference includes opaque, contrasting ink behind the foreground wall');
  assert.equal(result.npc.hidden.wrong, 0, 'NPC uses the same wall clip');
  assert.deepEqual(result.portal.exitPosition, result.portal.expectedExit);
  assert.deepEqual(result.portal.entryPosition, result.portal.expectedEntry);
  assert.deepEqual(result.portal.events, ['portal', 'area-enter', 'portal', 'area-enter']);
  assert.deepEqual(result.narrowCamera, [-2, -2, -2, -2]);
  await writeCanvasShots(result.captures);
  for (const collision of result.collisions) {
    assert.equal(collision.feetSafe, true, `${collision.target}: feet never enter a solid tile`);
    assert.equal(collision.y, collision.expectedY, `${collision.target}: stops at the feet boundary`);
    assert.equal(collision.nextPixelBlocked, true, `${collision.target}: the next pixel is solid`);
    assert.equal(collision.heldInputStable, true, `${collision.target}: held input stays blocked`);
  }
  console.log('PASS feet collision with north wall, partition and furniture', JSON.stringify(result.collisions));
  for (const size of result.sizes) {
    assert.equal(size.smoothing, false);
    for (const key of ['zoom', 'viewW', 'viewH', 'camX', 'camY']) assert.equal(Number.isInteger(size[key]), true, `Integer ${key}`);
    visible(size.full, `${size.w}x${size.h}@${size.dpr} full player`);
    visible(size.aboveMap, `${size.w}x${size.h}@${size.dpr} above-map ink`);
  }
  console.log('PASS render fade, five screen/DPR sizes, integer camera, interpolation off', JSON.stringify({ areas: result.areas, sizes: result.sizes }));
}

async function lateWallArtwork(realPng = false) {
  const schoolPage = await browser.newPage();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const requests = new Set();
  let markBothRequested;
  const bothRequested = new Promise(resolve => { markBothRequested = resolve; });
  try {
    if (realPng) {
      await schoolPage.route(/\/school\/(blackboard|window)\.png(?:\?.*)?$/, async route => {
        if (route.request().resourceType() === 'fetch') {
          requests.add(new URL(route.request().url()).pathname.split('/').pop());
          if (requests.size === 2) markBothRequested();
          await gate;
        }
        await route.continue();
      });
    }
    await schoolPage.goto(gameplayUrl(url), { waitUntil: 'domcontentloaded' });
    await schoolPage.waitForFunction(() => !!window.__slg?.game);
    const before = await schoolPage.evaluate(async capture => {
      const { Renderer } = await import('/src/render/renderer.ts');
      const { objectSprite } = await import('/src/render/sprites.ts');
      const { createClassroom } = await import('/src/world/interiors.ts');
      const { toRuntime } = await import('/src/world/runtime.ts');
      const { T } = await import('/src/world/tiles.ts');
      const { TILE } = await import('/src/core/coords.ts');
      const { game } = window.__slg;
      const school = createClassroom();
      // Exercise the north-wall PNG cache independently of the live classroom's orientation.
      const board = school.objects.find(o => o.kind === 'blackboard');
      const windows = school.objects.filter(o => o.kind === 'window').slice(0, 2);
      const art = [
        { ...board, x: 5, y: 0, w: 8, h: 1, facing: 'down' },
        ...windows.map((o, index) => ({ ...o, x: index ? 14 : 2, y: 0, w: 2, h: 1, facing: 'down' })),
      ];
      const partition = art.map(o => ({ ...o, y: 5 }));
      const ground = school.ground.slice(), cells = new Uint8Array(ground.length);
      for (const o of partition) {
        const start = o.y * school.width + o.x;
        ground.fill(T.WALL, start, start + o.w);
        cells.fill(1, start, start + o.w);
      }
      const north = toRuntime({ ...school, objects: art, interactions: [] });
      const interior = toRuntime({ ...school, ground, objects: partition, interactions: [],
        surfaces: { palette: ['wall-wood-panel'], cells } });
      const emptyPartition = toRuntime({ ...interior.def, objects: [] });
      const canvas = document.createElement('canvas'), renderer = new Renderer(canvas);
      const emptyCanvas = document.createElement('canvas'), emptyRenderer = new Renderer(emptyCanvas);
      for (const r of [renderer, emptyRenderer]) r.resize(768, 480, 1);
      const view = { area: interior, player: { x: 136, y: 96, facing: 'up' }, appearance: game.appearance,
        moving: false, walkTime: 0, dialog: {}, hidePlayer: true, instant: true, projection: 'orthographic' };
      const read = target => target.getContext('2d').getImageData(0, 0, target.width, target.height).data;
      const hash = o => read(objectSprite(o).canvas).join(',');
      renderer.draw(view, 0);
      const fallback = read(canvas);
      const blackboard = art.find(o => o.kind === 'blackboard');
      const windowArt = art.find(o => o.kind === 'window');
      const initial = [hash(blackboard), hash(windowArt)];
      globalThis.wallArtwork = {
        // Simulate an asynchronously repainted furniture PNG on the same sprite canvas.
        // Painter/decoder correctness is independently tested by furniture-image tests.
        mutate: () => {
          for (const [object, color] of [[blackboard, '#158cbd'], [windowArt, '#edbd3f']]) {
            const sprite = objectSprite(object), c = sprite.canvas.getContext('2d');
            c.fillStyle = color;
            c.fillRect(0, 0, sprite.canvas.width, sprite.canvas.height);
          }
        },
        changed: () => hash(blackboard) !== initial[0] && hash(windowArt) !== initial[1],
        verify: () => {
          renderer.draw(view, 1);
          const updated = read(canvas);
          const rebaked = renderer.stats.chunksBakedThisFrame;
          const partitionImage = capture ? canvas.toDataURL() : undefined;
          emptyRenderer.draw({ ...view, area: emptyPartition }, 1);
          const empty = emptyCanvas.getContext('2d');
          const { zoom } = emptyRenderer.stats;
          const densityX = emptyCanvas.width / parseFloat(emptyCanvas.style.width), densityY = emptyCanvas.height / parseFloat(emptyCanvas.style.height);
          for (const o of partition) {
            const sprite = objectSprite(o), anchor = emptyRenderer.areaToScreen(o.x * TILE, o.y * TILE);
            empty.drawImage(sprite.canvas, anchor.x * densityX + sprite.ox * zoom,
              anchor.y * densityY + sprite.oy * zoom, sprite.canvas.width * zoom, sprite.canvas.height * zoom);
          }
          const expected = read(emptyCanvas);
          const correct = updated.every((value, index) => value === expected[index]);
          const changed = updated.some((value, index) => value !== fallback[index]);
          renderer.draw({ ...view, area: north, hidePlayer: false,
            player: { x: 136, y: 24, facing: 'up' } }, 1);
          return { correct, changed, rebaked, captures: capture ? {
            'school-partition-loaded': partitionImage, 'school-blackboard-loaded': canvas.toDataURL(),
          } : {} };
        },
      };
      return capture ? { 'school-partition-fallback': canvas.toDataURL() } : {};
    }, Boolean(shots));
    if (realPng) {
      let timer;
      try {
        await Promise.race([bothRequested, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Both furniture PNG fetches must start before release')), 10000);
        })]);
      } finally { clearTimeout(timer); }
      release();
    } else {
      await schoolPage.evaluate(() => globalThis.wallArtwork.mutate());
    }
    await schoolPage.waitForFunction(() => globalThis.wallArtwork.changed(), undefined, { timeout: 10000 });
    const result = await schoolPage.evaluate(() => globalThis.wallArtwork.verify());
    assert.equal(result.changed, true, 'Late artwork updates an already-rendered wall');
    assert.equal(result.correct, true, 'Loaded artwork is composited exactly once on the same terrain');
    assert.equal(result.rebaked, 0, 'Loading wall artwork needs no terrain rebake');
    if (realPng) {
      assert.deepEqual([...requests].sort(), ['blackboard.png', 'window.png'], 'Both real PNG fetches were gated');
      console.log('PASS warmed partition updates after both real PNG fetches');
    } else {
      await writeCanvasShots({ ...before, ...result.captures });
      console.log('PASS warmed partition updates when school furniture canvas art is replaced after render');
    }
  } finally {
    release();
    await schoolPage.close();
  }
}

async function collisionFixture(kind) {
  return page.evaluate(async kind => {
    const { findPath } = await import('/src/world/index.ts');
    const { T } = await import('/src/world/tiles.ts');
    const game = window.__slg.game, a = game.area;
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    const building = new Set();
    for (const o of a.objects) if (['house', 'apartment', 'shop', 'school', 'station', 'gym'].includes(o.kind)) {
      for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) building.add(y * a.width + x);
    }
    const candidates = [];
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      if (a.solid[y * a.width + x] || a.portalAt.has(y * a.width + x)) continue;
      for (const [dx, dy, key] of [[0, -1, 'ArrowUp'], [0, 1, 'ArrowDown'], [-1, 0, 'ArrowLeft'], [1, 0, 'ArrowRight']]) {
        const nx = x + dx, ny = y + dy, outside = nx < 0 || ny < 0 || nx >= a.width || ny >= a.height;
        const n = ny * a.width + nx;
        const matches = kind === 'edge' ? outside : !outside && !!a.solid[n] &&
          (kind === 'building' ? building.has(n) : kind === 'river' ? [T.WATER, T.BANK].includes(a.ground[n]) : [T.WALL, T.WALL_TOP].includes(a.ground[n]));
        if (matches) candidates.push({ x, y, key, nx, ny, distance: Math.abs(x - from.x) + Math.abs(y - from.y) });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates.find(p => findPath(a, from, p));
  }, kind);
}
async function checkCollision(kind) {
  const fixture = await collisionFixture(kind);
  assert.ok(fixture, `Reachable collision fixture: ${kind}`);
  await walkTo(fixture);
  const before = await state();
  const release = await startWorldDirection(page, fixture.key);
  let blocked;
  try {
    await page.waitForTimeout(600);
    blocked = await state();
    await page.waitForTimeout(600);
    assert.deepEqual(await state(), blocked, `${kind}: held input remains blocked`);
  } finally { await release(); }
  assert.ok(Math.hypot(blocked.x - before.x, blocked.y - before.y) <= 14, `${kind}: cannot pass through obstacle`);
  assert.equal(await page.evaluate(() => {
    const g = window.__slg.game, p = g.player, a = g.area;
    const left = Math.floor((p.x - 5) / 16), right = Math.ceil((p.x + 5) / 16) - 1;
    const top = Math.floor((p.y - 8) / 16), bottom = Math.ceil(p.y / 16) - 1;
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      if (x < 0 || y < 0 || x >= a.width || y >= a.height || a.solid[y * a.width + x]) return false;
    }
    return true;
  }), true, `${kind}: hitbox stays entirely walkable`);
  console.log(`PASS ${kind} collision`, JSON.stringify({ fixture, before, blocked, after: await state() }));
}
async function gameplay() {
  await page.locator('#btn-reset').click();
  await page.locator('#view').focus();
  await page.evaluate(() => window.__slg.frames.start());
  const initial = await state();
  await untilKey('ArrowDown', y => window.__slg.game.player.y >= y + 16, initial.y);
  assert.ok((await state()).y > initial.y, 'Keyboard moves player');
  console.log('PASS load and keyboard movement', JSON.stringify({ before: initial, after: await state() }));
  console.log('DIAGNOSTIC motion timing', JSON.stringify(await page.evaluate(() => {
    const samples = window.__slg.frames.stop().filter(s => s.dir);
    return { inputFrames: samples.length, integratedInputMs: samples.reduce((n, s) => n + s.dt * 1000, 0),
      steps: samples.reduce((n, s) => n + s.steps, 0), droppedMs: samples.reduce((n, s) => n + s.droppedMs, 0),
      framesOver50ms: samples.filter(s => s.interval > 50).length, maxFrameMs: Math.max(0, ...samples.map(s => s.interval)) };
  })));

  const landmarks = await page.evaluate(async () => (await import('/src/world/index.ts')).LANDMARKS);
  await walkTo(landmarks.homeFront);
  await shot('town');
  await appearanceUI();
  await enter('ArrowUp', 'home-family-interior');
  await blackOutside();
  await shot('home-interior');
  console.log('PASS enter home through door', JSON.stringify(await state()));

  await checkCollision('interior-wall');

  await talk();

  const exit = await page.evaluate(() => window.__slg.game.area.def.portals[0].from);
  await walkTo({ x: exit.x, y: exit.y - 1 });
  const returned = await enter('ArrowDown', 'town-main');
  assert.equal(returned.areaId, 'town-main');
  assert.equal(returned.facing, 'down');
  assert.ok(Math.abs(returned.x - (landmarks.homeFront.x * 16 + 8)) < 3);
  assert.ok(Math.abs(returned.y - (landmarks.homeFront.y * 16 + 14)) < 24);
  console.log('PASS home exit restores town entrance', JSON.stringify(returned));

  for (const kind of ['building', 'river', 'edge']) await checkCollision(kind);

  await walkTo(landmarks.schoolDoorFront);
  await shot('school');
  console.log('PASS walk to school', JSON.stringify(await state()));
  await enter('ArrowUp', 'school-corridor-1f');
  await portalTo('school-classroom-interior');
  await blackOutside();
  await shot('classroom-interior');
  console.log('PASS enter classroom', JSON.stringify(await state()));
  await talk('school.teacher');
  await portalTo('school-corridor-1f');
  const schoolReturned = await portalTo('town-main');
  assert.equal(schoolReturned.facing, 'down');
  assert.ok(Math.abs(schoolReturned.x - (landmarks.schoolDoorFront.x * 16 + 8)) < 3);
  assert.ok(Math.abs(schoolReturned.y - (landmarks.schoolDoorFront.y * 16 + 14)) < 10);
  console.log('PASS school exit restores school front', JSON.stringify(schoolReturned));

  await walkTo(landmarks.shoppingStreet);
  await shot('shopping');
  await walkTo(landmarks.konbiniDoorFront);
  await enter('ArrowUp', 'shop-konbini-interior');
  await blackOutside();
  await shot('konbini-interior');
  await talk();
  const shopExit = await page.evaluate(() => window.__slg.game.area.def.portals.find(p => p.id === 'konbini-exit').from);
  await walkTo({ x: shopExit.x, y: shopExit.y - 1 });
  const shopReturned = await enter('ArrowDown', 'town-main');
  assert.equal(shopReturned.facing, 'down');
  assert.ok(Math.abs(shopReturned.x - (landmarks.konbiniDoorFront.x * 16 + 8)) < 3);
  assert.ok(Math.abs(shopReturned.y - (landmarks.konbiniDoorFront.y * 16 + 14)) < 10);
  console.log('PASS konbini entry, conversation, and exit', JSON.stringify(shopReturned));

  for (const [name, landmark] of [['station', 'stationFront'], ['park', 'parkPlaza']]) {
    await walkTo(landmarks[landmark]);
    await shot(name);
    console.log(`PASS walk to ${name}`, JSON.stringify(await state()));
  }
  const saved = await state();
  await page.reload();
  await ready();
  assert.deepEqual(await state(), saved, 'pagehide save survives reload');
  console.log('PASS saved position restored after reload', JSON.stringify({ saved, restored: await state() }));
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const blurred = await state();
  await page.waitForTimeout(200);
  await page.keyboard.up('ArrowLeft');
  assert.deepEqual(await state(), blurred, 'Blur clears held direction');
  console.log('PASS blur clears input', JSON.stringify(await state()));
  assert.deepEqual(errors, [], 'No page or console errors');
  await renderInvariants();
  console.log('PASS console and page errors: 0');
  for (const item of ['load and real keyboard movement', 'appearance UI and movement lock', 'player pixels change; NPC unchanged', 'appearance save/reset/cancel', 'home entry/conversation/exit', 'classroom entry/conversation/exit', 'konbini entry/conversation/exit', 'indoor black exterior and transition fade', 'back-wall visibility, partition occlusion and integer camera', 'building/river/edge/interior collisions', 'town/school/shopping/station/park screenshots', 'position reload and blur input clear', 'console and page errors: 0']) console.log(`SUMMARY PASS ${item}`);
}
try {
  await page.goto(gameplayUrl(url));
  await ready();
  if (wallClipping) {
    await renderInvariants();
    await lateWallArtwork();
    await lateWallArtwork(true);
    assert.deepEqual(errors, [], 'No page or console errors');
    console.log('SUMMARY PASS indoor wall clipping and late artwork');
  } else await gameplay();
} catch (error) {
  console.error('FAIL', error.message, JSON.stringify({ player: await state().catch(() => null), errors }));
  console.error('SUMMARY FAIL', error.message, JSON.stringify({ player: await state().catch(() => null), errors }));
  throw error;
} finally { await browser.close(); }
