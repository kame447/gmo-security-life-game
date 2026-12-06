// PR #175 のスクリーンショット：アイテム入手の画面（スマホ・自転車・ICカード）。開発サーバーを起動してから実行する。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
for (const [label, viewport] of [['desktop', { width: 900, height: 560 }], ['mobile', { width: 390, height: 700 }]]) {
  const page = await browser.newPage({ viewport });
  await page.goto(new URL('editor.html', base).href);
  for (const kind of ['bike', 'phone', 'ic']) {
    await page.evaluate(async item => {
      const { StoryGuidePanel } = await import('/src/ui/story-guide.ts');
      document.body.innerHTML = '<div id="stage" style="position:relative;width:100vw;height:100vh;background:#5c8a4f"></div>';
      document.body.style.margin = '0';
      new StoryGuidePanel(document.getElementById('stage'), () => {}).open({ kind: item });
    }, kind);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, `${prefix}${label}-${kind}.png`) });
  }
  await page.close();
}
await browser.close();
