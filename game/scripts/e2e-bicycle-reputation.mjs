import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { beginBicycleReview } from './lib/bicycle-review.mjs';

const base = process.env.SLG_URL || 'http://127.0.0.1:5300';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const shops = [
  ['site-a', 'はやてサイクル', 'hayate-cycle', 19800, 'hayate'],
  ['site-b', 'まちかどバイク', 'machikado-bike', 24800, 'machikado'],
  ['site-c', 'CYCLE SELECT', 'super-cycle-sale', 12800, 'select'],
  ['site-d', 'みどり輪店', 'midori-wheel', 18800, 'midori'],
  ['site-e', 'リバーサイド自転車', 'riverside-cycle', 16900, 'riverside'],
  ['site-f', 'NORTH PEDAL', 'north-pedal', 21800, 'north'],
  ['site-g', 'まいにちサイクル', 'mainichi-cycle', 19500, 'mainichi'],
  ['site-h', 'SORA BIKE', 'sora-bike', 15800, 'sora'],
];
const browser = await chromium.launch({ headless: true });
const results = [];
const sentinel = 'bicycle-reputation-review-preserves-ordinary-save';
try {
  for (const device of [{ name: 'desktop', viewport: {width:1280,height:800} }, {name:'phone',viewport:{width:390,height:844},hasTouch:true,isMobile:true}]) {
    const { name, ...options } = device;
    const ctx = await browser.newContext({ ...options, serviceWorkers:'block' });
    const errors = [], outside = [];
    await ctx.addInitScript(value => localStorage.setItem('slg-map-save-v1', value), sentinel);
    await ctx.route('**/*', route => {
      if (new URL(route.request().url()).origin !== new URL(base).origin) { outside.push(route.request().url()); return route.abort(); }
      return route.continue();
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const click = selector => options.hasTouch ? page.locator(selector).tap() : page.locator(selector).click();
    const shot = async label => { if (shots) await page.screenshot({path: shots + '/' + name + '-' + label + '.png'}); };
    const search = async query => {
      await page.locator('.phone-web-input').fill(query);
      await page.locator('.phone-web-input').press('Enter');
      await page.locator('[data-web-view="results"]').waitFor();
    };
    try {
      await page.goto(base + '/?skipOpening=1&review=1&bicycleReview=1');
      await beginBicycleReview(page, () => shot('mother-advice'));
      await search('自転車');
      assert.equal(await page.locator('[data-web-result]').count(), 8);
      await shot('eight-results');
      await click('.phone-web-related-search');
      const comparison = 'https://kuchikomi-note.example/bicycles/compare';
      await click('[data-web-result="' + comparison + '"]');
      await page.locator('[data-bike-reputation="comparison"]').waitFor();
      assert.equal(await page.locator('[data-comparison-seller]').count(), 8);
      assert.equal(await page.locator('[data-comparison-seller]').first().getAttribute('data-comparison-seller'), 'site-c');
      await shot('price-comparison');
      await click('[data-sort="rating"]');
      assert.equal(await page.locator('[data-comparison-seller]').first().getAttribute('data-comparison-seller'), 'site-g');
      await shot('rating-comparison');
      await click('[data-sort="count"]');
      assert.equal(await page.locator('[data-comparison-seller]').first().getAttribute('data-comparison-seller'), 'site-g');
      await click('[data-comparison-seller="site-g"] [data-web-link="https://kuchikomi-note.example/shops/site-g"]');
      await page.locator('[data-bike-reputation="reviews"]').waitFor();
      assert.equal(await page.locator('.bike-rating-number').innerText(), '4.4');
      assert.equal(await page.locator('.bike-reputation-entry[data-rating="5"]').count(), 5);
      await shot('high-rating-first');
      await click('[data-filter="low"]');
      assert.equal(await page.locator('.bike-reputation-entry[data-rating="1"]').count(), 2);
      assert.equal(await page.locator('.bike-reputation-entry[data-rating="5"]').count(), 0);
      assert.match(await page.locator('.bike-review-list').innerText(), /届きません/);
      await shot('low-rating-evidence');
      await click('.bike-rating-row[data-rating="5"]');
      assert.equal(await page.locator('.bike-reputation-entry').count(), 5);
      await click('.bike-review-more');
      assert.equal(await page.locator('.bike-reputation-entry').count(), 10);
      await click('[data-filter="all"]');
      assert.equal(await page.locator('.bike-reputation-entry').count(), 5);
      await click('.bike-rating-row[data-rating="2"]');
      assert.match(await page.locator('.bike-review-status').innerText(), /該当する口コミはありません/);
      await click('.bike-comparison-back');
      await page.locator('[data-bike-reputation="comparison"]').waitFor();
      assert.equal(await page.locator('[data-comparison-seller]').count(), 8);
      await click('[data-comparison-seller="site-c"] [data-web-link="https://kuchikomi-note.example/shops/site-c"]');
      assert.equal(await page.locator('.bike-rating-number').innerText(), '1.5');
      await shot('obvious-low-rating');
      for (let back = 0; back < 8 && !(await page.locator('.phone-web-input').isVisible()); back++) await click('#phone-back');
      await page.locator('.phone-web-input').waitFor({timeout:5000});
      await search('自転車');
      assert.equal(await page.locator('[data-web-result]').count(),8);
      results.push({device:name,comparison:true,filters:true,ok:true});
      console.log('PASS',name,'8-shop comparison, sorting, high and low reviews, and navigation');
      await page.locator('[data-web-result]').last().scrollIntoViewIfNeeded();
      await shot('eight-results-bottom');
      for (const [id, seller, host, price, theme] of shops) {
        await search(seller);
        const product = 'https://' + host + '.example/bicycle';
        const review = 'https://kuchikomi-note.example/shops/' + id;
        const report = 'https://ride-report.example/shops/' + id;
        for (const url of [product,review,report]) assert.equal(await page.locator('[data-web-result="' + url + '"]').count(),1,seller + ' ' + url);
        if(id==='site-c') await shot('shop-name-search');
        await click('[data-web-result="' + product + '"]');
        await page.locator('[data-storefront="' + theme + '"]').waitFor();
        assert.match(await page.locator('.bicycle-store-hero-price').innerText(),new RegExp(price.toLocaleString('ja-JP')));
        assert.equal(await page.locator('.phone-web-order-start').isDisabled(),price>20000);
        await click('.bicycle-store-nav [data-web-link="https://' + host + '.example/company"]');
        await page.locator('.bicycle-store-info').waitFor();
        assert.match(await page.locator('.bicycle-store-info').innerText(),/所在地/);
        await click('#phone-back');
        await click('#phone-back');
        await click('[data-web-result="' + review + '"]');
        await page.locator('[data-bike-reputation="reviews"]').waitFor();
        assert.ok(await page.locator('.bike-reputation-entry').count() >= 5);
        assert.equal(await page.locator('.phone-web-order-start').count(),0);
        if(id==='site-c') { assert.match(await page.locator('.bike-reputation').innerText(),/発送の連絡が来ません/); await shot('review-example'); }
        await click('#phone-back');
        await click('[data-web-result="' + report + '"]');
        await page.locator('[data-bike-reputation="report"]').waitFor();
        assert.equal(await page.locator('.phone-web-order-start').count(),0);
        if(id==='site-c') await shot('report-example');
        await click('#phone-back');
        await search(seller + ' 口コミ');
        assert.equal(await page.locator('[data-web-result]').count(),2);
        assert.equal(await page.locator('[data-web-result="' + review + '"]').count(),1);
        assert.equal(await page.locator('[data-web-result="' + report + '"]').count(),1);
        results.push({device:name,seller,ok:true});
        console.log('PASS',name,seller,'official, company, two independent results and review query');
      }
      await search('自転車');
      await click('[data-web-result="https://sora-bike.example/bicycle"]');
      const before = await page.evaluate(() => window.__slg.game.assets.moneyYen);
      await click('.phone-web-order-start');
      await click('.phone-web-order-confirm');
      await page.locator('.phone-web-order-complete').waitFor();
      assert.equal(await page.evaluate(()=>window.__slgStory.save().bikeChoice),'site-h');
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),before+4200);
      assert.equal(await page.evaluate(()=>localStorage.getItem('slg-map-save-v1')),sentinel);
      await shot('new-shop-order');
      await click('#phone-close');
      for(let i=0;i<60;i++){
        await page.waitForTimeout(70);
        if(await page.evaluate(()=>window.__slgStory.canRide&&!window.__slg.game.dialog)) break;
        if(await page.evaluate(()=>!!window.__slg.game.dialog)){await page.locator('#view').focus(); await page.keyboard.press('KeyZ');}
      }
      assert.equal(await page.evaluate(()=>window.__slgStory.canRide),true);
      assert.deepEqual(errors,[]);
      assert.deepEqual(outside,[]);
      results.push({device:name,order:true,ordinarySavePreserved:true,externalRequests:0,ok:true});
      console.log('PASS',name,'new shop purchase and bicycle arrival');
      await page.goto(base + '/?skipOpening=1&review=1&bicycleReview=1');
      await beginBicycleReview(page);
      await search('自転車');
      await click('[data-web-result="https://mainichi-cycle.example/bicycle"]');
      const badBefore = await page.evaluate(() => window.__slg.game.assets.moneyYen);
      await click('.phone-web-order-start');
      await click('.phone-web-order-confirm');
      await page.locator('.phone-web-order-complete').waitFor();
      assert.equal(await page.evaluate(() => window.__slgStory.save().bikeChoice), 'site-g');
      assert.equal(await page.evaluate(() => window.__slg.game.assets.moneyYen), badBefore);
      assert.equal(await page.evaluate(() => window.__slgStory.evaluate().damages),1);
      await click('#phone-close');
      const lines = [];
      for(let i=0;i<100;i++){
        await page.waitForTimeout(70);
        const state = await page.evaluate(()=>({dialog:window.__slg.game.dialog,canRide:window.__slgStory.canRide}));
        if(state.canRide&&!state.dialog) break;
        if(state.dialog) { lines.push(state.dialog.lines[state.dialog.index]); await page.locator('#view').focus(); await page.keyboard.press('KeyZ'); }
      }
      assert.match(lines.join(' '), /サクラ/);
      assert.equal(await page.evaluate(()=>window.__slgStory.canRide),true);
      assert.equal(await page.evaluate(()=>localStorage.getItem('slg-map-save-v1')),sentinel);
      assert.deepEqual(errors,[]);
      assert.deepEqual(outside,[]);
      results.push({device:name,hiddenRiskOrder:true,ordinarySavePreserved:true,externalRequests:0,ok:true});
      console.log('PASS',name,'misleading high-rating shop produces non-delivery and learning outcome');
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); if (shots) await writeFile(shots+'/results.json',JSON.stringify(results,null,2)); }
console.log('SUMMARY',results.length,'checks');
