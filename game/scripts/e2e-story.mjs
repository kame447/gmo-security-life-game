// ストーリーの流れ（docs/features/story.md）を実ブラウザで確認する：2階で目覚める → 階段 → 玄関で呼び止め →
// 母親からスマホ → お使い → 自転車の購入（偽サイトを選ぶ）→ 中学のステージ開始 → 再読み込みで再開。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { pressWorldDirection } from './lib/world-input.mjs';

const url = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
let passed = 0;
async function check(name, action) { await action(); passed++; console.log(`PASS ${name}`); }
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const state = page => page.evaluate(() => ({ area: window.__slg.game.player.areaId, phase: window.__slgStory?.phase,
  dialog: window.__slg.game.dialog, hud: document.querySelector('#story-hud')?.textContent ?? '' }));

/** Stand next to the interaction with this eventKey, facing it (position only; the talk itself uses the real key). */
async function face(page, eventKey) {
  const ok = await page.evaluate(key => {
    const game = window.__slg.game;
    for (const area of game.world.areas.values()) {
      const target = area.interactions.find(i => i.eventKey === key);
      if (!target) continue;
      for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
        if (area.solid[y * area.width + x] || area.portalAt.has(y * area.width + x)) continue;
        for (const facing of ['up', 'right', 'down', 'left']) {
          game.player = { areaId: area.def.id, x: x * 16 + 8, y: y * 16 + 15, facing };
          if (game.facingInteraction()?.id === target.id) return true;
        }
      }
    }
    return false;
  }, eventKey);
  assert.ok(ok, `cannot face ${eventKey}`);
}
/** Press Z until no dialog is open (the story may queue several). */
async function readAll(page) {
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(60);
    if (await page.locator('#story-guide').isVisible()) { await page.keyboard.press('KeyZ'); continue; }
    const open = await page.evaluate(() => !!window.__slg.game.dialog || !document.querySelector('#life-choice')?.hidden);
    if (!open) { await page.waitForTimeout(150); if (!(await page.evaluate(() => !!window.__slg.game.dialog || !document.querySelector('#story-guide')?.hidden))) return; }
    if (await page.evaluate(() => !document.querySelector('#life-choice')?.hidden)) return;
    await page.keyboard.press('KeyZ');
  }
}
async function hold(page, key, ms) { await pressWorldDirection(page, key, ms); }

