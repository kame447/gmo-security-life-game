import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../core/appearance';
import { facingToHeading, projectWorld, unprojectWorld, type ViewHeading } from '../core/projection';
import { type Facing } from '../core/coords';
import { R, type C2D } from '../render/draw';
import { sortIsometricItems, type IsometricItem } from '../render/isometric';
import { projectedInteriorFurniture } from '../render/furniture/isometric';
import { IsoPainter, makeIsoSprite, projectedPropSprite, type ProjectedItem } from '../render/isometric-props';
import { projectedCharacterSprite, projectedPlayerSprite } from '../render/people/isometric';
import type { PersonAction, PersonPose, PersonSprite } from '../render/people/types';
import { objectSprite, type Sprite } from '../render/sprites';
import type { SceneFrame } from './art';
export type { SceneFrame } from './art';

export const ISO_SCENE_SIZE = { width: 256, height: 160 };
const ORIGIN = { x: 112, y: 32 };
const ROOM = { w: 128, d: 96 };
const INK = '#39464a', CREAM = '#f4eddb';
const artworks = new Map<string, Sprite>();
const CLASSMATES = [0, 1, 2, 4, 5, 8, 9, 10];
type Paint = (p: IsoPainter) => void;
type ShotItem = IsometricItem & { draw(c: C2D): void };

