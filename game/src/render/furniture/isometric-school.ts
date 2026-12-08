import type { ObjectDef } from '../../core/types';
import { TILE } from '../../core/coords';
import { R } from '../draw';
import { drawProjectedSignText } from '../projected-sign-text';
import { INK, furniturePart, orientedFootprint, type FurnitureArtPart, type FurniturePainter } from './isometric-common';

/**
 * トイレの札のピクトグラム（文字の代わりに描く人型。2026-12-08 のテストプレイの指摘）。
 * 男性は肩幅のある人型、女性はスカートの人型。どちらも 9×12 の点で、札の文字と同じ描き方で壁に投影する。
 */
const PICTOGRAMS:Readonly<Record<string,readonly string[]>>={
  '♂':['...###...','...###...','...###...','.........','.#######.','#.#####.#','#.#####.#','#.#####.#','..#####..','..##.##..','..##.##..','..##.##..'],
  '♀':['...###...','...###...','...###...','.........','..#####..','.#.###.#.','#..###..#','#.#####.#','.#######.','#########','...#.#...','...#.#...'],
};
const TOILET_STYLES=new Set(['toilet-boys','toilet-girls','toilet-all']);

const mounted=new Set(['window','window-wall','blackboard','whiteboard','screen','noticeboard','school-bulletin','school-label']);
function schoolLabel(p:FurniturePainter,y:number,style?:string):void{
  const [type, floor, locale]=style?.split('-')??[], floorText=`${floor}${locale==='ja'?'階':'F'}`;
  style=style?.replace(/-ja$/,'');
  const text=type==='floor'?floorText:style?.startsWith('class-')?style.slice(6):
    type==='up'?`↑${floorText}`:type==='down'?`↓${floorText}`:
    ({'staff-room':'職員室','toilet-boys':'♂','toilet-girls':'♀','toilet-all':'♂♀',gym:'体育館',entrance:'玄関'} as Record<string,string>)[style??'']??'';
  if(!text||!(p.facing==='down'||p.facing==='right'))return;
  const pictogram=TOILET_STYLES.has(style??'');
  const compact=/^(class-|floor-|up-|down-)/.test(style??''),fontSize=pictogram?16:compact?10:12;
  const centerZ=style?.startsWith('class-')?23:19;
  const color=style==='toilet-boys'?'#244b68':style==='toilet-girls'?'#733747':'#273f38';
  // 職員室などの字は、建物の看板と同じく太字にする（ピクトグラムは形をそのまま使う）。
  drawProjectedSignText(p.raw.c,text,p.w/2,0,(x,yy)=>p.raw.point(p.transform([x,y,centerZ+fontSize/2-yy])),
    {ink:color,fontSize,maxWidth:p.w-6,bold:!pictogram,glyphs:pictogram?PICTOGRAMS:undefined});
}

