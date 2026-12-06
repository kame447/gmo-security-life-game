// PR #223 のスクリーンショット：自宅の1階と2階の階段（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const prefix = process.env.CAPTURE_PREFIX ?? '';
const out = import.meta.dirname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.goto(new URL('?skipOpening=1', base).href);
await page.waitForFunction(() => !!window.__slg?.game);
for (const [name, areaId, x, y] of [['home-1f', 'home-family-interior', 8, 9], ['home-2f', 'home-family-2f', 6, 5]]) {
  await page.evaluate(([id, tx, ty]) => window.__slg.game.warp({ areaId: id, x: tx, y: ty, facing: 'up' }), [areaId, x, y]);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, `${prefix}${name}.png`) });
}
await browser.close();
