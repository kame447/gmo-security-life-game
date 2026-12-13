import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,mkdir} from 'node:fs/promises';
const root=resolve(fileURLToPath(new URL('../../..',import.meta.url)));
const require=createRequire(join(root,'game/package.json'));
const {chromium}=require('playwright');
const ts=require('typescript');
import {spawn,execFileSync} from 'node:child_process';
import {writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {cpus,release,arch} from 'node:os';
import {createHash} from 'node:crypto';
const out=(process.env.SLG_SORT_REPORT_DIR
 ? resolve(process.env.SLG_SORT_REPORT_DIR)
 : await mkdtemp(join(tmpdir(),'slg-sort-')) )+'/';
await mkdir(out,{recursive:true});
const cwd=join(root,'game'), port=process.env.SLG_SORT_PORT||'18836',base='http://127.0.0.1:'+port;
const sha='660521c098da16d7e3a88a87e94df1356cd7535e';
const before=execFileSync('git',['-C',cwd,'show',sha+':game/src/render/isometric.ts'],{encoding:'utf8'});
const after=await readFile(cwd+'/src/render/isometric.ts','utf8');
const extract=s=>s.slice(s.indexOf('const overlaps ='),s.indexOf('function placement(')).replace('export function sortIsometricItems','function sortIsometricItems');
const compile=s=>ts.transpileModule(extract(s),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const oldJs=compile(before), newJs=compile(after);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',port,'--strictPort'],{cwd,stdio:['ignore','ignore','inherit']});
const result={baseSha:sha,candidateFileSha256:createHash('sha256').update(after).digest('hex'),date:new Date().toISOString(),machine:{cpu:cpus()[0].model,cores:cpus().length,os:release(),arch:arch()},conditions:'Headless Chromium 156. Browser gameplay A/B on one localhost Vite server; baseline substitutes only original sort implementation; both use identical timing/capture wrapper. Browser microbenchmark uses identical captured actual visible isometric items and real canvas objects, exact reference and candidate compiled from the source, order alternates by batch. Instrumented, not device/display latency.',records:[],errors:[],external:[]};
const stat=v=>{const a=v.filter(Number.isFinite).sort((a,b)=>a-b);return a.length?{n:a.length,median:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)}:null};
let browser;
try{
 let ready=false;for(let i=0;i<80;i++){if(server.exitCode!==null)throw Error('vite exited');try{if((await fetch(base)).ok){ready=true;break}}catch{}await sleep(150)}if(!ready)throw Error('vite not ready');
 const executablePath=process.env.SLG_SORT_BROWSER||chromium.executablePath();
 browser=await chromium.launch({headless:true,executablePath});result.browser=browser.version();
 const configure=async ctx=>ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base||['blob:','data:'].includes(u.protocol))return r.continue();result.external.push(u.origin);return r.abort()});
 const discovery=await browser.newContext({serviceWorkers:'block'});await configure(discovery);const dp=await discovery.newPage();await dp.goto(base+'/?skipOpening=1');await dp.waitForFunction(()=>!!window.__slg?.game);const variantId=await dp.evaluate(()=>window.__slg.game.world.variant.id);await discovery.close();
 for(const [device,width,height,mobile] of [['portrait',390,844,true],['landscape',844,390,true],['pc',1280,720,false]]) {
  for(const variant of device==='landscape'?['candidate','baseline']:['baseline','candidate']){
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1,serviceWorkers:'block'});await configure(ctx);
   await ctx.route('**/src/render/isometric.ts*',async route=>{
     const response=await route.fetch(),source=await response.text();
     const start=source.indexOf('export function sortIsometricItems('), end=source.indexOf('function placement(',start);
     if(start<0||end<0)throw Error('sort source boundary missing');
     let body=variant==='baseline'?oldJs.slice(oldJs.indexOf('function sortIsometricItems(')):source.slice(start,end);
     body=body.replace(/(?:export )?function sortIsometricItems\(/,'function sortIsometricItemsImpl(');
     const wrapper=`export function sortIsometricItems(items) {
       const probe=window.__sortProbe;
       if(!probe?.active)return sortIsometricItemsImpl(items);
       const start=performance.now(), sorted=sortIsometricItemsImpl(items);
       probe.times.push({ms:performance.now()-start,n:items.length});
       if(probe.fixtures.length<8 && probe.times.length%4===0)probe.fixtures.push(items.map(i=>({...i,footprint:{...i.footprint}})));
       return sorted;
     }\n`;
     await route.fulfill({response,body:source.slice(0,start)+body+'\n'+wrapper+source.slice(end)});
   });
   await ctx.addInitScript(save=>localStorage.setItem('slg-map-save-v1',JSON.stringify(save)),{v:1,variantId,areaId:'town-main',x:200,y:638,facing:'down'});
   const p=await ctx.newPage();p.on('pageerror',e=>result.errors.push(e.message));await p.goto(base+'/?skipOpening=1');await p.waitForFunction(()=>!!window.__slg?.game);await p.locator('#view').focus();
   if(mobile&&!await p.locator('#touch').evaluate(e=>e.classList.contains('on')))await p.locator('#btn-touch').tap();
   await sleep(800);
   const setup=await p.evaluate(mobile=>{const {game,renderer}=window.__slg;window.__marks=[];window.__sortProbe={active:false,times:[],fixtures:[]};for(const type of mobile?['pointerdown','pointerup','pointercancel']:['keydown','keyup'])document.addEventListener(type,e=>{if(mobile?e.target?.closest?.('#touch'):e.code==='KeyD')window.__marks.push({t:performance.now(),type})},true);return {area:game.player.areaId,x:game.player.x,y:game.player.y,projection:renderer.stats.projection,ua:navigator.userAgent,dpr:devicePixelRatio}},mobile);
   if(setup.area!=='town-main'||Math.abs(setup.x-200)>5||Math.abs(setup.y-638)>5)throw Error('fixture not applied '+JSON.stringify(setup));
   await p.screenshot({path:out+device+'-'+variant+'-start.png'});
   let cdp,pt;
   if(mobile){cdp=await ctx.newCDPSession(p);const b=await p.locator('#touch-stick').boundingBox(),r=b.width/3,scale=setup.projection==='isometric'?Math.hypot(1,.5):1;pt={id:1,x:b.x+b.width/2+r/scale,y:b.y+b.height/2+(setup.projection==='isometric'?.5*r/scale:0),radiusX:2,radiusY:2};}
   await p.evaluate(()=>{window.__sortProbe.active=true;window.__slg.frames.start()});await sleep(1200);
   if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});else await p.keyboard.down('d');
   await sleep(1800);
   if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await p.keyboard.up('d');
   await sleep(350);
   const raw=await p.evaluate(()=>{window.__sortProbe.active=false;return {marks:window.__marks,frames:window.__slg.frames.stop(),times:window.__sortProbe.times}});
   const down=raw.marks.find(m=>m.type===(mobile?'pointerdown':'keydown')),up=raw.marks.find(m=>m.type===(mobile?'pointerup':'keyup'));
   if(!down||!up||!raw.times.length)throw Error('missing input/sort samples');
   const held=raw.frames.filter(f=>f.t>=down.t&&f.t<up.t);if(!held.some(f=>f.moving))throw Error('no movement');
   const intervals=held.map(f=>f.interval).filter(x=>x>0);
   const steps=held.slice(1).map((f,i)=>({d:Math.hypot(f.px-held[i].px,f.py-held[i].py),moving:f.moving}));
   const benchmark=await p.evaluate(({oldJs,newJs})=>{
     const old=new Function(oldJs+'\nreturn sortIsometricItems;')(),next=new Function(newJs+'\nreturn sortIsometricItems;')();
     const fixtures=window.__sortProbe.fixtures;
     if(fixtures.length<3)throw Error('too few fixtures '+fixtures.length);
     for(const f of fixtures){const a=old(f),b=next(f);if(a.length!==b.length||!a.every((v,i)=>v===b[i]))throw Error('actual fixture ordering mismatch')}
     const sizes=fixtures.map(f=>f.length),iterations=Math.max(40,Math.min(400,Math.floor(1500000/Math.max(1,sizes.reduce((s,n)=>s+n*n,0)))));
     let checksum=0;
     const batch=(fn,loops)=>{const start=performance.now();for(let k=0;k<loops;k++)for(const f of fixtures){const v=fn(f);checksum+=v.length+v[0]?.depth||0}return (performance.now()-start)/(loops*fixtures.length)};
     batch(old,iterations);batch(next,iterations);
     const pairs=[];for(let i=0;i<9;i++){let a,b;if(i%2){b=batch(next,iterations);a=batch(old,iterations)}else{a=batch(old,iterations);b=batch(next,iterations)}pairs.push({baseline:a,candidate:b})}
     return {sizes,iterations,pairs,checksum,orderMatches:fixtures.length};
   },{oldJs,newJs});
   const rec={device,width,height,mobile,variant,setup,frames:raw.frames.length,sortMs:stat(raw.times.map(x=>x.ms)),items:stat(raw.times.map(x=>x.n)),heldInterval:stat(intervals),heldLongFrames:intervals.filter(x=>x>33.4).length,heldWork:stat(held.map(f=>f.updateMs+f.drawMs)),inputToMoveMs:held.find(f=>f.moving)?.t-down.t,dashMs:mobile?held.find(f=>f.run)?.t-down.t:null,zeroMovingSteps:steps.filter(s=>s.moving&&s.d<.001).length,areaChanges:[...new Set(held.map(f=>f.areaId))],benchmark};
   result.records.push(rec);console.log(JSON.stringify(rec));await writeFile(out+device+'-'+variant+'-raw.json',JSON.stringify(raw));await p.screenshot({path:out+device+'-'+variant+'-end.png'});await ctx.close();
  }
 }
}catch(e){result.errors.push(String(e));process.exitCode=1;console.error(e)}finally{await browser?.close();server.kill('SIGTERM');await writeFile(out+'comparison.json',JSON.stringify(result,null,2));}
