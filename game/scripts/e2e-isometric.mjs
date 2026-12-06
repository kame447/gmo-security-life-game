/** Real keyboard and native touch input against the shipped outdoor renderer. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=process.env.SLG_SHOTS??'/tmp/slg-isometric-e2e';
await mkdir(output,{recursive:true});
let server,origin=process.env.SLG_URL;
if(!origin){server=await createServer({root,server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'});await server.listen();origin=`http://127.0.0.1:${server.httpServer.address().port}`;}
const browser=await chromium.launch({headless:true,...(process.env.SLG_BROWSER_PATH?{executablePath:process.env.SLG_BROWSER_PATH}:{}),
  ...(process.env.SLG_BROWSER_ARGS?{args:JSON.parse(process.env.SLG_BROWSER_ARGS)}:{})});
const manifest={source:'Real game, keyboard and native touch; no substituted artwork',checks:[],errors:[]};
const screenDirections={right:[1,.5],left:[-1,-.5],up:[1,-.5],down:[-1,.5]};
const keys={right:['ArrowRight','ArrowDown'],left:['ArrowLeft','ArrowUp'],up:['ArrowRight','ArrowUp'],down:['ArrowLeft','ArrowDown']};

async function hold(page,touch,dir,operation){
  if(!touch){for(const key of keys[dir])await page.keyboard.down(key);try{await operation();}finally{for(const key of keys[dir])await page.keyboard.up(key);}return;}
  const rect=await page.locator('#touch-stick').boundingBox();assert.ok(rect,'Native touch stick visible');
  const [dx,dy]=screenDirections[dir],x=rect.x+rect.width/2+dx*rect.width/3*.75,y=rect.y+rect.height/2+dy*rect.width/3*.75;
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
  try{await operation();}finally{await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
}

async function playerPixels(page){
  return page.evaluate(async()=>{
    const {Renderer}=await import('/src/render/renderer.ts'),{game}=window.__slg;
    const canvas=document.createElement('canvas'),renderer=new Renderer(canvas);renderer.resize(960,640,1);
    const view={area:game.area,player:game.player,appearance:game.appearance,moving:false,walkTime:0,
      facingVector:game.facingVector,ambientLife:game.ambientLife,dialog:{},instant:true,
      camera:{centerX:game.player.x,centerY:game.player.y,zoom:2}};
    renderer.draw(view,4);const withPlayer=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    renderer.draw({...view,hidePlayer:true},4);const without=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let changed=0;for(let i=0;i<withPlayer.length;i+=4)if(withPlayer[i]!==without[i]||withPlayer[i+1]!==without[i+1]||withPlayer[i+2]!==without[i+2])changed++;
    return changed;
  });
}

try{
  for(const [device,viewport]of [['pc',{width:1280,height:800}],['mobile',{width:390,height:844}]]){
    const mobile=device==='mobile',context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile});
    const page=await context.newPage(),touch=mobile?await context.newCDPSession(page):null;
    page.on('pageerror',error=>manifest.errors.push(error.message));
    await page.goto(`${origin}/?review=1&skipOpening=1`,{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.__slg?.game);
    if(mobile&&!await page.locator('#touch').isVisible())await page.locator('#btn-touch').tap();
    await page.evaluate(()=>{
      const {renderer}=window.__slg,draw=renderer.draw.bind(renderer);
      renderer.draw=(view,time)=>draw(window.__isoReviewCamera?{area:view.area,player:view.player,appearance:view.appearance,
        moving:view.moving,running:view.running,riding:view.riding,walkTime:view.walkTime,ambientLife:view.ambientLife,
        facingVector:view.facingVector,dialog:view.dialog,camera:window.__isoReviewCamera}:view,time);
    });
    for(const [name,areaId,facilityId]of [
      ['main-bookstore','town-main','shop-bookstore'],['main-konbini','town-main','shop-konbini'],
      ['neighbor-bookstore','town-neighbor','neighbor-shop-bookstore'],['neighbor-university','town-neighbor','university'],
    ]){
      const scene=await page.evaluate(async({areaId,facilityId})=>{
        const{objectGroundFootprint}=await import('/src/core/object-geometry.ts');const{positionAt,canStand}=await import('/src/map/explorer.ts');
        const{game}=window.__slg,area=game.world.areas.get(areaId),building=area.objects.find(o=>o.facilityId===facilityId),base=objectGroundFootprint(building);
        game.player=positionAt({areaId,x:base.x-1,y:base.y-1,facing:'right'});assertStand();
        function assertStand(){if(!canStand(area,game.player.x,game.player.y))throw new Error(`Rear lane not walkable: ${facilityId}`);}
        const{projectWorld,unprojectWorld}=await import('/src/core/projection.ts');
        const{projectedObjectBuilding,facadeDoor}=await import('/src/render/sprites.ts');
        const sprite=projectedObjectBuilding(building,facadeDoor(area,building)),anchor=projectWorld(building.x*16,building.y*16);
        const center=unprojectWorld(anchor.x+sprite.ox+sprite.canvas.width/2,anchor.y+sprite.oy+sprite.canvas.height/2);
        window.__isoReviewCamera={centerX:center.x,centerY:center.y,zoom:window.innerWidth<600?1:2};
        const portal=area.def.portals.find(p=>p.facilityId===facilityId);
        return{areaId,facilityId,base,startX:game.player.x,y:game.player.y,middleX:(base.x+base.w/2)*16,endX:(base.x+base.w+.5)*16,portal};
      },{areaId,facilityId});
      await page.locator('#view').focus();await page.waitForTimeout(250);
      assert.equal(await page.evaluate(()=>window.__slg.renderer.stats.projection),'isometric');
      await page.screenshot({path:path.join(output,`${device}-${name}-rear-start.png`)});
      await hold(page,touch,'right',()=>page.waitForFunction(x=>window.__slg.game.player.x>=x,scene.middleX,{polling:'raf',timeout:12000}));
      await page.waitForTimeout(50);const hiddenPixels=await playerPixels(page);assert.equal(hiddenPixels,0,`${device}/${name}: player must be fully behind the building`);
      await page.screenshot({path:path.join(output,`${device}-${name}-behind.png`)});
      await hold(page,touch,'right',()=>page.waitForFunction(x=>window.__slg.game.player.x>=x,scene.endX,{polling:'raf',timeout:12000}));
      const end=await page.evaluate(()=>({...window.__slg.game.player}));assert.equal(end.areaId,areaId);
      // Two physical keys arrive/release separately; a frame between them can add a sub-tile diagonal step.
      assert.ok(Math.abs(end.y-scene.y)<4,JSON.stringify({name,device,end,expectedY:scene.y}));
      assert.equal(Math.floor((end.y-4)/16),Math.floor((scene.y-4)/16),'Stay on the same rear-lane row');
      await page.screenshot({path:path.join(output,`${device}-${name}-rear-exit.png`)});
      await page.evaluate(async scene=>{const{positionAt}=await import('/src/map/explorer.ts');window.__slg.game.player=positionAt({areaId:scene.areaId,x:scene.base.x+1,y:scene.base.y+scene.base.h,facing:'up'});},scene);
      await hold(page,touch,'up',()=>page.waitForTimeout(450));
      const stopped=await page.evaluate(()=>({...window.__slg.game.player}));assert.equal(stopped.areaId,areaId);assert.ok(stopped.y>=(scene.base.y+scene.base.h)*16+8);
      const frontPixels=await playerPixels(page);assert.ok(frontPixels>150,`${device}/${name}: front-side player must remain visible`);
      await page.screenshot({path:path.join(output,`${device}-${name}-front.png`)});
      let entered=false;
      if(facilityId.includes('bookstore')){
        await page.evaluate(async scene=>{const{positionAt}=await import('/src/map/explorer.ts');window.__slg.game.player=positionAt({areaId:scene.areaId,x:scene.portal.from.x,y:scene.portal.from.y+1,facing:'up'});},scene);
        await hold(page,touch,'up',()=>page.waitForFunction(id=>window.__slg.game.player.areaId!==id,areaId,{timeout:5000}));
        assert.equal(await page.evaluate(()=>window.__slg.game.player.areaId),scene.portal.to.areaId);entered=true;
      }
      manifest.checks.push({device,areaId,facilityId,rearCrossing:true,wallBlocked:true,hiddenPixels,frontPixels,entered});
      console.log(`PASS ${device} ${name}: rear lane, occlusion, front wall${entered?', entrance':''}`);
    }
    await context.close();
  }
  assert.deepEqual(manifest.errors,[]);
}finally{
  await writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  await browser.close();await server?.close();
}
console.log(JSON.stringify({checks:manifest.checks.length,errors:manifest.errors,output}));
