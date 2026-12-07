import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { FullLifeControls } from './lib/full-life-controls.mjs';
import { gameplayUrl } from './lib/gameplay-url.mjs';

// An isolated work-stage fixture. After loading it, every move, lift selection,
// purchase, meal and save uses the ordinary input/UI. Full-life acceptance is separate.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const base = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const out = resolve(process.env.SLG_SHOTS ?? '/tmp/gmo-office-tower');
const floors = ['受付・ロビー','業務部（配属先）','別会社・営業オフィス','経理・総務','人事・採用','情報システム室','研修室','会議・来客フロア','社員食堂','開発・企画室','役員室','展望ラウンジ'];
const floorId = f => f === 1 ? 'office-lobby' : f === 2 ? 'office-interior' : `office-floor-${f}`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.SLG_BROWSER_PATH ? { executablePath: process.env.SLG_BROWSER_PATH } : {}),
  args: ['--no-sandbox', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const context = await browser.newContext({ viewport: {width:1280,height:800}, deviceScaleFactor:1 });
const page = await context.newPage();
const errors = [], log = [], pictures = [], inspected = [], started = Date.now();
const record = (kind, details) => {
  log.push({ ms: Date.now() - started, kind, ...details });
  if (['portal','elevator','failure'].includes(kind)) console.log(kind.toUpperCase(), JSON.stringify(details));
};
const c = new FullLifeControls(page, record);
page.on('pageerror', e => errors.push(e.stack ?? e.message));
async function seed(target, lift = false) {
  await target.route('**/__office-seed.html', route => route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Office acceptance fixture</title>'}));
  await target.goto(new URL('/__office-seed.html', base).href);
  await target.evaluate(async lift => {
    const [{buildWorld},{createSave},{DEFAULT_APPEARANCE},{LifeState},{newStoryState,EXPERIENCE_STEP_LAYOUT},
      {STORY_EXPERIENCES},{STORY_ERRANDS},{positionAt},{SAVE_KEY}] = await Promise.all([
      import('/src/world/index.ts'),import('/src/state/save.ts'),import('/src/core/appearance.ts'),import('/src/events/life-state.ts'),
      import('/src/story/state.ts'),import('/src/story/experience/integration.ts'),import('/src/story/config.ts'),
      import('/src/map/explorer.ts'),import('/src/app/local-save.ts')]);
    const world=buildWorld(), entrance=world.areas.get('town-neighbor').def.portals.find(p=>p.id==='office-enter');
    const arrival=lift?{areaId:'office-elevator-12',x:3,y:3,facing:'up'}:
      {areaId:'town-neighbor',x:entrance.from.x,y:entrance.from.y+1,facing:'up'};
    const save=createSave(world,positionAt(arrival),DEFAULT_APPEARANCE,{moneyYen:120000,items:[]});
    const stageIndex=STORY_EXPERIENCES.layout.stages.findIndex(stage=>stage.id==='work'),life=new LifeState();
    life.record('story.univ.living','home');
    save.story={...newStoryState(EXPERIENCE_STEP_LAYOUT,STORY_EXPERIENCES.layout),phase:'milestone',stageIndex,
      stepsDone:STORY_EXPERIENCES.layout.stages[stageIndex].steps.map(step=>step.eventId),errandsDone:STORY_ERRANDS.map(e=>e.id),
      choices:{'story.univ.living':'home'},bikeChoice:'site-a',bikeOrderReady:true,playerName:'アキ'};
    save.life=life.toJSON();save.phone.owned=true;
    localStorage.setItem(SAVE_KEY,'normal-save-untouched');
    localStorage.setItem(`${SAVE_KEY}.review.office-tower`,JSON.stringify(save));
  },lift);
  await target.goto(gameplayUrl(new URL('/?localReview=office-tower&ambientSeed=123',base).href),{waitUntil:'networkidle'});
  await target.waitForFunction(()=>!!window.__slg?.game&&!!window.__slgStory);
}
async function shot(name, target=page) {
  const bytes=await target.screenshot();const file=`${name}.png`;
  await writeFile(resolve(out,file),bytes);pictures.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
}
async function assertFloor(f) {
  const current=await page.evaluate(()=>{
    const a=window.__slg.game.area.def;
    return {id:a.id,name:a.name,npcs:a.interactions.filter(i=>i.kind==='npc').map(({id,eventKey,sprite,name})=>({id,eventKey,sprite,name})),
      portals:a.portals.map(p=>p.id),solidBoards:a.objects.filter(o=>o.kind==='whiteboard'||o.kind==='screen').every(o=>o.solid)};
  });
  assert.equal(current.id,floorId(f));assert.equal(current.name,`会社ビル ${f}F ${floors[f-1]}`);
  assert.equal(await page.locator('.minimap-floor').innerText(),`${f}F`);
  assert.equal(current.solidBoards,true);assert.ok(!current.portals.some(id=>id.includes('stairs')));
  assert.ok(current.npcs.length>=5);
  await shot(`floor-${String(f).padStart(2,'0')}`);
  for(const npc of current.npcs){
    await c.face(npc.eventKey,current.id);
    assert.equal(await page.evaluate(()=>window.__slg.game.facingInteraction()?.id),npc.id);
    // Existing story events are covered by the full-life run; the new static people use their own dialogue.
    if(!['office-colleague','office-mentor','office-floor-9-staff'].includes(npc.id)){
      await page.keyboard.press('KeyZ');
      assert.ok(await page.evaluate(()=>!!window.__slg.game.dialog),`Dialogue for ${npc.id}`);
      assert.equal(await c.read(),'exploring');
    }
    inspected.push({floor:f,...npc,approach:await c.state()});
  }
  console.log(`PASS ${f}F ${floors[f-1]}: ${current.npcs.length} reachable people`);
}
try {
  await seed(page);await c.read();await shot('exterior');
  for(let f=1;f<=12;f++){
    await c.goTo(floorId(f));await assertFloor(f);
    if(f===1){
      await c.face('office-lobby.directory');
      const boardPixels=()=>page.evaluate(()=>{
        const {game,renderer}=window.__slg,o=game.area.objects.find(o=>o.kind==='office-digital-directory');
        const corners=[[o.x*16+2,o.y*16+16,8],[(o.x+o.w)*16-2,o.y*16+16,32]].map(p=>renderer.areaToScreen(...p));
        const left=Math.floor(Math.min(...corners.map(p=>p.x))),right=Math.ceil(Math.max(...corners.map(p=>p.x)));
        const top=Math.floor(Math.min(...corners.map(p=>p.y)))-40,bottom=Math.ceil(Math.max(...corners.map(p=>p.y)))+40;
        const source=document.querySelector('#view'),canvas=document.createElement('canvas');canvas.width=right-left;canvas.height=bottom-top;
        canvas.getContext('2d').drawImage(source,left,top,canvas.width,canvas.height,0,0,canvas.width,canvas.height);return canvas.toDataURL();
      });
      const initial=await boardPixels();let changed=false;
      for(let frame=0;frame<10&&!changed;frame++){await page.waitForTimeout(400);changed=(await boardPixels())!==initial;}
      assert.equal(changed,true,'The actual directory display changes');await shot('digital-directory');
    }
    if(f===9){
      assert.equal(await c.talk('shopping.office-cafeteria.clerk',floorId(9)),'shop');
      const money=await page.evaluate(()=>window.__slg.game.assets.moneyYen);await shot('cafeteria-menu');
      await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
      await page.locator('#shop-confirm').waitFor({state:'visible'});await c.click('#shop-confirm');
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),money-480);
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.quantity('cafeteria-set-meal')),1);
      await shot('cafeteria-purchased');await page.keyboard.press('Escape');await page.locator('#shop-panel').waitFor({state:'hidden'});
      await c.face('office.cafeteria.eat',floorId(9));await page.keyboard.press('KeyZ');
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.quantity('cafeteria-set-meal')),0);
      assert.ok((await page.locator('#dialog').innerText()).includes('日替わり定食を食べた'));
      await shot('cafeteria-eating');await c.read();console.log('PASS purchase, payment and eating');
    }
  }
  assert.equal(inspected.length,71);
  await c.goTo('office-elevator-12');assert.equal(await c.talk('office.elevator.panel'),'elevator');
  const panel=page.locator('#office-elevator-panel');assert.equal(await panel.locator('[data-floor]').count(),12);
  assert.equal(await panel.locator('[data-floor="12"]').isDisabled(),true);await shot('elevator-controls');
  await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
  await c.click('#btn-save');await c.read();await page.reload({waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__slg?.game.area.def.id==='office-elevator-12');await c.read();
  assert.equal(await page.locator('.minimap-floor').innerText(),'12F');await shot('elevator-reloaded');
  await c.goTo('office-lobby');await c.goTo('town-neighbor');
  assert.equal(await page.evaluate(()=>localStorage.getItem('slg-map-save-v1')),'normal-save-untouched');
  console.log('PASS all twelve floors, 71 interaction approaches, save/reload and street return');
  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const phone=await mobile.newPage();phone.on('pageerror',e=>errors.push(e.message));await seed(phone,true);
  const touchControls=new FullLifeControls(phone,record);await touchControls.read();
  assert.equal(await touchControls.talk('office.elevator.panel'),'elevator');await shot('mobile-elevator-controls',phone);
  await phone.locator('#office-elevator-panel [data-floor="1"]').tap();
  await phone.waitForFunction(()=>window.__slg.game.area.def.id==='office-elevator-1');
  assert.equal(await phone.locator('#office-elevator-panel').isVisible(),false);
  await mobile.close();assert.deepEqual(errors,[]);console.log('PASS mobile floor touch selection');
}catch(error){record('failure',{message:String(error),stack:error.stack});await shot('failure');throw error;}
finally{
  const files=['game/src/world/office-tower.ts','game/src/world/office-lift-network.ts','game/src/render/furniture/isometric-office.ts',
    'game/src/render/people/office-profiles.ts','game/src/render/people/profiles.ts','game/src/ui/elevator-panel.ts','game/src/data/office-cafeteria.ts'];
  const sourceHashes=Object.fromEntries(await Promise.all(files.map(async file=>[file,createHash('sha256').update(await readFile(resolve(root,file))).digest('hex')])));
  await writeFile(resolve(out,'office-proof.json'),JSON.stringify({sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    sourceHashes,fixture:'isolated work-stage milestone; all post-load changes use normal input/UI',
    completed:!log.some(row=>row.kind==='failure'),errors,inspected,pictures},null,2));
  await writeFile(resolve(out,'actions.json'),JSON.stringify(log,null,2));await browser.close();
}