function panel(p:FurniturePainter,kind:string,style?:string):void{
  const classSign=kind==='school-label'&&style?.startsWith('class-');
  const wide=p.w,wallY=p.d+.25,top=classSign?31:kind==='school-label'?30:27,bottom=8;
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
    p.front(2,wallY,classSign?15:9,wide-4,classSign?16:21,'#eee5c4',INK);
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

function ceremonyText(p:FurniturePainter,text:string,y:number,z:number,fontSize:number):void{
  drawProjectedSignText(p.raw.c,text,p.w/2,0,(x,yy)=>p.raw.point(p.transform([x,y,z+fontSize/2-yy])),
    {ink:'#273f38',fontSize,maxWidth:p.w-10,reverse:p.facing==='up'||p.facing==='left'});
}

function flowers(p:FurniturePainter):void{
  const center=p.w/2,depth=p.d/2;
  p.roundedBox(center-5,depth-4,10,8,0,7,'#a77b62',2);
  p.box(center-6,depth-5,12,10,6,2,'#d7b693');
  for(const [dx,dy,z]of [[-7,0,14],[5,1,17],[-3,-2,21],[1,3,14],[7,-2,23],[-5,3,26]]){
    p.line([center,depth,7],[center+dx,depth+dy,z],'#638b62',2);
    p.dot([center+dx-3,depth+dy,z-4],'#85a76b',4,3);
    const point=p.raw.point(p.transform([center+dx,depth+dy,z]));
    const colors=['#ecb1bf','#f4e5b4','#fbefd8'],color=colors[(z+dx+dy)%3];
    R(p.raw.c,color,Math.round(point.x)-3,Math.round(point.y)-1,7,3);
    R(p.raw.c,color,Math.round(point.x)-1,Math.round(point.y)-3,3,7);
    R(p.raw.c,'#d9a657',Math.round(point.x),Math.round(point.y),2,2);
  }
  p.front(center-4,p.d-2,3,8,3,'#ece0bd');
}

export function schoolFurniture(o:ObjectDef,kind:string):FurnitureArtPart[]|undefined{
  if(kind==='school-flowers')return[furniturePart(o,flowers,{height:32})];
  if(kind==='school-stage')return[furniturePart(o,p=>{
    p.box(0,0,p.w,p.d,0,4,'#a97550');
    p.top(2,2,p.w-4,p.d-4,4.1,'#b68b62');
    for(let x=8;x<p.w;x+=16)p.line([x,2,4.2],[x,p.d-2,4.2],'#c69b6d');
    for(let x=0;x<p.w;x+=12){
      p.front(x,p.d,0,Math.min(12,p.w-x),4,(x/12)%2?'#ede2c9':'#b95858');
      p.back(x,0,0,Math.min(12,p.w-x),4,(x/12)%2?'#ede2c9':'#b95858');
    }
  },{height:30,decal:true})];
  if(kind==='school-stage-curtain')return[furniturePart(o,p=>{
    p.box(2,2,p.w-4,p.d-4,4,21,'#984f58');
    for(let x=3;x<p.w-3;x+=3)p.line([x,p.d-2,5],[x,p.d-2,24],'#c27573');
    p.box(1,2,p.w-2,3,14,2,'#d9b471');
  },{height:30})];
  if(kind==='school-celebration-ribbon')return[furniturePart(o,p=>{
    p.line([0,p.d,27],[p.w,p.d,27],'#ae8b63');
    for(let x=5,index=0;x<p.w;x+=9,index++){
      const color=['#d68d9e','#e4c27e','#8aa99b'][index%3];
      p.face([[x-3,p.d,26],[x+3,p.d,26],[x,p.d,20]],color);
      p.dot([x,p.d,27],'#edddbe',2,2);
    }
  },{height:30})];
  if(kind==='school-ceremony-sign')return[furniturePart(o,p=>{
    const classSign=o.style?.startsWith('class-'),stand=o.style==='entrance'||classSign;
    const y=p.d/2,z=stand?12:5,h=classSign?24:stand?28:34;
    if(stand)for(const x of [3,p.w-5])p.box(x,y-3,2,6,0,z,'#8e7960');
    p.box(1,y-2,p.w-2,3,z,h,'#eadfc3');
    p.face([[3,y+1,z+2],[p.w-3,y+1,z+2],[p.w-3,y+1,z+h-2],[3,y+1,z+h-2]],'#f4ecd7','#b89670');
    const text=classSign?o.style!.slice(6):'入学式';
    ceremonyText(p,text,y+2,z+h/2,classSign?10:stand?12:18);
    if(!classSign){
      for(const x of [5,p.w-7])p.dot([x,y+2,z+h-4],'#d891a2',3,3);
    }
  },{height:46})];
  if(kind==='school-ceremony-flag')return[furniturePart(o,p=>{
    const y=p.d/2;
    p.box(1,y-2,p.w-2,2,5,24,'#ece9db');
    p.face([[3,y+1,7],[p.w-3,y+1,7],[p.w-3,y+1,27],[3,y+1,27]],'#f6f0de');
    const point=p.raw.point(p.transform([p.w/2,y+2,17]));
    for(let row=-6;row<=6;row++){
      const width=Math.floor(Math.sqrt(36-row*row));
      R(p.raw.c,'#b74f5b',Math.round(point.x)-width,Math.round(point.y)+row,width*2+1,1);
    }
  },{height:32})];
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
