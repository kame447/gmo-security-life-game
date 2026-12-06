// From repository root: SLG_CHROMIUM=/tmp/chromium node docs/review/school-interior-doors-20261206/exploration-izakaya-sign-capture.mjs
// Exterior screenshot only. Original all-floor exploration evidence is preserved.
import {chromium} from '../../../game/node_modules/playwright/index.mjs';
import {createServer} from '../../../game/node_modules/vite/dist/node/index.js';
import {walkGameTo} from '../../../game/scripts/lib/walk-game.mjs';
import {writeFile,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const output=fileURLToPath(new URL('.',import.meta.url));
const paths=['game/src/world/neighbor-living.ts','game/src/render/stores/exteriors.ts','game/src/render/building-colors.ts','game/src/render/outdoor/catalog.ts','game/src/render/sign-font.ts'];
const hash=data=>createHash('sha256').update(data).digest('hex');
const report={commit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),script:'exploration-izakaya-sign-capture.mjs',scriptSha256:hash(await readFile(new URL(import.meta.url))),capturedAt:new Date().toISOString(),kind:'izakaya-exterior-label-fix-only',setup:'One warp to the authored exterior arrival from the neighbor station, followed by actual keyboard walking to the same exterior viewpoint as the original screenshot. No interior floor rerun.',sourceFiles:[],sourceStatus:execFileSync('git',['status','--short','--',...paths],{cwd:root,encoding:'utf8'}).trim(),errors:[]};
for(const path of paths)report.sourceFiles.push({path,sha256:hash(await readFile(root+path))});
let browser,server;
try{
  server=await createServer({root:root+'game',server:{host:'127.0.0.1',port:5193,strictPort:true,hmr:false,watch:{ignored:['**/*']}}});
  await server.listen();
  browser=await chromium.launch({headless:true,executablePath:process.env.SLG_CHROMIUM??'/tmp/chromium'});
  const context=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  page.on('pageerror',error=>report.errors.push(String(error)));
  page.on('console',message=>{if(message.type()==='error')report.errors.push(message.text());});
  await page.goto('http://127.0.0.1:5193/?skipOpening=1&review=1');
  await page.waitForFunction(()=>Boolean(window.__slg?.game)&&!window.__slg.renderer.stats.fading);
  const setup=await page.evaluate(()=>{
    const game=window.__slg.game;
    const enter=[...game.world.areas.values()].flatMap(a=>a.def.portals.map(p=>({...p,source:a.def.id}))).find(p=>p.to.areaId==='neighbor-izakaya-interior');
    const spawn=game.world.areas.get('station-neighbor-interior').def.portals.find(p=>p.to.areaId===enter.source).to;
    if(!game.warp(spawn))throw new Error('Invalid station exterior setup');
    return{spawn,point:{x:enter.from.x,y:enter.from.y+1}};
  });
  report.setupPosition=setup;
  await page.locator('#view').focus();
  await walkGameTo(page,setup.point);
  await page.waitForFunction(()=>!window.__slg.renderer.stats.fading);
  report.screenshot='exploration-desktop-neighbor-izakaya-sign-fixed.png';
  await page.screenshot({path:output+report.screenshot});
  report.screenshotSha256=hash(await readFile(output+report.screenshot));
  report.browser={name:'Chromium',version:browser.version(),viewport:{width:1280,height:800}};
  report.result=report.errors.length?'failed':'captured';
}catch(error){report.result='failed';report.errors.push(String(error));process.exitCode=1;}
finally{
  await browser?.close();await server?.close();
  await writeFile(output+'exploration-izakaya-sign-fix-report.json',JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report));