/** A small real ground plane: furniture stays upright and uses the gameplay seat/depth contract. */
class Scene {
  readonly items: ShotItem[] = [];
  readonly plane: IsoPainter;
  constructor(readonly c: C2D, readonly f: SceneFrame, floor: 'wood' | 'class' | 'grass' | 'tatami', wall?: string) {
    R(c, '#d7e2dd', 0, 0, ISO_SCENE_SIZE.width, ISO_SCENE_SIZE.height);
    this.plane = new IsoPainter(c, -ORIGIN.x, -ORIGIN.y);
    const p = this.plane;
    p.box(0, 0, ROOM.w, ROOM.d, -4, 4, '#b7b7a6');
    const tones = { wood: ['#c6a57b', '#cba97c'], class: ['#c3cab9', '#c9cfbd'], grass: ['#8eb76e', '#92bb72'], tatami: ['#b8bd85', '#c0c58c'] }[floor];
    for (let y = 0; y < ROOM.d; y += 16) for (let x = 0; x < ROOM.w; x += 16) {
      p.face([[x,y,0],[x+16,y,0],[x+16,y+16,0],[x,y+16,0]], tones[(x/16+y/16)%2]);
      if (floor === 'wood') p.line([x,y+16,0],[x+16,y+16,0],'#ae906a');
      if (floor === 'class') { p.line([x,y+16,0],[x+16,y+16,0],'#adb5a4'); p.line([x,y,0],[x,y+16,0],'#adb5a4'); }
      if (floor === 'tatami') { p.line([x,y,0],[x,y+16,0],'#6d855d',2); for(let a=3;a<16;a+=3)p.line([x+2,y+a,0],[x+14,y+a,0],'#a6b178'); }
      if (floor === 'grass') { p.dot([x+5,y+5,0],'#a4c881',2); p.dot([x+12,y+10,0],'#7da65f',2); }
    }
    if (wall) {
      p.box(-2, -2, ROOM.w+4, 2, 0, 26, wall);
      p.box(-2, 0, 2, ROOM.d, 0, 26, wall);
      p.line([0,0,3],[ROOM.w,0,3],'#8c8b75',2); p.line([0,0,3],[0,ROOM.d,3],'#8c8b75',2);
      p.box(0, ROOM.d, ROOM.w, 2, 0, 2, '#a7a48d');
      p.box(ROOM.w, 0, 2, ROOM.d+2, 0, 2, '#9a9d8b');
    }
  }
  part(part: ProjectedItem): void {
    const point = projectWorld(part.worldX, part.worldY);
    const x=Math.round(ORIGIN.x+point.x+part.sprite.ox),y=Math.round(ORIGIN.y+point.y+part.sprite.oy);
    this.items.push({ sprite:part.sprite,x,y,footprint:part.footprint,depth:part.decal ? -1e4 : part.depth,
      draw:c=>c.drawImage(part.sprite.canvas,x,y) });
  }
  furniture(kind: string, x: number, y: number, w = 16, d = 16, facing: Facing = 'down'): void {
    const o = { kind, x:x/16, y:y/16, w:w/16, h:d/16, solid:false, facing };
    const parts = projectedInteriorFurniture(o);
    if (parts) { parts.forEach(part => this.part(part)); return; }
    const sprite = projectedPropSprite(o, objectSprite(o));
    if (sprite) this.part({sprite,worldX:x,worldY:y,depth:x+y+w+d,footprint:{x,y,w,h:d}});
  }
  art(key: string, x: number, y: number, w: number, d: number, h: number, paint: Paint, depth = x+y+w+d): void {
    let sprite = artworks.get(key);
    if (!sprite) { sprite = makeIsoSprite(w,d,h,paint); artworks.set(key,sprite); }
    this.part({sprite,worldX:x,worldY:y,depth,footprint:{x,y,w,h:d}});
  }
  person(sprite: PersonSprite, x: number, y: number, z = 0, over?: (c:C2D,x:number,y:number,sprite:PersonSprite)=>void): void {
    const point=projectWorld(x,y,z), sx=Math.round(ORIGIN.x+point.x), sy=Math.round(ORIGIN.y+point.y);
    this.items.push({sprite,x:sx+sprite.ox,y:sy+sprite.oy,footprint:{x:x-4,y:y-4,w:8,h:4},character:true,
      depth:x+y,draw:c=>{c.drawImage(sprite.canvas,sx+sprite.ox,sy+sprite.oy);over?.(c,sx,sy,sprite);}});
  }
  player(x: number, y: number, facing: Facing | ViewHeading, action: PersonAction = 'idle', z=0,
    over?: (c:C2D,x:number,y:number,sprite:PersonSprite)=>void,gesture?:PersonPose['gesture']): void {
    const heading = ['up','down','left','right'].includes(facing) ? facingToHeading(facing as Facing) : facing as ViewHeading;
    const sprite=projectedPlayerSprite(this.f.appearance,{heading,action,frame:Math.floor(this.f.progress*8)%4,
      stage:this.f.stage,actorId:'player',gesture,seat:action==='seated'?{offsetX:0,offsetY:-6,height:8}:undefined});
    this.person(sprite,x,y,z,over);
  }
  npc(id:string,actorId:string,x:number,y:number,facing:Facing|ViewHeading,action:PersonAction='idle',z=0,
    over?: (c:C2D,x:number,y:number,sprite:PersonSprite)=>void,gesture?:PersonPose['gesture']):void {
    const heading = ['up','down','left','right'].includes(facing) ? facingToHeading(facing as Facing) : facing as ViewHeading;
    this.person(projectedCharacterSprite(id,{heading,action,frame:Math.floor(this.f.progress*8)%4,
      actorId,areaId:this.f.stage==='high-school'?'high-school-interior':
        this.f.stage==='university'?'university-interior':'school-classroom-interior',stage:this.f.stage,gesture,
      seat:action==='seated'?{offsetX:0,offsetY:-6,height:8}:undefined}),x,y,z,over);
  }
  finish():void { (sortIsometricItems(this.items) as ShotItem[]).forEach(item=>item.draw(this.c)); }
}

function window(s:Scene,x=16):void {s.furniture('window',x,0,32,4);}
function paper(s:Scene,x:number,y:number,z:number,lines:number):void {
  s.art(`paper-${z}-${lines}`,x,y,11,7,z+2,p=>{
    p.box(0,0,11,7,z,1,CREAM);
    for(let i=0;i<lines;i++)p.line([2,2+i*2,z+1],[8-i,2+i*2,z+1],'#73919b');
  },x+y+12);
}
function schoolChild(s:Scene,x:number,y:number,i:number):void {
  if(s.f.stage==='university'||s.f.stage==='vocational'){
    const people=[['univ-student-girl','university-classmate'],['univ-student','university-circlemate'],['aoi','aoi'],['haru','haru']];
    const person=people[i];if(person)s.npc(person[0],person[1],x,y,'up','seated');return;
  }
  const high=s.f.stage==='high-school';
  const sprite=high?(i%2?'hs-student-girl':'hs-student'):['school-student-short','school-student-bob','school-student-tied'][i%3];
  s.npc(sprite,`${high?'high-school-interior':'school-classroom-interior'}-pupil-${CLASSMATES[i%CLASSMATES.length]}`,x,y,'up','seated');
}
function seat(s:Scene,x:number,y:number):void {s.furniture('chair-wood',x-8,y-14,16,16,'up');}
function stage(s:Scene,label:string,color:string):void {
  s.art(`stage-${label}-${color}`,0,0,128,30,28,p=>{
    p.box(0,0,128,28,0,5,'#a57f59');
    for(const x of [0,112]){p.box(x,0,16,3,5,22,color);for(let n=2;n<16;n+=4)p.line([x+n,3,5],[x+n,3,27],'#c1948a');}
    p.front(29,2,14,70,13,CREAM,INK);p.sign(label,31,2,25,66,'#684653');
  },-100);
}

