import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5173');
assert.ok(['http:', 'https:'].includes(base.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname),
  'This check requires a local game server');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const sentinel = 'commerce-review-must-not-write-this-save';
const saveKey = 'slg-map-save-v1';
let passed = 0;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const pass = name => { passed++; console.log(`PASS ${name}`); };

async function visit(options, query) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const requests = [];
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin !== base.origin) {
      requests.push(route.request().url()); return route.abort();
    }
    return route.continue();
  });
  await context.addInitScript(({ key, value }) => {
    localStorage.setItem(key, value);
    const read = Storage.prototype.getItem;
    const access = [];
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (name, ...args) {
        if (this === localStorage && name === key) access.push(method);
        return original.call(this, name, ...args);
      };
    }
    window.commerceReviewSave = () => ({ access: [...access], value: read.call(localStorage, key) });
  }, { key: saveKey, value: sentinel });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const url = new URL(base);
  url.searchParams.set('review', '1');
  url.searchParams.set(query, '1');
  await page.goto(gameplayUrl(url.href));
  await page.waitForFunction(() => !!window.__slg?.game);
  return { context, page, requests };
}

async function readDialogs(page) {
  for (let n = 0; n < 90; n++) {
    const before = await page.evaluate(() => {
      const d = window.__slg.game.dialog;
      return d && JSON.stringify([d.speaker, d.index, d.lines]);
    });
    if (!before) {
      const settled = await page.evaluate(() => window.__slgStory.phase === 'stage' && window.__slgStory.canRide && !window.__slg.game.dialog);
      if (settled) return;
      await page.waitForFunction(() => !!window.__slg.game.dialog || window.__slgStory.phase === 'stage');
      continue;
    }
    await page.locator('#view').focus();
    await page.keyboard.press('KeyZ');
    await page.waitForFunction(value => {
      const d = window.__slg.game.dialog;
      return !d || JSON.stringify([d.speaker, d.index, d.lines]) !== value;
    }, before);
  }
  throw new Error('dialogue did not settle');
}

