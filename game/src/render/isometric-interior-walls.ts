import { TILE } from '../core/coords';
import type { AreaRuntime } from '../world';
import { T } from '../world/tiles';
import type { C2D } from './draw';
import { makeIsoSprite, shadeIso, type IsoPainter, type ProjectedItem } from './isometric-props';
import { drawSurfaceTile, SURFACES } from './surfaces';

const wall=(tile:number)=>tile===T.WALL||tile===T.WALL_TOP;
const open=(tile:number)=>tile!==T.VOID&&!wall(tile)&&tile!==T.RAIL_FENCE&&tile!==T.RAIL_GUARD;

/** The north/west interior faces stay tall; foreground walls are cut below the seated hip. */
export function interiorWallHeight(area:AreaRuntime,x:number,y:number):number{
  const get=(xx:number,yy:number)=>xx<0||yy<0||xx>=area.width||yy>=area.height?T.VOID:area.ground[yy*area.width+xx];
  if(!wall(get(x,y)))return 0;
  const far=open(get(x+1,y))||open(get(x,y+1)),near=open(get(x-1,y))||open(get(x,y-1));
  if(near)return far?11:7;
  if(far)return 28;
  // Continue the far corner and deep wall backing without tall foreground pillars.
  return x===0||y===0?28:7;
}

function wallSurface(area:AreaRuntime,x:number,y:number):string|undefined{
  const s=area.def.surfaces;
  if(!s||s.cells.length!==area.width*area.height||area.ground[y*area.width+x]!==T.WALL)return undefined;
  const id=s.palette[s.cells[y*area.width+x]-1];
  return SURFACES.find(surface=>surface.id===id&&surface.kind==='wall')?.id;
}

function wallColor(id?:string):string{
  return id==='wall-shop-white'?'#e1e5d8':id==='wall-stripe-green'?'#cfdbc0':id==='wall-wood-panel'?'#d7bd91':'#e4d9bb';
}

/** Saved wallpaper pixels become upright planes; the top cap and logical terrain stay unchanged. */
function wallpaper(p:IsoPainter,id:string,x:number,w:number,height:number,side:boolean,tx:number,ty:number):void{
  const paint={fillStyle:'',fillRect(px:number,py:number,pw:number,ph:number){
    const z=height-(py+ph)*height/TILE,h=ph*height/TILE,color=String(paint.fillStyle);
    p.front(x+px,TILE,z,pw,h,color);
    if(side)p.side(w,px,z,pw,h,shadeIso(color,.8));
  }};
  drawSurfaceTile(paint as unknown as C2D,id,0,0,tx,ty);
}

/** Split wall runs retain real ground footprints, so furniture and people can pass each end. */
export function projectedInteriorWalls(area:AreaRuntime):ProjectedItem[]{
  const parts:ProjectedItem[]=[];
  for(let y=0;y<area.height;y++)for(let x=0;x<area.width;){
    const height=interiorWallHeight(area,x,y);
    if(!height){x++;continue;}
    const first=x,surface=wallSurface(area,x,y),color=wallColor(surface);
    while(x+1<area.width&&interiorWallHeight(area,x+1,y)===height&&wallSurface(area,x+1,y)===surface)x++;
    const w=(x-first+1)*TILE,d=TILE;
    const sprite=makeIsoSprite(w,d,height+2,p=>{
      p.box(0,0,w,d,0,height,color);
      if(surface)for(let u=0;u<w;u+=TILE)wallpaper(p,surface,u,w,height,u===w-TILE,first+u/TILE,y);
      else{
        p.front(0,d,0,w,3,'#a69d7f');p.side(w,0,0,d,3,'#8f917c');
      }
      if(!surface&&height>12){
        p.front(0,d,3,w,5,'#c0b08c');p.side(w,0,3,d,5,'#a6a185');
        p.line([0,d,8],[w,d,8],'#d3c39f');
        for(let u=0;u<w;u+=TILE)p.front(u,d,3,1,5,'#ad9b78');
      }
      p.line([0,d,height],[w,d,height],'#f1ead3');p.line([w,0,height],[w,d,height],'#c8ccb7');
    });
    const worldX=first*TILE,worldY=y*TILE,footprint={x:worldX,y:worldY,w,h:d};
    parts.push({sprite,worldX,worldY,depth:worldX+worldY+w+d,footprint});x++;
  }
  return parts;
}