export function ceremony(c:C2D,f:SceneFrame,label='にゅうがく'):void {
  const s=new Scene(c,f,'wood','#d8ceba');stage(s,label,'#8d5364');
  s.npc(f.stage==='university'?'professor':f.stage==='high-school'?'hs-teacher':'teacher',
    f.stage==='university'?'university-professor':f.stage==='high-school'?'high-school-teacher':'school-teacher',64+(f.shot===0?24*(1-f.progress):0),14,
    f.shot===0?'left':'down',f.shot===0?'walk':'idle',5);
  s.furniture('tdesk',54,19,20,12);
  for(const [row,y] of [54,84].entries())[24,48,84,108].forEach((x,i)=>{
    seat(s,x,y); if(row===1&&i===2)s.player(x,y,'up','seated');else schoolChild(s,x,y,row*4+i);
  });s.finish();
}

export function lesson(c:C2D,f:SceneFrame):void {
  const s=new Scene(c,f,'class','#ded8c3');window(s,8);s.furniture(f.stage==='university'?'screen':'blackboard',54,0,56,4);
  s.furniture('bookshelf',2,19,16,16);
  const writing=f.shot===1;
  const pencil=(c:C2D,x:number,y:number,sprite:PersonSprite)=>{
    const hand=sprite.anchors.prop??sprite.anchors.rightHand;
    R(c,'#966e42',x+hand.x,y+hand.y-3,1,5);R(c,INK,x+hand.x,y+hand.y+2,1,1);
  };
  const teacher=f.stage==='university'?'professor':f.stage==='high-school'?'hs-teacher':'teacher';
  s.npc(teacher,f.stage==='university'?'university-professor':f.stage==='high-school'?'high-school-teacher':'school-teacher',
    72+(f.shot===0?12*f.progress:12),17,f.shot===0?'right':'down',f.shot===0?'walk':'idle');
  s.furniture('tdesk',64,21,24,12);
  for(const [row,y] of [59,87].entries())[24,50,80,108].forEach((x,i)=>{
    s.furniture(f.stage==='university'?'lecture-desk':'sdesk',x-8,y-21,17,13);seat(s,x,y);
    if(row===1&&i===2)s.player(x,y,'up','seated',0,writing?pencil:undefined,writing?'write':undefined);else schoolChild(s,x,y,row*4+i);
  });
  const hand=projectedPlayerSprite(f.appearance,{heading:'ne',action:'seated',frame:0,stage:f.stage,
    gesture:'write',seat:{offsetX:0,offsetY:-6,height:8}}).anchors.rightHand;
  const note=unprojectWorld(hand.x,hand.y+13);
  paper(s,80+note.x-4,87+note.y-1,13,1+f.shot);
  if(f.shot===2)paper(s,48+20*f.progress,71,14,3);
  s.finish();
}

export function office(c:C2D,f:SceneFrame):void {
  const s=new Scene(c,{...f,stage:'work'},'class','#c5d3d2');window(s,8);
  s.furniture('whiteboard',64,0,48,4);s.furniture('plant',2,68);s.furniture('office-desk',18,20,32,20);
  s.furniture('office-desk',75,20,36,20);s.furniture('desk',64,60,32,18);
  s.npc('office-senior','office-mentor',99,81,'left');
  s.player(f.shot===0?36+26*f.progress:62,82,'right',f.shot===0?'walk':'idle');
  if(f.shot>=1)paper(s,f.shot===1?85-16*f.progress:69,65,13,3);
  s.finish();
}

