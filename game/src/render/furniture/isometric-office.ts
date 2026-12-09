import type { ObjectDef } from '../../core/types';
import { CREAM, INK, WOOD, book, cup, furniturePart, monitor, table, type FurnitureArtPart, type FurniturePainter } from './isometric-common';
import { seatParts } from './isometric-home';

const kinds=new Set(['office-workstation','office-chair','office-sofa','office-server','office-menu-screen','office-meeting-table',
  'office-training-table','office-executive-desk','office-cafeteria-table','office-reception-counter','office-dining-counter',
  'office-digital-directory','office-lift-door','office-lift-exit','office-lift-panel','office-lift-mirror','office-lift-rail','office-partition','copier','office-usb-drop']);

function screenStand(p:FurniturePainter,kind:string,phase:number):void{
  const w=p.w,d=p.d,face=kind==='office-menu-screen'?d+1:Math.max(5,d/2);
  if(kind!=='office-menu-screen')p.box(w/2-2,face,4,4,0,9,'#677c7c');
  p.box(2,face-2,w-4,2,8,24,'#4f6971');
  p.front(4,face,10,w-8,20,'#cee0cf');
  const scene=Math.floor(phase/2)%3;
  if(kind==='office-menu-screen'){
    p.front(7,face,15,Math.max(7,w-14),10,'#ae926c');p.front(9,face,17,Math.max(3,w-18),6,'#f1e7cb');
    p.front(10,face,18,Math.max(2,(w-18)/2),4,scene===0?'#d4ae72':scene===1?'#b78350':'#d6be86');
    p.front(w-13,face,18,3,3,'#87a46a');
  }else{
    for(let row=0;row<4;row++){
      p.front(6,face,13+row*4,4,2,row===scene?'#739f85':'#a9c1b1');
      p.front(12,face,13+row*4,Math.max(2,w-19),1,'#7c9b94');
    }
  }
  for(let n=0;n<3;n++)p.front(w/2-5+n*4,face,11,2,1,n===scene?'#e3bd72':'#8eaca1');
}

function glazedPartition(p:FurniturePainter):void{
  const {w,d}=p,vertical=d>w,length=vertical?d:w;
  const run=(start:number,span:number,z:number,h:number,color:string)=>vertical
    ?p.box(w/2-1,start,2,span,z,h,color):p.box(start,d/2-1,span,2,z,h,color);
  run(0,length,0,5,'#c5d3cb');run(0,length,30,2,'#8fa6a4');
  for(let start=0;start<length;start+=24){
    const end=Math.min(length,start+24);
    const corners=vertical?[[w/2,start,5],[w/2,end,5],[w/2,end,30],[w/2,start,30]]
      :[[start,d/2,5],[end,d/2,5],[end,d/2,30],[start,d/2,30]];
    p.face(corners as [number,number,number][],'#9fbfc344');
    run(start,2,0,32,'#839b9b');
    if(vertical)p.line([w/2,start+3,26],[w/2,Math.min(end-2,start+14),26],'#dce6da');
    else p.line([start+3,d/2,26],[Math.min(end-2,start+14),d/2,26],'#dce6da');
  }
  run(length-2,2,0,32,'#839b9b');
}

