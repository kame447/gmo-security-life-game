import { TILE } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { shadeIso } from '../isometric-props';
import { stairParts } from './isometric-stairs';
import { CREAM, GOODS, INK, WOOD, book, cup, furniturePart, monitor, orientedFootprint, plant, shelf, table, type FurnitureArtPart, type FurniturePainter } from './isometric-common';

/**
 * 居間のテレビ。パソコン用の monitor() は画面の高さが9ドットで、テレビの幅に伸ばすと横長の板のように
 * つぶれて見えた（2026-12-08 のテストプレイの指摘）。テレビは画面を幅のおよそ7割の高さ（狭い台では従来どおり9ドット）にし、低い脚で台に置く。
 */
const TV_SPRITE_HEIGHT = 34;
function television(p: FurniturePainter, x: number, y: number, z: number, w: number): void {
  const h = Math.max(9, Math.round(w * 0.7));
  p.box(x + Math.floor(w / 2) - 3, y + 1, 6, 3, z, 1, '#3f4d57');
  p.box(x + Math.floor(w / 2) - 1, y + 1, 2, 2, z + 1, 2, '#3f4d57');
  p.box(x, y, w, 2, z + 3, h, '#2f3b45');
  p.front(x + 1, y + 2, z + 4, w - 2, h - 2, '#5f93a4');
  p.front(x + 2, y + 2, z + h - 1, w - 4, 1, '#9cc9d0');
  p.front(x + 2, y + 2, z + 6, Math.max(2, Math.floor((w - 4) * 0.45)), 1, '#bad7cb');
  p.back(x + 2, y, z + 5, w - 4, h - 4, '#3f4d57');
}