function ball(s:Scene,x:number,y:number,z:number,color:string):void {
  const h=Math.round(z);
  s.art(`ball-${h}-${color}`,x-2,y-2,5,5,h+5,p=>{
    p.face([[0,0,0],[5,0,0],[5,5,0],[0,5,0]],'#49615540');
    p.dot([2,2,h+3],INK,3,5);p.dot([1,2,h+2],INK,5,3);p.dot([2,2,h+2],color,3,3);p.dot([2,2,h+2],CREAM);
  },x+y+2);
}
function pitch(s:Scene):void {
  const p=s.plane;
  for(const y of [10,88])p.line([8,y,0],[120,y,0],CREAM);
  for(const x of [8,64,120])p.line([x,10,0],[x,88,0],CREAM);
  p.line([96,28,0],[96,70,0],CREAM);p.line([96,28,0],[120,28,0],CREAM);p.line([96,70,0],[120,70,0],CREAM);
  s.art('soccer-goal',114,33,10,30,22,p=>{
    for(const y of [0,30])p.box(0,y,2,2,0,21,CREAM);
    p.box(0,0,2,32,20,2,CREAM);
    for(let y=0;y<=30;y+=5)p.line([1,y,0],[1,y,21],'#b1c6a6');
    for(let z=0;z<=20;z+=4)p.line([1,0,z],[1,30,z],'#b1c6a6');
    p.line([1,0,0],[10,0,0],CREAM);p.line([1,30,0],[10,30,0],CREAM);
  });
}
export function soccer(c:C2D,f:SceneFrame):void {
  const s=new Scene(c,{...f,stage:'junior-high'},'grass');pitch(s);
  const playerX=30+(f.shot===0?12*f.progress:12);
  const friendX=f.shot===0?66+12*f.progress:f.shot===1?78+14*f.progress:92;
  s.player(playerX,72,'right',f.shot===0?'run':'idle');s.npc('haru','haru',friendX,49,'right',f.shot<2?'run':'idle');
  if(f.shot===0)ball(s,playerX+7,70,2,CREAM);
  else if(f.shot===1)ball(s,49+46*f.progress,70-21*f.progress,2,CREAM);
  else ball(s,96+21*Math.min(1,f.progress*1.5),49,2,CREAM);
  s.finish();
}
export function basketball(c:C2D,f:SceneFrame):void {
  const s=new Scene(c,{...f,stage:'junior-high'},'wood','#d6c9ad'),p=s.plane;
  p.line([8,86,0],[122,86,0],CREAM);p.line([86,20,0],[86,65,0],CREAM);
  p.line([86,65,0],[120,65,0],CREAM);p.line([120,20,0],[120,65,0],CREAM);
  s.art('basketball-hoop',106,20,16,19,39,q=>{
    q.box(10,5,2,3,0,34,'#788e95');q.side(12,0,26,18,12,CREAM,INK);
    q.side(12,5,29,8,5,'#b16e59');
    q.face([[2,5,26],[12,5,26],[12,13,26],[2,13,26]],'#d78a52',INK);
    for(const y of [6,11])q.line([3,y,25],[7,y,19],CREAM);
  });
  s.npc('haru','haru',32,78,'right');
  const x=50+(f.shot===0?17*f.progress:17);
  const shooting=f.shot===1;
  s.player(x,65,'right',f.shot===0?'run':'idle',shooting?3*Math.sin(Math.PI*f.progress):0,undefined,shooting?'shoot':undefined);
  if(f.shot===0)ball(s,x+7,62,2+9*Math.abs(Math.sin(f.progress*Math.PI*4)),'#dc9c54');
  else if(shooting){
    const held=projectedPlayerSprite(f.appearance,{heading:facingToHeading('right'),action:'idle',frame:0,stage:'junior-high',gesture:'shoot'}).anchors.prop!;
    // Convert the held ball's sprite anchor back to ground coordinates at z=27.
    const startZ=27,startX=x+held.x/2+held.y+startZ,startY=65-held.x/2+held.y+startZ;
    ball(s,startX+(112-startX)*f.progress,startY+(28-startY)*f.progress,startZ+(26-startZ)*f.progress+16*Math.sin(Math.PI*f.progress),'#dc9c54');
  }
  else ball(s,112+3*f.progress,28+12*f.progress,26*(1-Math.min(1,f.progress*1.4)),'#dc9c54');
  s.finish();
}

