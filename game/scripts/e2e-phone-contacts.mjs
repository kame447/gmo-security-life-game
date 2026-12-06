import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5392/');
base.searchParams.set('story','1');base.searchParams.set('skipOpening','1');
const shots=process.env.SLG_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
try{
  for(const mobile of process.env.SLG_MOBILE_ONLY==='1'?[true]:[false,true]){
    const label=mobile?'mobile':'desktop';
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    const press=async selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
    const shot=async name=>{if(shots)await page.screenshot({path:shots+'/'+label+'-'+name+'.png'});};
    const act=async()=>{if(mobile)await press('#touch [data-act]');else{await page.locator('#view').focus();await page.keyboard.press('KeyZ');}};
    const read=async(capture)=>{
      for(let i=0,quiet=0;i<90;i++){
        await page.waitForTimeout(65);
        if(await page.locator('#story-guide').isVisible()) {
          await press('#story-guide .story-guide-primary'); quiet=0; continue;
        }
        const skip=page.locator('[data-choice-id="skip"], [data-choice-id="go-home"]').filter({visible:true});
        if(await skip.count()) {
          if(mobile)await skip.first().tap();else await skip.first().click();
          await page.waitForTimeout(100);
          continue;
        }
        const dialog=await page.evaluate(()=>window.__slg.game.dialog);
        if(!dialog){if(++quiet>=5)return;continue;}
        quiet=0;
        if(capture&&dialog.lines[dialog.index]?.includes('連絡先')){await shot(capture);capture=undefined;}
        if(mobile)await press('#dialog');else await page.keyboard.press('KeyZ');
        await page.waitForTimeout(70);
      }
      await shot('failure');
      throw Error('dialog did not close: '+JSON.stringify(await page.evaluate(()=>({dialog:window.__slg.game.dialog,step:window.__slgStory.currentStep?.eventId,choices:[...document.querySelectorAll('[data-choice-id]')].map(b=>b.dataset.choiceId)}))));
    };
    // Targeted reproduction: only positioning is assisted. Dialogue, contact exchange and
    // phone operations are real inputs, never a call to the contact-registration method.
    const face=async key=>{
      const found=await page.evaluate(key=>{
        const game=window.__slg.game;
        for(const area of game.world.areas.values()){
          const actor=area.interactions.find(a=>a.eventKey===key);
          if(!actor)continue;
          for(let y=Math.max(0,actor.y-3);y<Math.min(area.height,actor.y+(actor.h??1)+3);y++)for(let x=Math.max(0,actor.x-3);x<Math.min(area.width,actor.x+(actor.w??1)+3);x++){
            if(area.solid[y*area.width+x]||area.portalAt.has(y*area.width+x))continue;
            for(const facing of ['up','right','down','left']){
              game.player={areaId:area.def.id,x:x*16+8,y:y*16+15,facing};
              if(game.facingInteraction()?.id===actor.id)return true;
            }
          }
        }
        return false;
      },key);
      assert.ok(found,'reachable interaction '+key);await page.waitForTimeout(160);
    };
    const talk = async (key, capture) => {
      await face(key);
      if (!await page.locator('#dialog').isVisible()) await act();
      await read(capture);
    };
    const openPhone=async()=>{await press('#btn-phone');if(await page.locator('[data-pin-later]').count())await press('[data-pin-later]');};
    const messages=async(expected)=>{
      await openPhone();await press('[data-app="messages"]');
      assert.deepEqual(await page.locator('.phone-chat-name').allTextContents(),expected);
    };
    await page.goto(base.href);await page.waitForFunction(()=>!!window.__slg?.game&&!!window.__slgStory);
    await read();
    if(mobile&&!await page.locator('#touch').evaluate(el=>el.classList.contains('on')))await press('#btn-touch');
    assert.equal(await page.locator('#btn-phone').isHidden(),true);
    await talk('home.mother');
    await messages(['お父さん','お母さん']);await shot('initial-parents');
    await press('#phone-close');
    await talk('park.friend','haru-exchange');
    await messages(['お父さん','お母さん','ハル']);await shot('haru-added');
    await press('[data-chat-thread="friend"]');
    assert.match(await page.locator('.phone-chat-conversation-name').innerText(),/ハル/);
    assert.equal(await page.locator('[data-chat-message="contact-exchanged-haru"]').count(),1);await shot('haru-chat');
    await press('#phone-close');await talk('park.friend');
    await messages(['お父さん','お母さん','ハル']);
    await press('[data-chat-thread="friend"]');
    assert.equal(await page.locator('[data-chat-message="contact-exchanged-haru"]').count(),1);
    await press('#phone-close');await page.reload();await page.waitForFunction(()=>!!window.__slgStory);
    await read();await messages(['お父さん','お母さん','ハル']);await press('#phone-close');
    // Isolated story checkpoint for the next in-person exchange. Do not claim full normal play.
    const checkpoint=await page.evaluate(()=>{
      const game=window.__slg.game,story=window.__slgStory;
      const saved=game.serialize();saved.story=story.save();
      saved.story.phase='stage';saved.story.stageIndex=0;
      saved.story.stepsDone=['story.jh.entrance','story.jh.club'];saved.story.choices['story.jh.club']='none';saved.story.stepElapsed=0;
      return saved;
    });
    await page.goto('about:blank');
    await page.addInitScript(saved=>{if(location.protocol==='http:')localStorage.setItem('slg-map-save-v1',JSON.stringify(saved));},checkpoint);
    await page.goto(base.href);await page.waitForFunction(()=>!!window.__slgStory);await read();
    if(mobile&&!await page.locator('#touch').evaluate(el=>el.classList.contains('on')))await press('#btn-touch');
    await messages(['お父さん','お母さん','ハル']);await press('#phone-close');
    await talk('school.classmate','aoi-exchange');
    // Close the existing optional lunch choice through its ordinary skip button.
    const skip=page.locator('[data-choice-id="skip"]');
    if(await skip.isVisible()){if(mobile)await skip.tap();else await skip.click();await read();}
    await messages(['お父さん','お母さん','ハル','アオイ']);await shot('aoi-added');await press('#phone-close');
    assert.deepEqual(errors,[]);
    console.log('PASS '+label+' parents only, actual contact conversations, first messages, duplicate prevention and saved reload');
    await context.close();
  }
}finally{await browser.close();}
