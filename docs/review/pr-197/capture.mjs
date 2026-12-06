// PR #197 のスクリーンショット：主人公の歩き（1・2）と走り（3・4・5）のコマを向き・年代ごとに並べる（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 760 } });
await page.goto(new URL('editor.html', base).href);
await page.evaluate(async () => {
  const { playerSprite } = await import('/src/render/sprites.ts');
  const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
  const girl = { ...DEFAULT_APPEARANCE, silhouette: 'type-b', hairStyle: 'bob', outfitColor: 'red' };
  const rows = [['こども・正面', DEFAULT_APPEARANCE, 'down', undefined], ['こども・横', DEFAULT_APPEARANCE, 'right', undefined],
    ['こども・後ろ', DEFAULT_APPEARANCE, 'up', undefined], ['タイプB・横', girl, 'left', undefined], ['高校生・横', DEFAULT_APPEARANCE, 'right', 'high-school'],
    ['社会人・正面', girl, 'down', 'work']];
  const scale = 4;
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:8px;background:#e9e3d3;font:14px sans-serif;color:#2b2420';
  const head = document.createElement('div'); head.style.cssText = 'display:flex;gap:6px;padding-left:120px;font-weight:bold';
  for (const label of ['立ち', '歩き1', '歩き2', '走り:踏み出し', '走り:足を運ぶ', '走り:逆足']) {
    const cell = document.createElement('div'); cell.textContent = label; cell.style.cssText = `width:${18 * scale + 24}px;text-align:center`; head.append(cell);
  }
  document.body.append(head);
  for (const [label, look, facing, stage] of rows) {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:flex-end;gap:6px';
    const title = document.createElement('div'); title.textContent = label; title.style.cssText = 'width:114px;font-weight:bold';
    row.append(title);
    for (const frame of [0, 1, 2, 3, 4, 5]) {
      const sprite = playerSprite(look, facing, frame, false, stage);
      const canvas = document.createElement('canvas');
      canvas.width = (sprite.canvas.width + 6) * scale; canvas.height = (sprite.canvas.height + 2) * scale;
      canvas.style.cssText = 'margin:0 12px;background:#d8cfb8';
      const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false;
      c.drawImage(sprite.canvas, 3 * scale, 2 * scale, sprite.canvas.width * scale, sprite.canvas.height * scale);
      row.append(canvas);
    }
    document.body.append(row);
  }
});
await page.screenshot({ path: path.join(out, 'run-frames.png'), fullPage: true });

// 実画面：Shift を押しながら下へ走っている途中を、間隔をずらして3枚撮る。
const game = await browser.newPage({ viewport: { width: 900, height: 560 } });
await game.goto(new URL('?skipOpening=1', base).href);
await game.waitForFunction(() => !!window.__slg?.game);
await game.waitForTimeout(500); await game.locator('#view').click();
await game.keyboard.down('Shift'); await game.keyboard.down('ArrowDown');
for (const [index, wait] of [[1, 120], [2, 40], [3, 40]]) {
  await game.waitForTimeout(wait);
  await game.screenshot({ path: path.join(out, `running-${index}.png`), clip: { x: 300, y: 160, width: 300, height: 240 } });
}
await game.keyboard.up('ArrowDown'); await game.keyboard.up('Shift');
await browser.close();