function easel(s:Scene,x:number,y:number,detail:number,alternate:boolean):void {
  const phase=Math.min(3,Math.floor(detail));
  s.art(`easel-${phase}-${alternate}`,x,y,22,14,35,p=>{
    p.line([3,12,0],[5,6,31],'#8c6845',2);p.line([20,12,0],[18,6,31],'#8c6845',2);p.line([12,0,0],[12,6,35],'#8c6845',2);
    p.front(1,8,15,21,17,CREAM,INK);p.box(0,7,23,3,14,2,'#bc945f');
    if(phase>0)p.front(3,8,22,17,8,'#9ac6d5');
    if(phase>1){p.front(3,8,17,17,5,'#88a878');p.front(alternate?6:16,8,26,3,3,'#e9d584');}
    if(phase>2){p.front(alternate?14:7,8,17,2,9,'#82614d');p.front(alternate?11:4,8,22,8,6,'#5e8d69');}
  });
}
export function drawing(c:C2D,f:SceneFrame):void {
  const s=new Scene(c,f,'class','#dbc8b8');window(s,8);s.furniture('bookshelf',86,1,36,12);
  for(const [i,x]of[29,80].entries()){
    easel(s,x,40,f.shot+f.progress+.2,i===1);s.furniture('table',x-19,56,16,15);
    s.art(`paints-${i}`,x-17,57,12,10,17,p=>{
      p.box(0,0,9,7,13,1,'#edcfaa');p.dot([2,2,15],'#b75d57',2,2);p.dot([6,4,15],'#688fb1',2,2);p.box(9,1,3,3,13,4,'#a6b7ad');
    });
  }
  const painting=f.shot<2;
  const brush=(c:C2D,x:number,y:number,sprite:PersonSprite)=>{
    const grip=sprite.anchors.prop??sprite.anchors.rightHand;
    const stroke=Math.floor(f.progress*4)%2,px=x+grip.x,py=y+grip.y;
    for(let n=0;n<9;n++)R(c,n<7?'#936846':'#75a1ba',px+Math.floor(n/2),py-n-stroke,1,1);
    const hand=sprite.anchors.leftHand;R(c,'#c9a574',x+hand.x-3,y+hand.y,7,3);
    R(c,'#6991b3',x+hand.x-2,y+hand.y,2,1);R(c,'#8da966',x+hand.x+1,y+hand.y+1,2,1);
  };
  s.player(40,painting?64:70,f.shot===2?'right':'up','idle',0,painting?brush:undefined,painting?'paint':undefined);
  s.npc('aoi','aoi',92,painting?64:70,f.shot===2?'left':'up','idle',0,painting?brush:undefined,painting?'paint':undefined);
  s.finish();
}
function instrument(kind:'trumpet'|'clarinet',raised:boolean){return(c:C2D,x:number,y:number,s:PersonSprite)=>{
  const grip=raised?s.anchors.prop??s.anchors.mouth!:s.anchors.rightHand;
  const px=Math.round(x+grip.x),py=Math.round(y+grip.y);
  if(kind==='trumpet'){
    R(c,'#926934',px,py,12,2);R(c,'#e0b862',px+2,py+2,11,2);R(c,'#f3d98c',px+11,py-1,3,6);
    R(c,'#bc8b44',px+3,py+4,6,2);for(const dx of[4,6,8])R(c,'#f3d98c',px+dx,py-1,1,4);
  }else{for(let n=0;n<11;n++){R(c,'#37404b',px+Math.floor(n/3),py+n,2,1);if(n%3===2)R(c,'#d8d9c8',px+Math.floor(n/3),py+n,1,1);}R(c,'#37404b',px+3,py+10,4,2);}
};}
export function music(c:C2D,f:SceneFrame):void {
  const s=new Scene(c,f,'wood','#ccd0dc');window(s,8);s.furniture('bookshelf',90,0,32,12);
  const raised=f.shot===1||(f.shot===2&&f.progress<.35);
  s.npc('teacher','school-teacher',67,27,'down');
  s.player(39,68,'e','idle',0,instrument('trumpet',raised),raised?'trumpet':undefined);
  s.npc('aoi','aoi',92,68,'ne','idle',0,instrument('clarinet',raised),raised?'clarinet':undefined);
  for(const x of[51,78])s.art('music-stand',x,51,13,10,26,p=>{
    p.box(5,3,2,2,0,22,'#6f7c7c');p.box(1,1,11,8,0,1,'#6f7c7c');p.front(0,5,19,14,9,CREAM,INK);
    for(const z of[21,23,25])p.line([2,5,z],[12,5,z],'#7c9199');p.line([7,5,20],[7,5,26],'#a6b2b0');
  });
  s.finish();
  if(raised){const beat=Math.floor(f.progress*6),p=s.plane;for(const x of[45,87]){p.line([x,55,40+beat],[x,55,46+beat],'#78628c');p.dot([x-2,55,40+beat],'#78628c',3,2);}}
}

