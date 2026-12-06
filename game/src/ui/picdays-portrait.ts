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
  eye:string; white:string; mouth:string; blush:string; hairDark:string;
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
  return {key,npc,appearance,skin:colors.s,shade:colors.S,clothing:colors.c,eye:colors.e,white:colors.w,mouth:colors.m,blush:colors.b,hairDark:colors.d??colors.o};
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
const DETAIL=2;
/**
 * 写真用の細かいドット絵：元の 18×26 ドットを Scale2x（ドット絵向けの拡大）で 2 倍にし、
 * 目（まつ毛・瞳・光）・眉・口・頬・鼻を 2 倍の細かさで描き足す。色と形は元の人物のまま。
 */
function detailedPixels(d:PersonDesign,pixels:Pixels):Pixels {
  const h=pixels.length,w=pixels[0].length,at=(x:number,y:number)=>x<0||y<0||x>=w||y>=h?undefined:pixels[y][x];
  const out:Pixels=Array.from({length:h*DETAIL},()=>Array<Pixel>(w*DETAIL).fill(undefined));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=at(x,y),a=at(x,y-1),b=at(x+1,y),c=at(x-1,y),dd=at(x,y+1);
    out[y*2][x*2]=c===a&&c!==dd&&a!==b&&a!==undefined?a:p;
    out[y*2][x*2+1]=a===b&&a!==c&&b!==dd&&b!==undefined?b:p;
    out[y*2+1][x*2]=dd===c&&dd!==b&&c!==a&&c!==undefined?c:p;
    out[y*2+1][x*2+1]=b===dd&&b!==a&&dd!==c&&dd!==undefined?dd:p;
  }
  const {eye,white,mouth,blush,hairDark}=d,set=(x:number,y:number,color:string|undefined)=>{if(out[y]&&x>=0&&x<w*DETAIL&&color)out[y][x]=color;};
  const skin=(x:number,y:number)=>out[y]?.[x]===d.skin||out[y]?.[x]===d.shade;
  // 目：元の 2×2 の黒目の左上を探し、まつ毛・瞳・光を描く。
  for(let y=0;y<HEAD_ROWS;y++)for(let x=0;x<w;x++){
    if(at(x,y)===white&&at(x-1,y)===eye&&at(x-1,y+1)===eye){
      const ex=(x-1)*2,ey=y*2;
      for(let i=0;i<4;i++)for(let j=0;j<4;j++)set(ex+i,ey+j,undefined);
      const iris='#5a3b2e';
      // 縦長の丸い目：上下の角を落とし、右上に大きめの光を入れる。
      for(const [i,j,c] of [[1,-1,eye],[2,-1,eye],[0,0,eye],[1,0,iris],[2,0,white],[3,0,white],[0,1,eye],[1,1,iris],[2,1,white],[3,1,eye],
        [0,2,eye],[1,2,iris],[2,2,iris],[3,2,eye],[1,3,eye],[2,3,eye]] as const)set(ex+i,ey+j,c);
      if(skin(ex,ey+3))set(ex,ey+3,d.skin);
      if(skin(ex+3,ey+3))set(ex+3,ey+3,d.skin);
      // 眉：目の 3 段上の肌に、髪の濃い色で細く短く引く。
      for(let i=1;i<3;i++)if(skin(ex+i,ey-3))set(ex+i,ey-3,hairDark);
    }
  }
  // 口：元の 2 ドットの口を、にっこりした形に描き直す。
  for(let y=0;y<HEAD_ROWS;y++)for(let x=0;x<w;x++){
    if(at(x,y)===mouth&&at(x+1,y)===mouth&&at(x-1,y)!==mouth){
      const mx=x*2,my=y*2;
      for(let i=0;i<4;i++)for(let j=0;j<2;j++)set(mx+i,my+j,d.skin);
      // 開いて笑った口：上は濃い赤、下は明るい赤。
      for(let i=0;i<4;i++)set(mx+i,my,mouth);
      set(mx+1,my+1,'#ef8d84');set(mx+2,my+1,'#ef8d84');
      // 鼻：口の 2 段上のまん中に小さな影。
      if(skin(mx+1,my-3))set(mx+2,my-3,d.shade);
    }
    if(at(x,y)===blush){const bx=x*2,by=y*2;set(bx,by,d.skin);set(bx+1,by+1,d.skin);}
  }
  return out;
}
function pixelRows(pixels:Pixels,from:number,to:number,unit=1):string {
  let result='';
  for(let y=from;y<to;y++){
    const row=pixels[y];
    for(let x=0;x<row.length;){
      const color=row[x];
      let end=x+1;
      while(end<row.length&&row[end]===color)end++;
      if(color)result+='<rect x="'+x*unit+'" y="'+y*unit+'" width="'+(end-x)*unit+'" height="'+unit+'" fill="'+color+'"/>';
      x=end;
    }
  }
  return result;
}
function sprite(d:PersonDesign,frame:0|1|2,bottom:number):string {
  const pixels=detailedPixels(d,spritePixels(d,frame)),unit=1/DETAIL;
  return '<g shape-rendering="crispEdges" data-game-sprite="'+(d.npc??'player-template')+'">'+
    pixelRows(pixels,HEAD_ROWS*DETAIL,bottom*DETAIL,unit)+
    '<g data-illustrated-face="'+identityHash(d.key)+'">'+pixelRows(pixels,0,HEAD_ROWS*DETAIL,unit)+'</g></g>';
}

/** Keep the original face and canonical outfit in every photo; the scene controls framing and pose. */
export function portrait(d:PersonDesign,x:number,y:number,scale:number,_expression:Expression='smile',_clothing=d.clothing):string {
  return '<g transform="translate('+x+' '+y+') scale('+scale*5.7+') translate('+(-PLAYER_W/2)+' 0)">'+sprite(d,0,22)+'</g>';
}
export function fullPerson(d:PersonDesign,x:number,y:number,scale:number,pose:'stand'|'walk'|'run'='stand',_clothing=d.clothing):string {
  const frame=pose==='stand'?0:pose==='walk'?1:2;
  return '<g transform="translate('+x+' '+y+') scale('+scale*7+') translate('+(-PLAYER_W/2)+' 0)">'+sprite(d,frame,PLAYER_H)+'</g>';
}
