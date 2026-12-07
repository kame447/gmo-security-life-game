import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=process.env.SLG_SOURCE_ROOT||resolve(dirname(fileURLToPath(import.meta.url)),'../../../../../..');
const out=process.env.SLG_REVIEW_OUT;
if(!out)throw new Error('SLG_REVIEW_OUT is required');
const sourceFile='game/src/scenes/isometric-art.ts';
const hash=b=>createHash('sha256').update(b).digest('hex');
const sourceSha256=hash(await readFile(join(root,sourceFile)));
const {chromium}=await import(pathToFileURL(join(root,'game/node_modules/playwright/index.mjs')));
const {createServer}=await import(pathToFileURL(join(root,'game/node_modules/vite/dist/node/index.js')));
const server=await createServer({root:join(root,'game'),configFile:join(root,'game/vite.config.ts'),server:{host:'127.0.0.1',port:0},logLevel:'warn'});
await server.listen();await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.SLG_BROWSER_PATH||'/tmp/chromium',args:['--no-sandbox']});
const pageErrors=[];
try{
 const page=await browser.newPage();page.on('pageerror',e=>pageErrors.push(e.message));
 await page.route('**/prop-depth-scene-review.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Added scenery placement review</title>'}));
 await page.goto(server.resolvedUrls.local[0]+'prop-depth-scene-review.html');
 const frames=await page.evaluate(async()=>{
  const [art,{DEFAULT_APPEARANCE}]=await Promise.all([import('/src/scenes/isometric-art.ts'),import('/src/core/appearance.ts')]);
  const frames=[];
  for(const name of ['ceremony','graduation'])for(const shot of [0,1,2]){
   const native=document.createElement('canvas');native.width=256;native.height=160;
   const progress=.5,stage='junior-high',pose={shot,progress,stage,appearance:DEFAULT_APPEARANCE};
   if(name==='graduation')art.graduation(native.getContext('2d'),pose,'junior-high');
   else art.ceremony(native.getContext('2d'),pose);
   const enlarged=document.createElement('canvas');enlarged.width=1536;enlarged.height=960;
   const c=enlarged.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(native,0,0,1536,960);
   frames.push({name,shot,stage,progress,file:`prop-depth-${name}-${shot}.png`,png:enlarged.toDataURL()});
  }return frames;
 });
 const records=[];
 for(const {png,...row} of frames){const bytes=Buffer.from(png.split(',')[1],'base64');await writeFile(join(out,row.file),bytes);records.push({...row,sha256:hash(bytes),visualStatus:'pending'});}
 const sourceAfterSha256=hash(await readFile(join(root,sourceFile)));
 const sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 const sourceWorkingTreeChanges=execFileSync('git',['status','--porcelain','--',sourceFile],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(Boolean);
 const manifest={sourceCommit,sourceFile,sourceSha256,sourceAfterSha256,stableDuringCapture:sourceSha256===sourceAfterSha256,sourceWorkingTreeChanges,method:'Production isometric-art scene functions; native 256x160 rendered to PNG at nearest-neighbor 6x. Targeted check of only PR270 curtain, flowers, gate and petals additions.',pageErrors,records};
 await writeFile(join(out,'prop-depth-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify({out,frames:records.length,pageErrors,stableDuringCapture:manifest.stableDuringCapture,sourceSha256}));
}finally{await browser.close();await server.close();}
