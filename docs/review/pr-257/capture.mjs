// PR #257 居酒屋の外観（隣町の駅前広場の西どなり）のスクリーンショット。開発サーバーを起動してから実行する。
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.goto(new URL('?skipOpening=1', process.env.SLG_URL ?? 'http://127.0.0.1:5173/').href);
await page.waitForFunction(() => !!window.__slg?.game);
await page.evaluate(() => window.__slg.game.warp({ areaId: 'town-neighbor', x: 12, y: 49, facing: 'left' }));
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(import.meta.dirname, process.argv[2] ?? 'izakaya.png') });
await browser.close();
