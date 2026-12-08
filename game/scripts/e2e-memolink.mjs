import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { useGameRegistrationFixture, registerGameFixture } from './lib/game-registration-fixture.mjs';
const url=gameplayUrl(new URL('/?localReview=event-jh-app-permission',process.env.SLG_URL||'http://127.0.0.1:5173'));
const shots=process.env.SLG_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
try{
 for(const [name,viewport,mobile] of [['desktop',{width:1280,height:800},false],['mobile',{width:390,height:844},true],['compact',{width:320,height:568},true]]){
  if(process.env.SLG_VIEWPORT&&process.env.SLG_VIEWPORT!==name)continue;
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
  try{
   await useGameRegistrationFixture(context,url);
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   const press=target=>{const locator=typeof target==='string'?page.locator(target):target;return mobile?locator.tap():locator.click();};
   const shot=stage=>shots&&page.screenshot({path:shots+'/'+name+'-'+stage+'.png',animations:'disabled'});
   await page.goto(url);
   await page.waitForFunction(()=>window.__slgStory?.stepsDone.includes('story.jh.app-permission'));
   await press('#btn-phone');
   await press('[data-app="store"]');
   await press('[data-store-app="class-puzzle"]'); await press('[data-store-get="class-puzzle"]');
   await press('[data-app="class-puzzle"]');
   if(await page.locator('[data-puzzle-setup]').count())await registerGameFixture(page,press,'class-puzzle','fictional-memo-demo');
   await page.locator('[data-puzzle-app] h1').waitFor();
   assert.equal(await page.locator('[data-puzzle-app] h1').innerText(),'メモリンク');
   const tutorial=page.locator('[data-memo-tutorial]');
   await tutorial.waitFor();
   assert.equal(await tutorial.getAttribute('data-tutorial-step'),'1');
   await shot('tutorial-start');
   for(const index of [1,7])await press('[data-memo-tutorial-tile="'+index+'"]');
   assert.equal(await tutorial.getAttribute('data-tutorial-step'),'2');
   assert.equal(await tutorial.locator('.memo-tutorial-score strong').innerText(),'2 pt');
   for(const index of [0,6])await press('[data-memo-tutorial-tile="'+index+'"]');
   assert.equal(await tutorial.getAttribute('data-tutorial-step'),'3');
   assert.equal(await tutorial.locator('.memo-tutorial-score strong').innerText(),'6 pt');
   assert.equal(await tutorial.locator('[data-memo-tutorial-tile]:enabled').count(),0);
   await shot('tutorial-charge');
   await press('[data-memo-tutorial-charge]');
   for(const index of [2,8])await press('[data-memo-tutorial-tile="'+index+'"]');
   assert.equal(await tutorial.locator('.memo-tutorial-score strong').innerText(),'12 pt');
   await shot('tutorial-complete');
   await press('[data-memo-tutorial-done]');
   await shot('lobby');
   assert.equal(await page.locator('.memo-hero-card svg').count(),3);
   assert.equal(await page.locator('.memo-record-item strong').first().innerText(),'0');
   await press('#phone-home');await press('[data-app="class-puzzle"]');
   assert.equal(await tutorial.count(),0);
   await press('.memo-rules summary');await press('[data-memo-tutorial-replay]');
   await tutorial.waitFor();await press('[data-memo-tutorial-skip]');
   assert.equal(await tutorial.count(),0);
   await press('[data-match-random]');
   assert.equal(await page.locator('[data-puzzle-difficulty]').count(),4);
   assert.equal(await page.locator('.memo-level-info small').count(),0);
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
   await press('.memo-charge-help summary');
   assert.match(await page.locator('.memo-charge-help p').innerText(),/1試合に1回/);
   await press('.memo-charge-help summary');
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
   await press('[data-app="messages"]');
   await press('[data-chat-thread="friend"]');
   assert.equal(await page.getByRole('button',{name:'今日は遊ばない',exact:true}).count(),0);
   await shot('required-invitation');
   await press(page.getByRole('button',{name:'遊んでみる',exact:true}));
   await press('.phone-chat-send');
   await press('#phone-close');
   assert.equal(await page.evaluate(()=>window.__slgStory.currentStep.eventId),'story.jh.first-account');
   await press('#btn-phone');
   await press('[data-app="store"]');
   await press('[data-store-app="class-puzzle"]'); await press('[data-store-get="class-puzzle"]');
   await press('[data-app="class-puzzle"]');
   if(await page.locator('[data-puzzle-setup]').count())await registerGameFixture(page,press,'class-puzzle','fictional-memo-demo');
   if(await page.locator('[data-memo-tutorial]').count())await press('[data-memo-tutorial-skip]');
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
   await press('#phone-close');
   assert.equal(await page.evaluate(()=>window.__slgStory.currentStep.eventId),'story.jh.first-account');
   await press('#btn-phone');await press('[data-app="class-puzzle"]');
   if(await page.locator('[data-match-lobby]').count())await press('[data-match-lobby]');
   if(await page.locator('[data-match-friends]').count())await press('[data-match-friends]');
   await page.evaluate(()=>{window.__memoOriginalRandom=Math.random;Math.random=()=>0.999999;});
   await press('[data-match-friend="haru"]');
   await page.evaluate(()=>{Math.random=window.__memoOriginalRandom;delete window.__memoOriginalRandom;});
   for(let pair=0;pair<12;pair++){
    await press('[data-puzzle-tile="'+pair+'"]');
    await press('[data-puzzle-tile="'+(pair+12)+'"]');
   }
   await page.locator('.memo-result').waitFor();
   await shot('required-match-finished');
   // A real completed match (not the tutorial or reply) adds the actual score to the default public ranking.
   const points=await page.evaluate(()=>window.__slg.game.phone.installedAppState.memoLinkPublic?.bestPoints);
   assert.equal(typeof points,'number');
   await press('[data-match-lobby]');await press('[data-match-ranking]');
   assert.equal(await page.locator('[data-memo-ranking-self]').count(),1);
   assert.match(await page.locator('[data-memo-ranking-self]').innerText(),new RegExp(points+' pt'));
   assert.match(await page.locator('[data-memo-public-history]').innerText(),/ハル/);
   await shot('ranking-public');
   await press('[data-app-preferences="class-puzzle"]');
   assert.equal(await page.locator('[data-memo-ranking-setting]').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('[data-memo-history-setting]').getAttribute('aria-pressed'),'true');
   await shot('ranking-settings-default');
   await press('[data-memo-ranking-setting]');
   assert.equal(await page.locator('[data-memo-ranking-setting]').getAttribute('aria-pressed'),'false');
   await press(page.getByRole('button',{name:'‹ 戻る',exact:true}));
   if(await page.locator('[data-match-ranking]').count())await press('[data-match-ranking]');
   await page.locator('[data-memo-ranking-list]').waitFor();
   assert.equal(await page.locator('[data-memo-ranking-self]').count(),0);
   assert.equal(await page.locator('[data-memo-public-history]').count(),0);
   await shot('ranking-private');
   await press('#phone-close');
   await page.waitForFunction(()=>window.__slgStory.stepsDone.includes('story.jh.first-account'));
   assert.equal(await page.evaluate(()=>window.__slgStory.currentStep.eventId),'story.jh.memo-link-ranking');
   assert.equal(await page.evaluate(()=>window.__slg.game.phone.memoLinkProgress.haruExposure),'history');
   assert.deepEqual(errors,[]);
   console.log('PASS '+name+': tutorial, lobby, four random levels, 48-card scrolling, friend route, combo, victory, rematch, permission route');
  }finally{await context.close();}
 }
}finally{await browser.close();}
