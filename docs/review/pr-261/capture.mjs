// PR #261 のスクリーンショット：ひよこSNSの写真の場面 8 種（開発サーバーを起動してから実行。引数は保存先とポート番号）。
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 560 } });
await p.goto('http://127.0.0.1:' + (process.argv[3] ?? '5173') + '/editor.html');
await p.evaluate(async () => {
  const { illustratedScene } = await import('/src/ui/picdays-illustration.ts');
  const scenes = [['park-friends', 6, 'haru'], ['study-break', 14, 'self'], ['sports-team', 3, 'aoi'], ['portrait', 5, 'haru'], ['concert', 2, 'ゆい'], ['cafe-reading', 4, 'aoi'], ['train-interior', 8, 'ren'], ['book-library', 1, 'self']];
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;display:grid;grid-template-columns:repeat(4,240px);gap:6px;padding:6px;background:#eee;font:11px sans-serif';
  for (const [sc, seed, key] of scenes) { const d = document.createElement('div'); d.innerHTML = '<svg viewBox="0 0 160 160" style="width:240px;height:240px">' + illustratedScene(sc, seed, '', key) + '</svg>'; document.body.append(d); }
});
await p.waitForTimeout(400); await p.screenshot({ path: process.argv[2] }); await b.close();
