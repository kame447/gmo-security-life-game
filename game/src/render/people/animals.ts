import type { ViewHeading } from '../../core/projection';
import { PixelArt } from './pixels';
import type { PersonPixels } from './human';
import type { PersonPose, PixelPoint } from './types';

const D=Math.SQRT1_2;
const DIRECTIONS: Readonly<Record<ViewHeading,readonly[number,number]>>={
  n:[0,-1],ne:[D,-D],e:[1,0],se:[D,D],s:[0,1],sw:[-D,D],w:[-1,0],nw:[-D,-D],
};

/** Eight ground headings with separately articulated near and far feet. */
export function animalPixels(kind:'dog'|'cat',pose:PersonPose):PersonPixels{
  const art=new PixelArt(),f=DIRECTIONS[pose.heading],r:readonly[number,number]=[f[1],-f[0]];
  const frame=((Math.floor(pose.frame)%4)+4)%4, moving=['walk','run','dog-walk','ride'].includes(pose.action);
  const phase=moving?[1,0,-1,0][frame]:0,cat=kind==='cat';
  const colors=cat?{edge:'#5a2e1a',fur:'#f2a04e',light:'#ffc278',shade:'#d4702c',chest:'#fbf0e2',nose:'#ec8f8f',eyes:'#2b1a14'}:
    {edge:'#59402e',fur:'#bb8150',light:'#dba675',shade:'#97623e',chest:'#eed0a0',nose:'#47372e',eyes:'#382d29'};
  const p=(across:number,fore:number,z:number):PixelPoint=>({x:Math.round(r[0]*across+f[0]*fore),y:Math.round((r[1]*across+f[1]*fore)/2-z)});
  art.ellipse(0,0,cat?6:8,2,'#3a51422c');
  const legs=[[-2,-3],[2,-3],[-2,3],[2,3]].map(([a,b])=>({a,b,depth:r[1]*a+f[1]*b})).sort((a,b)=>a.depth-b.depth);
  for(const leg of legs){
    const stride=phase*(leg.a*leg.b>0?1:-1)*(pose.action==='run'?2:1);
    const lifted=moving&&((frame===1&&leg.a*leg.b>0)||(frame===3&&leg.a*leg.b<0));
    const top=p(leg.a,leg.b,4),foot=p(leg.a,leg.b+stride,lifted?1:0);
    art.line(top,foot,colors.edge,3);art.line(top,{x:foot.x,y:foot.y-1},leg.depth>0?colors.fur:colors.shade);
    art.line(foot,{x:foot.x+Math.sign(f[0]||1),y:foot.y},cat?colors.chest:colors.edge,2);
  }
  const shape=(a:number,b:number,z:number)=>p(a,b,z);
  const rear=[shape(-2,-4,4),shape(2,-4,4),shape(2,-4,7),shape(-2,-4,7)];
  art.polygon(rear,colors.shade,colors.edge);
  art.polygon([p(-3,-4,7),p(3,-4,7),p(3,4,7),p(-3,4,7)],colors.light,colors.edge);
  const visibleSide=r[1]>=0?1:-1;
  art.polygon([p(visibleSide*3,-4,7),p(visibleSide*3,4,7),p(visibleSide*3,4,3),p(visibleSide*3,-4,3)],visibleSide*r[0]>0?colors.shade:colors.fur,colors.edge);
  art.polygon([p(-3,4,7),p(3,4,7),p(2,4,3),p(-2,4,3)],f[1]>0?colors.chest:colors.shade,colors.edge);
  if(cat){
    for(const fore of [-2,1,3])art.line(p(-2,fore,7),p(2,fore,7),colors.shade);
    art.line(p(visibleSide*3,-2,7),p(visibleSide*3,-1,5),colors.shade);
  }
  const tail=[p(0,-4,5),p(0,-7,8),p(moving&&frame%2?1:-1,-8,cat?12:10)];
  art.line(tail[0],tail[1],colors.edge,3);art.line(tail[1],tail[2],colors.edge,3);
  art.line(tail[0],tail[1],colors.fur);art.line(tail[1],tail[2],cat?colors.chest:colors.light);
  const head=p(0,5,cat?9:10),side=pose.heading.includes('e')?1:pose.heading.includes('w')?-1:0;
  const face=pose.heading==='s'?'front':pose.heading==='n'?'back':pose.heading.includes('s')?'quarter':pose.heading.includes('n')?'rear':'side';
  const q=(x:number,y:number)=>({x:head.x+x,y:head.y+y});
  art.polygon([q(-3,-3),q(2,-3),q(4,-1),q(4,3),q(2,4),q(-3,4),q(-4,1),q(-4,-1)],colors.fur,colors.edge);
  art.line(q(-2,-2),q(1,-2),colors.light,2);
  if(cat){
    art.polygon([q(-4,-1),q(-4,-5),q(-1,-2)],colors.fur,colors.edge);
    art.polygon([q(1,-2),q(4,-5),q(4,0)],colors.fur,colors.edge);
    art.dot(head.x-3,head.y-3,'#f4a6a6');art.dot(head.x+3,head.y-3,'#f4a6a6');
  }else{
    art.polygon([q(-4,0),q(-4,-5),q(-1,-2)],colors.shade,colors.edge);
    art.polygon([q(1,-2),q(3,-5),q(4,1)],colors.light,colors.edge);
  }
  if(face==='front'){
    art.polygon([q(-2,1),q(2,1),q(3,3),q(0,4),q(-3,3)],colors.chest);
    art.dot(head.x-2,head.y,colors.eyes);art.dot(head.x+2,head.y,colors.eyes);
    art.dot(head.x,head.y+2,colors.nose);art.dot(head.x,head.y+3,colors.edge);
  }else if(face==='quarter'||face==='side'){
    art.polygon([q(side,0),q(side*5,1),q(side*5,3),q(side*2,4),q(-side,2)],colors.chest,colors.edge);
    art.dot(head.x+side*2,head.y,colors.eyes);
    if(face==='quarter')art.dot(head.x-side,head.y,colors.eyes);
    art.dot(head.x+side*5,head.y+1,colors.nose);
  }else if(face==='rear')art.dot(head.x+side*4,head.y+1,colors.chest);
  if(cat&&face!=='back'){
    art.dot(head.x,head.y-2,colors.shade);art.dot(head.x-1,head.y-1,colors.shade);
  }
  const collar=p(0,4,6);
  if(!cat){art.line(p(-3,4,6),p(3,4,6),'#477e82',2);art.dot(collar.x,collar.y+1,'#d9c683');}
  return {pixels:art.all(),identity:kind,frame:moving?frame:0,
    anchors:{feet:{x:0,y:0},hip:p(0,0,5),head,collar,leftHand:p(-2,3,0),rightHand:p(2,3,0),leashHand:collar}};
}
