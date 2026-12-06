// PR #160 のスクリーンショット：本編の「タップで開始」と、押した後のオープニング（開発サーバーを起動してから実行）。
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');

const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const out = import.meta.dirname;
const browser = await chromium.launch();
for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  await page.goto(base);
  await page.locator('#opening-tap').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(out, `${name}-tap.png`) });
  await page.locator('#opening-tap').click();
  await page.locator('#opening-menu').waitFor({ state: 'visible', timeout: 20000 });
  await page.screenshot({ path: path.join(out, `${name}-title.png`) });
  await page.close();
}
await browser.close();
