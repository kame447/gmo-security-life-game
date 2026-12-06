/** Real keyboard/touch exploration and screenshots of the live game; no substituted artwork. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined;
const root = path.resolve(arg('--root') ?? path.join(here, '../../..'));
const output = path.resolve(arg('--out') ?? path.join(here, 'oblique'));
const gameRoot = path.join(root, 'game'), require = createRequire(path.join(gameRoot, 'package.json'));
const { chromium } = require('playwright');
await mkdir(output, { recursive: true });
let server, origin = process.env.SLG_URL;
if (!origin) {
  const { createServer } = await import(pathToFileURL(require.resolve('vite')));
  server = await createServer({ root: gameRoot, server: { host: '127.0.0.1', port: 0, watch: null, hmr: false }, logLevel: 'error' });
  await server.listen(); origin = `http://127.0.0.1:${server.httpServer.address().port}`;
}
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  ...(process.env.SLG_BROWSER_ARGS ? { args: JSON.parse(process.env.SLG_BROWSER_ARGS) } : {}),
});
const manifest = { source: 'Live game renderer and real keyboard/touch input', camera: 'Fixed on the reviewed building to compare occlusion', checks: [], errors: [] };

async function hold(page, touch, direction, operation) {
  const key = { right: 'ArrowRight', up: 'ArrowUp' }[direction];
  if (!touch) {
    await page.keyboard.down(key);
    try { await operation(); } finally { await page.keyboard.up(key); }
  } else {
    const box = await page.locator(`#touch [data-dir="${direction}"]`).boundingBox();
    assert.ok(box, 'Touch direction button must be visible');
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    try { await operation(); } finally { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  }
}

try {
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    const mobile = device === 'mobile';
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile });
    const page = await context.newPage(), touch = mobile ? await context.newCDPSession(page) : null;
    page.on('pageerror', error => manifest.errors.push(error.message));
    await page.goto(`${origin}/?review=1&skipOpening=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slg?.game);
    if (mobile && !await page.locator('#touch').isVisible()) await page.locator('#btn-touch').tap();
    await page.evaluate(() => {
      const { renderer } = window.__slg, original = renderer.draw.bind(renderer);
      renderer.draw = (view, time) => original(window.__buildingReviewCamera ? {
        area: view.area, player: view.player, appearance: view.appearance, moving: view.moving, walkTime: view.walkTime,
        running: view.running, riding: view.riding, ambientLife: view.ambientLife, dialog: view.dialog,
        camera: window.__buildingReviewCamera,
      } : view, time);
    });
    for (const [name, areaId, facilityId] of [
      ['main-bookstore', 'town-main', 'shop-bookstore'], ['main-konbini', 'town-main', 'shop-konbini'],
      ['neighbor-bookstore', 'town-neighbor', 'neighbor-shop-bookstore'], ['neighbor-university', 'town-neighbor', 'university'],
    ]) {
      const scene = await page.evaluate(async ({ areaId, facilityId }) => {
        const { objectGroundFootprint } = await import('/src/core/object-geometry.ts');
        const { positionAt, canStand } = await import('/src/map/explorer.ts');
        const { game, renderer } = window.__slg, area = game.world.areas.get(areaId);
        const building = area.objects.find(object => object.facilityId === facilityId), base = objectGroundFootprint(building);
        const row = base.y - 1, start = { areaId, x: building.x - 1, y: row, facing: 'right' };
        game.player = positionAt(start);
        if (!canStand(area, game.player.x, game.player.y)) throw new Error(`Blocked rear lane start: ${facilityId}`);
        window.__buildingReviewCamera = { centerX: (building.x + building.w / 2) * 16,
          centerY: (building.y + building.h / 2) * 16, zoom: renderer.stats.zoom };
        return { areaId, facilityId, row, startX: game.player.x, y: game.player.y,
          middleX: (building.x + building.w / 2) * 16, endX: (building.x + building.w + 0.5) * 16,
          wallX: building.x + 1, frontY: base.y + base.h, base };
      }, { areaId, facilityId });
      await page.locator('#view').focus();
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(output, `${device}-${name}-before-rear.png`) });
      await hold(page, touch, 'right', () => page.waitForFunction(x => window.__slg.game.player.x >= x, scene.middleX, { timeout: 12_000, polling: 'raf' }));
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(output, `${device}-${name}-behind.png`) });
      await hold(page, touch, 'right', () => page.waitForFunction(x => window.__slg.game.player.x >= x, scene.endX, { timeout: 15_000, polling: 'raf' }));
      const end = await page.evaluate(() => ({ ...window.__slg.game.player }));
      assert.equal(end.areaId, areaId); assert.ok(end.x >= scene.endX); assert.ok(Math.abs(end.y - scene.y) < 1);
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(output, `${device}-${name}-after-rear.png`) });
      // Test an ordinary wall, away from the live entrance: the upper projection must not open the base.
      await page.evaluate(async scene => {
        const { positionAt } = await import('/src/map/explorer.ts');
        window.__slg.game.player = positionAt({ areaId: scene.areaId, x: scene.wallX, y: scene.frontY, facing: 'up' });
      }, scene);
      await hold(page, touch, 'up', () => page.waitForTimeout(450));
      const stopped = await page.evaluate(() => ({ ...window.__slg.game.player }));
      assert.equal(stopped.areaId, areaId); assert.ok(stopped.y >= scene.frontY * 16 + 8, `${name}: base wall became passable`);
      await page.screenshot({ path: path.join(output, `${device}-${name}-front.png`) });
      manifest.checks.push({ device, areaId, facilityId, rear: { fromX: scene.startX, toX: end.x, y: end.y }, wallBlocked: true });
      console.log(`PASS ${device} ${name}: rear crossing and front wall`);
    }
    await context.close();
  }
  assert.deepEqual(manifest.errors, []);
} finally {
  await writeFile(path.join(output, 'walkbehind-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await browser.close(); await server?.close();
}
console.log(JSON.stringify({ checks: manifest.checks.length, errors: manifest.errors, output }));
