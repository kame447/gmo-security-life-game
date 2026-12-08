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
    const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
    try{
      await useGameRegistrationFixture(context,url);
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const shot=async stage=>{if(shots)await page.screenshot({path:shots+'/'+name+'-'+stage+'.png',animations:'disabled'});};
      const check=async(step)=>{
        const root=page.locator('.memo-registration');
        await root.waitFor();
        assert.equal(await root.locator('.memo-registration-step[aria-current="step"]').innerText(),step);
        assert.equal(await root.locator('.memo-registration-cards svg').count(),3);
        assert.ok(await root.evaluate(el=>el.scrollWidth<=el.clientWidth),'registration fits horizontally');
        assert.ok(await root.locator('[type="submit"]').isEnabled());
      };
      const press=async target=>{
        const locator=typeof target==='string'?page.locator(target):target;
        await (mobile?locator.tap():locator.click());
        if(target==='[data-password-submit]'){
          await page.locator('[data-registration-code]').waitFor();
          await check('2\nメール認証');
          await page.locator('.smartphone-body').evaluate(el=>el.scrollTop=0);
          await shot('verification');
        }
      };
      await page.goto(url);
      await page.waitForFunction(()=>window.__slgStory?.stepsDone.includes('story.jh.app-permission'));
      await press('#btn-phone');await press('[data-app="store"]');
      await press('[data-store-app="class-puzzle"]'); await press('[data-store-get="class-puzzle"]');await press('[data-app="class-puzzle"]');
      await check('1\nアカウント登録');
      await shot('registration');
      await registerGameFixture(page,press,'class-puzzle','fictional-memo-demo');
      await page.locator('[data-memo-tutorial]').waitFor();
      assert.deepEqual(errors,[]);
      console.log('PASS '+name+': branded registration, mail copy/paste, invalid and valid verification, tutorial');
    }finally{await context.close();}
  }
}finally{await browser.close();}
