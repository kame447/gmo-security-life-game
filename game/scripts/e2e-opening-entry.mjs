import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
base.search = '';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
// オープニングの曲が鳴り始め、本編に入ると止まることを確かめるため、作られた AudioContext を記録する。
await context.addInitScript(() => {
  const Native = window.AudioContext;
  window.__audioContexts = [];
  window.AudioContext = class extends Native {
    constructor(...args) { super(...args); window.__audioContexts.push(this); }
  };
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

async function opening(variant = 'c') {
  // 音を出すには操作が要るため、「タップで開始」を押すまで演出も曲も始めない。押すと両方を頭から同時に始める。
  const tap = page.locator('#opening-tap');
  await tap.waitFor({ state: 'visible' });
  assert.equal(await page.locator('#opening-skip').isVisible(), false);
  assert.equal(await page.locator('#opening-menu').isVisible(), false);
  assert.equal(await page.evaluate(() => window.__audioContexts.length), 0);
  await tap.click();
  assert.equal(await tap.isHidden(), true);
  await page.waitForFunction(expected => document.querySelector('#opening')?.dataset.variant === expected, variant);
  await page.waitForFunction(() => window.__audioContexts.at(-1)?.state === 'running');
  assert.equal(await page.locator('#opening-skip').isVisible(), true);
  await page.locator('#opening-menu [data-id="new"]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#opening').isVisible(), true);
}

try {
  await page.goto(base.href);
  await opening();
  await page.locator('#opening-skip').click();
  assert.equal(await page.locator('#opening-menu [data-id="continue"]').isDisabled(), true);
  await page.locator('#opening-menu [data-id="new"]').click();
  const creation = page.locator('#character-create');
  // 名前 → 性別 → 性格 → 確認
  await creation.getByRole('button', { name: 'つぎへ' }).click();
  await creation.getByRole('button', { name: 'つぎへ' }).click();
  await creation.getByRole('button', { name: 'つぎへ' }).click();
  await creation.getByRole('button', { name: 'この主人公ではじめる' }).click();
  await page.waitForFunction(() => !!window.__slg?.game);
  assert.equal(await page.locator('#opening').isHidden(), true);
  assert.equal(await page.evaluate(() => window.__audioContexts[0].state), 'closed');
  // 「はじめから」は序章を新しく始め、2階の自室から目覚める（docs/features/story.md）。
  assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), 'home-family-2f');
  assert.equal(await page.evaluate(() => window.__slgStory?.phase), 'meet-mother');

  await page.waitForFunction(() => !!localStorage.getItem('slg-map-save-v1'), { timeout: 10000 });
  await page.reload();
  await opening();
  await page.locator('#opening-skip').click();
  assert.equal(await page.locator('#opening-menu [data-id="continue"]').isEnabled(), true);
  await page.locator('#opening-menu [data-id="continue"]').click();
  await page.waitForFunction(() => !!window.__slg?.game);
  assert.equal(await creation.isHidden(), true);
  assert.equal(await page.locator('#opening').isHidden(), true);
  // 「つづきから」は保存した序章に戻る。
  assert.equal(await page.evaluate(() => window.__slg.game.player.areaId), 'home-family-2f');
  assert.ok(await page.evaluate(() => !!window.__slgStory));

  for (const variant of ['a', 'b']) {
    const preview = new URL('opening-preview.html', base);
    preview.searchParams.set('v', variant);
    await page.goto(preview.href);
    await page.waitForFunction(expected => document.querySelector('#opening')?.dataset.variant === expected, variant);
  }
  // 動きを減らす設定では演出に合わせた曲を鳴らさないため、「タップで開始」を挟まずにメニューを出す。
  const calmContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  try {
    const calmPage = await calmContext.newPage();
    await calmPage.goto(base.href);
    await calmPage.locator('#opening-menu [data-id="new"]').waitFor({ state: 'visible' });
    assert.equal(await calmPage.locator('#opening-tap').isHidden(), true);
  } finally {
    await calmContext.close();
  }
  const unsafeContext = await browser.newContext({ viewport: { width: 390, height: 720 } });
  await unsafeContext.addInitScript(() => {
    localStorage.setItem('slg-map-save-v1', '{not-json');
  });
  try {
    const unsafePage = await unsafeContext.newPage();
    await unsafePage.goto(base.href);
    await unsafePage.locator('#opening-tap').click();
    await unsafePage.waitForFunction(() => document.querySelector('#opening')?.dataset.variant === 'c');
    await unsafePage.locator('#opening-skip').click();
    await unsafePage.locator('#opening-menu [data-id="new"]').waitFor({ state: 'attached' });
    assert.equal(await unsafePage.locator('#opening-menu [data-id="new"]').isDisabled(), true);
    assert.equal(await unsafePage.locator('#opening-menu [data-id="continue"]').isDisabled(), true);
    assert.equal(await unsafePage.locator('#opening-error').isVisible(), true);
    await unsafePage.keyboard.press('Enter');
    assert.equal(await unsafePage.evaluate(() => localStorage.getItem('slg-map-save-v1')), '{not-json');
    assert.equal(await unsafePage.evaluate(() => Boolean(window.__slg?.game)), false);
  } finally {
    await unsafeContext.close();
  }

  assert.deepEqual(errors, []);
  console.log('PASS opening C with tap-to-start and BGM from the top, reduced motion without BGM, new/continue, malformed save guard, A/B previews');
} finally {
  await browser.close();
}
