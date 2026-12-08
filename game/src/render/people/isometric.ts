import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../../core/appearance';
import { makeCanvas } from '../draw';
import { characterProfile, playerProfile } from './profiles';
import { animalPixels } from './animals';
import { humanPixels, type PersonPixels } from './human';
import { FINE_PERSON_SCALE, PERSON_FRAME_COUNTS, type PersonPose, type PersonSprite } from './types';

export { PERSON_ACTIONS, PERSON_FRAME_COUNTS, PERSON_HEADINGS } from './types';
export type { PersonPose, PersonSprite, PersonAnchors } from './types';
export { characterProfile, playerProfile, hasAuthoredCharacter } from './profiles';

const sprites=new Map<string,PersonSprite>();
const MAX_CACHED_FRAMES=2048;

function cached(key:string,pose:PersonPose,paint:()=>PersonPixels,paintFine?:()=>PersonPixels):PersonSprite{
  const old=sprites.get(key);
  if(old){sprites.delete(key);sprites.set(key,old);return old;}
  const art=paint(),xs=art.pixels.map(p=>p.x),ys=art.pixels.map(p=>p.y);
  const ox=Math.min(...xs)-1,oy=Math.min(...ys)-1;
  const [canvas,c]=makeCanvas(Math.max(...xs)-ox+2,Math.max(...ys)-oy+2);
  for(const pixel of art.pixels){c.fillStyle=pixel.color;c.fillRect(pixel.x-ox,pixel.y-oy,1,1);}
  // 細かい絵は、ふつうの絵と同じ範囲（原点 ox・oy と大きさ）を FINE_PERSON_SCALE 倍の点で埋める。
  let fine:HTMLCanvasElement|undefined;
  if(paintFine){
    const k=FINE_PERSON_SCALE,[fineCanvas,f]=makeCanvas(canvas.width*k,canvas.height*k);
    for(const pixel of paintFine().pixels){f.fillStyle=pixel.color;f.fillRect(pixel.x-ox*k,pixel.y-oy*k,1,1);}
    fine=fineCanvas;
  }
  const sprite:PersonSprite={canvas,ox,oy,anchors:art.anchors,identity:art.identity,action:pose.action,frame:art.frame,fine};
  sprites.set(key,sprite);
  if(sprites.size>MAX_CACHED_FRAMES)sprites.delete(sprites.keys().next().value!);
  return sprite;
}

function normalized(pose:PersonPose):PersonPose{
  const n=pose.gesture==='write'?2:PERSON_FRAME_COUNTS[pose.action];
  return {...pose,frame:Number.isFinite(pose.frame)?((Math.floor(pose.frame)%n)+n)%n:0};
}

export function projectedPlayerSprite(appearance:PlayerAppearance,pose:PersonPose):PersonSprite{
  const normalizedPose=normalized(pose),profile=playerProfile(appearance,pose.stage);
  const key=JSON.stringify(['player',profile,normalizedPose.heading,normalizedPose.action,normalizedPose.frame,normalizedPose.seat,normalizedPose.gesture]);
  return cached(key,normalizedPose,()=>humanPixels(profile,normalizedPose),()=>humanPixels(profile,normalizedPose,FINE_PERSON_SCALE));
}

export function projectedCharacterSprite(spriteId:string,pose:PersonPose):PersonSprite{
  if(spriteId==='player')return projectedPlayerSprite(DEFAULT_APPEARANCE,pose);
  const raw=spriteId.split('@')[0];
  // Saved seated IDs carry their pose even when a caller only asks for an idle NPC.
  const automatic=pose.action==='idle'&&raw.endsWith('-seated')?
    {...pose,action:raw.includes('-reading-')?'reading' as const:'seated' as const}:pose;
  const normalizedPose=normalized(automatic);
  if(raw==='cat')return cached(JSON.stringify(['cat',normalizedPose.heading,normalizedPose.action,normalizedPose.frame]),normalizedPose,()=>animalPixels('cat',normalizedPose));
  const profile=characterProfile(spriteId,pose);
  const key=JSON.stringify(['npc',profile,normalizedPose.heading,normalizedPose.action,normalizedPose.frame,normalizedPose.seat,normalizedPose.gesture]);
  return cached(key,normalizedPose,()=>humanPixels(profile,normalizedPose),()=>humanPixels(profile,normalizedPose,FINE_PERSON_SCALE));
}

export function projectedDogSprite(pose:PersonPose):PersonSprite{
  const normalizedPose=normalized(pose);
  return cached(JSON.stringify(['dog',normalizedPose.heading,normalizedPose.action,normalizedPose.frame]),normalizedPose,()=>animalPixels('dog',normalizedPose));
}