/** The cushion, arms and backrest have separate ground edges around the seated hip. */
export function seatParts(o: ObjectDef, upholstery?: string, sofa=false): FurnitureArtPart[] {
  const side=o.facing==='left'||o.facing==='right',w=(side?o.h:o.w)*TILE,d=(side?o.w:o.h)*TILE;
  const wood=upholstery??WOOD,kind=o.catalogId??o.kind;
  const bench=kind==='bench'||kind==='pharmacy-bench',office=kind==='office-chair';
  const body=furniturePart(o,p=>{
    if(office){
      const cx=p.w/2,cy=p.d/2;
      for(const [x,y] of [[3,4],[p.w-3,4],[2,p.d-4],[p.w-2,p.d-4]]){
        p.line([cx,cy,3],[x,y,2],'#687a7b',2);p.box(x-1,y-1,2,2,0,2,'#4c5b5f');
      }
      p.box(cx-1,cy-1,2,2,2,5,'#829190');
      p.roundedBox(2,3,p.w-4,p.d-6,6,2,wood,2);
      p.line([4,4,8],[p.w-5,4,8],shadeIso(wood,1.17));
    }else if(bench){
      for(const x of [5,p.w-7])p.box(x,3,2,p.d-6,0,6,'#657566');
      for(let y=3;y<p.d-3;y+=4){
        p.box(2,y,p.w-4,3,6,2,wood);p.line([4,y,8],[p.w-5,y,8],shadeIso(wood,1.2));
      }
    }else{
      for(const x of [3,p.w-5])for(const y of [3,p.d-5])p.box(x,y,2,2,0,sofa?5:7,sofa?'#6f6557':'#6e776b');
      if(sofa){
        p.roundedBox(2,3,p.w-4,p.d-5,3,3,shadeIso(wood,.84));
        for(let x=4;x<p.w-4;x+=14){
          const cushionW=Math.min(13,p.w-x-4);
          p.roundedBox(x,5,cushionW,p.d-8,6,2,wood,2);
          p.line([x+2,6,8],[x+cushionW-2,6,8],shadeIso(wood,1.13));
        }
      }else{
        p.roundedBox(3,3,p.w-6,p.d-6,6,2,wood);
        p.line([5,4,8],[p.w-5,4,8],shadeIso(wood,1.16));
        p.line([4,4,3],[p.w-5,4,3],'#6e776b');
      }
    }
  },{height:10,depth:4});
  const back=furniturePart(o,p=>{
    if(office){
      p.box(p.w/2-1,2,2,2,7,8,'#687a7b');
      p.roundedBox(3,1,p.w-6,3,11,8,wood,1);
      p.front(5,4,13,p.w-10,4,shadeIso(wood,1.08));
      p.back(5,1,13,p.w-10,4,shadeIso(wood,.86));
    }else if(bench){
      for(const x of [5,p.w-7])p.box(x,2,2,2,7,11,'#657566');
      for(const z of [12,17]){
        p.box(2,1,p.w-4,2,z,2,wood);p.line([4,1,z+2],[p.w-5,1,z+2],shadeIso(wood,1.17));
      }
    }else if(sofa){
      p.roundedBox(2,1,p.w-4,3,7,12,shadeIso(wood,.9),1);
      for(let x=4;x<p.w-4;x+=14){
        const cushionW=Math.min(13,p.w-x-4);
        p.roundedBox(x,2,cushionW,3,10,8,wood,1);
        p.front(x+2,5,16,Math.max(1,cushionW-4),1,shadeIso(wood,1.13));
      }
    }else{
      for(const x of [3,p.w-5])p.box(x,2,2,2,7,11,'#778175');
      p.roundedBox(3,2,p.w-6,2,12,6,wood,1);
      p.line([5,3,17],[p.w-5,3,17],shadeIso(wood,1.16));
    }
  },{height:20,footprint:orientedFootprint(o,{x:2,y:1,w:w-4,h:3})});
  const parts=[body,back];
  if(sofa&&!bench)for(const x of [1,w-4])parts.push(furniturePart(o,p=>{
    p.roundedBox(x,3,3,p.d-4,7,6,wood,1);
    p.line([x+1,5,13],[x+1,p.d-3,13],shadeIso(wood,1.14));
  },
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
    const headboard=()=>{
      p.box(2,1,p.w-4,2,5,11,WOOD);
      p.line([4,2,15],[p.w-5,2,15],'#dab886');
    };
    const nearBoard=p.facing==='up'||p.facing==='left';
    if(!nearBoard)headboard();
    for(const x of [3,p.w-6])for(const y of [3,p.d-6])p.box(x,y,3,3,0,5,'#80674d');
    p.box(2,2,p.w-4,p.d-4,4,3,'#a47c55');
    p.roundedBox(3,3,p.w-6,p.d-6,7,4,'#e4d8bb',2);
    p.roundedBox(5,5,p.w-10,8,11,3,'#f6e9ce',2);
    p.line([8,6,14],[p.w-9,6,14],'#fff3da');
    const blanketY=Math.min(15,p.d/2),blanketDepth=Math.max(4,p.d-blanketY-3);
    p.roundedBox(3,blanketY,p.w-6,blanketDepth,10,3,'#7495af',2);
    p.face([[3,blanketY+1,11],[3,p.d-4,11],[3,p.d-4,7],[3,blanketY+2,7]],'#5f819d');
    p.face([[p.w-3,blanketY+1,11],[p.w-3,p.d-4,11],[p.w-3,p.d-4,7],[p.w-3,blanketY+2,7]],'#5f819d');
    p.front(5,p.d-3,7,p.w-10,4,'#6685a0');
    for(let y=blanketY+4;y<p.d-5;y+=7)p.line([5,y,13],[p.w-5,y,13],'#acc7d0');
    p.line([5,blanketY+1,13],[p.w-5,blanketY+1,13],'#bdd3d7');
    if(nearBoard)headboard();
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
    if(kind!=='cabinet-low')television(p,Math.max(3,p.w/2-11),4,8,Math.min(22,p.w-6));
    else {book(p,4,3,8);cup(p,p.w-8,4,8);}
  },{height:TV_SPRITE_HEIGHT})];
  if(kind==='toybox')return[furniturePart(o,p=>{
    p.box(2,3,p.w-4,p.d-5,0,8,'#c38c5a');p.box(4,4,4,4,8,3,GOODS[2]);p.box(8,6,4,4,8,4,GOODS[0]);
    p.front(4,p.d-2,4,p.w-8,2,'#f0cf8a');
  },{height:16})];
  if(kind==='stairs')return stairParts(o);
  return undefined;
}
