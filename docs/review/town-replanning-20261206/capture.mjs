/** Capture the real game renderer; no generated or substituted artwork. */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined;
const root = path.resolve(arg('--root') ?? path.join(here, '../../..'));
const output = path.resolve(arg('--out') ?? here);
const phase = arg('--phase') ?? 'after';
const projection = arg('--projection') ?? 'orthographic';
if (!['orthographic', 'isometric'].includes(projection)) throw new Error(`Unknown projection: ${projection}`);
const gameRoot = path.join(root, 'game');
const require = createRequire(path.join(gameRoot, 'package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite')));
const { chromium } = require('playwright');
await mkdir(output, { recursive: true });
const server = await createServer({ root: gameRoot, server: { host: '127.0.0.1', port: 0, watch: null, hmr: false }, logLevel: 'error' });
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  ...(process.env.SLG_BROWSER_ARGS ? { args: JSON.parse(process.env.SLG_BROWSER_ARGS) } : {}),
});
const errors = [];
const saveImage = async (name, data) => writeFile(path.join(output, name), Buffer.from(data.split(',')[1], 'base64'));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/?review=1&skipOpening=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slg?.game);
  const manifest = { phase, projection, maps: [], errors };
  const areaIds = ['town-main', 'town-neighbor', ...(phase === 'after' ?
    ['neighbor-shop-cafe-interior', 'neighbor-shop-bookstore-interior', 'neighbor-shop-konbini-interior'] : [])];
  for (const areaId of areaIds) {
    const result = await page.evaluate(async ({ areaId, projection }) => {
      const { Renderer } = await import('/src/render/renderer.ts');
      const { objectSprite, facadeDoor, projectedObjectBuilding } = await import('/src/render/sprites.ts');
      const { game } = window.__slg;
      const area = game.world.areas.get(areaId);
      const isometric = projection === 'isometric' && area.def.kind === 'outdoor';
      const canvas = document.createElement('canvas');
      const renderer = new Renderer(canvas);
      let imageWidth = area.width * 16, imageHeight = area.height * 16;
      let centerX = area.width * 8, centerY = area.height * 8;
      if (isometric) {
        const { projectWorld, unprojectWorld, projectedMapBounds } = await import('/src/core/projection.ts');
        const ground = projectedMapBounds(area.width * 16, area.height * 16);
        let left = ground.x, top = ground.y, right = ground.x + ground.w, bottom = ground.y + ground.h;
        for (const object of area.objects) {
          const sprite = projectedObjectBuilding?.(object, facadeDoor(area, object));
          if (!sprite) continue;
          const at = projectWorld(object.x * 16, object.y * 16);
          left = Math.min(left, at.x + sprite.ox); top = Math.min(top, at.y + sprite.oy);
          right = Math.max(right, at.x + sprite.ox + sprite.canvas.width);
          bottom = Math.max(bottom, at.y + sprite.oy + sprite.canvas.height);
        }
        left = Math.floor(left) - 16; top = Math.floor(top) - 16;
        right = Math.ceil(right) + 16; bottom = Math.ceil(bottom) + 16;
        imageWidth = right - left; imageHeight = bottom - top;
        const center = unprojectWorld(left + imageWidth / 2, top + imageHeight / 2);
        centerX = center.x; centerY = center.y;
      }
      renderer.resize(imageWidth, imageHeight, 1, imageWidth / 16);
      renderer.draw({ area, player: game.player, appearance: game.appearance, moving: false,
        walkTime: 0, dialog: {}, camera: { centerX, centerY, zoom: 1 },
        hidePlayer: true, instant: true, projection: isometric ? 'isometric' : 'orthographic' }, 0);
      const buildings = area.objects.filter(o => ['house', 'apartment', 'shop', 'school', 'university', 'gym', 'station', 'office'].includes(o.kind));
      const sheets = [];
      for (const [group, objects] of [['facilities', buildings.filter(o => o.facilityId)], ['homes', buildings.filter(o => !o.facilityId)]]) {
        for (let offset = 0; offset < objects.length; offset += 12) {
          const slice = objects.slice(offset, offset + 12);
          const sprites = slice.map(object => (isometric ? projectedObjectBuilding?.(object, facadeDoor(area, object)) : undefined)
            ?? objectSprite(object, facadeDoor(area, object)));
          const cellW = isometric ? Math.max(420, ...sprites.map(sprite => sprite.canvas.width + 36)) : 420;
          const cellH = isometric ? Math.max(280, ...sprites.map(sprite => sprite.canvas.height + 80)) : 280;
          const sheet = document.createElement('canvas');
          sheet.width = cellW * 3; sheet.height = 56 + cellH * Math.ceil(slice.length / 3);
          const c = sheet.getContext('2d'); c.imageSmoothingEnabled = false;
          c.fillStyle = '#f4f2eb'; c.fillRect(0, 0, sheet.width, sheet.height);
          c.fillStyle = '#1f393b'; c.font = '22px sans-serif';
          c.fillText(`${areaId} / ${group} / ${offset + 1}–${offset + slice.length}`, 20, 35);
          slice.forEach((o, index) => {
            const sprite = sprites[index];
            const x = index % 3 * cellW, y = 56 + Math.floor(index / 3) * cellH;
            const scale = Math.max(1, Math.min(2, Math.floor((cellW - 36) / sprite.canvas.width), Math.floor((cellH - 75) / sprite.canvas.height)));
            c.fillStyle = '#dce6ce'; c.fillRect(x + 10, y + 8, cellW - 20, cellH - 62);
            c.drawImage(sprite.canvas, x + (cellW - sprite.canvas.width * scale) / 2,
              y + cellH - 64 - sprite.canvas.height * scale, sprite.canvas.width * scale, sprite.canvas.height * scale);
            c.fillStyle = '#233c3c'; c.font = '14px monospace';
            c.fillText(o.facilityId ?? o.id, x + 18, y + cellH - 34);
            c.font = '12px monospace'; c.fillText(`${o.style ?? o.kind} | ${o.w} x ${o.h}`, x + 18, y + cellH - 15);
          });
          sheets.push({ name: `${areaId}-${group}-${offset / 12 + 1}`, png: sheet.toDataURL() });
        }
      }
      return { id: areaId, width: area.width, height: area.height, imageWidth, imageHeight, projection: isometric ? 'isometric' : 'orthographic', png: canvas.toDataURL(), sheets,
        buildings: buildings.map(({ id, kind, facilityId, style, x, y, w, h }) => ({ id, kind, facilityId, style, x, y, w, h })) };
    }, { areaId, projection });
    await saveImage(`${phase}-${areaId}.png`, result.png);
    console.log(`Captured ${phase} ${areaId}`);
    if (phase === 'after') for (const sheet of result.sheets) await saveImage(`${phase}-${sheet.name}.png`, sheet.png);
    manifest.maps.push({ id: result.id, width: result.width, height: result.height,
      imageWidth: result.imageWidth, imageHeight: result.imageHeight, projection: result.projection, buildings: result.buildings });
  }
  for (const [device, viewport] of [['pc', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, hasTouch: device === 'mobile', isMobile: device === 'mobile' });
    const view = await context.newPage();
    view.on('pageerror', error => errors.push(error.message));
    await view.goto(`${origin}/?review=1&skipOpening=1`, { waitUntil: 'networkidle' });
    await view.waitForFunction(() => !!window.__slg?.game);
    await view.evaluate(projection => { window.__slg.game.projection = projection; }, projection);
    for (const [name, areaId, facilityId] of [
      ['main-station', 'town-main', 'station'], ['main-home', 'town-main', 'home-family'],
      ['main-shops', 'town-main', 'shop-bookstore'], ['neighbor-station', 'town-neighbor', 'station-neighbor'],
      ['neighbor-campus', 'town-neighbor', 'university'], ['neighbor-home', 'town-neighbor', 'neighbor-home'],
    ]) {
      await view.evaluate(async ({ areaId, facilityId }) => {
        const { positionAt } = await import('/src/map/explorer.ts');
        const { game } = window.__slg, area = game.world.areas.get(areaId);
        const portal = area.def.portals.find(p => p.facilityId === facilityId);
        if (!portal) throw new Error(`Missing entrance ${facilityId}`);
        game.player = positionAt({ areaId, x: portal.from.x, y: portal.from.y + 2, facing: 'up' });
      }, { areaId, facilityId });
      await view.waitForTimeout(400);
      await view.screenshot({ path: path.join(output, `${phase}-${device}-${name}.png`), animations: 'disabled' });
      console.log(`Captured ${phase} ${device} ${name}`);
    }
    await context.close();
  }
  await writeFile(path.join(output, `${phase}-manifest.json`), JSON.stringify(manifest, null, 2) + '\n');
  if (errors.length) throw new Error(`Browser errors: ${errors.join('\n')}`);
  console.log(JSON.stringify({ phase, output, maps: manifest.maps.map(m => ({ id: m.id, buildings: m.buildings.length })), errors }));
} finally {
  await browser.close();
  await server.close();
}
