import { TILE, type Facing } from '../../core/coords';
import type { ObjectDef } from '../../core/types';
import { IsoPainter, makeIsoSprite, type GroundRect, type IsoPoint, type ProjectedItem } from '../isometric-props';
import type { Sprite } from '../sprites';

export const INK = '#39464a';
export const WOOD = '#bc9160';
export const CREAM = '#e9e1c9';
export const GOODS = ['#c87959', '#dcb45f', '#719881', '#729bad', '#b17a98'];

/** Furniture is turned on the ground before its upright planes are projected. */
export class FurniturePainter {
  readonly w: number;
  readonly d: number;
  constructor(readonly raw: IsoPainter, readonly width: number, readonly depth: number, readonly facing: Facing = 'down') {
    const side = facing === 'left' || facing === 'right';
    this.w = side ? depth : width; this.d = side ? width : depth;
  }
  transform([x, y, z]: IsoPoint): IsoPoint {
    if (this.facing === 'up') return [this.width - x, this.depth - y, z];
    if (this.facing === 'left') return [this.width - y, x, z];
    if (this.facing === 'right') return [y, this.depth - x, z];
    return [x, y, z];
  }
  footprint(x: number, y: number, w: number, d: number): GroundRect {
    const a = this.transform([x, y, 0]), b = this.transform([x + w, y + d, 0]);
    return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
  }
  box(x: number, y: number, w: number, d: number, z: number, h: number, color: string): void {
    if (w <= 0 || d <= 0 || h <= 0) return;
    const f = this.footprint(x, y, w, d); this.raw.box(f.x, f.y, f.w, f.h, z, h, color);
  }
  face(points: readonly IsoPoint[], color: string, edge?: string): void { this.raw.face(points.map(p => this.transform(p)), color, edge); }
  top(x: number, y: number, w: number, d: number, z: number, color: string, edge?: string): void {
    if (w > 0 && d > 0) this.face([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]], color, edge);
  }
  front(x: number, y: number, z: number, w: number, h: number, color: string, edge?: string): void {
    if ((this.facing === 'down' || this.facing === 'right') && w > 0 && h > 0)
      this.face([[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]], color, edge);
  }
  back(x: number, y: number, z: number, w: number, h: number, color: string, edge?: string): void {
    if ((this.facing === 'up' || this.facing === 'left') && w > 0 && h > 0)
      this.face([[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]], color, edge);
  }
  line(a: IsoPoint, b: IsoPoint, color: string, thickness = 1): void { this.raw.line(this.transform(a), this.transform(b), color, thickness); }
  dot(p: IsoPoint, color: string, w = 1, h = 1): void { this.raw.dot(this.transform(p), color, w, h); }
  sign(text: string, x: number, y: number, z: number, w: number, color: string): void {
    if (this.facing === 'down') this.raw.sign(text, x, y, z, w, color);
  }
}

export interface FurnitureArtPart {
  sprite: Sprite;
  footprint: GroundRect;
  /** A seat cushion is below the occupant even though their footprints overlap. */
  depth?: number;
  decal?: boolean;
}

export function orientedFootprint(o: ObjectDef, f: GroundRect): GroundRect {
  const w=o.w*TILE,d=o.h*TILE;
  if(o.facing==='up')return{x:w-f.x-f.w,y:d-f.y-f.h,w:f.w,h:f.h};
  if(o.facing==='left')return{x:w-f.y-f.h,y:f.x,w:f.h,h:f.w};
  if(o.facing==='right')return{x:f.y,y:d-f.x-f.w,w:f.h,h:f.w};
  return f;
}

export function furniturePart(o: ObjectDef, paint: (p: FurniturePainter) => void,
  options: { height?: number; footprint?: GroundRect; depth?: number; decal?: boolean; facing?: Facing } = {}): FurnitureArtPart {
  const w = o.w * TILE, d = o.h * TILE;
  const sprite = makeIsoSprite(w, d, options.height ?? 40, p => paint(new FurniturePainter(p, w, d, options.facing ?? o.facing ?? 'down')));
  return { sprite, footprint: options.footprint ?? { x: 0, y: 0, w, h: d }, depth: options.depth, decal: options.decal };
}

