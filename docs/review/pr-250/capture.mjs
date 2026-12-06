// PR のスクリーンショット：中学校・高校の 1 階の昇降口（開発サーバーを起動してから実行）。
// 使い方: SLG_URL=http://127.0.0.1:5173/ node capture.mjs [名前の先頭]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const out = path.dirname(fileURLToPath(import.meta.url)), prefix = process.argv[2] ?? '';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.goto(new URL('?skipOpening=1', process.env.SLG_URL ?? 'http://127.0.0.1:5173/').href);
await page.waitForFunction(() => window.__slg?.game);
for (const [name, areaId] of [['high-school', 'high-school-corridor-1f'], ['junior-high', 'school-corridor-1f']]) {
  await page.evaluate(areaId => window.__slg.game.warp({ areaId, x: 12, y: 7, facing: 'up' }), areaId);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(out, `${prefix}${name}.png`) });
}
await browser.close();
