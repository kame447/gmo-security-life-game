// 八百屋の入口の前に主人公が立ち、入ろうとする通行人がふさがれている場面を動画で撮る。
// 使い方: game/ で開発サーバを起動し、REVIEW_URL=http://127.0.0.1:5173 SHOT_PREFIX=after node docs/review/pr-435/capture.mjs
// PR の GIF は、できた動画の最後の 2.5 秒の八百屋の入口まわりを切り出して作った：
//   ffmpeg -sseof -3.5 -t 2.5 -i <prefix>-greengrocer-door.webm -vf "crop=200:130:400:265,scale=400:260:flags=neighbor,fps=20,...palettegen/paletteuse" <prefix>-greengrocer-door-zoom.gif
// 通行人の動きは ambientSeed=1 で固定する。撮影の準備として、通行人の時間だけを 29.5 秒進めてから撮る。
import { chromium } from '../../../game/node_modules/playwright/index.mjs';
import { rename, rm, readdir, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = process.env.REVIEW_URL ?? 'http://127.0.0.1:5173';
const prefix = process.env.SHOT_PREFIX ?? 'after';
const here = fileURLToPath(new URL('.', import.meta.url));
const tmp = `${here}.video-${prefix}`;
const slot = 'slg-map-save-v1.review.npc-jitter';
const browser = await chromium.launch({ headless: true });
try {
  const setup = await browser.newPage();
  await setup.goto(`${base}/?review=1&skipOpening=1`, { waitUntil: 'networkidle' });
  const save = await setup.evaluate(async () => {
    const { Game } = await import('/src/session/game.ts');
    const { buildWorld } = await import('/src/world/index.ts');
    const game = new Game(buildWorld());
    game.player = { areaId: 'town-main', x: 200, y: 830, facing: 'up' };
    return game.serialize();
  });
  await setup.close();
  await mkdir(tmp, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1,
    recordVideo: { dir: tmp, size: { width: 960, height: 600 } },
    storageState: { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: slot, value: JSON.stringify(save) }] }] } });
  const page = await context.newPage();
  page.on('pageerror', error => console.log('PAGEERROR', error.message));
  await page.goto(`${base}/?skipOpening=1&ambientSeed=1&localReview=npc-jitter`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slg?.game);
  const trace = await page.evaluate(async () => {
    const game = window.__slg.game;
    const life = game.ambientLife;
    for (let i = 0; i < 29.5 * 60; i++) life.advanceBy(1 / 60, game.player);
    // 撮影中の 2 秒間、入口へ向かう通行人の位置を毎フレーム記録する。
    const near = () => life.journeys.walkers.find(w => w.visible && Math.hypot(w.x - game.player.x, w.y - game.player.y) < 40);
    const rows = [];
    for (let i = 0; i < 120; i++) {
      await new Promise(r => requestAnimationFrame(r));
      const w = near();
      rows.push(w ? `${w.x.toFixed(2)},${w.y.toFixed(2)},${w.facing}` : '-');
    }
    return rows;
  });
  await page.waitForTimeout(2000);
  const changes = trace.filter((row, i) => i && row !== trace[i - 1]).length;
  console.log(prefix, 'player', await page.evaluate(() => window.__slg.game.player), 'position changes in 120 frames:', changes, 'distinct:', new Set(trace).size);
  console.log(trace.slice(0, 8).join(' | '));
  await context.close();
  const [file] = await readdir(tmp);
  await rename(`${tmp}/${file}`, `${here}${prefix}-greengrocer-door.webm`);
  await rm(tmp, { recursive: true, force: true });
} finally { await browser.close(); }
