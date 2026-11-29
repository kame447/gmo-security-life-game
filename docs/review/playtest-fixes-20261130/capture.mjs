// 統合版の実画面の一括確認。SLG_URL（既定 http://127.0.0.1:5331）で開発サーバーが起動している前提。
// 使い方: cd game && SLG_URL=http://127.0.0.1:5331 node ../docs/review/playtest-fixes-20261130/capture.mjs
// 取り込む試作が増えたら SCENES に1行足す。何度でも再実行できる（PNG と results.json を上書きする）。
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(resolve(here, '../../../game/package.json'))('playwright');
const base = (process.env.SLG_URL || 'http://127.0.0.1:5331').replace(/\/$/, '');
const origin = new URL(base).origin;
const out = process.env.SLG_SHOTS || here;
await mkdir(out, { recursive: true });

const VIEWPORTS = [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]];

// kind: page=開くだけ / evidence=会話を進めて選択肢の上のSNS画面まで / bicycle=母のチャット→検索 / age=自宅の1枚
const evidence = (id, name) => ({ name, path: `/?skipOpening=1&localReview=${id}`, kind: 'evidence' });
const age = (id, name) => ({ name, path: `/?skipOpening=1&localReview=${id}`, kind: 'age' });
const SCENES = [
  { name: 'review-index', path: '/review.html', kind: 'page' },
  { name: 'bicycle', path: '/?review=1&bicycleReview=1', kind: 'bicycle' },
  evidence('event-hs-trip-photo', 'trip-photo'),
  evidence('event-hs-photo', 'festival-photo'),
  evidence('event-hs-sns-profile', 'sns-profile'),
  { name: 'appearance-review', path: '/appearance-review.html', kind: 'page' },
  age('age-junior-high', 'age-junior-high'),
  age('age-high-school', 'age-high-school'),
  age('age-university', 'age-university'),
  age('age-work', 'age-work'),
  age('age-later', 'age-later'),
];

const steps = {
  async page() {},
  async age(page) { await page.waitForFunction(() => !!window.__slg?.game); await page.waitForTimeout(600); },
  async evidence(page, shot) {
    await page.waitForFunction(() => !!window.__slg?.game);
    await page.locator('#view').focus();
    for (let i = 0; i < 40 && await page.locator('#life-choice').isHidden(); i++) { await page.keyboard.press('KeyZ'); await page.waitForTimeout(150); }
    await page.locator('#event-evidence').waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(200);
  },
  async bicycle(page, shot, touch) {
    await page.waitForFunction(() => !!window.__slg?.game);
    const click = sel => touch ? page.locator(sel).tap() : page.locator(sel).click();
    await page.locator('[data-chat-conversation="mother"]').waitFor();
    await shot('1-mother-chat');
    await click('#phone-home'); await click('[data-app="web"]');
    const search = async word => { await page.locator('.phone-web-input').fill(word); await page.locator('.phone-web-input').press('Enter'); };
    await search('ざっし');
    await page.locator('.phone-web-empty').waitFor();
    await shot('2-no-result');
    await click('#phone-back');
    await search('自転車');
    await page.locator('[data-web-result]').first().waitFor();
    const count = await page.locator('[data-web-result]').count();
    if (count !== 3) throw new Error(`bicycle search returned ${count} results`);
    await page.waitForTimeout(200);
  },
};

const browser = await chromium.launch({ headless: true });
const results = [];
for (const [device, viewport] of VIEWPORTS) {
  for (const scene of SCENES) {
    const context = await browser.newContext({ viewport, hasTouch: device === 'phone', isMobile: device === 'phone', serviceWorkers: 'block' });
    const page = await context.newPage();
    const consoleErrors = [], external = [];
    page.on('pageerror', e => consoleErrors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u); });
    const files = [];
    const shot = async suffix => {
      const file = `${device}-${scene.name}${suffix ? `-${suffix}` : ''}.png`;
      await page.screenshot({ path: resolve(out, file) }); files.push(file);
    };
    let failure = null;
    try {
      await page.goto(`${base}${scene.path}`, { waitUntil: 'load' });
      await steps[scene.kind](page, shot, device === 'phone');
      await shot(scene.kind === 'bicycle' ? '3-results' : '');
    } catch (error) { failure = String(error.message ?? error).split('\n')[0]; await shot('failed').catch(() => {}); }
    results.push({ device, scene: scene.name, path: scene.path, files, consoleErrors, external, failure });
    console.log(device, scene.name, failure ? `FAIL ${failure}` : 'ok', `errors=${consoleErrors.length}`, `external=${external.length}`);
    await context.close();
  }
}
await browser.close();
await writeFile(resolve(out, 'results.json'), JSON.stringify({ base, results }, null, 2));
if (results.some(r => r.failure)) process.exit(1);
