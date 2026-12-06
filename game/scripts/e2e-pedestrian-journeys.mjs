import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url = new URL(gameplayUrl(process.env.SLG_URL || 'http://127.0.0.1:5173'));
url.searchParams.set('ambientSeed', 'classic');
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const name = mobile ? 'mobile' : 'desktop';
    const page = await browser.newPage(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : { viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const start = new Date('2026-12-05T00:00:00Z');
    await page.clock.install({time:start});
    await page.clock.pauseAt(new Date(start.getTime()+1000));
    await page.goto(url.href);
    await page.waitForFunction(() => window.__slg?.game?.ambientLife?.journeys?.walkers.length > 0);

    const shot = async suffix => { if (shots) await page.screenshot({ path: `${shots}/${name}-${suffix}.png` }); };
    // Place the camera near a real residential entrance; the NPC advances through
    // the production game loop, not an injected sprite or separate review scene.
    const home = await page.evaluate(() => {
      const game = window.__slg.game;
      const w = game.ambientLife.journeys.walkers.find(a => a.from.kind === 'home');
      const {tile} = w.from;
      game.player = {areaId: 'town-main', x: tile.x * 16 + 8, y: (tile.y + 2) * 16 + 14, facing:'up'};
      return {id: w.id, x: w.from.threshold.x, y: w.from.threshold.y};
    });
    await page.clock.runFor(1800);
    const homeWalker = await page.evaluate(id => {
      const w = window.__slg.game.ambientLife.journeys.walkers.find(a=>a.id===id);
      return {visible:w.visible,x:w.x,y:w.y};
    }, home.id);
    assert.ok(homeWalker.visible && Math.hypot(homeWalker.x-home.x,homeWalker.y-home.y)>5, 'resident left its actual doorstep');
    await shot('home-departure');
    // Advance the actual simulation without moving the player, then display
    // a visitor a few pixels inside the map edge.
    const edge = await page.evaluate(() => {
      const g = window.__slg.game, life = g.ambientLife;
      const w = life.journeys.walkers.find(a=>a.from.kind==='edge');
      const {tile,threshold} = w.from;
      g.player = {areaId:'town-main',x:Math.min((g.area.width-2)*16,Math.max(24,tile.x*16+8)),y:Math.min((g.area.height-2)*16,Math.max(24,(tile.y+2)*16+14)),facing:'left'};
      for(let i=0;i<3600;i++){
        const inside=w.x>=8 && w.x<=g.area.width*16-8 && w.y>=14 && w.y<=g.area.height*16-2;
        if(w.visible && inside && Math.hypot(w.x-threshold.x,w.y-threshold.y)>24) return {id:w.id,x:w.x,y:w.y};
        life.advanceBy(1/60,g.player);
      }
      return null;
    });
    assert.ok(edge,'visitor walked in from the boundary');
    await page.clock.runFor(64);
    await shot('edge-arrival');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('PASS '+name+': home departure and map-edge arrival on the real playfield');
  }
} finally { await browser.close(); }
