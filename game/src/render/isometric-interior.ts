import { TILE } from '../core/coords';
import type { ObjectDef } from '../core/types';
import type { AreaRuntime } from '../world';
import { T } from '../world/tiles';
import { R, type C2D } from './draw';
import { ALIGHTING_SIGN_TEXT, BOARDING_SIGN_TEXT } from './boarding-sign';
import { drawGroundTile } from './ground';
import { interiorSeatPose, projectedInteriorFurniture, type InteriorSeatPose } from './furniture/isometric';
import { makeIsoSprite, type ProjectedItem } from './isometric-props';
import { projectedInteriorWalls } from './isometric-interior-walls';
import { drawSurfaceTile, SURFACES } from './surfaces';

const wall=(tile:number)=>tile===T.WALL||tile===T.WALL_TOP;

/** Bounds include upright wall/furniture headroom, not only the floor diamond. */
export function interiorProjectedBounds(area:Pick<AreaRuntime,'width'|'height'>):{x:number;y:number;width:number;height:number}{
  const w=area.width*TILE,d=area.height*TILE,headroom=48;
  return{x:-d-4,y:-headroom,width:w+d+8,height:(w+d)/2+headroom+4};
}

const SIGN_OVERHANG=10;

/** Only the horizontal floor texture is sheared into the ground plane. */
export function drawInteriorGroundTile(c:C2D,area:AreaRuntime,tx:number,ty:number,px:number,py:number):void{
  const at=(x:number,y:number)=>x<0||y<0||x>=area.width||y>=area.height?T.VOID:area.ground[y*area.width+x];
  const tile=at(tx,ty);
  if(tile===T.VOID){R(c,'#000000',px,py,TILE,TILE);return;}
  if(wall(tile)){R(c,'#b9b299',px,py,TILE,TILE);return;}
  const flatten=(t:number)=>t===T.TICKET_GATE?T.FLOOR_CLASS:
    t===T.RAIL_FENCE||t===T.BOARDING_SIGN||t===T.ALIGHTING_SIGN?T.PLATFORM:t;
  // Upright signs replace the flat-map board that neighbouring floor tiles would otherwise paint.
  drawGroundTile(c,flatten(tile),px,py,tx,ty,(dx,dy)=>{const t=at(tx+dx,ty+dy);return t===T.BOARDING_SIGN||t===T.ALIGHTING_SIGN?T.PLATFORM:t;});
  const surfaces=area.def.surfaces;
  if(!surfaces||surfaces.cells.length!==area.width*area.height)return;
  const id=surfaces.palette[surfaces.cells[ty*area.width+tx]-1],surface=SURFACES.find(s=>s.id===id);
  if(surface?.kind==='floor'&&([T.FLOOR_WOOD,T.FLOOR_CLASS,T.FLOOR_TATAMI,T.MAT] as number[]).includes(tile))drawSurfaceTile(c,id,px,py,tx,ty);
}

/** Upright walls, threshold frames and station equipment share the object sorting pass. */
export function projectedInteriorTerrain(area:AreaRuntime):ProjectedItem[]{
  const parts=projectedInteriorWalls(area);
  for(let y=0;y<area.height;y++)for(let x=0;x<area.width;x++){
    const tile=area.ground[y*area.width+x];
    if(tile!==T.TICKET_GATE&&tile!==T.BOARDING_SIGN&&tile!==T.ALIGHTING_SIGN)continue;
    // The platform signs are wider than their tile so the dot font stays legible, as on the flat map (#111).
    const sign=tile!==T.TICKET_GATE,inset=sign?SIGN_OVERHANG:0;
    const sprite=makeIsoSprite(TILE+inset*2,TILE,sign?34:27,p=>{
      if(!sign){
        for(const xx of [1,12])p.box(xx,1,3,13,0,11,'#8ca99c');
        p.face([[2,3,12],[4,3,12],[4,7,12],[2,7,12]],'#4d8a79');
        p.front(5,9,4,6,5,'#799e9e');p.line([5,9,9],[11,9,9],'#d2ddd1');
      }else{
        const w=TILE+inset*2,frame=tile===T.BOARDING_SIGN?'#3f7f95':'#a0793c';
        for(const xx of [4,w-6])p.box(xx,6,2,2,0,18,'#6a7b78');
        p.box(0,5,w,3,17,15,frame);
        p.front(1,8,18,w-2,13,'#f6f0dc');
        p.sign(tile===T.BOARDING_SIGN?BOARDING_SIGN_TEXT:ALIGHTING_SIGN_TEXT,2,8,29,w-4,'#1f2a33');
      }
    });
    const worldX=x*TILE-inset,worldY=y*TILE;
    parts.push({sprite,worldX,worldY,depth:x*TILE+worldY+TILE*2,footprint:{x:x*TILE,y:worldY,w:TILE,h:TILE}});
  }
  for(const portal of area.def.portals){
    const {x,y}=portal.from;
    const existing=area.objects.some(o=>x>=o.x&&y>=o.y&&x<o.x+o.w&&y<o.y+o.h&&
      (o.kind==='stairs'||o.kind==='school-door'||o.kind==='office-lift-door'||o.kind==='office-lift-exit'));
    if(existing)continue;
    const edge=y===0?'down':x===0?'right':x>=area.width-1?'left':y>=area.height-1?'up':undefined;
    if(!edge)continue;
    const door:ObjectDef={kind:'school-door',x,y,w:portal.from.w??1,h:1,solid:false,facing:edge};
    parts.push(...projectedInteriorFurniture(door)??[]);
  }
  return parts;
}

export function seatedInteriorPose(area:AreaRuntime,x:number,y:number):InteriorSeatPose|undefined{
  const seat=area.objects.find(o=>x>=o.x*TILE&&x<(o.x+o.w)*TILE&&y>=o.y*TILE&&y<(o.y+o.h)*TILE&&interiorSeatPose(o,x,y));
  return seat?interiorSeatPose(seat,x,y):undefined;
}
