// PR #230 のスクリーンショット：中学・高校の主人公（タイプA・B、正面・横・後ろ）と、中学校の教室の生徒と並んだところ（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 330 } });
await page.goto(new URL('editor.html', base).href);
await page.evaluate(async () => {
  const { playerSprite, characterSprite } = await import('/src/render/sprites.ts');
  const { DEFAULT_APPEARANCE } = await import('/src/core/appearance.ts');
  const girl = { ...DEFAULT_APPEARANCE, silhouette: 'type-b', hairStyle: 'bob', outfitColor: 'red' };
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;padding:8px;background:#d6cdb4;font:bold 14px sans-serif';
  for (const [label, stage] of [['中学', 'junior-high'], ['高校', 'high-school']]) {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;align-items:flex-end;margin-bottom:6px';
    const t = document.createElement('div'); t.textContent = label; t.style.width = '40px'; row.append(t);
    const draw = sprite => { const c = document.createElement('canvas'); c.width = sprite.canvas.width * 4; c.height = sprite.canvas.height * 4;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(sprite.canvas, 0, 0, c.width, c.height); row.append(c); };
    for (const look of [DEFAULT_APPEARANCE, girl]) for (const facing of ['down', 'right', 'up']) draw(playerSprite(look, facing, 0, false, stage));
    if (stage === 'junior-high') for (const id of ['school-student-short', 'school-student-bob']) draw(characterSprite(id, 'down', 0));
    document.body.append(row);
  }
});
await page.screenshot({ path: path.join(out, `${prefix}uniform.png`) });
await browser.close();
