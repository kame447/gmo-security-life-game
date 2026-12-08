import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dist = fileURLToPath(new URL('../dist-public/', import.meta.url));
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', ogg: 'audio/ogg' };
// The CI browser shard runs this spec without a prior build:public step; build when no artifact exists.
if (!existsSync(join(dist, 'release.json'))) execFileSync('npm', ['run', 'build:public'], { cwd: fileURLToPath(new URL('../', import.meta.url)), stdio: 'inherit' });
const manifest = JSON.parse(await readFile(join(dist, 'release.json'), 'utf8'));
assert.deepEqual(Object.keys(manifest.files).filter(path => path.endsWith('.html')), ['index.html']);
for (const [path, hash] of Object.entries(manifest.files)) {
  assert.equal(createHash('sha256').update(await readFile(join(dist, path))).digest('hex'), hash, path);
}
// Serve only verified build artifacts; unlike a dev server this cannot resolve source files.
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (path !== 'release.json' && !Object.hasOwn(manifest.files, path)) { res.writeHead(404).end(); return; }
  try { res.writeHead(200, { 'Content-Type': mime[path.split('.').at(-1)] ?? 'application/octet-stream' }).end(await readFile(join(dist, path))); }
  catch { res.writeHead(500).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 720 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    for (const path of ['/', '/?skipOpening=1&review=1&localReview=hs-start&story=1&townReview=main&trainInterval=20&v=a&utm_source=test']) {
      await page.goto(base + path);
      await page.locator('#opening-tap').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#opening-skip').isHidden(), true);
      assert.equal(await page.evaluate(() => location.search), path === '/' ? '' : '?utm_source=test');
      assert.equal(await page.evaluate(() => localStorage.length), 0, 'review seed must not write storage');
      await page.locator('#opening-tap').click();
      await page.waitForFunction(() => document.querySelector('#opening')?.dataset.variant === 'c');
      await page.locator('#opening-skip').click();
      await page.locator('#opening-menu [data-id="new"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#opening-menu [data-id="continue"]').isDisabled(), true);
    }
    await page.locator('#opening-menu [data-id="new"]').click();
    const creation = page.locator('#character-create');
    for (let i = 0; i < 3; i++) await creation.getByRole('button', { name: 'つぎへ' }).click();
    await creation.getByRole('button', { name: 'この主人公ではじめる' }).click();
    await page.waitForFunction(() => !!localStorage.getItem('slg-map-save-v1'));
    await page.reload();
    await page.locator('#opening-tap').click();
    await page.waitForFunction(() => document.querySelector('#opening')?.dataset.variant === 'c');
    await page.locator('#opening-skip').click();
    await page.locator('#opening-menu [data-id="continue"]').click();
    await page.locator('#opening').waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    await context.close();
    console.log('PASS public C opening, ignored review queries, new game and continue:', viewport);
  }
  const calm = await browser.newPage({ reducedMotion: 'reduce' });
  await calm.goto(base + '/?skipOpening=1');
  await calm.locator('#opening-menu [data-id="new"]').waitFor({ state: 'visible' });
  assert.equal(await calm.locator('#opening-tap').isHidden(), true);
  assert.equal(await calm.locator('#opening').getAttribute('data-variant'), 'c');
  await calm.close();
  for (const path of ['/opening-preview.html?v=a', '/editor.html', '/editor-preview.html', '/world-editor.html', '/review/school-first-day/index.html']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  console.log('PASS reduced motion and absence of review/editor pages');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
