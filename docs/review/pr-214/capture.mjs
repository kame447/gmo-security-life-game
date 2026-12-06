// PR #214 のスクリーンショット：ネコの拡大（横・正面・後ろ）と、町で散歩中の犬の近くにいるネコ（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
const sheet = await browser.newPage({ viewport: { width: 900, height: 260 } });
await sheet.goto(new URL('editor.html', base).href);
await sheet.evaluate(async () => {
  const { characterSprite } = await import('/src/render/sprites.ts');
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:10px;background:#d6cdb4;display:flex;gap:14px;align-items:flex-end';
  for (const id of ['player', 'cat']) for (const facing of id === 'cat' ? ['right', 'down', 'up', 'left'] : ['down']) {
    const sprite = characterSprite(id, facing, 0);
    const canvas = document.createElement('canvas'); canvas.width = sprite.canvas.width * 8; canvas.height = sprite.canvas.height * 8;
    const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(sprite.canvas, 0, 0, canvas.width, canvas.height);
    document.body.append(canvas);
  }
});
await sheet.screenshot({ path: path.join(out, `${prefix}cat-sheet.png`) });
// ネコだけを大きく（正面・横・後ろ）。
await sheet.evaluate(async () => {
  const { characterSprite } = await import('/src/render/sprites.ts');
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:10px;background:#d6cdb4;display:flex;gap:24px;align-items:flex-end';
  for (const facing of ['down', 'right', 'up']) {
    const sprite = characterSprite('cat', facing, 0);
    const canvas = document.createElement('canvas'); canvas.width = sprite.canvas.width * 14; canvas.height = 12 * 14;
    const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
    c.drawImage(sprite.canvas, 0, sprite.canvas.height - 12, sprite.canvas.width, 12, 0, 0, canvas.width, canvas.height);
    document.body.append(canvas);
  }
});
await sheet.screenshot({ path: path.join(out, `${prefix}cat-closeup.png`) });
const game = await browser.newPage({ viewport: { width: 800, height: 520 } });
await game.goto(new URL('?skipOpening=1', base).href);
await game.waitForFunction(() => !!window.__slg?.game);
// 犬を連れた人は町の 37 行目を歩く。ネコ（42, 36）の近くに立ち、犬が来るのを待って撮る。
await game.evaluate(() => window.__slg.game.warp({ areaId: 'town-main', x: 44, y: 38, facing: 'left' }));
await game.waitForFunction(() => window.__slg.game.ambientLife?.journeys?.walkers?.length !== 0, null, { timeout: 5000 }).catch(() => {});
await game.waitForTimeout(1500);
await game.screenshot({ path: path.join(out, `${prefix}cat-town.png`), clip: { x: 160, y: 110, width: 480, height: 300 } });
await browser.close();
