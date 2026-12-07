import { TILE } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import type { ProjectedItem } from '../isometric-props';
import { placeFurniture, type FurnitureArtPart } from './isometric-common';
import { homeFurniture } from './isometric-home';
import { schoolFurniture } from './isometric-school';
import { shopFurniture } from './isometric-shops';
import { officeFurniture } from './isometric-office';
import { campusFurniture } from './isometric-campus';
import { highSchoolFurniture } from './isometric-high-school';

const cache=new Map<string,readonly FurnitureArtPart[]>();

/** Native upright furniture planes. x/y/w/h remain the saved tile coordinates. */
export function projectedInteriorFurniture(o:ObjectDef):readonly ProjectedItem[]|undefined{
  const kind=o.catalogId??o.kind,key=JSON.stringify([kind,o.kind,o.w,o.h,o.facing??'down',o.style??'']);
  let parts=cache.get(key);
  if(!parts){
    parts=highSchoolFurniture(o)??campusFurniture(o)??officeFurniture(o)??schoolFurniture(o,kind)??shopFurniture(o,kind)??homeFurniture(o,kind);
    if(!parts)return undefined;
    cache.set(key,parts);
  }
  return placeFurniture(parts,o);
}

export interface InteriorSeatPose { offsetX:number;offsetY:number;height:number }
const seats=new Set(['chair-wood','office-chair','cafe-chair','sofa','sofa-2seat','sofa-3seat','office-sofa','cafe-sofa','bench','pharmacy-bench','izakaya-zabuton']);

/** Keep saved actor feet fixed while locating their hip on the actual cushion. */
export function interiorSeatPose(o:ObjectDef,feetX:number,feetY:number):InteriorSeatPose|undefined{
  if(!seats.has(o.catalogId??o.kind))return undefined;
  const x=o.x*TILE,y=o.y*TILE,w=o.w*TILE,d=o.h*TILE;
  const side=o.facing==='left'||o.facing==='right';
  const centerX=side?x+w/2:Math.max(x+8,Math.min(x+w-8,feetX));
  const centerY=side?Math.max(y+8,Math.min(y+d-8,feetY-6)):y+d/2;
  return{offsetX:centerX-feetX,offsetY:centerY-feetY,height:(o.catalogId??o.kind)==='izakaya-zabuton'?2:8};
}
