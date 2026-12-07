import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import {mkdir,readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url));
const root=process.env.SLG_SOURCE_ROOT||resolve(here,'../../../../..');
const out=process.env.SLG_REVIEW_OUT||await mkdtemp(join(tmpdir(),'gmo-added-actors-'));
const {chromium}=await import(pathToFileURL(join(root,'game/node_modules/playwright/index.mjs')));
const {createServer}=await import(pathToFileURL(join(root,'game/node_modules/vite/dist/node/index.js')));
const server=await createServer({root:join(root,'game'),configFile:join(root,'game/vite.config.ts'),server:{host:'127.0.0.1',port:0},logLevel:'warn'});
await server.listen(); await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.SLG_BROWSER_PATH,args:['--no-sandbox']});
const errors=[];
try {
 const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/extra-placement-review.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Additional placed actors review</title>'}));
 await page.goto(server.resolvedUrls.local[0]+'extra-placement-review.html');
 const requestedScenes=process.env.SLG_SCENE_IDS?.split(',')||['first-workday','soccer'];
 const captures=await page.evaluate(async(requestedScenes)=>{
  const [{storyCutscene},{DEFAULT_APPEARANCE}]=await Promise.all([import('/src/scenes/library.ts'),import('/src/core/appearance.ts')]);
  const rows=[];
  for(const [sceneId,stage] of [['first-workday','work'],['soccer','junior-high']].filter(([id])=>requestedScenes.includes(id)))for(const shot of [0,1,2]){
   const scene=storyCutscene(sceneId,DEFAULT_APPEARANCE,stage),progress=.5;
   const canvas=document.createElement('canvas');canvas.width=256;canvas.height=160;
   scene.shots[shot].draw(canvas.getContext('2d'),progress);
   const scaled=document.createElement('canvas');scaled.width=1536;scaled.height=960;
   const c=scaled.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(canvas,0,0,1536,960);
   rows.push({sceneId,stage,shot,progress,file:sceneId+'-'+shot+'.png',png:scaled.toDataURL()});
  }return rows;
 },requestedScenes);
 const records=[];for(const {png,...r}of captures){const b=Buffer.from(png.split(',')[1],'base64');await writeFile(join(out,r.file),b);records.push({...r,sha256:createHash('sha256').update(b).digest('hex'),visualStatus:'pending'});}
 const sourceFile='game/src/scenes/isometric-art.ts';
 const sourceCommit=execFileSync('git',['rev-parse','--short=7','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 const sourceWorkingTreeChanges=execFileSync('git',['status','--porcelain','--',sourceFile],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(Boolean);
 const manifest={sourceCommit,sourceWorkingTreeChanges,sourceFile,sourceSha256:createHash('sha256').update(await readFile(join(root,sourceFile))).digest('hex'),method:'Production storyCutscene shots draw at progress .5, full native scene at integer 6x; inspect PR270 added seated office staff and soccer bench spectators.',pageErrors:errors,records};
 await writeFile(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(JSON.stringify({out,frames:records.length,pageErrors:errors}));
}finally{await browser.close();await server.close();}
