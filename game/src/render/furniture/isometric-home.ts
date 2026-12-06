import { TILE } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { CREAM, GOODS, INK, WOOD, book, cup, furniturePart, monitor, orientedFootprint, plant, shelf, table, type FurnitureArtPart, type FurniturePainter } from './isometric-common';

/** The cushion, arms and backrest have separate ground edges around the seated hip. */
export function seatParts(o: ObjectDef, upholstery?: string, sofa=false): FurnitureArtPart[] {
  const side=o.facing==='left'||o.facing==='right',w=(side?o.h:o.w)*TILE,d=(side?o.w:o.h)*TILE;
  const wood=upholstery??WOOD;
  const body=furniturePart(o,p=>{
    for(const x of [3,p.w-5])for(const y of [3,p.d-5])p.box(x,y,2,2,0,7,sofa?'#6f6557':'#6e776b');
    if(sofa){p.box(2,3,p.w-4,p.d-5,3,4,wood);for(let x=3;x<p.w-4;x+=15)p.box(x,4,Math.min(14,p.w-x-3),p.d-7,7,1,wood);}
    else p.box(3,3,p.w-6,p.d-6,6,2,wood);
  },{height:10,depth:4});
  const back=furniturePart(o,p=>{
    if(sofa){p.box(2,1,p.w-4,3,8,11,wood);p.front(3,4,10,p.w-6,7,'#92a789');}
    else{
      for(const x of [3,p.w-5])p.box(x,2,2,2,7,11,'#778175');
      p.box(3,2,p.w-6,2,12,6,wood);
      p.line([5,4,16],[p.w-5,4,16],'#e2bc80');
    }
  },{height:20,footprint:orientedFootprint(o,{x:2,y:1,w:w-4,h:3})});
  const parts=[body,back];
  if(sofa)for(const x of [1,w-4])parts.push(furniturePart(o,p=>p.box(x,3,3,p.d-4,7,6,wood),
    {height:15,footprint:orientedFootprint(o,{x,y:3,w:3,h:d-4})}));
  return parts;
}

function rug(p: FurniturePainter, style?:string):void{
  const color=style==='cafe'?'#9d7765':style==='konbini'?'#739a8a':'#b88876';
  p.top(1,1,p.w-2,p.d-2,0,color,INK);p.top(3,3,p.w-6,p.d-6,.1,'#ead2ad');
  p.top(5,5,p.w-10,p.d-10,.2,color);
  for(let x=5;x<p.w-4;x+=6){p.line([x,0,0],[x,2,0],CREAM);p.line([x,p.d-2,0],[x,p.d,0],CREAM);}
  for(let y=9;y<p.d-6;y+=7)for(let x=9;x<p.w-6;x+=7)p.top(x,y,2,2,.3,'#dfb997');
}

function kitchen(p: FurniturePainter, kind:string):void{
  p.box(1,1,p.w-2,p.d-2,0,12,'#d8d8c8');p.box(0,0,p.w,p.d,12,2,'#b9c8c3');
  for(let x=3;x<p.w-4;x+=12){p.front(x,p.d-1,2,Math.min(11,p.w-x-2),8,'#e7e3d0',INK);p.front(x+3,p.d-1,8,4,1,'#657b7a');}
  if(kind.includes('stove')){
    for(const x of [4,p.w-8])for(const y of [3,p.d-7]){p.top(x,y,4,4,14.1,'#40545b',INK);p.top(x+1,y+1,2,2,14.2,'#84938b');}
  }else{
    const sinkW=Math.min(16,p.w-6),x=Math.max(3,p.w*.34-sinkW/2),y=Math.max(3,p.d/2-4);
    p.top(x,y,sinkW,8,14.1,'#5f808a',INK);p.top(x+2,y+2,sinkW-4,4,14.2,'#9eb9bd');
    p.line([x+sinkW-2,y+1,14],[x+sinkW-2,y+1,21],'#dbe8e0',2);p.line([x+sinkW-2,y+1,21],[x+sinkW-5,y+2,21],'#dbe8e0',2);
    if(p.w>32){p.top(p.w-12,4,8,8,14.1,'#877c61');p.box(p.w-10,6,3,3,14,3,'#8f9e5d');}
  }
}

