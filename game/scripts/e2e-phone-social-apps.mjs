import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url = gameplayUrl(process.env.SLG_URL || 'http://127.0.0.1:5392/');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage(), errors = [], external = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(url).origin) external.push(r.url()); });
    const press = async selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    const shot = async name => { if (shots) await page.screenshot({ path: shots + '/' + (mobile ? 'mobile-' : 'desktop-') + name + '.png' }); };
    const open = async () => {
      await page.waitForFunction(() => !!window.__slg?.game);
      await press('#btn-phone'); await page.locator('#phone-device').waitFor();
    };
    await page.goto(url); await open();
    assert.equal(await page.locator('[data-app="picdays"]').count(), 0);
    assert.equal(await page.locator('[data-app="class-puzzle"]').count(), 0);
    await press('[data-app="store"]'); await shot('store');
    await press('[data-store-app="picdays"]');
    await press('[data-store-app="class-puzzle"]');
    await press('#phone-home'); await shot('home');
    assert.equal(await page.locator('[data-app="picdays"]').count(), 1);
    assert.equal(await page.locator('[data-app="class-puzzle"]').count(), 1);
    await press('[data-app="picdays"]');
    await page.locator('[data-social-app]').waitFor(); await shot('sns-feed');
    await press('[data-social-like="town-park"]');
    assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'), 'true');
    await press('[data-social-follow="town-park"]');
    await press('[data-social-tab="following"]');
    assert.equal(await page.locator('.social-post').count(), 1);
    await page.getByRole('button', { name: '＋ 投稿' }).click();
    await press('[data-topic="town"]'); await press('[data-audience="public"]'); await shot('sns-compose');
    await press('[data-social-publish]');
    await page.locator('[data-post-id]').waitFor(); await shot('sns-post');
    await press('[data-post-audience="private"]');
    assert.equal(await page.locator('[data-post-audience="private"]').getAttribute('aria-pressed'), 'true');
    await press('#phone-home');
    await press('[data-app="class-puzzle"]'); await shot('game');
    const tile = i => '[data-puzzle-tile="' + i + '"]';
    await press(tile(0)); await press(tile(1)); await shot('game-playing');
    await press('[data-puzzle-restart]');
    const remaining = new Set(Array.from({ length: 12 }, (_, i) => i));
    while (remaining.size) {
      const first = [...remaining][0]; let found = false;
      for (const second of [...remaining].slice(1)) {
        await press(tile(first)); await press(tile(second));
        if (await page.locator(tile(first)).isDisabled()) { remaining.delete(first); remaining.delete(second); found = true; break; }
      }
      assert.equal(found, true);
    }
    assert.match(await page.locator('.puzzle-result').innerText(), /クリア/);
    await shot('game-clear');
    await press('[data-puzzle-restart]');
    assert.equal(await page.locator('.puzzle-tile:disabled').count(), 0);
    await press('#phone-close');
    await page.reload(); await open();
    await press('[data-app="picdays"]');
    assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'), 'true');
    await press('[data-social-tab="mine"]');
    assert.equal(await page.locator('[data-post-audience="private"]').getAttribute('aria-pressed'), 'true');
    await press('#phone-home'); await press('[data-app="class-puzzle"]');
    assert.match(await page.locator('.puzzle-app .social-muted').last().innerText(), /クリア 1 回/);
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log('PASS ' + (mobile ? 'mobile' : 'desktop') + ' install, SNS, puzzle, save and reload, no external requests');
    await context.close();
  }
} finally { await browser.close(); }