const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${url}/?story=1&skipOpening=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__slg?.game && !!window.__slgStory);
  await page.locator('#view').focus();

  await check('wakes up in the upstairs bedroom with no phone and no bicycle', async () => {
    await page.waitForFunction(() => document.querySelector('#story-hud')?.textContent?.includes('お母さんに話しかけよう'));
    assert.equal((await state(page)).area, 'home-family-2f');
    // The touch pad itself is off on desktop; the bicycle button carries its own hidden attribute.
    assert.equal(await page.locator('#touch [data-bike]').evaluate(b => b.hidden), true);
    await page.waitForFunction(() => window.__slg.game.dialog?.lines[0]?.includes('朝だ'));
    await page.waitForTimeout(1900); // let the wake-up fade finish for the screenshot
    await shot(page, '01-wake');
    await readAll(page);
    assert.equal(await page.evaluate(() => window.__slg.game.phone.isOwned), false);
    assert.doesNotMatch(await page.locator('#hint').textContent(), /じてんしゃ/);
  });

  await check('walks to the stairs and goes down to the first floor', async () => {
    await hold(page, 'ArrowRight', 1300);
    await hold(page, 'ArrowUp', 600);
    await page.waitForFunction(() => window.__slg.game.player.areaId === 'home-family-interior');
    await page.waitForTimeout(400);
    await shot(page, '02-downstairs');
  });

  await check('the front door is closed until the mother is met', async () => {
    await page.evaluate(() => { window.__slg.game.player = { areaId: 'home-family-interior', x: 7 * 16 + 16, y: 10 * 16 + 15, facing: 'down' }; });
    await hold(page, 'ArrowDown', 700);
    const s = await state(page);
    assert.equal(s.area, 'home-family-interior');
    assert.equal(s.dialog?.speaker, '母');
    await shot(page, '03-door-blocked');
    await readAll(page);
  });

  await check('the mother hands over the phone and the errands', async () => {
    await face(page, 'home.mother');
    await page.keyboard.press('KeyZ');
    await page.waitForFunction(() => window.__slg.game.phone.isOwned);
    await shot(page, '04-phone');
    await readAll(page);
    const { hud } = await state(page);
    assert.match(hud, /今日の予定/);
    assert.doesNotMatch(hud, /\d+\/\d+/, 'progress counts are hidden from the HUD');
    assert.equal(await page.locator('#menu button', { hasText: 'スマホ' }).isDisabled().catch(() => false), false);
  });

  await check('the errands are done by talking to their people, and the notebook is bought on the shop screen', async () => {
    // The minimap marks every remaining errand (docs/features/story.md: お使い).
    await page.evaluate(() => { window.__slg.game.player = { areaId: 'town-main', x: 30 * 16 + 8, y: 30 * 16 + 15, facing: 'down' }; });
    await page.waitForFunction(() => document.querySelector('#minimap-button canvas')?.dataset.goalPending?.split(' ').length === 4);
    await shot(page, '05a-minimap-errands');
    for (const key of ['school.route', 'park.friend', 'station.staff']) {
      await face(page, key);
      await page.keyboard.press('KeyZ');
      await readAll(page);
    }
    assert.equal((await state(page)).phase, 'errands');
    const before = await page.evaluate(() => window.__slg.game.assets.moneyYen);
    await face(page, 'shopping.konbini.clerk');
    await page.keyboard.press('KeyZ');
    await page.locator('#shop-panel').waitFor({ state: 'visible' });
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#shop-checkout').isVisible(), false);
    assert.equal(await page.locator('.shop-product.is-selected').count(), 0);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#shop-checkout').isVisible(), true);
    assert.equal(await page.locator('#shop-confirm').isDisabled(), true);
    assert.match(await page.locator('#shop-notice').innerText(), /先にノート/);
    assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), before);
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('.shop-product.is-selected .shop-product-name').innerText(), 'ノート');
    await page.keyboard.press('Enter');
    await page.locator('#shop-confirm').click();
    await page.waitForFunction(() => window.__slg.game.assets.quantity('notebook') === 1);
    await shot(page, '05b-shop-notebook');
    await page.keyboard.press('Escape');
    await page.locator('#shop-panel').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), before - 160);
    await page.waitForFunction(() => window.__slg.game.dialog?.lines[0]?.includes('ノートを買えた'));
    await readAll(page);
    assert.equal((await state(page)).phase, 'return-home');
    await page.evaluate(() => { window.__slg.game.player = { areaId: 'town-main', x: 30 * 16 + 8, y: 30 * 16 + 15, facing: 'down' }; });
    await page.waitForFunction(() => document.querySelector('#minimap-button canvas')?.dataset.goalPending === 'home-family');
    await shot(page, '05-errands-done');
  });

  await check('buying the bicycle shows five sites; the fake one is explained and the bicycle still arrives', async () => {
    await face(page, 'home.mother');
    await page.keyboard.press('KeyZ');
    await page.waitForFunction(() => window.__slg.game.dialog?.lines.some(line => line.includes('口コミや評判')));
    assert.equal(await page.evaluate(() => window.__slg.game.phone.chatThreads.some(t => t.id === 'mother')), false);
    await readAll(page);
    await page.locator('#btn-phone').click();
    // First acquisition offers PIN setup. This scenario chooses to defer it and continues the original purchase flow.
    await page.locator('[data-phone-pin="setup"]').waitFor();
    await page.locator('[data-pin-later]').click();
    await page.locator('[data-app="web"]').click();
    await page.locator('.phone-web-input').fill('自転車');
    await page.locator('.phone-web-input').press('Enter');
    await page.locator('[data-web-result]').first().waitFor();
    assert.equal(await page.locator('[data-web-result]').count(), 5);
    await shot(page, '06-bike-sites');
    await page.locator('[data-web-result="https://super-cycle-sale.example/bicycle"]').click();
    await page.locator('.phone-web-order-start').click();
    await page.locator('.phone-web-order-confirm').click();
    await page.locator('#phone-close').click();
    await readAll(page);
    await page.waitForFunction(() => window.__slgStory.phase === 'stage', null, { timeout: 5000 });
    await readAll(page);
    const s = await state(page);
    assert.doesNotMatch(s.hud, /（\d+\/\d+）/);
    assert.match(s.hud, /中学生\s*学校の玄関でクラス案内を確認しよう/);
    assert.equal(await page.locator('#touch [data-bike]').evaluate(b => b.hidden), false);
    assert.match(await page.locator('#hint').textContent(), /B：じてんしゃ|しらべる/);
    await shot(page, '07-stage');
  });

  await check('admission day is announced directly, not through an artificial school mail', async () => {
    await readAll(page);
    assert.notEqual((await state(page)).area, 'school-classroom-interior');
    const mails = await page.evaluate(() => window.__slg.game.phone.mails.map(m => m.subject));
    assert.ok(!mails.includes('入学式のお知らせ'), mails.join());
  });

  await check('the dialog log re-reads the errands and the bicycle choice', async () => {
    await readAll(page);
    await page.locator('#btn-log').click();
    await page.waitForSelector('#dialog-log:not([hidden])');
    const text = await page.locator('#dialog-log').textContent();
    assert.match(text, /入学の準備/);
    assert.match(text, /通学路を確認する/);
    assert.match(text, /▶ CYCLE SELECTで自転車を注文/);
    assert.match(text, /所在地や連絡先、支払い方法/);
    assert.match(text, /未配送や連絡不能/);
    await shot(page, '08-dialog-log');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#dialog-log', { state: 'hidden' });
  });

  await check('the stage resumes after a reload', async () => {
    await readAll(page);
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await page.goto(`${url}/?skipOpening=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.__slgStory);
    const resumed = await page.evaluate(() => ({ phase: window.__slgStory.phase, phone: window.__slg.game.phone.isOwned,
      stepLayout: window.__slgStory.save().stepLayout }));
    assert.equal(resumed.phase, 'stage');
    assert.equal(resumed.phone, true);
    assert.equal(resumed.stepLayout, 'experiences-v1');
  });

  assert.deepEqual(errors, []);
  console.log(`\n${passed} passed`);
} finally {
  await browser.close();
}
