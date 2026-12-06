import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { afterPointer, assets, openClerk, phase, position, ready, seed, shopUrl } from './shop-review-helpers.mjs';

const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const { name, width, height, mobile } of [
    { name:'portrait', width:390,height:844,mobile:true },
    { name:'landscape', width:844,height:390,mobile:true },
    { name:'small', width:320,height:568,mobile:true },
    { name:'desktop', width:1280,height:800,mobile:false },
  ]) {
    const context = await browser.newContext({ viewport:{width,height}, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce' });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const click = async selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    const shot = async label => { if(shots) await page.screenshot({path:shots+'/'+name+'-'+label+'.png'}); };
    const talk = async () => {
      if(mobile) { await click('#touch [data-act]'); await afterPointer(page); }
      else await page.keyboard.press('KeyZ');
    };
    const face = async (areaId,id) => {
      const ok = await page.evaluate(async ({areaId,id})=>{
        const {canStand} = await import('/src/map/explorer.ts');
        const game=window.__slg.game,area=game.world.areas.get(areaId),actor=area?.interactions.find(i=>i.id===id);
        if(!actor)return false;
        for(const [dx,dy,facing] of [[0,1,'up'],[0,-1,'down'],[-1,0,'right'],[1,0,'left']]){
          const x=(actor.x+dx)*16+8,y=(actor.y+dy)*16+14;
          if(!canStand(area,x,y))continue;
          game.player={areaId,x,y,facing};
          if(game.facingInteraction()?.id===id)return true;
        }
        return false;
      },{areaId,id});
      assert.ok(ok,'reachable '+id);
      await page.waitForFunction(id=>window.__slg.game.facingInteraction()?.id===id&&!window.__slg.renderer.stats.fading,id);
      await page.locator('#view').focus();
    };
    await page.goto(shopUrl()); await ready(page);
    if (mobile && !await page.locator('#touch').evaluate(el=>el.classList.contains('on'))) await click('#btn-touch');
    await seed(page);
    await openClerk(page,mobile);
    const before=await assets(page), still=await position(page);
    assert.equal(await page.locator('#shop-touch-help').isVisible(),mobile);
    if(mobile) assert.equal(await page.locator('#shop-touch-help').innerText(),'商品をタップして選ぶ');
    await shot('catalog');
    const note=page.locator('.shop-product').nth(1);
    if(mobile) await note.tap(); else {
      await note.click(); assert.equal(await phase(page),'catalog','mouse still previews first');
      await note.click();
    }
    assert.equal(await phase(page),'confirm');
    assert.equal(await page.locator('#shop-item-name').innerText(),'ノート');
    assert.deepEqual(await assets(page),before);
    await shot('confirmation');
    await click('#shop-back');assert.equal(await phase(page),'catalog');assert.deepEqual(await assets(page),before);
    await click('.shop-product.is-selected');assert.equal(await phase(page),'confirm');
    await click('#shop-confirm');assert.equal(await phase(page),'receipt');
    assert.equal((await assets(page)).moneyYen,before.moneyYen-160);
    await click('#shop-exit');await page.locator('#shop-panel').waitFor({state:'hidden'});
    assert.deepEqual(await position(page),still);
    await face('home-family-interior','home-mother');await talk();
    await page.locator('#dialog').waitFor({state:'visible'});
    assert.equal(await page.locator('#dialog .choice-touch-help').isVisible(),mobile);
    await shot('dialog');
    for(let n=0;n<12 && await page.locator('#dialog').isVisible();n++){await click('#dialog');await afterPointer(page);}
    await face('town-main','park-friend');await talk();
    for(let n=0;n<12 && !await page.locator('#life-choice').isVisible();n++){await click('#dialog');await afterPointer(page);}
    await page.locator('#life-choice').waitFor({state:'visible'});
    assert.equal(await page.locator('#life-choice .choice-touch-help').isVisible(),mobile);
    if(mobile)for(const row of await page.locator('.life-choice-option').all())assert.ok((await row.boundingBox()).height>=44);
    await shot('choice');
    const choices=page.locator('.life-choice-option');assert.ok(await choices.count()>=2);
    if(mobile)await choices.last().tap();else {await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');}
    await page.locator('#life-choice').waitFor({state:'hidden'});
    for(let n=0;n<12 && await page.locator('#dialog').isVisible();n++){await click('#dialog');await afterPointer(page);}
    assert.equal(await page.locator('#dialog').isVisible(),false);
    if(mobile) assert.equal(await page.locator('#touch [data-act]').isVisible(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS '+name+': shop selection, confirmation, cancellation, purchase, dialog, event choice, return to exploration');
    await context.close();
  }
} finally { await browser.close(); }
