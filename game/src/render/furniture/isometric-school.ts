import type { ObjectDef } from '../../core/types';
import { TILE } from '../../core/coords';
import { R } from '../draw';
import { glyphDots } from '../sign-font';
import { INK, furniturePart, orientedFootprint, type FurnitureArtPart, type FurniturePainter } from './isometric-common';

const mounted=new Set(['window','window-wall','blackboard','whiteboard','screen','noticeboard','school-bulletin','school-label']);
const labelGlyphs:Record<string,readonly string[]>={
  '1':['.#.','##.','.#.','.#.','###'],'2':['##.','..#','.#.','#..','###'],'3':['##.','..#','.#.','..#','##.'],
  'F':['###','#..','##.','#..','#..'],'-':['...','...','###','...','...'],
  '↑':['.#.','###','.#.','.#.','.#.'],'↓':['.#.','.#.','.#.','###','.#.'],
  // Compact upright glyphs so 男/女トイレ fit a two-tile sign without the slant merging strokes.
  'ト':['.#...','.#...','.###.','.#..#','.#...','.#...','.#...','.#...','.#...'],
  'イ':['....#','...#.','..##.','.#.#.','#..#.','...#.','...#.','...#.','...#.'],
  'レ':['#....','#....','#....','#....','#....','#...#','#..#.','#.#..','##...'],
  'W':['#.#','#.#','#.#','###','.#.'],'C':['.##','#..','#..','#..','.##'],
  '職':['###..#..','#.#.####','###..#.#','#.#.###.','###.#.##','#.#.###.','###.#.##','..#.#..#','..#..##.'],
  '員':['.######.','.#....#.','.######.','........','########','#......#','########','#......#','########','.#....#.'],
  '室':['...##...','########','#......#','..####..','...#....','..#####.','...#..#.','.######.','...#....','########'],
  '体':['..#.#...','..#.#...','.#..#...','##.#####','.#..#...','.#.###..','.#.#.#..','..#.#.#.','.#.###.#','.#..#...'],
  '育':['...#....','########','..#..#..','.######.','.....#..','.######.','.#....#.','.######.','.#....#.','.#...##.'],
  '館':['..#..#..','.#.#####','#.#.#..#','.##.####','#.#.#...','###.###.','#.#.#.#.','###.###.','#...#.#.','#######.'],
  '男':['#######.','#..#..#.','#######.','#..#..#.','#######.','...#....','########','...#...#','..#....#','##...##.'],
  '女':['...#....','...#....','..#.....','########','.#...#..','#...#...','.###....','...##...','..#..#..','##....#.'],
};

function schoolLabel(p:FurniturePainter,y:number,style?:string):void{
  const text=style?.startsWith('floor-')?`${style.slice(-1)}F`:style?.startsWith('class-')?style.slice(6):
    style?.startsWith('up-')?`↑${style.slice(-1)}F`:style?.startsWith('down-')?`↓${style.slice(-1)}F`:
    ({'staff-room':'職員室','toilet-boys':'男トイレ','toilet-girls':'女トイレ',gym:'体育館',entrance:'玄関'} as Record<string,string>)[style??'']??'';
  if(!text||!(p.facing==='down'||p.facing==='right'))return;
  const chars=[...text].map(ch=>{
    const rows=labelGlyphs[ch],body=rows?rows.flatMap((row,yy)=>[...row].flatMap((dot,xx)=>dot==='#'?[[xx,yy] as const]:[])):glyphDots(ch)?.body??[];
    return{body,w:rows?rows[0].length:10,h:rows?rows.length:10};
  });
  const width=chars.reduce((n,ch)=>n+ch.w+1,0)-1,maxHeight=Math.max(1,...chars.map(ch=>ch.h));
  const scale=Math.max(1,Math.min(2,Math.floor((p.w-4)/Math.max(1,width)),Math.floor(10/maxHeight)));
  const color=style==='toilet-boys'?'#315c7a':style==='toilet-girls'?'#814852':'#344d47';
  let x=(p.w-width*scale)/2;
  for(const ch of chars){
    // Follow the wall with each glyph's centre, but keep its actual dots upright.
    // Centring vertically leaves room for the slope across both edges of the glyph.
    const centerZ=style?.startsWith('class-')?23:18;
    const at=p.raw.point(p.transform([x+ch.w*scale/2,y,centerZ]));
    const left=Math.round(at.x-ch.w*scale/2),top=Math.round(at.y-ch.h*scale/2);
    for(const [xx,yy]of ch.body)R(p.raw.c,color,left+xx*scale,top+yy*scale,scale,scale);
    x+=(ch.w+1)*scale;
  }
}