export function homeFurniture(o:ObjectDef,kind:string):FurnitureArtPart[]|undefined{
  if(['chair-wood','cafe-chair','office-chair'].includes(kind))return seatParts(o,kind==='office-chair'?'#698697':undefined);
  if(['sofa','sofa-2seat','sofa-3seat','cafe-sofa','office-sofa'].includes(kind))return seatParts(o,'#7b9478',true);
  if(kind==='bench'||kind==='pharmacy-bench')return seatParts(o,kind==='pharmacy-bench'?'#86aa9c':WOOD,true);
  if(['rug','rug-large','shop-rug'].includes(kind))return[furniturePart(o,p=>rug(p,o.style),{height:2,decal:true})];
  if(['plant','plant-tall','cafe-plant'].includes(kind))return[furniturePart(o,p=>plant(p),{height:28})];
  if(['bookshelf','bookshelf-tall','shelf'].includes(kind))return[furniturePart(o,p=>shelf(p,29,'books'),{height:32})];
  if(['bed','bed-single'].includes(kind))return[furniturePart(o,p=>{
    p.box(2,1,p.w-4,p.d-2,2,5,'#a47c55');p.box(4,3,p.w-8,p.d-7,7,3,'#e4d8bb');
    p.box(2,1,p.w-4,2,5,11,WOOD);p.box(5,5,p.w-10,8,10,2,'#fff0d0');
    p.box(4,15,p.w-8,Math.max(5,p.d-19),10,2,'#7495af');
    for(let y=18;y<p.d-5;y+=7)p.line([5,y,12],[p.w-5,y,12],'#acc7d0');
    p.front(4,p.d-4,6,p.w-8,4,'#6685a0');
  },{height:19})];
  if(['desk','desk-study','tdesk','sdesk','lecture-desk','office-desk','table','table-dining','table-dining-long','lowtable','table-low','cafe-table'].includes(kind))return[furniturePart(o,p=>{
    const height=kind==='lowtable'||kind==='table-low'?7:12;
    table(p,height,kind==='office-desk'?'#e1dfcf':WOOD);
    if(kind==='office-desk'){monitor(p,4,2,height,Math.min(14,p.w-8));p.top(4,p.d-6,Math.min(11,p.w-8),3,height+.2,'#8a9994');}
    else if(kind.includes('desk')){book(p,Math.max(4,p.w-11),3,height,'#e8e1cc',5,6);p.line([4,p.d-4,height+1],[8,p.d-4,height+1],'#5b7e88');}
    else if(kind==='lowtable'||kind==='table-low')book(p,Math.max(3,p.w/2-5),Math.max(3,p.d/2-4),height,'#55727f',9,6);
    else{
      p.top(p.w/2-5,p.d/2-4,10,8,height+.2,CREAM);cup(p,p.w/2-2,p.d/2-1,height+1);
      if(p.w>40)book(p,7,5,height,'#5f7f83',10,7);
    }
  },{height:31})];
  if(['kitchen','kitchen-sink','kitchen-sink-long','kitchen-stove'].includes(kind))return[furniturePart(o,p=>kitchen(p,kind),{height:24})];
  if(kind==='fridge')return[furniturePart(o,p=>{
    p.box(1,2,p.w-2,p.d-3,0,28,'#e0e4db');p.front(3,p.d-1,3,p.w-6,14,'#d1dcd5',INK);p.front(3,p.d-1,18,p.w-6,7,'#e9ede3',INK);
    p.front(4,p.d-1,10,1,5,'#607b80');p.front(4,p.d-1,20,1,3,'#607b80');
    p.back(3,2,3,p.w-6,21,'#aab8b4');for(let z=5;z<24;z+=4)p.back(4,2,z,p.w-8,1,'#607b80');
  },{height:31})];
  if(['tv','tv-stand','tv-stand-wide','cabinet-low'].includes(kind))return[furniturePart(o,p=>{
    p.box(2,2,p.w-4,p.d-4,0,8,WOOD);for(let x=4;x<p.w-5;x+=12)p.front(x,p.d-2,2,Math.min(10,p.w-x-3),4,'#896d4d',INK);
    if(kind!=='cabinet-low')monitor(p,Math.max(3,p.w/2-11),4,8,Math.min(22,p.w-6));
    else {book(p,4,3,8);cup(p,p.w-8,4,8);}
  },{height:27})];
  if(kind==='toybox')return[furniturePart(o,p=>{
    p.box(2,3,p.w-4,p.d-5,0,8,'#c38c5a');p.box(4,4,4,4,8,3,GOODS[2]);p.box(8,6,4,4,8,4,GOODS[0]);
    p.front(4,p.d-2,4,p.w-8,2,'#f0cf8a');
  },{height:16})];
  if(kind==='stairs')return[furniturePart(o,p=>{
    const steps=Math.max(3,Math.ceil(p.d/5));
    for(let n=0;n<steps;n++){const y=p.d-(n+1)*p.d/steps;const h=2+n*2;p.box(1,y,p.w-2,p.d/steps,0,h,'#b9a38a');p.line([2,y,h],[p.w-2,y,h],'#efe0bd');}
    p.line([1,1,steps*2+7],[1,p.d-2,9],'#807b67',2);
  },{height:Math.ceil(o.h*TILE/5)*2+10})];
  return undefined;
}
