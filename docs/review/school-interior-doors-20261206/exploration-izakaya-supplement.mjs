import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../../game/node_modules/playwright/index.mjs';
import {createServer} from '../../../game/node_modules/vite/dist/node/index.js';
import {walkGameTo} from '../../../game/scripts/lib/walk-game.mjs';

// Run from the repository root:
// SLG_CHROMIUM=/tmp/chromium node docs/review/school-interior-doors-20261206/exploration-izakaya-supplement.mjs
// This supplements the earlier 59-area record without changing its screenshots.
const root=fileURLToPath(new URL('../../../',import.meta.url));
const output=fileURLToPath(new URL('.',import.meta.url));
const areaId='neighbor-izakaya-interior';
const report={commit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
  scriptSha256:createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex'),
  startedAt:new Date().toISOString(),setup:'One warp to the authored exterior arrival from the neighbor station. All subsequent entry, floor inspection, clerk conversation and exit use actual keyboard input.',
  result:'running',visitedAreas:[],traversedPortals:[],floorVisits:[],screenshots:[],consoleErrors:[],errors:[]};
let server,browser,page;
try{
  server=await createServer({root:root+'game',server:{host:'127.0.0.1',port:5193,strictPort:true,hmr:false,watch:{ignored:['**/*']}}});
  await server.listen();
  browser=await chromium.launch({headless:true,executablePath:process.env.SLG_CHROMIUM??'/tmp/chromium'});
  const context=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce',serviceWorkers:'block'});
  page=await context.newPage();
  page.on('pageerror',error=>report.consoleErrors.push(String(error)));
  page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push(message.text());});
  await page.goto('http://127.0.0.1:5193/?skipOpening=1&review=1');
  await page.waitForFunction(()=>Boolean(window.__slg?.game)&&!window.__slg.renderer.stats.fading);
  report.browser={name:'Chromium',version:browser.version(),viewport:{width:1280,height:800}};
  report.worldAudit=await auditWorld(page);
  assert.deepEqual(report.worldAudit.errors,[]);
  const capture=async suffix=>{
    await page.waitForFunction(()=>!window.__slg.renderer.stats.fading);
    const name='exploration-desktop-neighbor-izakaya-'+suffix+'.png';
    await page.screenshot({path:output+name});report.screenshots.push(name);
  };
  report.manifest=await page.evaluate(async()=>{
    const {buildWorld}=await import('/src/world/index.ts');
    return [...buildWorld(undefined,{includeHighSchoolPreview:true}).areas.values()]
      .map(a=>({id:a.def.id,kind:a.def.kind,portals:a.def.portals.map(p=>({id:p.id,from:p.from,to:p.to}))}));
  });
  const setup=await page.evaluate(areaId=>{
    const game=window.__slg.game;
    const enter=[...game.world.areas.values()].flatMap(a=>a.def.portals.map(p=>({...p,source:a.def.id}))).find(p=>p.to.areaId===areaId);
    const spawn=game.world.areas.get('station-neighbor-interior').def.portals.find(p=>p.to.areaId===enter.source).to;
    if(!game.warp(spawn))throw new Error('Invalid station exterior setup');
    window.__izakayaEvents=[];
    game.on(event=>{if(event.type==='portal')window.__izakayaEvents.push({...event});});
    return {enter,spawn};
  },areaId);
  report.initialSpawn=setup.spawn;report.visitedAreas.push(setup.spawn.areaId);
  await page.locator('#view').focus();
  await walkGameTo(page,{x:setup.enter.from.x,y:setup.enter.from.y+1});
  await capture('exterior');
  const cross=async portal=>{
    const before=await page.evaluate(()=>window.__izakayaEvents.length);
    await walkGameTo(page,portal.from);
    const events=await page.evaluate(before=>window.__izakayaEvents.slice(before),before);
    assert.equal(events.length,1);
    assert.equal(events[0].portalId,portal.id);
    assert.equal(events[0].toAreaId,portal.to.areaId);
    assert.equal(await page.evaluate(()=>window.__slg.game.player.areaId),portal.to.areaId);
    report.traversedPortals.push({id:events[0].portalId,from:events[0].fromAreaId,to:events[0].toAreaId,portalEvent:events[0]});
    if(!report.visitedAreas.includes(portal.to.areaId))report.visitedAreas.push(portal.to.areaId);
  };
  await cross(setup.enter);
  const inspection=await page.evaluate(async()=>{
    const {canStand,positionAt,MapExplorer}=await import('/src/map/explorer.ts');
    const {findPath}=await import('/src/world/path.ts');
    const game=window.__slg.game,area=game.area,solid=area.solid.slice();
    for(const tile of area.portalAt.keys())solid[tile]=1;
    const from={x:Math.floor(game.player.x/16),y:Math.floor((game.player.y-4)/16)};
    const cells=[];
    for(let y=0;y<area.height;y++)for(let x=0;x<area.width;x++){
      const p=positionAt({areaId:area.def.id,x,y,facing:'up'});
      if(!area.portalAt.has(y*area.width+x)&&canStand(area,p.x,p.y)){
        if(!findPath({...area,solid},from,{x,y}))throw new Error('Unreachable interior floor '+x+','+y);
        cells.push({x,y});
      }
    }
    const npc=area.interactions.find(i=>i.kind==='npc'),explorer=new MapExplorer(game.world,{...game.player},()=>{});
    const spot=[[0,1,'up'],[1,0,'left'],[0,-1,'down'],[-1,0,'right']]
      .map(([dx,dy,facing])=>({x:npc.x+dx,y:npc.y+dy,facing}))
      .find(p=>{explorer.player=positionAt({...p,areaId:area.def.id});return explorer.facingInteraction()?.id===npc.id&&findPath({...area,solid},from,p);});
    return {cells,npc,spot,exit:area.def.portals[0]};
  });
  assert.ok(inspection.spot);
  await walkGameTo(page,inspection.spot);
  const key={up:'ArrowUp',right:'ArrowRight',down:'ArrowDown',left:'ArrowLeft'}[inspection.spot.facing];
  await page.keyboard.down(key);
  try{await page.waitForFunction(facing=>window.__slg.game.player.facing===facing,inspection.spot.facing);}
  finally{await page.keyboard.up(key);}
  assert.equal(await page.evaluate(()=>window.__slg.game.facingInteraction()?.id),inspection.npc.id);
  await page.keyboard.press('z');
  await page.waitForFunction(()=>Boolean(window.__slg.game.dialog));
  report.clerkDialogue=await page.evaluate(()=>({...window.__slg.game.dialog}));
  assert.deepEqual(report.clerkDialogue.lines,inspection.npc.lines);
  await capture('clerk-dialogue');
  for(let i=0;i<10&&await page.evaluate(()=>Boolean(window.__slg.game.dialog));i++){
    await page.keyboard.press('z');await page.waitForTimeout(80);
  }
  assert.equal(await page.evaluate(()=>Boolean(window.__slg.game.dialog)),false);
  const pending=inspection.cells.slice();
  while(pending.length){
    const p=await page.evaluate(()=>({x:Math.floor(window.__slg.game.player.x/16),y:Math.floor((window.__slg.game.player.y-4)/16)}));
    pending.sort((a,b)=>Math.abs(a.x-p.x)+Math.abs(a.y-p.y)-Math.abs(b.x-p.x)-Math.abs(b.y-p.y));
    const cell=pending.shift();await walkGameTo(page,cell);
    assert.equal(await page.evaluate(()=>window.__slg.game.player.areaId),areaId);
    report.floorVisits.push(cell);
  }
  assert.equal(new Set(report.floorVisits.map(p=>p.x+','+p.y)).size,inspection.cells.length);
  report.floorCoverage={walkableNonPortalCells:inspection.cells.length,visitedNonPortalCells:report.floorVisits.length,unreachable:[]};
  await walkGameTo(page,{x:setup.enter.to.x,y:setup.enter.to.y});
  await capture('interior');
  await cross(inspection.exit);
  assert.deepEqual(report.traversedPortals.map(p=>p.id),[setup.enter.id,inspection.exit.id]);
  assert.deepEqual(report.consoleErrors,[]);
  report.result='passed';
}catch(error){
  report.result='failed';report.errors.push(String(error));process.exitCode=1;
  if(page)await page.screenshot({path:output+'exploration-desktop-neighbor-izakaya-failure.png'}).catch(()=>{});
}finally{
  report.finishedAt=new Date().toISOString();
  await writeFile(output+'exploration-izakaya-report.json',JSON.stringify(report,null,2)+'\n');
  await browser?.close();await server?.close();
  console.log(JSON.stringify({result:report.result,worldAreas:report.worldAudit?.normalAreas,worldPortals:report.worldAudit?.portals,floor:report.floorCoverage,portals:report.traversedPortals,errors:report.errors},null,2));
}

