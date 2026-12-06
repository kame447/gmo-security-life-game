import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const root = process.env.SLG_URL ?? 'http://127.0.0.1:5419';
const output = process.env.SLG_SHOTS ?? '../docs/review/company-tower-20261206';
const floors = ['受付・ロビー','業務部（配属先）','営業部','経理・総務','人事・採用','情報システム室','研修室','会議・来客フロア','社員食堂','開発・企画室','役員室','展望ラウンジ'];
const floorId = f => f === 1 ? 'office-lobby' : f === 2 ? 'office-interior' : 'office-floor-' + f;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({headless:true});
try {
  const page = await browser.newPage({ viewport: {width:1280,height:800} });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(gameplayUrl(root + '/?review=1&schoolReview=office'), {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => !!window.__slg?.game);
  const areaId = () => page.evaluate(() => window.__slg.game.area.def.id);
  const settle = async () => {
    await page.waitForTimeout(450);
    await page.waitForFunction(() => !window.__slg.renderer.stats.fading);
  };
  const move = async (key, predicate, arg) => {
    await page.locator('#view').focus();
    await page.keyboard.down(key);
    try { await page.waitForFunction(predicate, arg, {timeout:8000}); }
    finally { await page.keyboard.up(key); }
  };
  const cross = async (key, id) => {
    await move(key, id => window.__slg.game.area.def.id === id, id);
    await settle();
  };
  const shot = async (name) => {
    await page.screenshot({path:output+'/'+name+'.png'});
  };
  const assertFloor = async f => {
    const current = await page.evaluate(() => {
      const a = window.__slg.game.area.def;
      return {id:a.id,name:a.name,labels:a.objects.filter(o=>o.kind==='office-label').map(o=>o.style),
        displays:a.objects.filter(o=>o.kind==='office-lift-display').map(o=>o.style),
        npc:a.interactions.filter(i=>i.kind==='npc').length,
        portals:a.portals.map(p=>p.id),
        boardCount:a.objects.filter(o=>o.kind==='whiteboard'||o.kind==='screen').length,
        solidBoards:a.objects.filter(o=>o.kind==='whiteboard'||o.kind==='screen').every(o=>o.solid),
        directory:a.objects.some(o=>o.kind==='office-digital-directory')};
    });
    assert.equal(current.id, floorId(f));
    assert.equal(current.name, '会社ビル '+f+'F '+floors[f-1]);
    assert.deepEqual(current.labels, []);
    assert.deepEqual(current.displays, []);
    assert.equal(await page.locator('.minimap-floor').innerText(), f+'F');
    assert.equal(current.solidBoards, true);
    assert.equal(current.directory, f===1);
    assert.ok(current.npc>=5, 'NPC count: '+current.npc);
    assert.ok(!current.portals.some(id=>id.includes('stairs')));
    await shot('floor-'+String(f).padStart(2,'0'));
    console.log('PASS floor '+f+': '+floors[f-1]+' / NPC '+current.npc);
  };
  const openPanel = async f => {
    assert.equal(await areaId(), 'office-elevator-'+f);
    assert.equal(await page.locator('.minimap-floor').innerText(), f+'F');
    await move('ArrowUp', () => window.__slg.game.facingInteraction()?.eventKey === 'office.elevator.panel');
    await page.keyboard.press('KeyZ');
    const panel = page.locator('#office-elevator-panel');
    await panel.waitFor({state:'visible'});
    assert.ok((await panel.locator('.elevator-current').innerText()).includes(f+'F：'+floors[f-1]));
    const buttons = panel.locator('[data-floor]');
    assert.equal(await buttons.count(),12);
    for (let n=1;n<=12;n++) {
      const button = panel.locator('[data-floor="'+n+'"]');
      assert.equal(await button.innerText(), n+'F\n'+floors[n-1]);
      assert.equal(await button.isDisabled(), n===f);
    }
    return panel;
  };
  assert.equal(await areaId(),'town-neighbor');
  assert.equal(await page.locator('.minimap-floor').isVisible(),false);
  await shot('exterior');
  await cross('ArrowUp','office-lobby');
  await assertFloor(1);
  // The renderer uses 24 cached frames; verify the pixels actually change on screen.
  const boardPixels = () => page.evaluate(() => {
    const {game, renderer} = window.__slg;
    const o = game.area.objects.find(o=>o.kind==='office-digital-directory');
    const {zoom,camX,camY} = renderer.stats;
    const canvas = document.querySelector('#view'), ctx = canvas.getContext('2d');
    const x = Math.round((o.x*16-camX+4)*zoom), y = Math.round((o.y*16-camY+4)*zoom);
    return Array.from(ctx.getImageData(x,y,48*zoom,16*zoom).data).join(',');
  });
  const frameA = await boardPixels();
  await page.waitForTimeout(1300);
  assert.notEqual(await boardPixels(),frameA,'digital directory must animate in the actual map');
  await shot('digital-directory');
  console.log('PASS animated lobby signage');
  await cross('ArrowUp','office-elevator-1');
  await shot('elevator-interior');
  for (let f=2;f<=12;f++) {
    const panel = await openPanel(f-1);
    if (f===2) await shot('elevator-controls');
    await panel.locator('[data-floor="'+f+'"]').click();
    await page.waitForFunction(f=>window.__slg.game.area.def.id==='office-elevator-'+f,f);
    assert.equal(await panel.isVisible(),false);
    await settle();
    await cross('ArrowDown',floorId(f));
    await assertFloor(f);
    if (f===3) {
      // The sales floor's whiteboard is approached from the south, not from the wall.
      // Actual keyboard movement must stop before its tile rather than passing through.
      const before = await page.evaluate(() => {
        const {game}=window.__slg;
        const board=game.area.objects.find(o=>o.kind==='whiteboard');
        const x=board.x+1;
        if (!game.warp({areaId:game.area.def.id,x,y:board.y+1,facing:'up'})) throw Error('whiteboard approach unavailable');
        return {edge:(board.y+board.h)*16, x};
      });
      await settle();
      await page.locator('#view').focus();
      await page.keyboard.down('ArrowUp');
      try { await page.waitForTimeout(700); } finally { await page.keyboard.up('ArrowUp'); }
      const after=await page.evaluate(()=>({area:window.__slg.game.area.def.id,y:window.__slg.game.player.y}));
      assert.equal(after.area,floorId(f));
      assert.ok(after.y>=before.edge,'player walked through whiteboard');
      await shot('whiteboard-collision');
      await page.evaluate(()=>window.__slg.game.warp({areaId:'office-floor-3',x:11,y:3,facing:'up'}));
      await settle();
      console.log('PASS actual whiteboard collision');
    }
    if (f===9) {
      await page.evaluate(()=>window.__slg.game.warp({areaId:'office-floor-9',x:5,y:5,facing:'up'}));
      await settle();
      await page.locator('#view').focus();
      const money=await page.evaluate(()=>window.__slg.game.assets.moneyYen);
      assert.equal(await page.evaluate(()=>window.__slg.game.facingInteraction()?.eventKey),'shopping.office-cafeteria.clerk');
      await page.keyboard.press('KeyZ');
      const shop=page.locator('#shop-panel');
      await shop.waitFor({state:'visible'});
      assert.equal(await shop.locator('.shop-product-name').first().innerText(),'日替わり定食');
      await shot('cafeteria-menu');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.locator('#shop-confirm').waitFor({state:'visible'});
      await page.locator('#shop-confirm').click();
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.moneyYen),money-480);
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.quantity('cafeteria-set-meal')),1);
      await shot('cafeteria-purchased');
      await page.keyboard.press('Escape');
      await shop.waitFor({state:'hidden'});
      await page.evaluate(()=>window.__slg.game.warp({areaId:'office-floor-9',x:11,y:4,facing:'right'}));
      await settle();
      await page.locator('#view').focus();
      await page.keyboard.press('KeyZ');
      assert.equal(await page.evaluate(()=>window.__slg.game.assets.quantity('cafeteria-set-meal')),0);
      await page.locator('#dialog').waitFor({state:'visible'});
      assert.ok((await page.locator('#dialog').innerText()).includes('日替わり定食を食べた'));
      await shot('cafeteria-eating');
      await page.keyboard.press('KeyZ');
      await page.evaluate(()=>window.__slg.game.warp({areaId:'office-floor-9',x:11,y:3,facing:'up'}));
      await settle();
      console.log('PASS cafeteria purchase, payment and meal consumption');
    }
    await cross('ArrowUp','office-elevator-'+f);
  }
  const panel = await openPanel(12);
  await panel.locator('[data-floor="1"]').click();
  await settle();
  await cross('ArrowDown','office-lobby');
  assert.deepEqual(errors,[]);
  console.log('PASS actual elevator-only route across all 12 floors and back');
  const phone = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await phone.goto(gameplayUrl(root + '/?review=1&schoolReview=office'), {waitUntil:'domcontentloaded'});
  await phone.waitForFunction(()=>!!window.__slg?.game);
  await phone.evaluate(()=>window.__slg.game.warp({areaId:'office-elevator-12',x:3,y:2,facing:'up'}));
  await phone.waitForTimeout(500);
  await phone.locator('#view').focus();
  await phone.keyboard.press('KeyZ');
  await phone.locator('#office-elevator-panel').waitFor({state:'visible'});
  const mobileButton = phone.locator('#office-elevator-panel [data-floor="1"]');
  await phone.screenshot({path:output+'/mobile-elevator-controls.png'});
  await mobileButton.tap();
  assert.equal(await phone.evaluate(()=>window.__slg.game.area.def.id),'office-elevator-1');
  console.log('PASS mobile touch floor selection');
} finally {
  await browser.close();
}
