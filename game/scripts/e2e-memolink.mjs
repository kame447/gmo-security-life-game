import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
const url=gameplayUrl(new URL('/?localReview=event-jh-app-permission',process.env.SLG_URL||'http://127.0.0.1:5173'));
const shots=process.env.SLG_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
try{
 for(const mobile of [false,true]){
  const name=mobile?'mobile':'desktop';
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
  try{
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
   const shot=stage=>shots&&page.screenshot({path:shots+'/'+name+'-'+stage+'.png'});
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
   await press('[data-puzzle-size="24"]');await press('[data-match-random]');
   assert.equal(await page.locator('[data-puzzle-tile]').count(),24);
   await shot('advanced');
   await press('[data-match-lobby]');await press('[data-puzzle-size="12"]');await press('[data-match-random]');
   assert.equal(await page.locator('[data-puzzle-tile]').count(),12);
   await press('[data-puzzle-charge]');
   assert.match(await page.locator('[data-puzzle-turn]').innerText(),/チャージ中/);
   assert.equal(await page.locator('[data-puzzle-charge]').isDisabled(),true);
   await press('[data-puzzle-tile="0"]');await press('[data-puzzle-tile="1"]');
   assert.match(await page.locator('.memo-feedback').innerText(),/チャージ成功|チャージ失敗/);
   await shot('battle');
   await press('[data-match-lobby]');await press('[data-app-preferences="class-puzzle"]');
   await page.locator('[data-puzzle-permissions-open]').waitFor();
   assert.deepEqual(errors,[]);
   console.log('PASS '+name+': lobby, board sizes, charge resolution, permission route');
  }finally{await context.close();}
 }
}finally{await browser.close();}