function panel(p:FurniturePainter,kind:string,style?:string):void{
  const classSign=kind==='school-label'&&style?.startsWith('class-');
  const wide=p.w,wallY=p.d+.25,top=classSign?31:27,bottom=8;
  const frame=kind==='window'||kind==='window-wall'?'#d9d8bc':kind==='blackboard'?'#a48761':'#b99870';
  p.box(1,wallY-2,wide-2,2,bottom,top-bottom,frame);
  if(kind==='window'||kind==='window-wall'){
    p.front(3,wallY,10,wide-6,15,'#83b2be',INK);
    p.front(4,wallY,21,wide-8,3,'#d4e9dc');p.front(4,wallY,11,wide-8,4,'#9ebcaa');
    for(let x=wide/2;x<wide-3;x+=Math.max(12,wide/2))p.front(x-1,wallY,10,2,15,'#e7e3ca');
    p.front(3,wallY,17,wide-6,1,'#d7dcc4');
    p.box(0,wallY-3,wide,4,7,2,'#d3c8a7');
    p.back(3,wallY-2,10,wide-6,15,'#b9c8c4');
  }else if(kind==='blackboard'||kind==='whiteboard'||kind==='screen'){
    const color=kind==='blackboard'?'#345b4f':kind==='screen'?'#c2d7d5':'#e5e7d7';
    p.front(3,wallY,10,wide-6,15,color);
    for(let row=0;row<3;row++)for(let x=7;x<wide-9;x+=12)p.front(x,wallY,21-row*4,Math.min(7,wide-x-5),1,kind==='blackboard'?'#d5dcb4':'#719296');
    p.box(1,wallY-2,wide-2,4,7,1,'#b1a279');
    p.front(5,wallY+2,8,5,1,'#d3b97a');p.front(Math.max(11,wide-13),wallY+2,8,7,1,'#c89379');
  }else if(kind==='school-label'){
    p.front(2,wallY,classSign?15:9,wide-4,classSign?16:18,'#eee5c4',INK);
    schoolLabel(p,wallY,style);
  }else{
    p.front(3,wallY,10,wide-6,15,'#a89a75');
    for(let x=5,n=0;x<wide-7;x+=9,n++){
      const z=11+(n%2);p.front(x,wallY,z,7,11,n%3===1?'#d5e3d2':'#f1e5c8');
      p.front(x+1,wallY,z+8,5,1,n%3===1?'#6b9b91':'#bb8d64');
      p.front(x+1,wallY,z+5,4,1,'#b8b39a');p.front(x+1,wallY,z+3,3,1,'#b8b39a');
    }
  }
}

export function schoolFurniture(o:ObjectDef,kind:string):FurnitureArtPart[]|undefined{
  if(mounted.has(kind)){
    const side=o.facing==='left'||o.facing==='right',w=(side?o.h:o.w)*TILE,d=(side?o.w:o.h)*TILE;
    // A mounted plane sits just in front of its wall, not inside the wall's sorting volume.
    return[furniturePart(o,p=>panel(p,kind,o.style),{height:kind==='school-label'?34:30,footprint:orientedFootprint(o,{x:0,y:d,w,h:1})})];
  }
  if(kind==='school-door')return[furniturePart(o,p=>{
    const cut=o.facing==='up'||o.facing==='left',height=cut?9:28;
    p.top(0,0,p.w,p.d,0,'#c4b699');
    for(const x of [1,p.w-3])p.box(x,p.d-4,2,3,0,height,'#a88c69');
    if(!cut){
      p.box(0,p.d-4,p.w,3,25,3,'#c4b18c');
      const leaf=Math.max(5,Math.floor(p.w/3));p.box(3,p.d-4,leaf,2,1,23,'#ba9c70');
      p.front(5,p.d-2,14,leaf-4,8,'#a1bfbd',INK);p.front(leaf+1,p.d-2,10,1,3,'#56665f');
    }
    p.line([3,p.d-2,1],[p.w-3,p.d-2,1],'#e9d7aa');
  },{height:31})];
  if(kind==='shelf'&&o.style==='school-locker')return[furniturePart(o,p=>{
    p.box(1,1,p.w-2,p.d-2,0,24,'#b9b99d');p.front(2,p.d-1,2,p.w-4,21,'#6e7866');
    for(let x=3;x<p.w-5;x+=7)for(let z=3;z<22;z+=7){
      p.front(x,p.d-1,z,5,5,'#ddd2ac',INK);p.front(x+1,p.d-1,z+2,3,1,'#84917a');
    }
    p.back(2,1,2,p.w-4,21,'#a5a88d');
  },{height:28})];
  if(kind==='school-toilet')return[furniturePart(o,p=>{
    if(o.style==='urinal'){
      p.box(4,1,8,3,6,15,'#e5eee4');p.box(3,3,10,7,5,8,'#d4e2d8');
      p.top(5,4,6,4,13.1,'#8fb6ba',INK);p.front(6,10,6,4,6,'#c5ddd8');p.dot([8,4,19],'#7c9c99',2,2);
    }else{
      p.box(4,1,8,4,3,13,'#e9eee2');p.box(4,4,8,8,0,7,'#cadbd4');
      p.box(3,5,10,9,7,2,'#e8eee4');p.top(5,7,6,5,9.1,'#86b1b9',INK);p.top(6,8,4,3,9.2,'#bad9d5');
      p.dot([10,5,15],'#739497',2,1);
    }
  },{height:25})];
  if(kind==='school-court-line')return[furniturePart(o,p=>{
    for(const x of [1,p.w-2])p.line([x,1,.2],[x,p.d-2,.2],'#eee5b9');
    for(const y of [1,p.d-2])p.line([1,y,.2],[p.w-2,y,.2],'#eee5b9');
    p.line([1,p.d/2,.2],[p.w-2,p.d/2,.2],'#d8d5b7');
  },{height:2,decal:true})];
  return undefined;
}
