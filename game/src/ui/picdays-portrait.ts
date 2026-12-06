import { APPEARANCE_OPTIONS, type PlayerAppearance } from '../core/appearance';
import { identityHash } from '../phone/picdays-catalog';
import type { C2D } from '../render/draw';
import { drawNpc, npcParts } from '../render/npc-sprite';
import { drawPlayer, palette, PLAYER_H, PLAYER_W } from '../render/player-sprite';

export type Expression = 'smile'|'laugh'|'calm'|'singing';
type Pixel = string | undefined;
type Pixels = Pixel[][];
type NamedSprite = 'friend'|'classmate';
interface PersonDesign {
  key:string; skin:string; shade:string; clothing:string;
  npc?:NamedSprite; appearance:PlayerAppearance;
}
const namedSprites:Readonly<Record<string,NamedSprite>> = {
  haru:'friend', 'ハル':'friend', 'town.park.friend':'friend', 'review-friend':'friend',
  aoi:'classmate', 'アオイ':'classmate', 'school.junior-high.classmate':'classmate',
};

/** Named friends use the original NPC renderer, not an independent SNS face. */
export function personDesign(key:string):PersonDesign {
  const h=identityHash(key),npc=namedSprites[key];
  const appearance:PlayerAppearance={
    silhouette:APPEARANCE_OPTIONS.silhouette[h%2].id,
    hairStyle:APPEARANCE_OPTIONS.hairStyle[(h>>>3)%3].id,
    hairColor:APPEARANCE_OPTIONS.hairColor[(h>>>7)%5].id,
    outfit:APPEARANCE_OPTIONS.outfit[(h>>>12)%3].id,
    outfitColor:APPEARANCE_OPTIONS.outfitColor[(h>>>17)%5].id,
  };
  const colors=npc?npcParts(npc).colors:palette(appearance);
  return {key,npc,appearance,skin:colors.s,shade:colors.S,clothing:colors.c};
}

/** Record the same front-facing drawing calls as the map renderer, including hats. */
function spritePixels(d:PersonDesign,frame:0|1|2):Pixels {
  const pixels:Pixels=Array.from({length:PLAYER_H},()=>Array<Pixel>(PLAYER_W).fill(undefined));
  const context={
    fillStyle:'',
    fillRect(x:number,y:number,w:number,h:number){
      for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++){
        if(pixels[y+dy]&&x+dx>=0&&x+dx<PLAYER_W)pixels[y+dy][x+dx]=this.fillStyle;
      }
    },
  };
  if(d.npc)drawNpc(context as unknown as C2D,d.npc,'down',frame);
  else drawPlayer(context as unknown as C2D,d.appearance,'down',frame);
  return pixels;
}
const HEAD_ROWS=13;
function pixelRows(pixels:Pixels,from:number,to:number):string {
  let result='';
  for(let y=from;y<to;y++){
    const row=pixels[y];
    for(let x=0;x<row.length;){
      const color=row[x];
      let end=x+1;
      while(end<row.length&&row[end]===color)end++;
      if(color)result+='<rect x="'+x+'" y="'+y+'" width="'+(end-x)+'" height="1" fill="'+color+'"/>';
      x=end;
    }
  }
  return result;
}
function sprite(d:PersonDesign,frame:0|1|2,bottom:number):string {
  const pixels=spritePixels(d,frame);
  return '<g shape-rendering="crispEdges" data-game-sprite="'+(d.npc??'player-template')+'">'+
    pixelRows(pixels,HEAD_ROWS,bottom)+
    '<g data-illustrated-face="'+identityHash(d.key)+'">'+pixelRows(pixels,0,HEAD_ROWS)+'</g></g>';
}

/** Keep the original face and canonical outfit in every photo; the scene controls framing and pose. */
export function portrait(d:PersonDesign,x:number,y:number,scale:number,_expression:Expression='smile',_clothing=d.clothing):string {
  return '<g transform="translate('+x+' '+y+') scale('+scale*5.7+') translate('+(-PLAYER_W/2)+' 0)">'+sprite(d,0,22)+'</g>';
}
export function fullPerson(d:PersonDesign,x:number,y:number,scale:number,pose:'stand'|'walk'|'run'='stand',_clothing=d.clothing):string {
  const frame=pose==='stand'?0:pose==='walk'?1:2;
  return '<g transform="translate('+x+' '+y+') scale('+scale*7+') translate('+(-PLAYER_W/2)+' 0)">'+sprite(d,frame,PLAYER_H)+'</g>';
}
