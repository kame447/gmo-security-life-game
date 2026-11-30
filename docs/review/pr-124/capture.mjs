// 使い方: node docs/review/pr-124/capture.mjs [URL]
// 1. 歩き・自転車の4方向を、若いとき（中学生）と中年・老後で並べた見本（4倍）。
// 2. ストーリーの段階を中学生と中年・老後にしたときの、駅前の商店街のゲーム画面（PC 1280x800・スマホ縦 390x844）。
import { chromium } from '../../../game/node_modules/playwright/index.mjs';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] || 'http://127.0.0.1:5324/';
const out = fileURLToPath(new URL('.', import.meta.url));
const browser = await chromium.launch({ headless: true });

const sheet = await browser.newPage({ viewport: { width: 900, height: 500 } });
await sheet.goto(`${base}?skipOpening=1`, { waitUntil: 'networkidle' });
await sheet.evaluate(async () => {
  const { playerSprite } = await import('/src/render/sprites.ts');
  const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
  document.body.innerHTML = '';
  const cv = document.createElement('canvas'); cv.width = 900; cv.height = 500; document.body.append(cv);
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.fillStyle = '#e9e4d6'; c.fillRect(0, 0, 900, 500);
  const looks = [DEFAULT_APPEARANCE, { ...DEFAULT_APPEARANCE, hairStyle: 'bob', hairColor: 'black', silhouette: 'type-b', outfitColor: 'red' }];
  let y = 10;
  for (const look of looks) for (const stage of ['junior-high', 'later']) {
    let x = 10;
    for (const riding of [false, true]) for (const facing of ['down', 'right', 'up', 'left']) {
      const s = playerSprite(look, facing, 0, riding, stage);
      c.drawImage(s.canvas, x, y, s.canvas.width * 4, s.canvas.height * 4); x += s.canvas.width * 4 + 10;
    }
    y += 122;
  }
});
await sheet.screenshot({ path: `${out}sheet.png` });
await sheet.close();

for (const [name, viewport, touch] of [['desktop', { width: 1280, height: 800 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  for (const [label, stageIndex] of [['junior-high', 0], ['later', 4]]) {
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.goto(`${base}?skipOpening=1&story=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slg?.game && !!window.__slgStory);
    await page.evaluate(async stageIndex => {
      const { SHOP_ENTRANCES } = await import('/src/world/shops/index.ts');
      const { positionAt } = await import('/src/map/explorer.ts');
      window.__slgStory.state.stageIndex = stageIndex;
      window.__slg.game.dialog = null;
      const door = SHOP_ENTRANCES.find(p => p.id === 'bookstore-enter').from;
      window.__slg.game.player = positionAt({ areaId: 'town-main', x: door.x, y: door.y + 2, facing: 'down' });
    }, stageIndex);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}${name}-${label}.png` });
    await context.close();
  }
}
await browser.close();
