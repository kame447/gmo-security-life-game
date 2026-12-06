// PR #239 のスクリーンショット：「みため」の画面（かたちの行がない）と、中学の制服（男の子・女の子）を並べたところ（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const out = import.meta.dirname;
const browser = await chromium.launch();
const game = await browser.newPage({ viewport: { width: 900, height: 600 } });
await game.goto(new URL('?skipOpening=1', base).href);
await game.waitForFunction(() => !!window.__slg?.game);
await game.locator('#btn-avatar').click();
await game.locator('#avatar-panel').waitFor({ state: 'visible' });
await game.screenshot({ path: path.join(out, 'avatar-panel.png') });
const sheet = await browser.newPage({ viewport: { width: 700, height: 220 } });
await sheet.goto(new URL('editor.html', base).href);
await sheet.evaluate(async () => {
  const { playerSprite } = await import('/src/render/sprites.ts');
  const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
  const girl = { ...DEFAULT_APPEARANCE, silhouette: 'type-b', hairStyle: 'bob', outfitColor: 'red' };
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:10px;background:#d6cdb4;display:flex;gap:14px;align-items:flex-end';
  for (const look of [DEFAULT_APPEARANCE, girl]) for (const facing of ['down', 'right', 'up']) {
    const s = playerSprite(look, facing, 0, false, 'junior-high'); const c = document.createElement('canvas');
    c.width = s.canvas.width * 6; c.height = s.canvas.height * 6; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(s.canvas, 0, 0, c.width, c.height); document.body.append(c);
  }
});
await sheet.screenshot({ path: path.join(out, 'jh-uniforms.png') });
await browser.close();