// Same full-world validation used by the original exploration audit.
async function auditWorld(page) {
  return page.evaluate(async () => {
    const { buildWorld, validateWorld, stationGateLinks } = await import('/src/world/index.ts');
    const { TRAIN_NETWORK } = await import('/src/travel/network.ts');
    const { MapExplorer, canStand, positionAt } = await import('/src/map/explorer.ts');
    const world = buildWorld();
    const errors = validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() });
    const areas = [];
    const gates = stationGateLinks(world);
    const arrivals = [...world.areas.values()].flatMap(a => a.def.portals.map(p => p.to));
    for (const area of world.areas.values()) {
      const id = area.def.id;
      const entries = arrivals.filter(p => p.areaId === id);
      const details = { id, kind: area.def.kind, portals: area.def.portals.length, arrivals: entries.length,
        interactions: area.interactions.length, reachableFromEachArrival: null };
      if (area.def.kind === 'indoor') {
        const walkable = new Set();
        for (let tile = 0; tile < area.solid.length; tile++) {
          const p = positionAt({ areaId: id, x: tile % area.width, y: Math.floor(tile / area.width), facing: 'up' });
          if (canStand(area, p.x, p.y)) walkable.add(tile);
        }
        const extra = new Map();
        for (const link of gates.filter(link => link.from.areaId === id && link.to.areaId === id)) {
          const key = link.from.y * area.width + link.from.x;
          extra.set(key, [...(extra.get(key) ?? []), link.to.y * area.width + link.to.x]);
        }
        const explorer = new MapExplorer(world, positionAt({ areaId: id, x: 1, y: 1, facing: 'up' }), () => {});
        const approaches = new Map();
        for (const tile of walkable) {
          if (area.portalAt.has(tile)) continue;
          for (const facing of ['up', 'right', 'down', 'left']) {
            explorer.player = positionAt({ areaId: id, x: tile % area.width, y: Math.floor(tile / area.width), facing });
            const actor = explorer.facingInteraction();
            if (actor) approaches.set(actor.id, [...(approaches.get(actor.id) ?? []), tile]);
          }
        }
        let valid = true;
        for (const entry of entries) {
          const seed = entry.y * area.width + entry.x;
          if (!walkable.has(seed) || area.portalAt.has(seed)) { errors.push(`${id}: obstructed arrival (${entry.x},${entry.y})`); valid = false; }
          const seen = new Set([seed]), queue = [seed];
          for (let head = 0; head < queue.length; head++) {
            const p = queue[head];
            if (area.portalAt.has(p)) continue;
            const x = p % area.width, y = Math.floor(p / area.width);
            const adjacent = [[x - 1,y],[x + 1,y],[x,y - 1],[x,y + 1]]
              .filter(([x,y]) => x >= 0 && y >= 0 && x < area.width && y < area.height)
              .map(([x,y]) => y * area.width + x);
            for (const next of [...adjacent, ...(extra.get(p) ?? [])]) {
              if (!walkable.has(next) || seen.has(next)) continue;
              seen.add(next); queue.push(next);
            }
          }
          const isolated = [...walkable].filter(tile => !seen.has(tile));
          if (isolated.length) { errors.push(`${id}: ${isolated.length} floor cells unreachable from (${entry.x},${entry.y}): ${isolated.slice(0,8).map(p => `(${p % area.width},${Math.floor(p / area.width)})`).join(', ')}`); valid = false; }
          for (const actor of area.interactions) if (!(approaches.get(actor.id) ?? []).some(tile => seen.has(tile))) {
            errors.push(`${id}: ${actor.id} cannot be approached from (${entry.x},${entry.y})`); valid = false;
          }
        }
        details.walkableCells = walkable.size;
        details.reachableFromEachArrival = valid;
      }
      areas.push(details);
    }
    const portalIds = [...world.areas.values()].flatMap(area => area.def.portals.map(portal => portal.id)).sort();
    return { areas, errors, portalIds, normalAreas: areas.length, indoorAreas: areas.filter(a => a.kind === 'indoor').length,
      portals: areas.reduce((n,a) => n + a.portals, 0), interactions: areas.reduce((n,a) => n + a.interactions, 0) };
  });
}
