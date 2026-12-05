import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const url = process.env.SLG_URL || 'http://127.0.0.1:5401';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots,{recursive:true});
const browser = await chromium.launch({headless:true});
const state = page => page.evaluate(() => {
  const {game,renderer} = window.__slg;
  const rect = selector => [...document.querySelectorAll(selector)].map(e=>e.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
  const view = rect('#view')[0];
  return {area:game.player.areaId,x:game.player.x,y:game.player.y,
    scale:renderer.stats.zoom/devicePixelRatio, view:view.toJSON(), roomWidth:game.area.width*16,
    header:Math.max(0,...rect('#hud,#menu,#story-hud,#minimap-button').map(r=>r.bottom)),
    controls:Math.min(innerHeight,...rect('#touch-stick,#touch button:not([hidden])').map(r=>r.top)),
    dialog:!!game.dialog};
});
async function dismiss(page,touch) {
  for(let i=0;i<40;i++) {
    const guide=page.locator('#story-guide button').filter({hasText:'スキップ'});
    const dialog=page.locator('#dialog');
    const box=await guide.isVisible()?await guide.boundingBox():await dialog.isVisible()?await dialog.boundingBox():null;
    if(box){await (touch?page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2):page.mouse.click(box.x+box.width/2,box.y+box.height/2));}
    await page.waitForTimeout(180);
    if(!(await state(page)).dialog&&!await guide.isVisible()&&!await dialog.isVisible()) {
      await page.waitForTimeout(180);
      if(!(await state(page)).dialog&&!await guide.isVisible())return;
    }
  }
  throw Error('opening dialogue did not settle');
}
try {
  for(const [width,height,dpr,touch] of [[320,568,2,true],[375,667,2,true],[390,844,3,true],[430,932,3,true],[844,390,3,true],[1280,800,1,false]]) {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
    try {
      const page=await context.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
      await page.goto(url+'/?story=1&skipOpening=1');
      await page.waitForFunction(()=>!!window.__slgStory,{},{timeout:10000});
      await dismiss(page,touch);
      const before=await state(page);
      assert.equal(before.area,'home-family-2f');
      if(touch&&width<height) {
        assert.ok(before.scale>=1.5,JSON.stringify(before));
        assert.ok(before.roomWidth*before.scale>=width*.65,JSON.stringify(before));
        if(before.controls-before.header>=128) {
          assert.ok(before.view.top>=before.header,JSON.stringify(before));
          assert.ok(before.view.bottom<=before.controls,JSON.stringify(before));
        }
      }
      if(shots)await page.screenshot({path:shots+'/'+width+'x'+height+'.png',scale:'css'});
      if(touch) {
        const box=await page.locator('#touch [data-dir=down]').boundingBox();assert.ok(box);
        const session=await context.newCDPSession(page);
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
        await page.waitForFunction(y=>window.__slg.game.player.y>y+3,before.y,{timeout:2500});
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await session.detach();
      } else {
        await page.keyboard.down('ArrowDown');
        await page.waitForFunction(y=>window.__slg.game.player.y>y+3,before.y,{timeout:2500});
        await page.keyboard.up('ArrowDown');
      }
      const after=await state(page);
      assert.ok(after.y>before.y+3); assert.equal(after.area,before.area);
      assert.deepEqual(errors,[]);
      console.log('PASS',width+'x'+height,JSON.stringify({scale:before.scale,view:before.view,header:before.header,controls:before.controls,roomWidth:before.roomWidth,moved:after.y-before.y}));
    }finally{await context.close();}
  }
} finally {await browser.close();}
