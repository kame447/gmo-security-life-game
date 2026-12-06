// PR #229 のスクリーンショット：学校の「玄関」の札（拡大）と、中学校の玄関まわり（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 700, height: 200 } });
await page.goto(new URL('editor.html', base).href);
await page.evaluate(async () => {
  const { objectSprite } = await import('/src/render/sprites.ts');
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:12px;background:#d6cdb4;display:flex;gap:24px';
  for (const style of ['entrance', 'class-1-1', 'up-2']) {
    const sprite = objectSprite({ id: 'label-' + style, kind: 'school-label', x: 0, y: 0, w: 3, h: 1, solid: false, layer: 'decal', style });
    const canvas = document.createElement('canvas'); canvas.width = sprite.canvas.width * 4; canvas.height = sprite.canvas.height * 4;
    const c = canvas.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(sprite.canvas, 0, 0, canvas.width, canvas.height);
    document.body.append(canvas);
  }
});
await page.screenshot({ path: path.join(out, `${prefix}label.png`) });
const game = await browser.newPage({ viewport: { width: 900, height: 560 } });
await game.goto(new URL('?skipOpening=1', base).href);
await game.waitForFunction(() => !!window.__slg?.game);
const spot = await game.evaluate(() => {
  for (const area of window.__slg.game.world.areas.values()) {
    const label = area.def.objects.find(o => o.kind === 'school-label' && o.style === 'entrance');
    if (label && area.def.id.startsWith('school')) return { areaId: area.def.id, x: label.x, y: label.y + 2 };
  }
});
await game.evaluate(s => window.__slg.game.warp({ ...s, facing: 'up' }), spot);
await game.waitForTimeout(600);
await game.screenshot({ path: path.join(out, `${prefix}school-entrance.png`) });
await browser.close();