function paint(p:FurniturePainter,o:ObjectDef,phase=0):void{
  const {w,d}=p,kind=o.kind;
  if(kind==='office-usb-drop'){
    // 床に落ちた USB メモリ（本体と金属端子と赤いストラップ）。
    p.box(4,5,7,4,0,2,'#2f4f6e');p.box(11,6,3,2,0,1,'#c8cfd2');p.box(2,6,2,2,0,1,'#d65b4f');
  }else if(kind==='office-workstation'||kind==='office-executive-desk'){
    table(p,12,kind==='office-executive-desk'?WOOD:'#dbded0');
    monitor(p,Math.max(3,w/2-7),2,12,Math.min(15,w-6),phase);
    p.top(Math.max(3,w/2-6),d-6,12,3,12.2,'#8c9e99');book(p,3,3,12,'#e8e5d4',5,7);
    p.box(w-6,d-7,2,3,12,1,'#69817d');
  }else if(kind.includes('table')){
    table(p,12,kind==='office-cafeteria-table'?'#d7c8a3':'#b8a27a');
    for(let x=5;x<w-7;x+=15){
      if(kind==='office-cafeteria-table'){p.top(x,3,10,8,12.1,'#a5a884');cup(p,x+1,4,13);p.box(x+6,5,3,3,12,2,'#c7a35f');}
      else{book(p,x,3,12,'#e3dfc9',7,5);if(d>22)cup(p,x+2,d-7,12,'#a2b6a5');}
    }
  }else if(kind==='office-reception-counter'||kind==='office-dining-counter'){
    p.box(1,1,w-2,d-2,0,14,kind.includes('dining')?'#b9c2af':'#b6a084');p.box(0,0,w,d,14,2,'#e4dcc4');
    p.front(3,d-1,5,w-6,6,'#a7b6a0');
    if(kind.includes('dining'))for(let x=4;x<w-5;x+=9){p.top(x,4,7,6,16.1,'#9b9f7c');p.box(x+2,5,3,3,16,2,'#e7d8b6');}
    else{monitor(p,Math.max(3,w-19),3,16,12);book(p,5,4,16,'#7b969c',10,7);}
  }else if(kind==='office-server'){
    p.box(1,1,w-2,d-2,0,32,'#526b73');p.front(3,d-1,3,w-6,27,'#2d454e');
    for(let z=4,row=0;z<30;z+=5,row++){
      p.front(4,d-1,z,w-8,4,'#687e81',INK);p.front(w-7,d-1,z+1,2,1,row%3===phase%3?'#a8e0a1':'#698f76');
      p.front(6,d-1,z+1,Math.max(2,w-17),1,'#3f5862');
    }
  }else if(kind==='office-menu-screen'||kind==='office-digital-directory')screenStand(p,kind,phase);
  else if(kind==='office-partition'){
    if(o.style==='glass')glazedPartition(p);
    else{
      const vertical=d>w;
      if(vertical){p.box(w/2-2,0,4,d,0,13,'#b4ccc3');p.box(w/2-3,0,6,d,13,1,'#d5e0d0');}
      else{p.box(0,d/2-2,w,4,0,13,'#b4ccc3');p.box(0,d/2-3,w,6,13,1,'#d5e0d0');}
    }
  }else if(kind==='office-lift-door'||kind==='office-lift-exit'){
    const y=d-3,low=kind==='office-lift-exit'||o.facing==='up';
    for(const x of [1,w-4])p.box(x,y,3,3,0,low?10:29,'#a1b5b3');
    if(!low){p.box(1,y,w-2,3,26,3,'#c2d1c8');
      const leaf=Math.max(4,Math.floor((w-10)/2));
      for(const x of [4,w-4-leaf]){p.box(x,y,leaf,1,1,24,'#b6c9c5');p.front(x+2,y+1,6,Math.max(1,leaf-4),15,'#d1ddd1');}
      p.front(w/2-4,y+3,27,8,2,'#577b80');
    }
    p.top(3,y,w-6,3,.1,'#d7d0b0');p.line([3,y,1],[w-3,y,1],'#7a938d');
  }else if(kind==='office-lift-panel'||kind==='office-lift-mirror'){
    const face=d+1;
    p.box(1,face-2,w-2,2,6,22,'#a6bfbc');
    if(kind.endsWith('mirror')){
      p.front(3,face,8,w-6,18,'#a6c9cc',INK);p.front(4,face,23,w-8,2,'#dcebdd');p.front(6,face,13,w-12,1,'#d0e4d5');
    }else{
      p.front(4,face,21,w-8,4,'#476a70');
      for(let row=0;row<4;row++)for(let col=0;col<3;col++)p.front(5+col*6,face,9+row*3,3,2,CREAM,INK);
    }
  }else if(kind==='office-lift-rail'){
    p.line([w/2,1,12],[w/2,d-1,12],'#c9dad1',2);
    for(const y of [3,d-4])p.box(w/2-1,y,3,2,8,5,'#8ba6a4');
  }else if(kind==='copier'){
    p.box(1,1,w-2,d-2,0,16,'#d0dbcf');p.box(2,1,w-4,d-3,16,3,'#657d7c');p.top(4,3,w-8,d-7,19.1,'#adc5c1');
    p.front(3,d-1,3,w-6,4,'#798b82');p.front(4,d-1,4,w-8,1,CREAM);p.box(w-7,d-6,4,3,17,2,'#8caeaa');
  }
}

export function officeFurniture(o:ObjectDef):FurnitureArtPart[]|undefined{
  if(!kinds.has(o.kind))return undefined;
  if(o.kind==='office-chair')return seatParts(o,'#79949e');
  if(o.kind==='office-sofa')return seatParts(o,'#7f9b8f',true);
  const animated=['office-workstation','office-server','office-menu-screen','office-digital-directory'].includes(o.kind);
  const w=o.w*16,d=o.h*16;
  // The old orthographic rectangles include the wall behind these fixtures.
  // Only their visible front plane participates in the isometric depth sort.
  const footprint=o.kind==='office-lift-door'||o.kind==='office-lift-exit'?{x:0,y:d-3,w,h:3}
    :['office-menu-screen','office-lift-panel','office-lift-mirror'].includes(o.kind)?{x:0,y:d,w,h:2}
    :o.kind==='office-partition'?(d>w?{x:w/2-3,y:0,w:6,h:d}:{x:0,y:d/2-3,w,h:6}):undefined;
  const options={height:38,footprint};
  const part=furniturePart(o,p=>paint(p,o),options);
  if(animated){
    const frames=Array.from({length:6},(_,phase)=>furniturePart(o,p=>paint(p,o,phase),options).sprite.canvas);
    const sprite={...part.sprite,canvas:frames[0],animation:{frames,frameSeconds:.5}};
    return[{...part,sprite}];
  }
  return[part];
}
