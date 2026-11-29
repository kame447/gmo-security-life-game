// 年代別の見た目の確認画像を撮る。Vite を --port 5317 で起動してから実行する（node scripts/capture-age-appearance.mjs）。
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const base = process.env.AGE_REVIEW_BASE ?? 'http://127.0.0.1:5317';
const out = resolve(process.env.AGE_REVIEW_OUT ?? '../docs/review/age-appearance-20261130');
const sizes = [{ name: 'pc', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }];
const stages = ['junior-high', 'high-school', 'university', 'work', 'later'];
const custom = 'silhouette=type-b&hairStyle=bob&hairColor=black&outfit=overalls&outfitColor=green';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const size of sizes) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    for (const [name, query] of [['compare-default', ''], ['compare-custom', `?${custom}`]]) {
      await page.goto(`${base}/appearance-review.html${query}`);
      await page.waitForSelector('#later canvas');
      await page.screenshot({ path: resolve(out, `${size.name}-${name}.png`), fullPage: true });
    }
    for (const stage of stages) {
      const game = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2 });
      const gp = await game.newPage();
      gp.on('pageerror', e => errors.push(String(e)));
      await gp.goto(`${base}/?skipOpening=1&localReview=age-${stage}`);
      await gp.waitForSelector('canvas');
      await gp.waitForTimeout(1500);
      await gp.screenshot({ path: resolve(out, `${size.name}-game-${stage}.png`) });
      await game.close();
    }
    await context.close();
    if (errors.length) { console.error('ERRORS', size.name, errors); process.exitCode = 1; }
    console.log('done', size.name);
  }
} finally { await browser.close(); }