export function placeFurniture(parts: readonly FurnitureArtPart[], o: ObjectDef): ProjectedItem[] {
  const worldX = o.x * TILE, worldY = o.y * TILE;
  return parts.map(part => {
    const f = part.footprint, footprint = { x: worldX + f.x, y: worldY + f.y, w: f.w, h: f.h };
    return { sprite: part.sprite, worldX, worldY, footprint,
      depth: worldX + worldY + (part.depth ?? f.x + f.y + f.w + f.h), decal: part.decal };
  });
}

export function table(p: FurniturePainter, height = 12, color = WOOD): void {
  const { w, d } = p;
  for (const x of [3, w-5]) for (const y of [3, d-5]) p.box(x,y,2,2,0,height-2,'#756c57');
  p.box(1,1,w-2,d-2,height-2,2,color);
  p.top(3,3,w-6,d-6,height+0.1,color);
}

export function book(p: FurniturePainter, x: number, y: number, z: number, color = '#7898ad', w = 6, d = 8): void {
  p.box(x,y,w,d,z,2,color); p.line([x+1,y+d,z+1],[x+w-1,y+d,z+1],CREAM);
}

export function cup(p: FurniturePainter, x: number, y: number, z: number, color = CREAM): void {
  p.box(x,y,3,3,z,3,color); p.top(x+.5,y+.5,2,2,z+3.1,'#785c42');
  p.line([x+3,y+1,z+1],[x+4,y+1,z+2],color);
}

export function plant(p: FurniturePainter, x = p.w/2, y = p.d/2, z = 0): void {
  p.box(x-4,y-4,8,8,z,6,'#b98460'); p.top(x-3,y-3,6,6,z+6.1,'#66533c');
  p.line([x,y,z+6],[x,y,z+21],'#627743',2);
  for(const [dx,dy,dz] of [[-5,0,13],[3,1,15],[-2,-3,19],[1,3,10]]){
    p.face([[x,y,z+dz-3],[x+dx-3,y+dy,z+dz],[x+dx,y+dy+3,z+dz+2],[x+dx+3,y+dy,z+dz]],'#719353',INK);
    p.line([x,y,z+dz-2],[x+dx,y+dy,z+dz+1],'#a3b56a');
  }
}

export function shelf(p: FurniturePainter, height = 25, kind = 'books', color = WOOD): void {
  const { w, d } = p;
  p.box(1,1,w-2,Math.max(3,d-3),0,height,color);
  p.front(3,d-2,3,w-6,height-5,'#76654e');
  const rows = height > 24 ? [4,12,20] : [4,12];
  for (const z of rows) {
    p.front(2,d-1,z-1,w-4,1,'#e3ba7b');
    for(let x=4, n=0;x<w-5;x+=kind==='books'?3:5,n++){
      const h=kind==='books'?4+(n%3):4;
      p.front(x,d-1,z,kind==='books'?2:3,h,GOODS[(n+z)%GOODS.length]);
      p.front(x,d-1,z+1,kind==='books'?1:3,1,CREAM);
    }
  }
  p.back(3,1,3,w-6,height-6,'#a47c54');
  for(let x=8;x<w-4;x+=8)p.back(x,1,3,1,height-6,'#8c6948');
}

export function monitor(p: FurniturePainter, x: number, y: number, z: number, w = 12, phase = 0): void {
  p.box(x+Math.floor(w/2)-1,y+1,2,4,z,3,'#6c7b7a');
  p.box(x,y,w,2,z+3,9,'#445764');
  p.front(x+1,y+2,z+4,w-2,7,'#7ab0bc');
  p.front(x+2,y+2,z+8,w-4,1,CREAM);
  p.front(x+2,y+2,z+5,Math.max(2,Math.floor((w-4)*(0.4+phase*0.08))),1,'#bad7cb');
  p.back(x+2,y,z+5,w-4,4,'#56696c');
}
