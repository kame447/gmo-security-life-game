import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { beginBicycleReview } from './lib/bicycle-review.mjs';

const base = process.env.SLG_URL || 'http://127.0.0.1:5300';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, {recursive:true});
const shops = [
  ['site-a','はやてサイクル','hayate-cycle',19800,'hayate'],
  ['site-b','まちかどバイク','machikado-bike',24800,'machikado'],
  ['site-c','CYCLE SELECT','super-cycle-sale',12800,'select'],
  ['site-j','まいにちサイクル','mainichi-cycle',19900,'mainichi'],
  ['site-i','はやてサイクル','hayate-outlet',16900,'hayate'],
];
const cmp = 'https://kuchikomi-note.example/bicycles/compare';
const browser = await chromium.launch({headless:true});
const results = [];
const sentinel = 'five-site-review-preserves-normal-save';
try {
 for (const device of [{name:'desktop',viewport:{width:1280,height:800}}, {name:'phone',viewport:{width:390,height:844},hasTouch:true,isMobile:true}]) {
  const {name,...options} = device;
  const ctx = await browser.newContext({...options,serviceWorkers:'block'});
  const errors=[],outside=[];
  await ctx.addInitScript(value=>localStorage.setItem('slg-map-save-v1',value),sentinel);
  await ctx.route('**/*', route=>{
    if(new URL(route.request().url()).origin!==new URL(base).origin){outside.push(route.request().url());return route.abort();}
    return route.continue();
  });
  const page=await ctx.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  const click=selector=>options.hasTouch?page.locator(selector).tap():page.locator(selector).click();
  const shot=async(label,focus)=>{
    if(!shots)return;
    const path=shots+'/'+name+'-'+label+'.png';
    const device=page.locator('#phone-device');
    if(!await device.isVisible()){await page.screenshot({path});return;}
    const body=page.locator('#phone-body');
    const original=await body.evaluate(el=>el.scrollTop);
    try {
      if(focus)await focus.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));
      await device.screenshot({path,animations:'disabled'});
    } finally {
      if(focus)await body.evaluate((el,y)=>{el.scrollTop=y;},original);
    }
  };
  const search=async query=>{
    await page.locator('.phone-web-input').fill(query);
    await page.locator('.phone-web-input').press('Enter');
    await page.locator('[data-web-view="results"]').waitFor();
  };
  const start=async(advice=false)=>{
    await page.goto(base+'/?skipOpening=1&review=1&bicycleReview=1');
    await beginBicycleReview(page,advice?()=>shot('mother-advice'):undefined);
    await search('自転車');
    assert.equal(await page.locator('[data-web-result]').count(),5);
    // 検索結果の固定順：CYCLE SELECT → まちかどバイク → 同名の偽サイト → はやてサイクル（正規店）→ まいにちサイクル。
    assert.deepEqual(await page.locator('[data-web-result]').evaluateAll(nodes=>nodes.map(node=>node.dataset.webResult)),
      ['super-cycle-sale','machikado-bike','hayate-outlet','hayate-cycle','mainichi-cycle'].map(host=>'https://'+host+'.example/bicycle'));
    await shot('search-order');
  };
  const backToSearch=async()=>{
    for(let i=0;i<12&&!(await page.locator('.phone-web-input').isVisible());i++)await click('#phone-back');
    await page.locator('.phone-web-input').waitFor();
  };
  const verifyClean=async()=>{
    assert.equal(await page.evaluate(()=>localStorage.getItem('slg-map-save-v1')),sentinel);
    assert.deepEqual(errors,[]);
    assert.deepEqual(outside,[]);
  };
  const finish=async()=>{
    const lines=[], presentations=[];
    const guide=page.locator('#story-guide');
    for(let i=0;i<120;i++){
      await page.waitForTimeout(65);
      // Delivery now pauses on date and acquisition cards before the next dialog.
      // Advance the actual UI rather than bypassing the story state.
      if(await guide.isVisible()){
        presentations.push(await guide.locator('h2').innerText());
        await click('#story-guide .story-guide-primary');
        continue;
      }
      const state=await page.evaluate(()=>({dialog:window.__slg.game.dialog,ride:window.__slgStory.canRide}));
      if(state.ride&&!state.dialog)break;
      if(state.dialog){
        lines.push(state.dialog.lines[state.dialog.index]);
        if(options.hasTouch) await click('#dialog');
        else {await page.locator('#view').focus();await page.keyboard.press('KeyZ');}
      }
    }
    assert.equal(await page.evaluate(()=>window.__slgStory.canRide),true);
    assert.ok(presentations.includes('自転車を手に入れた！'), 'acquisition card was actually shown');
    assert.ok(presentations.includes('入学式の朝'), 'school-day transition was actually shown');
    return lines.join(' ');
  };
  try {
    await start(true); await shot('five-search-results');
    await shot('five-search-results-bottom',page.locator('[data-web-result]').last());
    await click('.phone-web-related-search');
    await click('[data-web-result="'+cmp+'"]');
    await page.locator('[data-bike-reputation="comparison"]').waitFor();
    assert.equal(await page.locator('[data-comparison-seller]').count(),4);
    assert.equal(await page.locator('.bike-comparison-count').innerText(), '4店舗の商品');
    assert.equal(await page.locator('[data-comparison-seller]').first().getAttribute('data-comparison-seller'),'site-c');
    assert.equal(await page.locator('[data-comparison-seller] .bike-rating-stars').count(), 4);
    const genuine = page.locator('[data-comparison-seller="site-a"]');
    const imitation = page.locator('[data-comparison-seller="site-i"]');
    assert.equal(await genuine.locator('.bike-rating-number').innerText(), '4.2');
    assert.equal(await genuine.locator('.bike-rating-count').innerText(), '(40件)');
    assert.equal(await imitation.count(), 0);
    assert.equal(await page.locator('[data-bike-reputation="comparison"] [data-web-link="https://hayate-outlet.example/bicycle"]').count(),0);
    await shot('price-comparison');
    await shot('price-comparison-bottom',page.locator('[data-comparison-seller]').last());
    await click('[data-sort="rating"]');
    assert.equal(await page.locator('[data-comparison-seller]').first().getAttribute('data-comparison-seller'),'site-j');
    assert.equal(await imitation.count(), 0);
    await shot('rating-comparison');
    await click('[data-sort="count"]');
    assert.ok(['site-a','site-j'].includes(await page.locator('[data-comparison-seller]').first().getAttribute('data-comparison-seller')));
    assert.equal(await imitation.count(), 0);
    await click('[data-comparison-seller="site-j"] [data-web-link="https://kuchikomi-note.example/shops/mainichi-cycle"]');
    await page.locator('[data-bike-reputation="reviews"]').waitFor();
    assert.equal(await page.locator('.bike-rating-number').innerText(),'4.3');
    assert.equal(await page.locator('.bike-rating-count').innerText(),'(40件)');
    assert.deepEqual(await page.locator('.bike-rating-row-count').allTextContents(),['24','10','3','1','2']);
    assert.equal(await page.locator('.bike-reputation-entry').count(),5);
    assert.equal(await page.locator('.bike-reputation-entry[data-rating="1"]').count(),0);
    const address = page.locator('.phone-web-address');
    const fullAddress = 'https://kuchikomi-note.example/shops/mainichi-cycle';
    assert.equal(await address.textContent(), fullAddress);
    assert.equal(await address.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('.phone-web-address-path').evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap');
    assert.equal(await page.locator('.phone-web-address-path').evaluate(el => getComputedStyle(el).textOverflow), 'ellipsis');
    assert.ok(await page.locator('.phone-web-address-host').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'the domain remains visible');
    const normalViewport = page.viewportSize();
    await page.setViewportSize({width:320,height:568});
    assert.ok(await page.locator('.phone-web-address-host').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'the domain remains visible at a narrow width');
    assert.ok(await page.locator('.phone-web-address-path').evaluate(el => el.scrollWidth > el.clientWidth), 'long path actually overflows at a narrow width');
    await shot('narrow-address');
    await page.setViewportSize(normalViewport);
    await click('.phone-web-address');
    assert.equal(await address.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('.phone-web-address-full').innerText(), fullAddress);
    await shot('full-address');
    await click('.phone-web-address');
    assert.equal(await address.getAttribute('aria-expanded'), 'false');
    const originalTop = (await address.boundingBox()).y;
    await page.locator('#phone-body').evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert.ok(await page.locator('#phone-body').evaluate(el => el.scrollTop > 0));
    assert.ok(Math.abs((await address.boundingBox()).y - originalTop) <= 1, 'address remains fixed when scrolling');
    assert.equal(await page.locator('[data-bike-reputation="reviews"] [data-web-link]').count(), 0);
    await shot('review-bottom');
    await page.locator('#phone-body').evaluate(el => { el.scrollTop = 0; });
    await shot('mixed-rating');
    await click('[data-filter="low"]');
    assert.equal(await page.locator('.bike-reputation-entry').count(),3);
    assert.match(await page.locator('.bike-review-list').innerText(),/使用跡/);
    await shot('low-rating-details',page.locator('.bike-reputation-entry').first());
    await click('.bike-rating-row[data-rating="3"]');
    assert.equal(await page.locator('.bike-reputation-entry[data-rating="3"]').count(),3);
    await click('[data-filter="all"]');
    await click('.bike-review-more');
    assert.equal(await page.locator('.bike-reputation-entry').count(),10);
    await backToSearch();
    await search('はやてサイクル');
    const real='https://hayate-cycle.example/bicycle', alternate='https://hayate-outlet.example/bicycle', directory='https://ekimae-street.example/shops/hayate';
    for(const url of [real,alternate,directory,'https://kuchikomi-note.example/shops/hayate-cycle'])assert.equal(await page.locator('[data-web-result="'+url+'"]').count(),1);
    await shot('hayate-name-search');
    await click('[data-web-result="https://kuchikomi-note.example/shops/hayate-cycle"]');
    assert.match(await page.locator('.bike-reputation-listing').innerText(),/hayate-cycle\.example/);
    assert.equal(await page.locator('.bike-rating-count').innerText(), '(40件)');
    // The warning is dated November 6 and is no longer in the latest five reviews.
    const warning = page.locator('.bike-review-list').getByText(/関係のない偽サイト/);
    for (let more = 0; more < 8 && await warning.count() === 0; more++) {
      await click('.bike-review-more');
    }
    assert.match(await page.locator('.bike-review-list').innerText(),/関係のない偽サイト/);
    await shot('hayate-warning-review',page.locator('.bike-review-list').getByText(/関係のない偽サイト/));
    assert.equal(await page.locator('.phone-web-order-start').count(),0);
    assert.equal(await page.locator('[data-bike-reputation="reviews"] [data-web-link]').count(),0);
    await backToSearch();
    await search('はやてサイクル 公式');
    await click('[data-web-result="'+directory+'"]');
    assert.match(await page.locator('.town-site-content').innerText(),/hayate-cycle\.example/);
    assert.equal(await page.locator('[data-web-link="'+real+'"]').count(),1);
    assert.equal(await page.locator('[data-web-link="'+alternate+'"]').count(),0);
    await shot('directory-registration');
    await backToSearch();
    await search('CYCLE SELECT 口コミ');
    await click('[data-web-result="https://kuchikomi-note.example/shops/cycle-select"]');
    const lowRating = Number(await page.locator('.bike-rating-number').innerText());
    assert.equal(lowRating, 1.6, 'The displayed mean matches the expanded 36-review fixture');
    assert.ok(lowRating < 2, 'The low-rated shop remains visibly suspicious');
    await shot('obvious-low-rating');
    await backToSearch();
    results.push({device:name,comparison:true,reviews:true,directory:true,ok:true});
    console.log('PASS',name,'comparison, mixed reviews, low rating and independent URL');

    for(const [id,seller,host,price,theme] of shops){
      await search('自転車');
      const product='https://'+host+'.example/bicycle';
      await click('[data-web-result="'+product+'"]');
      await page.locator('[data-storefront="'+theme+'"]').waitFor();
      assert.match(await page.locator('.bicycle-store-hero-price').innerText(),new RegExp(price.toLocaleString('ja-JP')));
      assert.equal(await page.locator('.phone-web-order-start').isDisabled(),price>20000);
      await shot('product-'+id);
      await click('.bicycle-store-nav [data-web-link="https://'+host+'.example/company"]');
      assert.match(await page.locator('.bicycle-store-info').innerText(),/所在地/);
      await shot('company-'+id);
      await click('#phone-back');
      await click('.bicycle-store-nav [data-web-link="https://'+host+'.example/delivery"]');
      assert.match(await page.locator('.bicycle-store-info').innerText(),/お支払い/);
      if(id==='site-a'){
        const info = await page.locator('.bicycle-store-info').innerText();
        for(const label of ['代金引換','銀行振込','本町みらい銀行','中央支店','5830417','ハヤテサイクル（カ']) assert.ok(info.includes(label));
        assert.doesNotMatch(info,/サワムラ ユウジ/);
        await shot('hayate-transfer-guide',page.locator('.bicycle-store-info').getByText('ハヤテサイクル（カ',{exact:true}));
      }
      if(id==='site-c'){
        const info = await page.locator('.bicycle-store-info').innerText();
        for(const label of ['本町みらい銀行','駅前支店','普通','4720816','サワムラ ユウジ']) assert.ok(info.includes(label));
        assert.doesNotMatch(info,/個人名義/);
        await shot('transfer-guide',page.locator('.bicycle-store-info').getByText('サワムラ ユウジ',{exact:true}));
      }
      if(id==='site-j'){assert.match(await page.locator('.bicycle-store-info').innerText(),/保証対象外/);await shot('return-conditions');}
      if(id==='site-i'){
        const info = await page.locator('.bicycle-store-info').innerText();
        assert.match(info,/代金引換/);
        assert.doesNotMatch(info,/ハヤテサイクル（カ|5830417/);
      }
      await click('#phone-back');
      if(price<=20000){
        const before=await page.evaluate(()=>window.__slg.game.assets.moneyYen);
        await click('.phone-web-order-start');
        assert.equal(await page.locator('.phone-web-order-method').count(),1);
        assert.equal(await page.locator('.phone-web-order-actions input').count(),0);
        if(id==='site-a'){
          assert.equal(await page.locator('.phone-web-payment-choice').count(),2);
          assert.equal(await page.locator('.phone-web-order-transfer').isHidden(),true);
          await click('[data-payment-option="1"]');
          assert.match(await page.locator('.phone-web-order-method').innerText(),/銀行振込/);
          const account = await page.locator('.phone-web-order-transfer').innerText();
          for(const label of ['5830417','ハヤテサイクル（カ']) assert.ok(account.includes(label));
          assert.doesNotMatch(account,/サワムラ ユウジ/);
          await shot('hayate-transfer-checkout',page.locator('.phone-web-order-transfer').getByText('ハヤテサイクル（カ',{exact:true}));
          await click('[data-payment-option="0"]');
          assert.equal(await page.locator('.phone-web-order-transfer').isHidden(),true);
          assert.match(await page.locator('.phone-web-order-method').innerText(),/代金引換/);
        } else if(id==='site-c'){
          const account = await page.locator('.phone-web-order-transfer').innerText();
          for(const label of ['本町みらい銀行','駅前支店','普通','4720816','サワムラ ユウジ']) assert.ok(account.includes(label));
          assert.doesNotMatch(account,/個人名義/);
          await shot('transfer-checkout',page.locator('.phone-web-order-transfer').getByText('サワムラ ユウジ',{exact:true}));
        } else assert.equal(await page.locator('.phone-web-order-transfer').count(),0);
        if(id==='site-i'){assert.match(await page.locator('.phone-web-order-method').innerText(),/前払い/);await shot('checkout-difference',page.locator('.phone-web-order-method'));}
        await click('.phone-web-order-cancel');
        assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),before);
        assert.equal(await page.evaluate(()=>window.__slgStory.save().bikeChoice),null);
      }
      await click('#phone-back');
      results.push({device:name,shop:id,ok:true});
      console.log('PASS',name,id,'shop, conditions, budget and cancel');
    }
    for(const [id,seller,host,price] of shops.filter(shop=>shop[3]<=20000)){
      await start();
      await click('[data-web-result="https://'+host+'.example/bicycle"]');
      const before=await page.evaluate(()=>window.__slg.game.assets.moneyYen);
      await click('.phone-web-order-start');
      if(id==='site-a') await click('[data-payment-option="1"]');
      await click('.phone-web-order-confirm');
      await page.locator('.phone-web-order-complete').waitFor();
      assert.equal(await page.locator('.phone-web-order-start').count(), 0);
      await shot('order-complete-'+id);
      // Open a different page and return: a completed order is derived from the saved choice.
      await click('.bicycle-store-nav [data-web-link="https://'+host+'.example/company"]');
      await click('#phone-back');
      await page.locator('.phone-web-order-complete').waitFor();
      assert.equal(await page.locator('.phone-web-order-start').count(), 0);

      assert.equal(await page.evaluate(()=>window.__slgStory.save().bikeChoice),id);
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),before+(id==='site-a'?20000-price:0));
      assert.equal(await page.evaluate(()=>window.__slgStory.evaluate().damages),id==='site-a'?0:1);
      await click('#phone-close');
      const lines=await finish();
      if(id==='site-c')assert.match(lines,/届かない/);
      if(id==='site-j'){
        // The integrated scene demonstrates the actual mismatch and refused return, not just a summary.
        assert.match(lines,/傷があるし、ライトも説明と違う/);
        assert.match(lines,/返品をお願いしたけれど、断られてしまった/);
        assert.match(lines,/商品説明と実物、返品の条件/);
      }
      if(id==='site-i'){
        assert.match(lines,/この注文は店では受け付けていない/);
        assert.match(lines,/公式サイトと注文したページのURL/);
      }
      await verifyClean();
      results.push({device:name,order:id,ok:true});
      console.log('PASS',name,id,'order and distinct outcome');
    }
    await verifyClean();
  } finally {await ctx.close();}
 }
} finally {await browser.close();if(shots)await writeFile(shots+'/results.json',JSON.stringify(results,null,2));}
console.log('SUMMARY',results.length,'checks');
