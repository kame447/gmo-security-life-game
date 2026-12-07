// 大学の交流室で、進路の先輩と話す段階の行き先の矢印。開発サーバーを起動してから実行する。
// 使い方: SLG_URL=http://127.0.0.1:5173/ node capture.mjs [名前の先頭]
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const prefix = process.argv[2] ?? '';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.goto(new URL('?localReview=univ-career&skipOpening=1', process.env.SLG_URL ?? 'http://127.0.0.1:5173/').href);
await page.waitForFunction(() => !!window.__slg?.game);
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(import.meta.dirname, `${prefix}university.png`) });
await browser.close();
