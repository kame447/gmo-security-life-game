// PR のスクリーンショット：序章の自宅・中学の段階の自宅・中学校の廊下での主人公の服（開発サーバーを起動してから実行）。
// 使い方: SLG_URL=http://127.0.0.1:5173/ node capture.mjs [名前の先頭]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../game/package.json', import.meta.url))('playwright');
const out = path.dirname(fileURLToPath(import.meta.url)), prefix = process.argv[2] ?? '';
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch();
const shot = async (query, name, warp) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.goto(new URL(query, base).href);
  await page.waitForFunction(() => window.__slg?.game);
  if (warp) await page.evaluate(warp => window.__slg.game.warp(warp), warp);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, `${prefix}${name}.png`) });
  await page.close();
};
await shot('?skipOpening=1', 'prologue-home');
await shot('?localReview=jh-invite&skipOpening=1', 'jh-home');
await shot('?localReview=jh-invite&skipOpening=1', 'jh-school', { areaId: 'school-corridor-1f', x: 12, y: 6, facing: 'down' });
await browser.close();