/** Kept compatible with the graduation timeline as it is integrated from the parallel scene work. */
export function graduation(c:C2D,f:SceneFrame,kind:'junior-high'|'high-school'|'university'|'vocational'):void {
  const frame={...f,stage:kind==='vocational'?'university':kind};
  if(f.shot===0){ceremony(c,frame,'そつぎょう');return;}
  const outdoors=f.shot===2,s=new Scene(c,frame,outdoors?'grass':'wood',outdoors?undefined:'#ddd0b9');
  if(!outdoors){
    stage(s,'そつぎょう','#5b647c');
    s.npc(kind==='university'||kind==='vocational'?'professor':kind==='high-school'?'hs-teacher':'teacher',
      kind==='university'||kind==='vocational'?'university-professor':kind==='high-school'?'high-school-teacher':'school-teacher',85,56,'left');
    s.player(39+24*Math.min(1,f.progress*2),56,'right',f.progress<.5?'walk':'idle');
    paper(s,78-13*Math.max(0,(f.progress-.5)*2),53,16,3);
  }else{
    s.furniture('school-gatepost',25,18,16,16);s.furniture('school-gatepost',98,18,16,16);s.furniture('tree',0,14,20,20);
    s.furniture('tree',106,53,20,20);s.player(65,75,'s');s.npc('aoi','aoi',42,75,'s');s.npc('haru','haru',89,75,'s');paper(s,62,70,13,3);
  }s.finish();
}

export function tripPicture(c:C2D,shot:number,choice:'plan'|'follow',progress:number,appearance:PlayerAppearance=DEFAULT_APPEARANCE):void {
  const f={shot,progress,appearance,stage:'high-school'},s=new Scene(c,f,shot===2?'tatami':'grass',shot===2?'#b5a887':undefined);
  if(shot===0){
    s.art('trip-rail',0,37,128,22,1,p=>{p.face([[0,0,0],[128,0,0],[128,22,0],[0,22,0]],'#747b7a');for(let x=0;x<128;x+=8)p.box(x,1,3,19,0,1,'#9d8567');for(const y of[4,17])p.line([0,y,2],[128,y,2],'#c7cfca',2);});
    s.art('trip-train',8+Math.round(progress*14),38,105,17,29,p=>{
      p.box(0,0,105,17,4,21,'#e4e5d7');p.box(1,1,103,15,25,3,'#cbd1ca');p.front(0,17,9,105,3,'#527f8d');
      for(let x=4;x<100;x+=18){p.front(x,17,14,12,8,'#7baab6',INK);p.front(x+2,17,20,8,1,'#d6ebe7');}
      for(const x of[11,82])p.front(x,17,0,8,5,'#435052');
    });
    s.player(54,80,'up');s.npc('haru','haru',76,80,'up');s.npc('aoi','aoi',32,80,'up');
  }else if(shot===1){
    const tone=choice==='plan'?'#b9bba9':'#c9ab8e';
    s.art(`trip-building-${choice}`,18,0,89,30,39,p=>{
      p.box(0,0,89,28,0,33,tone);p.box(-1,-1,91,30,33,4,'#6a8284');
      for(const x of[9,34,61]){p.front(x,28,13,15,14,'#719aa6',INK);p.front(x+2,28,24,11,1,'#d3e4dc');}
      p.front(34,29,0,15,15,'#5b706f',INK);
      if(choice==='follow')p.box(0,26,89,5,12,3,'#b96e5a');
    });
    for(const [i,x]of[40,65,90].entries()){
      if(i===1)s.player(x+progress*7,66,'right','walk');else s.npc(i===0?'aoi':'haru',i===0?'aoi':'haru',x+progress*7,66,'right','walk');
    }
  }else{
    window(s,20);s.furniture('bed',89,18,24,47);s.furniture('table',40,45,34,22);s.furniture('plant',5,60);
    s.player(59,78,'n');s.npc('aoi','aoi',29,65,'e');s.npc('haru','haru',84,65,'w');paper(s,49,49,12,2);
  }s.finish();
}