try {
  for (const device of [
    { name: 'desktop', offer: { host: 'hayate-cycle', choice: 'site-a', change: 200 }, viewport: { width: 1280, height: 800 } },
    { name: 'mobile', offer: { host: 'super-cycle-sale', choice: 'site-c', change: 7200 },
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  ]) {
    const { name, offer, ...options } = device;
    const { context, page, requests } = await visit(options, 'bicycleReview');
    const click = selector => options.hasTouch ? page.locator(selector).tap() : page.locator(selector).click();
    const pickStore = host => click(`[data-web-result="https://${host}.example/bicycle"]`);
    await page.locator('[data-chat-conversation="mother"]').waitFor();
    const mother = await page.locator('.phone-chat-bubble').allInnerTexts();
    assert.equal(await page.locator('.phone-chat-web-link').count(), 0);
    assert.match(mother.join('\n'), /「自転車」と検索/);
    assert.doesNotMatch(mother.join('\n'), /https?:|\.example|はやて|まちかど|CYCLE/);
    assert.equal(await page.evaluate(() => window.__slg.game.canRide), false);
    pass(`${name}: mother names the search word and sends no URL or shop name`);
    await shot(page, `${name}-bicycle-mother-chat`);
    await click('#phone-home');
    await click('[data-app="web"]');
    const search = async word => {
      await page.locator('.phone-web-input').fill(word);
      await page.locator('.phone-web-input').press('Enter');
    };
    await search('ざっし');
    await page.locator('.phone-web-empty').waitFor();
    assert.equal(await page.locator('[data-web-result]').count(), 0);
    await shot(page, `${name}-bicycle-no-result`);
    await click('#phone-back');
    await search('自転車');
    await page.locator('[data-web-result]').first().waitFor();
    assert.equal(await page.locator('[data-web-result]').count(), 3);
    pass(`${name}: an unregistered word shows no result and the mother's word finds the three shops`);
    await shot(page, `${name}-bicycle-results`);
    await pickStore('machikado-bike');
    assert.equal(await page.locator('.phone-web-order-start').isDisabled(), true);
    assert.match(await page.locator('.phone-web-order-message').innerText(), /予算を超え/);
    pass(`${name}: over-budget shop refuses the order`);
    await click('#phone-back');
    for (const host of ['hayate-cycle', 'super-cycle-sale']) {
      await pickStore(host);
      await click(`.bicycle-store-nav [data-web-link="https://${host}.example/company"]`);
      await page.locator('.phone-web-title', { hasText: '会社案内' }).waitFor();
      if (host === offer.host) await shot(page, `${name}-bicycle-company`);
      await click(`.bicycle-store-nav [data-web-link="https://${host}.example/delivery"]`);
      await page.locator('.phone-web-title', { hasText: 'お届け・お支払い' }).waitFor();
      await click('#phone-back');
      await click('#phone-back');
      assert.equal(await page.locator('.phone-web-address').textContent(), `https://${host}.example/bicycle`);
      await click('#phone-back');
      assert.equal(await page.locator('[data-web-result]').count(), 3);
    }
    await pickStore(offer.host);
    await click('.bicycle-store-gallery-button[data-bicycle-view="basket"]');
    assert.equal(await page.locator('.bicycle-product-art title').textContent(), '前かごとハンドルの拡大');
    await click('.bicycle-store-gallery-button[data-bicycle-view="side"]');
    await page.locator('.smartphone-body').evaluate(element => { element.scrollTop = 0; });
    await shot(page, `${name}-bicycle-product`);
    const money = await page.evaluate(() => window.__slg.game.assets.moneyYen);
    await click('.phone-web-order-start');
    await page.locator('.phone-web-order-confirm').scrollIntoViewIfNeeded();
    await shot(page, `${name}-bicycle-confirm`);
    await click('.phone-web-order-cancel');
    assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), money);
    assert.equal(await page.evaluate(() => window.__slgStory.save().bikeChoice), null);
    pass(`${name}: product details and cancelled confirmation leave assets unchanged`);
    await click('.phone-web-order-start');
    await click('.phone-web-order-confirm');
    await page.locator('.phone-web-order-complete').waitFor();
    assert.equal(await page.evaluate(() => window.__slgStory.save().bikeChoice), offer.choice);
    assert.deepEqual(await page.evaluate(() => window.__slgStory.save().choices), {});
    assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), money + offer.change);
    await shot(page, `${name}-bicycle-ordered`);
    await click('#phone-close');
    await readDialogs(page);
    assert.equal(await page.evaluate(() => window.__slg.game.canRide), true);
    pass(`${name}: confirmed order arrives without scoring a security choice`);

    await page.locator('#btn-phone').click();
    await page.evaluate(() => window.__slg.game.phone.deliverMail({ id: 'commerce-review-link', from: 'まちの図書館',
      fromAddress: 'info@town-library.example', subject: 'おはなし会の案内', body: '案内をWebで確認できます。', atMs: 1,
      links: [{ label: '詳しい案内を見る', href: 'https://town-library.example/events' }] }));
    await click('[data-app="mail"]');
    await click('[data-mail="commerce-review-link"]');
    await click('.phone-mail-link');
    await shot(page, `${name}-mail-destination`);
    await click('.phone-mail-open-web');
    await page.locator('.phone-web-title', { hasText: 'おはなし会' }).waitFor();
    await shot(page, `${name}-mail-web`);
    await click('.town-site-nav [data-web-link="https://town-library.example/visit"]');
    await page.locator('.phone-web-title', { hasText: '開館時間・館内案内' }).waitFor();
    await click('#phone-back');
    await click('#phone-back');
    assert.equal(await page.locator('[data-mail-detail="commerce-review-link"]').count(), 1);
    pass(`${name}: mail opens its real game address and back returns to the same mail`);
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    assert.deepEqual(await page.evaluate(() => window.commerceReviewSave()), { access: [], value: sentinel });
    pass(`${name}: review neither reads nor writes the normal save`);
    assert.deepEqual(requests, []);
    await context.close();
  }

  assert.deepEqual(errors, []);
  console.log(`SUMMARY web commerce E2E: ${passed} checks passed`);
} finally { await browser.close(); }
