import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = process.env.SLG_URL ? undefined : await createServer({server:{host:'127.0.0.1',port:0,strictPort:false}});
if(server)await server.listen();
const base = process.env.SLG_URL || `http://127.0.0.1:${server.httpServer.address().port}`;
const out = process.env.SLG_SHOTS || '../docs/review/isometric-completion-20261207/scenes';
const browser = await chromium.launch({headless:true,
  ...(process.env.SLG_BROWSER_PATH ? {executablePath:process.env.SLG_BROWSER_PATH}:{}),
  args:process.env.SLG_BROWSER_ARGS ? JSON.parse(process.env.SLG_BROWSER_ARGS):[]});
const errors=[];
await mkdir(out,{recursive:true});
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',error=>errors.push(String(error)));
  await page.route('**/isometric-scene-review.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>Scene review</title>'}));
  await page.goto(new URL('/isometric-scene-review.html',base).href);
  const sheets=await page.evaluate(async()=>{
    const art=await import('/src/scenes/isometric-art.ts');
    const {DEFAULT_APPEARANCE}=await import('/src/core/appearance.ts');
    const cases=[['ceremony','junior-high'],['lesson','junior-high'],['lesson','high-school'],['lesson','university'],['office','work'],
      ['soccer','junior-high'],['basketball','junior-high'],['drawing','junior-high'],['music','junior-high'],
      ['graduation','junior-high'],['graduation','high-school'],['graduation','university'],['graduation','vocational'],['trip-plan','high-school'],['trip-follow','high-school']];
    const result=[];
    for(const [name,stage]of cases){
      const c=document.createElement('canvas');c.width=256*9;c.height=178*3;
      const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
      ctx.fillStyle='#e4e7dd';ctx.fillRect(0,0,c.width,c.height);
      for(let shot=0;shot<3;shot++)for(let tick=0;tick<9;tick++){
        const progress=tick/8;
        const frame=document.createElement('canvas');frame.width=256;frame.height=160;const f=frame.getContext('2d');f.imageSmoothingEnabled=false;
        const pose={shot,progress,appearance:DEFAULT_APPEARANCE,stage};
        if(name.startsWith('trip-'))art.tripPicture(f,shot,name.slice(5),progress,DEFAULT_APPEARANCE);
        else if(name==='graduation')art.graduation(f,pose,stage);else art[name](f,pose);
        ctx.drawImage(frame,tick*256,shot*178+18);
        ctx.fillStyle='#354348';ctx.font='11px monospace';ctx.fillText(`${name} / ${stage} shot ${shot} t=${progress}`,tick*256+3,shot*178+12);
      }
      result.push({name:`${name}-${stage}`,frames:27,image:c.toDataURL()});
    }
    const {sceneB}=await import('/src/opening/scene-b.ts');
    const {loadArt}=await import('/src/opening/art.ts');
    const {makeLogo}=await import('/src/opening/glyphs.ts');
    const openingArt=await loadArt(),logo=makeLogo(),small=makeLogo(.4);
    const times=[.5,.6,.7,.8,1.4,1.8,2,2.4,2.9,3.3,3.6,3.85,4.05,4.2,4.5,5,5.1,5.2,5.3,6.4,7.1,8.2];
    for(const [w,h]of[[480,270],[240,400]]){
      const c=document.createElement('canvas');c.width=w*4;c.height=(h+18)*Math.ceil(times.length/4);
      const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.fillStyle='#e4e7dd';ctx.fillRect(0,0,c.width,c.height);
      for(const [i,time]of times.entries()){
        const frame=document.createElement('canvas');frame.width=w;frame.height=h;const f=frame.getContext('2d');f.imageSmoothingEnabled=false;
        sceneB.draw({c:f,w,h,art:openingArt,logo,small,portrait:w<h},time);
        ctx.drawImage(frame,(i%4)*w,Math.floor(i/4)*(h+18)+18);
        ctx.fillStyle='#354348';ctx.font='11px monospace';ctx.fillText(`opening B ${w}x${h} t=${time}`,(i%4)*w+4,Math.floor(i/4)*(h+18)+12);
      }
      result.push({name:`opening-b-${w}x${h}`,frames:times.length,image:c.toDataURL()});
    }
    return result;
  });
  for(const sheet of sheets)await writeFile(`${out}/${sheet.name}.png`,Buffer.from(sheet.image.split(',')[1],'base64'));
  await writeFile(`${out}/capture.json`,JSON.stringify({cases:sheets.map(s=>({name:s.name,frames:s.frames})),errors},null,2));
  if(errors.length)throw new Error(errors.join('\n'));
  console.log(JSON.stringify({cases:sheets.length,frames:sheets.reduce((n,s)=>n+s.frames,0),out,errors}));
}finally{await browser.close();await server?.close();}
