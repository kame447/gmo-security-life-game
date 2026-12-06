import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
const url=gameplayUrl(new URL('/?localReview=event-jh-app-permission',process.env.SLG_URL||'http://127.0.0.1:5173'));
const shots=process.env.SLG_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
try{
 for(const [name,viewport,mobile] of [['desktop',{width:1280,height:800},false],['mobile',{width:390,height:844},true],['compact',{width:320,height:568},true]]){
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
  try{
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
   const shot=stage=>shots&&page.screenshot({path:shots+'/'+name+'-'+stage+'.png',animations:'disabled'});
   await page.goto(url);
   await page.waitForFunction(()=>window.__slgStory?.stepsDone.includes('story.jh.app-permission'));
   await press('#btn-phone');
   await press('[data-app="store"]');
   await press('[data-store-app="class-puzzle"]');
   await press('[data-app="class-puzzle"]');
   if(await page.locator('[data-puzzle-setup]').count())await press('[data-puzzle-register]');
   await page.locator('[data-puzzle-app] h1').waitFor();
   assert.equal(await page.locator('[data-puzzle-app] h1').innerText(),'メモリンク');
   await shot('lobby');
   assert.equal(await page.locator('.memo-hero-card svg').count(),3);
   await press('[data-match-random]');
   assert.equal(await page.locator('[data-puzzle-difficulty]').count(),4);
   await shot('difficulty');
   for(const [level,size] of [['expert',48],['hard',36],['normal',30],['easy',24]]){
    await press('[data-puzzle-difficulty="'+level+'"]');
    const board=page.locator('.puzzle-board');
    assert.equal(await board.getAttribute('data-difficulty'),level);
    assert.equal(await page.locator('[data-puzzle-tile]').count(),size);
    assert.equal(await page.locator('.puzzle-tile .memo-card-emblem').count(),size);
    assert.equal(await page.locator('.puzzle-tile .memo-card-art').count(),0);
    assert.equal(await board.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    if(level==='expert'){
     await shot('advanced');
     const tile=page.locator('[data-puzzle-tile="47"]');
     await tile.scrollIntoViewIfNeeded();
     await tile.click();
     assert.match(await tile.getAttribute('class'),/revealed/);
     await shot('advanced-bottom');
    }
    if(level!=='easy'){
     await press('[data-match-lobby]');
     await press('[data-match-random]');
    }
   }
   await press('[data-puzzle-charge]');
   assert.match(await page.locator('[data-puzzle-turn]').innerText(),/チャージ中/);
   assert.equal(await page.locator('[data-puzzle-charge]').isDisabled(),true);
   await press('[data-puzzle-tile="0"]');await press('[data-puzzle-tile="1"]');
   assert.match(await page.locator('.memo-feedback').innerText(),/チャージ成功|チャージ失敗/);
   await shot('battle');
   await press('[data-match-lobby]');await press('[data-app-preferences="class-puzzle"]');
   await page.locator('[data-puzzle-permissions-open]').waitFor();
   await page.goto(gameplayUrl(new URL('/?localReview=jh-invite',process.env.SLG_URL||'http://127.0.0.1:5173')));
   await page.waitForFunction(()=>!!window.__slg?.game);
   await press('#btn-phone');
   await press('[data-app="store"]');
   await press('[data-store-app="class-puzzle"]');
   await press('[data-app="class-puzzle"]');
   if(await page.locator('[data-puzzle-setup]').count())await press('[data-puzzle-register]');
   await press('[data-match-friends]');
   await press('[data-match-friend="haru"]');
   assert.equal(await page.locator('.puzzle-board').getAttribute('data-mode'),'friend');
   assert.equal(await page.locator('[data-puzzle-tile]').count(),24);
   await shot('friend-battle');
   await press('[data-match-lobby]');
   await press('[data-match-random]');
   // Use a deterministic shuffle only while creating this test round, then restore RNG.
   await page.evaluate(()=>{window.__memoOriginalRandom=Math.random;Math.random=()=>0.999999;});
   await press('[data-puzzle-difficulty="easy"]');
   await page.evaluate(()=>{Math.random=window.__memoOriginalRandom;delete window.__memoOriginalRandom;});
   await press('[data-puzzle-charge]');
   for(let pair=0;pair<12;pair++){
    await press('[data-puzzle-tile="'+pair+'"]');
    assert.match(await page.locator('[data-puzzle-tile="'+pair+'"]').getAttribute('class'),/revealed/);
    await press('[data-puzzle-tile="'+(pair+12)+'"]');
    assert.equal(await page.locator('.puzzle-tile.matched.player').count(),(pair+1)*2);
    if(pair===1){
     assert.equal(await page.locator('.memo-feedback').getAttribute('data-combo'),'true');
     await shot('combo');
    }
   }
   assert.equal(await page.locator('.memo-result').getAttribute('data-outcome'),'win');
   assert.match(await page.locator('.memo-result-title').innerText(),/VICTORY/);
   await shot('victory');
   await press('[data-puzzle-restart]');
   assert.equal(await page.locator('.memo-result').count(),0);
   assert.equal(await page.locator('.puzzle-tile.matched').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS '+name+': lobby, four random levels, 48-card scrolling, friend route, combo, victory, rematch, permission route');
  }finally{await context.close();}
 }
}finally{await browser.close();}
