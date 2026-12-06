import assert from 'node:assert/strict';
import { mkdir, copyFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const url = process.env.SLG_URL || 'http://127.0.0.1:5377';
const browser = await chromium.launch({headless:true});
const output = '../docs/review/full-integration-20261204';
await mkdir(output,{recursive:true}); await mkdir('public/tutorial',{recursive:true}); await mkdir('/tmp/gmo-tutorial-assets',{recursive:true});
const wait = (p,n=100) => p.waitForTimeout(n);
const visible = (p,s)=>p.locator(s).isVisible();
async function face(p,key){
  assert.ok(await p.evaluate(key=>{
    const game=window.__slg.game;
    for(const area of game.world.areas.values()){
      const target=area.interactions.find(i=>i.eventKey===key);
      if(!target)continue;
      for(let y=1;y<area.height-1;y++)for(let x=1;x<area.width-1;x++){
        if(area.solid[y*area.width+x]||area.portalAt.has(y*area.width+x))continue;
        for(const facing of ['up','down','left','right']){
          game.player={areaId:area.def.id,x:x*16+8,y:y*16+15,facing};
          if(game.facingInteraction()?.id===target.id)return true;
        }
      }
    }
    return false;
  },key),key);
}
async function read(p,kind){
  for(let n=0,quiet=0;n<90;n++){
    await wait(p,65);
    if(await visible(p,'#story-guide')){
      const mode=await p.locator('#story-guide').getAttribute('data-kind');
      await p.screenshot({path:`${output}/${kind}-${mode}-${n}.png`});
      await p.keyboard.press('KeyZ'); quiet=0;continue;
    }
    if(await visible(p,'#story-cutscene')){await p.keyboard.press('KeyZ');quiet=0;continue;}
    if(await visible(p,'#life-choice'))return;
    if(await p.evaluate(()=>!!window.__slg?.game.dialog)){await p.keyboard.press('KeyZ');quiet=0;continue;}
    if(++quiet>=4)return;
  }
  throw Error('Narration not settled: '+kind);
}
async function makeTutorial(p,platform){
  for(let n=1;n<=4;n++){
    await p.evaluate(({n,platform})=>{
      const stage=document.querySelector('#stage'),canvas=document.querySelector('#view'),game=window.__slg.game;
      const overlay=document.createElement('div');overlay.id='tutorial-capture';overlay.style.cssText='position:absolute;inset:0;z-index:12;pointer-events:none;overflow:hidden;font:600 14px system-ui';
      const rect=canvas.getBoundingClientRect(),r=window.__slg.renderer.stats;
      const x=rect.x+(game.player.x-r.camX)*rect.width/r.viewW,y=rect.y+(game.player.y-r.camY)*rect.height/r.viewH;
      function mark(x,y,w,h,label){
        const m=document.createElement('div');m.style.cssText=`position:absolute;left:${Math.max(2,x)}px;top:${Math.max(2,y)}px;width:${w}px;height:${h}px;border:3px solid #ffe08a;box-sizing:border-box;border-radius:5px;box-shadow:0 0 0 1px #242a31;`;
        const l=document.createElement('span');l.textContent=label;l.style.cssText='position:absolute;bottom:100%;left:0;white-space:nowrap;background:#242a31;color:#fff;padding:4px 7px;border:1px solid #ffe08a;border-radius:4px;font-size:12px';m.append(l);overlay.append(m);
      }
      function target(sel,label){const el=document.querySelector(sel);if(!el||!el.getClientRects().length)return;const b=el.getBoundingClientRect();if(b.width&&b.height)mark(b.x-2,b.y-2,b.width+4,b.height+4,label);}
      if(n===1||n===2||n===3){mark(x-25,y-60,50,65,n===1?'主人公・移動':n===2?'ダッシュ':'近づいて操作');}
      if(platform==='touch'){
        if(n===1)target('#touch [data-dir="up"]','矢印で移動');
        if(n===2)target('#touch [data-run]','ダッシュ');
        if(n===3)target('#touch [data-act]','Aで話す');
      }else if(n<4){
        const b=document.createElement('div');b.textContent=n===1?'↑ ↓ ← →　/　W A S D':n===2?'Shift ＋ 移動キー':'Z　/　Space　/　Enter';b.style.cssText='position:absolute;bottom:15%;left:50%;transform:translateX(-50%);border:2px solid #ffe08a;background:#242a31;padding:10px 15px;border-radius:6px;color:white;white-space:nowrap';overlay.append(b);
      }
      if(n===4){
        target('#menu','画面上のボタン');
        target('#minimap-button','地図');
        const menu=document.querySelector('#menu')?.getBoundingClientRect();if(menu){const label=document.createElement('div');label.textContent='もちもの・かいわ・保存';label.style.cssText='position:absolute;left:50%;top:'+Math.min(menu.bottom+12,innerHeight-40)+'px;transform:translateX(-50%);background:#242a31;border:1px solid #ffe08a;color:white;padding:5px 8px;white-space:nowrap';overlay.append(label);}
      }
      stage.append(overlay);
    },{n,platform});
    await p.screenshot({path:`/tmp/gmo-tutorial-assets/${platform}-${n}.png`});
    await p.evaluate(()=>document.querySelector('#tutorial-capture')?.remove());
  }
}
try{
  // First generate actual annotated screenshots before exercising the slide images.
  for(const [platform,viewport] of [['desktop',{width:1280,height:800}],['touch',{width:390,height:844}]]){
    const ctx=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:platform==='touch',isMobile:platform==='touch',reducedMotion:'reduce'});
    const p=await ctx.newPage();p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
    await p.goto(url+'/?story=1&skipOpening=1');await p.waitForFunction(()=>!!window.__slgStory);await read(p,'capture-'+platform);
    await p.waitForFunction(()=>!window.__slg.game.dialog&&!window.__slg.renderer.stats.fading);
    await makeTutorial(p,platform);
    await ctx.close();
  }
  for(const platform of ['desktop','touch'])for(let n=1;n<=4;n++)await copyFile(`/tmp/gmo-tutorial-assets/${platform}-${n}.png`,`public/tutorial/${platform}-${n}.png`);
  if(process.argv.includes('--capture-only')) process.exitCode=0;
  else for(const [platform,viewport] of [['desktop',{width:1280,height:800}],['touch',{width:390,height:844}]]){
    const ctx=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:platform==='touch',isMobile:platform==='touch',reducedMotion:'reduce'});
    const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url+'/?story=1&skipOpening=1');await p.waitForFunction(()=>!!window.__slgStory);
    await read(p,platform);
    await face(p,'home.mother');await p.locator('#view').focus();await p.keyboard.press('KeyZ');await read(p,platform+'-phone');
    assert.equal(await p.evaluate(()=>window.__slg.game.phone.isOwned),true);
    for(const key of ['school.route','park.friend','station.staff']){
      await face(p,key);await p.locator('#view').focus();await p.keyboard.press('KeyZ');await read(p,platform+'-'+key);
    }
    assert.equal(await p.evaluate(()=>window.__slg.game.assets.quantity('transit-ic-card')),1);
    await face(p,'shopping.konbini.clerk');await p.locator('#view').focus();await p.keyboard.press('KeyZ');await p.locator('#shop-panel').waitFor({state:'visible'});
    await p.locator('.shop-product').filter({hasText:'水'}).click();if(!await visible(p,'#shop-checkout'))await p.locator('.shop-product').filter({hasText:'水'}).click();
    assert.ok(await p.locator('#shop-confirm').isDisabled());assert.match(await p.locator('#shop-notice').innerText(),/ノート/);
    await p.screenshot({path:`${output}/${platform}-notebook-block.png`});
    await p.locator('#shop-back').click();const notebook=p.locator('.shop-product').filter({hasText:'ノート'});
    await notebook.click();if(!await visible(p,'#shop-checkout'))await notebook.click();await p.locator('#shop-confirm').click();
    await p.locator('#shop-exit').click();await read(p,platform+'-notebook');
    assert.equal(await p.evaluate(()=>window.__slgStory.phase),'return-home');
    await face(p,'home.mother');await p.locator('#view').focus();await p.keyboard.press('KeyZ');await read(p,platform+'-return');
    await p.locator('#btn-phone').click();await p.locator('[data-phone-pin="setup"]').waitFor();await p.locator('[data-pin-later]').click();await p.locator('[data-app="web"]').click();await p.locator('.phone-web-input').fill('自転車 価格比較');await p.locator('.phone-web-input').press('Enter');
    await p.locator('[data-web-result="https://kuchikomi-note.example/bicycles/compare"]').click();await p.locator('[data-bike-reputation="comparison"]').waitFor();
    await p.screenshot({path:`${output}/${platform}-reviews.png`});
    assert.equal(await p.locator('.bike-rating-count').count(),4);
    await p.locator('#phone-close').click();
    await p.locator('#btn-phone').click();await p.locator('[data-app="web"]').click();await p.locator('.phone-web-input').fill('自転車');await p.locator('.phone-web-input').press('Enter');
    await p.locator(`[data-web-result="https://${platform==='desktop'?'hayate-cycle':'super-cycle-sale'}.example/bicycle"]`).click();
    await p.locator('.phone-web-order-start').click();await p.locator('.phone-web-order-confirm').click();await p.locator('#phone-close').click();
    await read(p,platform+'-bike');
    assert.equal(await p.evaluate(()=>window.__slgStory.phase),'stage');
    assert.equal(await p.evaluate(()=>window.__slg.game.phone.mails.some(m=>m.subject==='入学式のお知らせ')),false);
    await face(p,'school.class-list');await p.locator('#view').focus();await p.keyboard.press('KeyZ');
    await p.screenshot({path:`${output}/${platform}-class-list.png`});
    await read(p,platform+'-class-list');
    assert.equal(await p.evaluate(()=>window.__slgStory.needsClassCheck),false);
    await face(p,'school.classroom.seat');await p.locator('#view').focus();await p.keyboard.press('KeyZ');
    await p.locator('#dialog').filter({hasText:'自分の席に座った'}).waitFor();
    await read(p,platform+'-homeroom');
    assert.equal(await p.evaluate(()=>window.__slgStory.stepsDone.includes('story.jh.entrance')),false);
    await face(p,'school.gym.seat');await p.locator('#view').focus();await p.keyboard.press('KeyZ');
    await p.locator('#dialog').filter({hasText:'席に座った'}).waitFor();
    await p.keyboard.press('KeyZ');
    await read(p,platform+'-entrance');
    assert.equal(await p.evaluate(()=>window.__slgStory.stepsDone.includes('story.jh.entrance')),false);
    await face(p,'school.classmate');await p.locator('#view').focus();await p.keyboard.press('KeyZ');
    await p.locator('#dialog').filter({hasText:'同じクラス'}).waitFor();
    await read(p,platform+'-classmates');
    assert.ok(await p.evaluate(()=>window.__slgStory.stepsDone.includes('story.jh.entrance')));
    assert.equal(await p.evaluate(()=>window.__slg.game.player.areaId),'school-classroom-interior');
    assert.equal(await p.evaluate(()=>window.__slgStory.awaitingClubDay),false);
    assert.equal(await p.evaluate(()=>window.__slgStory.save().clubDayReady),true);
    await face(p,'school.teacher');await p.locator('#view').focus();await p.keyboard.press('KeyZ');await read(p,platform+'-club');
    await p.locator('#life-choice').waitFor({state:'visible'});
    await p.screenshot({path:`${output}/${platform}-club.png`});
    assert.deepEqual(errors,[]);
    console.log('PASS '+platform+': tutorial, acquisition, purchase guard, reviews, bike, class list, homeroom, club');
    await ctx.close();
  }
}finally{await browser.close();}
