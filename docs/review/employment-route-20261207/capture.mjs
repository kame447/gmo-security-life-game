import assert from 'node:assert/strict';
import { chromium } from '../../../game/node_modules/playwright/index.mjs';
import { fileURLToPath } from 'node:url';
const base = process.env.REVIEW_URL ?? 'http://127.0.0.1:5452';
const browser = await chromium.launch({headless:true});
try {
  for (const mobile of [false,true]) for (const [eventId,areaId,key,choice] of [
    ['story.univ.employment.mentor','office-interior','office.mentor','notes'],
    ['story.univ.employment.payday','home-family-interior','home.mother','save'],
    ['story.univ.employment.payday','home-family-interior','home.mother','gift']
  ]) {
    const context = await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    try {
      const page = await context.newPage();
      page.on('pageerror',e=>console.log('PAGEERROR',e.message));
      await page.goto(base+'/review.html');
      await page.evaluate(async ({eventId,areaId,key})=>{
        const {buildWorld}=await import('/src/world/index.ts');
        const {createJhAdmissionsReviewSave}=await import('/src/app/jh-admissions-review.ts');
        const {STORY_EXPERIENCES}=await import('/src/story/experience/integration.ts');
        const {newStoryState,EXPERIENCE_STEP_LAYOUT}=await import('/src/story/state.ts');
        const {LifeState}=await import('/src/events/life-state.ts');
        const {MapExplorer,positionAt,canStand}=await import('/src/map/explorer.ts');
        const world=buildWorld(),save=createJhAdmissionsReviewSave(world,'jh-admissions-pass');
        const life=LifeState.from(save.life);
        life.apply([{kind:'flag',flag:'hs.route.employment'}]);
        const steps=STORY_EXPERIENCES.postSchool.employment.steps,idx=steps.findIndex(s=>s.eventId===eventId);
        if(idx<0) throw Error('step missing');
        const area=world.areas.get(areaId),target=area.interactions.find(x=>x.eventKey===key);
        const explorer=new MapExplorer(world,positionAt(world.start),()=>{});
        let pos;
        outer: for(let y=0;y<area.height;y++)for(let x=0;x<area.width;x++){
          if(area.portalAt.has(y*area.width+x))continue;
          for(const facing of ['up','down','left','right']){
            const p=positionAt({areaId,x,y,facing});
            if(!canStand(area,p.x,p.y))continue;
            explorer.player=p;
            if(explorer.facingInteraction()?.id===target.id){pos=p;break outer}
          }
        }
        if(!pos)throw Error('actor unreachable '+key);
        Object.assign(save,pos);
        save.story={...save.story,...newStoryState(EXPERIENCE_STEP_LAYOUT,STORY_EXPERIENCES.layout),phase:'stage',stageIndex:2,bikeChoice:'site-a',stepsDone:steps.slice(0,idx).map(s=>s.eventId)};
        save.life=life.toJSON();save.assets={moneyYen:180000,items:[]};save.phone.owned=true;
        localStorage.setItem('slg-map-save-v1',JSON.stringify(save));
      },{eventId,areaId,key});
      await page.goto(base+'/?skipOpening=1');
      const select=async locator=>mobile?locator.tap():locator.click();
      const cont=page.locator('#opening-menu [data-id="continue"]');
      if(await cont.isVisible())await select(cont);
      await page.waitForFunction(id=>window.__slgStory?.currentStep?.eventId===id,eventId);
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>!!window.__slg.game.dialog),false);
      assert.equal(await page.evaluate(()=>window.__slg.game.facingInteraction()?.eventKey),key);
      if(mobile){if(!await page.locator('#touch').evaluate(e=>e.classList.contains('on')))await select(page.locator('#btn-touch'));await select(page.locator('#touch [data-act]'))}
      else{await page.locator('#view').focus();await page.keyboard.press('KeyZ')}
      const panel=page.locator('#life-choice');
      console.log('AFTER ACTION',eventId,await page.evaluate(()=>({dialog:window.__slg.game.dialog,pending:window.__slgStory.lifeEvents.pending,mode:window.__slg.game.player})));
      for(let i=0;i<35&&!await panel.isVisible();i++){
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        if(!await panel.isVisible()&&await page.locator('#dialog').isVisible()){await select(page.locator('#dialog'))}
      }
      console.log('BEFORE PANEL',await page.evaluate(()=>({dialog:window.__slg.game.dialog,pending:window.__slgStory.lifeEvents.pending,body:document.body.innerText.slice(-1000)})));
      await panel.waitFor({timeout:5000});
      const name=(mobile?'mobile-':'pc-')+eventId.split('.').at(-1)+(choice==='gift'?'-gift':'');
      const shot=async suffix=>page.screenshot({path:fileURLToPath(new URL(name+'-'+suffix+'.png',import.meta.url))});
      await shot('choice');
      await select(panel.getByRole('button',{name:choice==='notes'?'分からないことをメモして、まとめて質問する':choice==='gift'?'家族にお礼のパンを買ってくる（600円）':'使い道を決めて、なるべく貯金しておく'}));
      await panel.waitFor({state:'hidden'});
      await page.waitForFunction(id=>JSON.parse(localStorage.getItem('slg-map-save-v1')).story.stepsDone.includes(id),eventId);
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),choice==='gift'?179400:180000);
      await page.reload();
      await page.waitForFunction(id=>window.__slgStory?.save().stepsDone.includes(id)&&window.__slgStory?.currentStep?.eventId!==id,eventId);
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),choice==='gift'?179400:180000);
      await shot('resumed');
      console.log('PASS',name);
    } finally{await context.close()}
  }
} finally {await browser.close()}
