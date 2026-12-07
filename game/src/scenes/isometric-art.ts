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
  constructor(readonly c: C2D, readonly f: SceneFrame, floor: 'wood' | 'class' | 'grass' | 'tatami', wall?: string, backdrop?: (c: C2D) => void) {
    R(c, '#d7e2dd', 0, 0, ISO_SCENE_SIZE.width, ISO_SCENE_SIZE.height);
    backdrop?.(c);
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

/** Clock and notices on the back wall so rooms do not read as empty boxes. */
function wallClock(s:Scene,x:number):void {
  s.art('wall-clock',x,-2,10,2,26,p=>{p.front(0,2,14,10,10,'#f8f3e3',INK);p.line([5,2,19],[5,2,22],INK);p.line([5,2,19],[7,2,19],INK);},-200);
}
function notices(s:Scene,x:number,colors:readonly string[]):void {
  s.art(`notices-${colors.join('')}`,x,-2,colors.length*11,2,26,p=>{
    p.front(0,2,8,colors.length*11,14,'#b48c5c',INK);
    colors.forEach((color,i)=>{p.front(i*11+2,2,10,8,10,color);p.line([i*11+3,2,17],[i*11+8,2,17],'#7c8d93');p.line([i*11+3,2,14],[i*11+7,2,14],'#7c8d93');});
  },-200);
}
/** Red-and-white ceremony curtain along the left wall. */
function kohaku(s:Scene):void {
  s.art('kohaku',0,30,2,66,26,p=>{for(let y=0;y<66;y+=6)p.side(2,y,0,6,22,(y/6)%2?'#f6f1e6':'#c8574a');p.side(2,0,22,66,3,'#7a5a3c');},-200);
}
function flowers(s:Scene,x:number,y:number,z:number):void {
  s.art(`flowers-${z}`,x,y,8,8,z+14,p=>{
    p.box(2,2,4,4,z,5,'#d8d2c4');
    for(const [dx,dy,dz,color]of[[1,3,7,'#d65b66'],[5,2,8,'#f1c75a'],[3,5,9,'#e88aa2'],[4,1,10,'#d65b66'],[2,4,11,'#f6f1e6']] as const)p.dot([dx,dy,z+dz],color,2,2);
    p.line([4,4,z+5],[4,4,z+8],'#5e8d69');
  });
}
function sakura(s:Scene,x:number,y:number):void {
  s.art('sakura',x,y,22,22,42,p=>{
    p.box(10,10,3,3,0,18,'#7a5a3c');
    // Stack octagonal slices into a rounded canopy, lighter towards the top.
    const tones=['#e2a9b8','#e8b3c1','#eebdca','#f2c6d1','#f6d2db','#f9dde4'];
    for(let z=16;z<=36;z+=2){
      const r=10*Math.sqrt(Math.max(0,1-((z-25)/11)**2)),k=r*0.41;
      p.face([[11-r,11-k,z],[11-k,11-r,z],[11+k,11-r,z],[11+r,11-k,z],[11+r,11+k,z],[11+k,11+r,z],[11-k,11+r,z],[11-r,11+k,z]],tones[Math.min(5,Math.floor((z-16)/4))]);
    }
    for(const [dx,dy,dz]of[[6,8,30],[14,6,33],[9,15,27],[16,14,29],[4,12,24]] as const)p.dot([dx,dy,dz],'#fdf0f3',2,1);
  });
}
/** Plain daytime sky for school grounds; trips add the far town on top. */
function sky(c:C2D):void {
  ['#a7cde0','#b3d4e2','#c0dbe3','#cde2e3','#d8e8e2'].forEach((color,i)=>R(c,color,0,i*12,ISO_SCENE_SIZE.width,12));
  for(const [x,y,w] of [[30,12,24],[170,8,30]] as const){R(c,'#f4f8f5',x,y,w,4);R(c,'#f4f8f5',x+4,y-3,w-10,3);}
  for(let x=0;x<ISO_SCENE_SIZE.width;x++){const top=Math.round(58+6*Math.sin(x/23)+3*Math.sin(x/7));R(c,'#9fc09f',x,top,1,ISO_SCENE_SIZE.height-top);}
}

export function ceremony(c:C2D,f:SceneFrame,label='にゅうがく'):void {
  const s=new Scene(c,f,'wood','#d8ceba');stage(s,label,'#8d5364');kohaku(s);flowers(s,104,8,5);flowers(s,16,8,5);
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
  s.furniture('bookshelf',2,19,16,16);wallClock(s,42);notices(s,112,['#f4eddb','#e8c9a8']);s.furniture('plant',112,22);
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
  s.furniture('whiteboard',64,0,48,4);s.furniture('plant',2,80);s.furniture('office-desk',18,20,32,20);
  s.furniture('office-desk',75,20,36,20);s.furniture('desk',64,60,32,18);
  wallClock(s,42);notices(s,112,['#f4eddb','#cfe0e8']);s.furniture('copier',2,30,14,14);s.furniture('bookshelf',2,48,14,20);
  s.npc('office-colleague','office-colleague',34,46,'up','seated');s.npc('office-worker','office-worker',92,46,'up','seated');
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
  const s=new Scene(c,{...f,stage:'junior-high'},'grass',undefined,sky);pitch(s);
  s.art('pitch-fence',0,-4,128,2,14,p=>{for(let x=0;x<=128;x+=8)p.box(x,0,1,1,0,12,'#8c9a9a');for(const z of[4,8,12])p.line([0,1,z],[128,1,z],'#a4b2b2');},-300);
  s.furniture('tree',0,0,20,20);s.furniture('bench',56,-2,24,6);
  s.npc('school-student-short','school-classroom-interior-pupil-4',62,2,'down','seated');s.npc('school-student-bob','school-classroom-interior-pupil-5',74,2,'down','seated');
  s.npc('school-teacher','school-teacher',88,4,'down');
  for(const [x,y]of[[20,30],[34,30],[48,30]] as const)s.art('cone',x,y,4,4,6,p=>{p.box(1,1,3,3,0,2,'#e07a3e');p.box(1.5,1.5,2,2,2,3,'#e07a3e');p.dot([2,2,4],CREAM);});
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
  s.art('scoreboard',40,-2,30,2,26,p=>{p.front(0,2,8,30,14,'#2f3a3d',INK);p.front(3,2,12,9,7,'#e2c046');p.front(18,2,12,9,7,'#e2c046');p.line([14,2,15],[16,2,15],'#e2c046');},-200);
  wallClock(s,80);
  s.furniture('bench',2,40,8,32,'right');s.npc('aoi','aoi',8,52,'right','seated');
  s.npc('school-student-tied','school-classroom-interior-pupil-8',8,64,'right','seated');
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
  notices(s,48,['#9ac6d5','#e9d584','#88a878']);s.furniture('plant',2,80);
  s.art('still-life',56,20,12,10,22,p=>{p.box(0,0,12,10,0,12,'#cdb79a');p.box(3,3,4,4,12,6,'#c8574a');p.box(7,4,3,3,12,4,'#e9d584');});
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
  const s=new Scene(c,f,'wood','#ccd0dc');window(s,8);s.furniture('bookshelf',90,0,32,12);wallClock(s,44);
  s.art('piano',2,20,14,34,26,p=>{p.box(0,0,14,34,0,22,'#2f3438');p.box(10,1,6,32,10,2,'#f6f1e6');for(let y=3;y<33;y+=3)p.dot([13,y,12],'#2f3438',1,1);});
  s.npc('school-student-bob','school-classroom-interior-pupil-9',22,84,'ne');s.npc('school-student-short','school-classroom-interior-pupil-10',112,84,'nw');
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
  const outdoors=f.shot===2,s=new Scene(c,frame,outdoors?'grass':'wood',outdoors?undefined:'#ddd0b9',outdoors?sky:undefined);
  if(!outdoors){
    stage(s,'そつぎょう','#5b647c');kohaku(s);flowers(s,104,8,5);flowers(s,16,8,5);
    s.npc(kind==='university'||kind==='vocational'?'professor':kind==='high-school'?'hs-teacher':'teacher',
      kind==='university'||kind==='vocational'?'university-professor':kind==='high-school'?'high-school-teacher':'school-teacher',85,56,'left');
    s.player(39+24*Math.min(1,f.progress*2),56,'right',f.progress<.5?'walk':'idle');
    paper(s,78-13*Math.max(0,(f.progress-.5)*2),53,16,3);
  }else{
    ground(s,40,0,p=>{p.face([[0,0,0],[56,0,0],[56,96,0],[0,96,0]],'#d8cdb2');});
    s.furniture('school-gatepost',25,18,16,16);s.furniture('school-gatepost',98,18,16,16);sakura(s,0,14);sakura(s,106,53);sakura(s,4,60);
    standSign(s,'graduation',30,0,'そつぎょう',62);
    for(let i=0;i<6;i++){const t=(f.progress+i/6)%1;s.plane.dot([10+i*19+6*Math.sin(t*6),20+t*70,30*(1-t)],'#f2c3cf',2,1);}s.player(65,75,'s');s.npc('aoi','aoi',42,75,'s');s.npc('haru','haru',89,75,'s');paper(s,62,70,13,3);
  }s.finish();
}

/** Morning sky and far hills behind the outdoor trip shots; the ground plane covers the lower half. */
function tripSky(c:C2D):void {
  const bands=['#9cc6dc','#a9cfe0','#b7d7e2','#c6dee3','#d3e5e2'];
  bands.forEach((color,i)=>R(c,color,0,i*12,ISO_SCENE_SIZE.width,12));
  for(const [x,y,w] of [[22,10,26],[150,18,34],[206,7,20]] as const){
    R(c,'#f4f8f5',x,y,w,4);R(c,'#f4f8f5',x+4,y-3,w-10,3);R(c,'#dfeaea',x+2,y+4,w-4,1);
  }
  const hill=(color:string,base:number,peaks:readonly (readonly [number,number])[])=>{
    for(let x=0;x<ISO_SCENE_SIZE.width;x++){
      const top=Math.min(...peaks.map(([px,h])=>base-h+Math.abs(x-px)*0.45));
      R(c,color,x,Math.round(top),1,ISO_SCENE_SIZE.height-Math.round(top));
    }
  };
  hill('#a9c3b4',62,[[40,20],[120,14],[226,24]]);
  // A five-storey pagoda on the far hill marks the old town without copying a real temple.
  for(let i=0;i<5;i++){R(c,'#6f7f86',196-6+i,30+i*5,13-i*2,2);R(c,'#8a8f8a',198+i/2,32+i*5,9-i,3);}
  R(c,'#6f7f86',201,25,1,5);
  hill('#8fb39b',72,[[90,16],[170,12]]);
}
/** Ground surfaces are painted with the floor, so they never sort above people standing on them. */
function ground(s:Scene,x:number,y:number,paint:Paint):void {
  const at=projectWorld(x,y);paint(new IsoPainter(s.c,-ORIGIN.x-at.x,-ORIGIN.y-at.y));
}
function bag(s:Scene,x:number,y:number,color:string):void {
  s.art(`trip-bag-${color}`,x,y,8,5,8,p=>{p.box(0,0,8,5,0,6,color);p.line([2,2,6],[2,2,8],INK);p.line([6,2,6],[6,2,8],INK);p.line([2,2,8],[6,2,8],INK);});
}
function standSign(s:Scene,key:string,x:number,y:number,label:string,w:number):void {
  s.art(`trip-sign-${key}`,x,y,w,3,32,p=>{
    for(const px of[3,w-5])p.box(px,1,2,2,0,18,'#5b6466');
    p.front(0,3,16,w,13,'#f4f1e6',INK);p.front(0,3,29,w,2,'#3f7f95');p.sign(label,2,3,27,w-4,'#39464a');
  });
}
function tripLamp(s:Scene,x:number,y:number):void {
  s.art('trip-lamp',x,y,4,4,34,p=>{p.box(1,1,2,2,0,28,'#5b6466');p.box(0,0,4,4,28,5,'#f2e6b6');p.box(0,0,4,4,33,1,'#5b6466');});
}

export function tripPicture(c:C2D,shot:number,choice:'plan'|'follow',progress:number,appearance:PlayerAppearance=DEFAULT_APPEARANCE):void {
  const f={shot,progress,appearance,stage:'high-school'};
  if(shot===0){
    const s=new Scene(c,f,'grass',undefined,tripSky);
    ground(s,0,50,p=>{
      p.box(0,0,128,46,0,4,'#c9c5b8');
      for(let x=0;x<128;x+=16)p.line([x,0,4],[x,46,4],'#b8b4a6');
      p.line([0,1,4],[128,1,4],'#f2f0e6');p.line([0,5,4],[128,5,4],'#e2c046',2);
    });
    ground(s,0,26,p=>{
      p.face([[0,0,0],[128,0,0],[128,24,0],[0,24,0]],'#7c7f78');
      for(let x=0;x<128;x+=6)p.box(x,2,3,20,0,1,'#8e7a62');
      for(const y of[6,18])p.line([0,y,2],[128,y,2],'#cfd6d2',2);
    });
    s.art('trip-train',0,28,128,18,30,p=>{
      p.box(0,0,128,18,4,22,'#eceee4');p.box(1,1,126,16,26,3,'#c3cbc6');
      p.front(0,18,9,128,3,'#3f7f95');p.front(0,18,12,128,1,'#e1a344');
      for(let x=6;x<124;x+=20){
        if((x/20|0)%3===1){p.front(x,18,5,10,17,'#9aa7a5',INK);p.line([x+5,18,5],[x+5,18,22],INK);continue;}
        p.front(x,18,15,14,8,'#7fb2c0',INK);p.front(x+2,18,21,10,1,'#e4f2ef');
      }
      for(const x of[10,96])p.front(x,18,0,10,5,'#3f4a4c');
    },-300);
    standSign(s,'station',90,56,'えき',24);
    s.furniture('bench',8,60,24,10);s.furniture('vending',112,74,14,12);tripLamp(s,60,58);
    bag(s,14,74,'#d26a4e');bag(s,24,76,'#4f7fb5');
    s.npc('hs-teacher','high-school-teacher',100,70,'left');
    s.npc('hs-student','high-school-interior-pupil-4',84,86,'up');s.npc('hs-student-girl','high-school-interior-pupil-5',22,90,'up');
    s.player(54,80,'up');s.npc('haru','haru',70,82,'up');s.npc('aoi','aoi',38,82,'up');
    s.finish();
  }else if(shot===1&&choice==='plan'){
    const s=new Scene(c,f,'grass',undefined,tripSky);
    ground(s,44,30,p=>{p.face([[0,0,0],[30,0,0],[30,66,0],[0,66,0]],'#d8cdb2');
      for(let y=4;y<66;y+=8)for(let x=(y/8%2)*5+2;x<28;x+=10)p.box(x,y,6,4,0,1,'#c4b796');});
    s.art('trip-museum',20,0,80,28,48,p=>{
      p.box(0,0,80,26,0,4,'#b3ab98');
      p.box(2,2,76,22,4,24,'#efe9d8');
      for(const x of[2,20,38,58,76])p.front(x,24,4,2,24,'#7a5a3c');
      for(const x of[8,62])p.front(x,24,12,10,9,'#87b1bb',INK);
      p.front(30,24,4,20,16,'#6e5139',INK);p.line([40,24,4],[40,24,20],'#4c3828');
      // A low hip roof of dark tiles with a lighter ridge.
      p.face([[-4,-3,28],[84,-3,28],[72,10,40],[8,10,40]],'#56626b',INK);
      p.face([[-4,29,28],[84,29,28],[72,14,40],[8,14,40]],'#5f6c75',INK);
      for(let x=0;x<80;x+=6)p.line([x,29,28],[x*0.8+8,14,40],'#4a555d');
      p.face([[84,-3,28],[84,29,28],[72,14,40],[72,10,40]],'#48535b',INK);
      p.box(8,10,64,4,40,2,'#3e484f');
    });
    s.furniture('tree',0,6,20,20);s.furniture('tree',106,10,20,20);s.furniture('tree',104,70,20,20);
    standSign(s,'museum',0,34,'しりょうかん',70);s.furniture('flowerbed',4,40,24,10);s.furniture('bench',90,48,24,10);tripLamp(s,80,34);
    const y=82-progress*30;
    s.npc('aoi','aoi',46,y+6,'up','walk');s.player(58,y,'up','walk');s.npc('haru','haru',70,y+6,'up','walk');
    s.finish();
  }else if(shot===1){
    const s=new Scene(c,f,'grass',undefined,tripSky);
    ground(s,0,30,p=>{p.face([[0,0,0],[128,0,0],[128,40,0],[0,40,0]],'#cbbfa6');
      for(let x=0;x<128;x+=8)for(let y=0;y<40;y+=8)p.box(x+((y/8)%2)*4,y,7,7,0,1,(x+y)%16?'#c3b69b':'#d3c8b0');});
    ground(s,0,72,p=>{p.face([[0,0,0],[128,0,0],[128,24,0],[0,24,0]],'#6fa6bf');
      for(let x=4;x<128;x+=14)p.line([x,8+(x%3)*4,0],[x+6,8+(x%3)*4,0],'#a9d3e0');
      p.box(0,-2,128,2,0,2,'#9d9a8c');});
    const shop=(key:string,x:number,label:string,wall:string,awning:string,goods:string)=>s.art(`trip-shop-${key}`,x,0,40,30,44,p=>{
      p.box(0,0,40,26,0,34,wall);p.box(-1,-1,42,28,34,4,'#5c4a3c');
      p.front(4,26,0,32,16,'#6e5139',INK);p.front(6,26,2,28,10,goods);
      for(let i=0;i<4;i++)p.face([[i*10,26,22],[i*10+10,26,22],[i*10+10,31,17],[i*10,31,17]],i%2?'#f4eddb':awning,INK);
      p.front(6,26,22,28,12,'#f8f3e3',INK);p.sign(label,7,26,32,26,'#5a3b2e');
      for(const lx of[2,36]){p.box(lx,27,3,3,13,4,'#d2533f');p.dot([lx+1,30,15],'#f3c35a');}
    });
    shop('sweets',6,'おかし','#e7dcc4','#c8574a','#e8b16a');
    shop('store',62,'みせ','#e2e3d2','#3f7f95','#9cc08c');
    s.furniture('plant',50,32);bag(s,104,40,'#d26a4e');
    for(const [i,x]of[30,50,70].entries()){
      const px=x+progress*16;
      if(i===1)s.player(px,54,'right','walk');else s.npc(i===0?'aoi':'haru',i===0?'aoi':'haru',px,i===0?62:68,'right','walk');
    }
    s.finish();
  }else{
    const s=new Scene(c,f,'tatami','#c9b991');
    // Shoji screens on the back wall and a hanging scroll in the alcove.
    s.art('trip-shoji',56,-2,56,2,26,p=>{
      p.front(0,2,2,56,22,'#7a5a3c');
      for(let x=2;x<54;x+=13)p.front(x,2,4,11,18,'#f6f1df');
      for(let x=2;x<54;x+=13)for(let z=8;z<22;z+=5)p.line([x,2,z],[x+11,2,z],'#c9b991');
      for(let x=7;x<54;x+=13)p.line([x,2,4],[x,2,22],'#c9b991');
    },-200);
    s.art('trip-alcove',0,4,2,26,26,p=>{
      p.side(2,0,0,26,24,'#a89670');p.side(2,4,6,10,16,'#f4eddb','#5a3b2e');
      for(let z=9;z<20;z+=3)p.line([2,6,z],[2,12,z],'#6b7f8c');
      p.side(2,0,0,26,3,'#7a5a3c');
    },-200);
    const futon=(x:number,y:number,cover:string)=>s.art(`trip-futon-${cover}`,x,y,22,40,6,p=>{
      p.box(0,0,22,40,0,2,'#f3efe2');p.box(1,10,20,29,2,2,cover);
      for(let yy=14;yy<38;yy+=6)p.line([1,yy,4],[21,yy,4],'#ffffff');
      p.box(4,2,14,6,2,3,'#fbf8ee');
    });
    futon(80,26,'#6d8fb8');futon(104,26,'#c27a6a');futon(56,40,'#7aa37a');
    s.art('trip-lowtable',20,40,28,20,14,p=>{
      for(const [x,y]of[[2,2],[24,2],[2,16],[24,16]])p.box(x,y,2,2,0,7,'#6e5139');
      p.box(0,0,28,20,7,3,'#8a6545');
      for(const [x,y]of[[6,5],[18,13],[8,14]])p.box(x,y,3,3,10,3,'#e8e4d6');
      p.box(13,4,8,6,10,1,'#f4eddb');p.dot([15,6,11],'#c8574a',2,1);p.dot([18,8,11],'#e8b16a',2,1);
    });
    s.furniture('lamp',4,80);bag(s,110,82,'#4f7fb5');bag(s,6,34,'#d26a4e');
    s.player(64,84,'n');s.npc('aoi','aoi',30,70,'e');s.npc('haru','haru',96,74,'w');
    s.finish();
    // The commemorative photo: a brief camera flash near the end of the shot.
    if(progress>0.72&&progress<0.86){c.save();c.globalAlpha=1-(progress-0.72)/0.14;R(c,'#ffffff',0,0,ISO_SCENE_SIZE.width,ISO_SCENE_SIZE.height);c.restore();}
  }
}
