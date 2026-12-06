import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { afterPointer, assets, assertFits, observe, position, ready, restrictNetwork, shopUrl, VIEWPORTS } from './shop-review-helpers.mjs';

const stores = [
  { id: 'konbini', selector: '1', itemId: 'bottled-water', name: '水', price: 120 },
  { id: 'greengrocer', itemId: 'apple', name: 'りんご', price: 180 },
  { id: 'bookstore', itemId: 'paperback-book', name: '文庫本', price: 680 },
  { id: 'candy', itemId: 'small-snack', name: 'おかし', price: 80 },
  { id: 'bakery', itemId: 'bread', name: 'パン', price: 150 },
  { id: 'cafe', itemId: 'coffee-drink', name: 'コーヒー', price: 300 },
  { id: 'pharmacy', itemId: 'bandage', name: '絆創膏', price: 180 },
];
const locations = [
  ...stores.filter(store => ['cafe', 'bookstore', 'konbini'].includes(store.id)).map(store => ({
    ...store, selector: `neighbor-shop-${store.id}`, areaId: `neighbor-shop-${store.id}-interior`,
  })),
  ...stores.map(store => ({ ...store, areaId: `shop-${store.id}-interior` })),
];
const saveKey = 'slg-map-save-v1';
const readSave = page => page.evaluate(key => localStorage.getItem(key), saveKey);
const yen = amount => `${amount.toLocaleString('ja-JP')}円`;
const catalog = page => page.locator('#shop-panel[data-phase="catalog"]');
const inventory = snapshot => Object.fromEntries(snapshot.items.map(item => [item.itemId, item.quantity]));

function url(review, selection) {
  const result = new URL(shopUrl());
  if (review) result.searchParams.set('review', '1');
  if (selection !== undefined) result.searchParams.set('shopReview', selection);
  return result.href;
}

async function buyFirstOffer(page, store, mobile) {
  const row = catalog(page).locator('.shop-product.is-selected');
  assert.equal(await row.locator('.shop-product-name').innerText(), store.name);
  assert.equal(await row.locator('.shop-price').innerText(), yen(store.price));
  const before = await assets(page);
  assert.equal(await page.locator('#shop-money').innerText(), yen(before.moneyYen));
  if (mobile) await row.tap();
  else await page.keyboard.press('Enter');
  await page.locator('#shop-panel[data-phase="confirm"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#shop-total').innerText(), yen(store.price));
  await assertFits(page);
  assert.deepEqual(await assets(page), before);
  if (mobile) await page.locator('#shop-confirm').tap();
  else await page.keyboard.press('Enter');
  await page.locator('#shop-panel[data-phase="receipt"]').waitFor({ state: 'visible' });
  const after = await assets(page);
  assert.equal(after.moneyYen, before.moneyYen - store.price);
  assert.equal(await page.locator('#shop-money').innerText(), yen(after.moneyYen));
  const items = inventory(before);
  items[store.itemId] = (items[store.itemId] ?? 0) + 1;
  assert.deepEqual(inventory(after), items);
  return after;
}

const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
let passed = 0;
try {
  for (const { name, width, height } of VIEWPORTS) {
    const mobile = name !== 'desktop';
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', acceptDownloads: false,
    });
    try {
      const network = await restrictNetwork(context);
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const errors = observe(page);
      await page.goto(url(true));
      await ready(page);
      assert.equal(await page.locator('#shop-panel').isVisible(), false);

      // Seed a valid save once in this disposable context. Reloads must preserve the same bytes.
      const sentinel = await page.evaluate(key => {
        const raw = JSON.stringify({ ...window.__slg.game.serialize(), assets: { moneyYen: 7, items: [] } });
        localStorage.setItem(key, raw);
        return raw;
      }, saveKey);
      assert.equal(await readSave(page), sentinel);
      for (const store of locations) {
        await page.goto(url(true, store.selector ?? store.id));
        await ready(page);
        await catalog(page).waitFor({ state: 'visible' });
        assert.equal((await position(page)).areaId, store.areaId);
        const clerk = await page.evaluate(() => window.__slg.game.facingInteraction());
        assert.equal(clerk?.kind, 'npc');
        assert.equal(clerk.eventKey, `shopping.${store.id}.clerk`);
        const before = await assets(page);
        assert.equal(before.moneyYen, 2480);
        await assertFits(page);
        if (shots) {
          await afterPointer(page);
          await page.screenshot({ path: join(shots, `${name}-${store.areaId}.png`) });
        }
        await buyFirstOffer(page, store, mobile);
        assert.equal(await readSave(page), sentinel);
        await page.reload();
        await ready(page);
        await catalog(page).waitFor({ state: 'visible' });
        assert.deepEqual(await assets(page), before);
        assert.equal(await readSave(page), sentinel);
        console.log(`PASS ${name}/${store.areaId}: clerk visible, exact purchase, review reload isolation`);
        passed++;
      }

      // The last review page supplies an indoor save for the normal play test in the same isolated context.
      const lastStore = stores.at(-1);
      const normalPosition = await position(page);
      await page.evaluate(key => localStorage.setItem(key, JSON.stringify(window.__slg.game.serialize())), saveKey);
      await page.goto(url(false, 'cafe'));
      await ready(page);
      assert.deepEqual(await position(page), normalPosition);
      assert.equal(await page.locator('#shop-panel').isVisible(), false);
      if (mobile) {
        await page.locator('#touch button[data-act]').tap();
        await afterPointer(page);
      } else await page.keyboard.press('KeyZ');
      await catalog(page).waitFor({ state: 'visible' });
      const bought = await buyFirstOffer(page, lastStore, mobile);
      assert.deepEqual(JSON.parse(await readSave(page)).assets, bought);
      await page.reload();
      await ready(page);
      assert.equal(await page.locator('#shop-panel').isVisible(), false);
      assert.deepEqual(await position(page), normalPosition);
      assert.deepEqual(await assets(page), bought);
      assert.deepEqual(errors, []);
      assert.deepEqual(network.blocked, []);
      assert.deepEqual(network.downloads, []);
      console.log(`PASS ${name}: normal clerk purchase, immediate save and reload, no external requests`);
      passed++;
    } finally { await context.close(); }
  }
  console.log(`SUMMARY all-stores commerce E2E: ${passed} checks passed`);
} finally { await browser.close(); }
