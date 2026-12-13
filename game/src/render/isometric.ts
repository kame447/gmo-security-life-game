import { CHUNK_PX, CHUNK_TILES, TILE, feetAtTile, hash2 } from '../core/coords';
import { seasonalBackgroundTreeStyle, seasonalObject, type Season } from './season';
import { isExteriorBuilding, objectGroundFootprint } from '../core/object-geometry';
import { facingToHeading, projectWorld, unprojectWorld, worldVectorToHeading } from '../core/projection';
import type { AreaRuntime } from '../world';
import { isRailGround, isRoad, T } from '../world/tiles';
import { townTrainPaints } from '../town-train/render';
import { stationScene, stationTrackRow, trainHeading } from '../town-train/station-scene';
import { TRAIN_HEIGHT_PX, TRAIN_LENGTH_PX } from '../town-train/car';
import type { TrainFrame } from '../town-train/service';
import { crossingState, getCrossings } from '../town-train/crossings';
import { projectedCrossingGates, projectedTrainParts, drawProjectedCrossingStopLines } from '../town-train/isometric-render';
import { makeCanvas, R, type C2D } from './draw';
import { drawGroundTile } from './ground';
import { facadeDoor, objectSprite, projectedObjectBuilding, type Sprite } from './sprites';
import { projectedPropSprite, type ProjectedItem } from './isometric-props';
import { projectedTraffic } from './isometric-traffic';
import { groundQuad, pixelLine, pixelPolygon } from './isometric-raster';
import { projectedCharacterSprite, projectedPlayerSprite } from './people/isometric';
import { projectedInteriorFurniture } from './furniture/isometric';
import { projectedSchoolOutdoorDecor } from './school-outdoor-decor';
import { stairHeightAt } from './furniture/isometric-stairs';
import { drawInteriorGroundTile, interiorProjectedBounds, projectedInteriorTerrain, seatedInteriorPose } from './isometric-interior';
import type { RenderCamera, Renderer, RenderView } from './renderer';

export interface GroundRect { x: number; y: number; w: number; h: number }
export interface IsometricItem {
  sprite: Sprite; x: number; y: number; depth: number; footprint: GroundRect;
  decal?: boolean; character?: boolean; opacity?: number; highRise?: boolean;
  actorId?: string;
}
interface Chunk { canvas: HTMLCanvasElement; x: number; y: number; water: {x:number;y:number;phase:number}[] }
interface IndexSource { objects: AreaRuntime['objects']; interactions: AreaRuntime['interactions']; ground: AreaRuntime['ground'] }
interface AreaIndex extends IndexSource { items: IsometricItem[]; buckets: Map<string, IsometricItem[]> }
interface IndexWork extends IndexSource { build: Generator<void, AreaIndex>; }
const sameSource = (source: IndexSource, area: AreaRuntime) => source.objects === area.objects && source.interactions === area.interactions && source.ground === area.ground;
const CACHE_LIMIT = 24;

const overlaps = (a: IsometricItem, b: IsometricItem) => a.x < b.x+b.sprite.canvas.width &&
  a.x+a.sprite.canvas.width > b.x && a.y < b.y+b.sprite.canvas.height && a.y+a.sprite.canvas.height > b.y;

/** A long wall must not cover someone already beyond its near edge. */
export function sortIsometricItems(items: readonly IsometricItem[]): IsometricItem[] {
  const sorted = [...items].sort((a,b) => a.depth-b.depth || a.x-b.x);
  // Canvas dimensions are DOM properties. Read each once instead of during every pair comparison.
  const bounds = sorted.map(item => ({ left: item.x, top: item.y,
    right: item.x + item.sprite.canvas.width, bottom: item.y + item.sprite.canvas.height }));
  const edges: number[][] = sorted.map(() => []), indegree = new Uint16Array(sorted.length);
  for (let i=0;i<sorted.length;i++) {
    const screenA = bounds[i], a = sorted[i].footprint;
    for (let j=i+1;j<sorted.length;j++) {
      const screenB = bounds[j];
      if (!(screenA.left < screenB.right && screenA.right > screenB.left &&
            screenA.top < screenB.bottom && screenA.bottom > screenB.top)) continue;
      const b = sorted[j].footprint;
      const before = a.x+a.w <= b.x+0.01 || a.y+a.h <= b.y+0.01;
      const after = b.x+b.w <= a.x+0.01 || b.y+b.h <= a.y+0.01;
      if (before === after) continue;
      const from=before?i:j, to=before?j:i;
      edges[from].push(to); indegree[to]++;
    }
  }
  const out: IsometricItem[] = [], done = new Uint8Array(sorted.length);
  let firstRemaining = 0;
  while (out.length < sorted.length) {
    // Earlier entries are already emitted; preserve the original lowest-index tie break.
    while (done[firstRemaining]) firstRemaining++;
    let index = firstRemaining;
    while (index < sorted.length && (done[index] || indegree[index] !== 0)) index++;
    // Overlapping irregular authored scenery can form a cycle; preserve stable ground depth there.
    if (index === sorted.length) index = firstRemaining;
    done[index] = 1; out.push(sorted[index]);
    for (const next of edges[index]) if (indegree[next]) indegree[next]--;
  }
  return out;
}

function placement(sprite: Sprite, worldX: number, worldY: number, footprint: GroundRect, decal=false): IsometricItem {
  const p=projectWorld(worldX,worldY);
  return { sprite, x:Math.round(p.x)+sprite.ox, y:Math.round(p.y)+sprite.oy,
    depth: footprint.x+footprint.y+footprint.w+footprint.h, footprint, decal };
}

function placedPart(part: ProjectedItem): IsometricItem {
  return { ...placement(part.sprite,part.worldX,part.worldY,part.footprint,part.decal),
    depth:part.depth,character:part.character };
}

type AnimatedSprite = Sprite & { animation?: { frames:readonly HTMLCanvasElement[];frameSeconds:number } };
function spriteCanvas(sprite: Sprite, time: number): HTMLCanvasElement {
  const animation=(sprite as AnimatedSprite).animation;
  if(!animation?.frames.length||animation.frameSeconds<=0)return sprite.canvas;
  return animation.frames[Math.max(0,Math.floor(time/animation.frameSeconds))%animation.frames.length];
}

/** Animation keeps a common anchor even when the native frames have different cropped bounds. */
function animatedSprite(frames: readonly Sprite[], frameSeconds: number): AnimatedSprite {
  const ox=Math.min(...frames.map(s=>s.ox)),oy=Math.min(...frames.map(s=>s.oy));
  const w=Math.max(...frames.map(s=>s.ox+s.canvas.width))-ox,h=Math.max(...frames.map(s=>s.oy+s.canvas.height))-oy;
  const canvases=frames.map(s=>{const[canvas,c]=makeCanvas(w,h);c.drawImage(s.canvas,s.ox-ox,s.oy-oy);return canvas;});
  return{canvas:canvases[0],ox,oy,animation:{frames:canvases,frameSeconds}};
}

function characterGround(x:number,y:number,seat?:{offsetX:number;offsetY:number}):GroundRect{
  const cx=x+(seat?.offsetX??0),cy=y+(seat?.offsetY??0);
  return{x:cx-3,y:cy-3,w:6,h:4};
}

function onGround(sprite: Sprite): Sprite {
  const w=sprite.canvas.width, h=sprite.canvas.height;
  const [canvas,c]=makeCanvas(w+h,Math.ceil((w+h)/2));
  c.setTransform(1,0.5,-1,0.5,h,0); c.drawImage(sprite.canvas,0,0);
  const offset=projectWorld(sprite.ox,sprite.oy);
  return {canvas,ox:Math.round(offset.x)-h,oy:Math.round(offset.y)};
}

/** Shared world projection. Logical maps, saves, pathfinding and train schedules remain ground coordinates. */
export class IsometricRenderer {
  private area?: AreaRuntime;
  private chunks = new Map<string,Chunk>();
  private readonly areaChunks = new Map<AreaRuntime, { ground: Uint8Array; chunks: Map<string, Chunk> }>();
  private readonly fringeChunks = new Map<string,Chunk>();
  private readonly spriteMasks = new WeakMap<HTMLCanvasElement,Uint8ClampedArray>();
  private indices = new WeakMap<AreaRuntime,AreaIndex>();
  private indexWork = new WeakMap<AreaRuntime,IndexWork>();
  private fadeAt: number|null=null;
  private stageId?: string;
  private inactive = true;
  constructor(private readonly canvas: HTMLCanvasElement, private readonly c: C2D) {}
  leave():void { this.inactive = true; }

  private season?: Season;
  /** 季節が変わったら、木の色を変えるため、置き物と背景の区画を描き直す。 */
  setSeason(season?: Season): void {
    if (season === this.season) return;
    this.season = season;
    this.indices = new WeakMap();
    this.indexWork = new WeakMap();
    this.chunks.clear(); this.areaChunks.clear(); this.fringeChunks.clear();
  }

  private setStage(stageId?: string): void {
    if (stageId === this.stageId) return;
    this.stageId = stageId;
    this.indices = new WeakMap();
    this.indexWork = new WeakMap();
  }

  private chunksFor(area: AreaRuntime): Map<string, Chunk> {
    const previous = this.areaChunks.get(area);
    const entry = previous?.ground === area.ground ? previous : { ground: area.ground, chunks: new Map<string, Chunk>() };
    this.areaChunks.delete(area);
    this.areaChunks.set(area, entry);
    // Keep nearby rooms, without retaining terrain for every map in the world.
    while (this.areaChunks.size > 4) this.areaChunks.delete(this.areaChunks.keys().next().value!);
    return entry.chunks;
  }

  prepare(area: AreaRuntime, stageId?: string, budgetMs = 2): boolean {
    if (!Number.isFinite(budgetMs) || budgetMs <= 0) return false;
    this.setStage(stageId);
    const deadline = performance.now() + Math.min(budgetMs, 4);
    let index = this.indices.get(area);
    if (!index || !sameSource(index, area)) {
      const work = this.workFor(area);
      do {
        const result = work.build.next();
        if (result.done) {
          this.indices.set(area, result.value); this.indexWork.delete(area); index = result.value; break;
        }
      } while (performance.now() < deadline);
      if (!index || !sameSource(index, area)) return false;
    }
    const chunks = this.chunksFor(area);
    for (let cy = 0; cy < Math.ceil(area.height / CHUNK_TILES); cy++) for (let cx = 0; cx < Math.ceil(area.width / CHUNK_TILES); cx++) {
      if (chunks.has(`${cx},${cy}`)) continue;
      if (performance.now() >= deadline) return false;
      this.ground(area, cx, cy);
    }
    return true;
  }

  /** Ignore transparent sprite corners and ground shadows when preserving the player's visibility. */
  private coversPlayer(building:IsometricItem,player:IsometricItem):boolean{
    if(!overlaps(building,player))return false;
    const mask=(sprite:Sprite)=>{
      let data=this.spriteMasks.get(sprite.canvas);
      if(!data){data=sprite.canvas.getContext('2d')!.getImageData(0,0,sprite.canvas.width,sprite.canvas.height).data;
        this.spriteMasks.set(sprite.canvas,data);}
      return data;
    };
    const a=mask(building.sprite),b=mask(player.sprite),aw=building.sprite.canvas.width,bw=player.sprite.canvas.width;
    const left=Math.max(building.x,player.x),right=Math.min(building.x+aw,player.x+bw);
    const top=Math.max(building.y,player.y),bottom=Math.min(building.y+building.sprite.canvas.height,player.y+player.sprite.canvas.height);
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
      if(a[((y-building.y)*aw+x-building.x)*4+3]>0&&b[((y-player.y)*bw+x-player.x)*4+3]>=200)return true;
    }
    return false;
  }

  private ground(area: AreaRuntime,cx:number,cy:number): Chunk {
    const chunks=this.chunksFor(area),key=`${cx},${cy}`, cached=chunks.get(key);
    if(cached){chunks.delete(key);chunks.set(key,cached);return cached;}
    const [flat,g]=makeCanvas(CHUNK_PX,CHUNK_PX);
    const indoor=area.def.kind==='indoor';
    const get=(x:number,y:number)=>x<0||y<0||x>=area.width||y>=area.height?(indoor?T.VOID:T.GRASS):area.ground[y*area.width+x];
    const water: Chunk['water'] = [];
    for(let ly=0;ly<CHUNK_TILES;ly++)for(let lx=0;lx<CHUNK_TILES;lx++){
      const tx=cx*CHUNK_TILES+lx,ty=cy*CHUNK_TILES+ly;
      if(tx>=area.width||ty>=area.height)continue;
      let tile=get(tx,ty);
      if(tile===T.FENCE||tile===T.HEDGE||tile===T.RAIL_GUARD)tile=T.GRASS;
      else if(tile===T.RAIL_FENCE)tile=T.PLATFORM;
      if(indoor)drawInteriorGroundTile(g,area,tx,ty,lx*TILE,ly*TILE);
      else drawGroundTile(g,tile,lx*TILE,ly*TILE,tx,ty,(dx,dy)=>get(tx+dx,ty+dy));
      if(tile===T.WATER&&hash2(tx,ty,140)>0.66)water.push({x:tx*TILE+3+Math.floor(hash2(tx,ty,141)*9),y:ty*TILE+4+Math.floor(hash2(tx,ty,142)*8),phase:hash2(tx,ty,143)*Math.PI*2});
    }
    const [canvas,c]=makeCanvas(CHUNK_PX*2,CHUNK_PX);
    c.setTransform(1,0.5,-1,0.5,CHUNK_PX,0);c.drawImage(flat,0,0);
    const p=projectWorld(cx*CHUNK_PX,cy*CHUNK_PX),chunk={canvas,x:p.x-CHUNK_PX,y:p.y,water};
    chunks.set(key,chunk);return chunk;
  }

  /** Distant scenery continues beyond the finite playable map without adding walkable tiles. */
  private fringe(area: AreaRuntime,cx:number,cy:number): Chunk {
    const key=`${cx},${cy}`,cached=this.fringeChunks.get(key);
    if(cached){this.fringeChunks.delete(key);this.fringeChunks.set(key,cached);return cached;}
    const outside=(x:number,y:number)=>x<0||y<0||x>=area.width||y>=area.height;
    const get=(x:number,y:number):number=>{
      const bx=Math.max(0,Math.min(area.width-1,x)),by=Math.max(0,Math.min(area.height-1,y));
      const edge=area.ground[by*area.width+bx];
      if(!outside(x,y))return edge;
      if((x<0||x>=area.width)&&(y<0||y>=area.height))return T.GRASS;
      const exitsX=x<0||x>=area.width;
      // Only streets crossing the border continue outwards. A perimeter pavement must not fill the countryside.
      if(isRoad(edge)||edge===T.SIDEWALK){
        const lane=exitsX?T.LANE_H:T.LANE_V;
        let crossingStreet=false;
        for(let delta=-7;delta<=7;delta++){
          const sx=bx+(exitsX?0:delta),sy=by+(exitsX?delta:0);
          if(sx>=0&&sx<area.width&&sy>=0&&sy<area.height&&area.ground[sy*area.width+sx]===lane){crossingStreet=true;break;}
        }
        return crossingStreet?(edge===T.ZEBRA_H||edge===T.ZEBRA_V?T.ASPHALT:edge):T.GRASS;
      }
      if(edge===T.WATER||edge===T.BANK)return edge;
      if(isRailGround(edge)&&exitsX)return T.RAIL;
      return T.GRASS;
    };
    const [flat,g]=makeCanvas(CHUNK_PX,CHUNK_PX);
    for(let ly=0;ly<CHUNK_TILES;ly++)for(let lx=0;lx<CHUNK_TILES;lx++){
      const tx=cx*CHUNK_TILES+lx,ty=cy*CHUNK_TILES+ly;
      if(outside(tx,ty))drawGroundTile(g,get(tx,ty),lx*TILE,ly*TILE,tx,ty,(dx,dy)=>get(tx+dx,ty+dy));
    }
    const headroom=40,[canvas,c]=makeCanvas(CHUNK_PX*2,CHUNK_PX+headroom);
    c.setTransform(1,0.5,-1,0.5,CHUNK_PX,headroom);c.drawImage(flat,0,0);
    c.setTransform(1,0,0,1,0,0);
    const treeSprite=(style?:string)=>objectSprite({kind:'tree',x:0,y:0,w:1,h:1,solid:false,...(style?{style}:{})});
    for(let diagonal=0;diagonal<CHUNK_TILES*2;diagonal++)for(let lx=2;lx<CHUNK_TILES;lx+=4){
      const ly=diagonal-lx;if(ly<2||ly>=CHUNK_TILES||ly%4!==2)continue;
      const tx=cx*CHUNK_TILES+lx,ty=cy*CHUNK_TILES+ly;
      if(!outside(tx,ty)||get(tx,ty)!==T.GRASS||hash2(tx,ty,913)<0.56)continue;
      const p=projectWorld(lx*TILE+8,ly*TILE+12);
      c.drawImage(treeSprite(seasonalBackgroundTreeStyle(tx,ty,this.season)).canvas,Math.round(p.x)+CHUNK_PX-17,Math.round(p.y)+headroom-38);
    }
    const p=projectWorld(cx*CHUNK_PX,cy*CHUNK_PX),chunk={canvas,x:p.x-CHUNK_PX,y:p.y-headroom,water:[]};
    this.fringeChunks.set(key,chunk);return chunk;
  }

  private terrain(area: AreaRuntime): IsometricItem[] {
    const items:IsometricItem[]=[];
    const get=(x:number,y:number)=>x<0||y<0||x>=area.width||y>=area.height?T.VOID:area.ground[y*area.width+x];
    for(let ty=0;ty<area.height;ty++)for(let tx=0;tx<area.width;tx++){
      const tile=get(tx,ty),segments:[number,number,number,number][]=[];
      if(tile===T.FENCE||tile===T.RAIL_FENCE){
        const vertical=get(tx,ty-1)===tile||get(tx,ty+1)===tile;
        const horizontal=get(tx-1,ty)===tile||get(tx+1,ty)===tile||!vertical;
        if(horizontal)segments.push([0,8,16,8]);if(vertical)segments.push([8,0,8,16]);
      }else if(tile===T.BANK||tile===T.BRIDGE||tile===T.RAIL_GUARD){
        const match=(t:number)=>tile===T.RAIL_GUARD?!(t===T.RAIL_GUARD||t===T.RAIL_FENCE||isRailGround(t)):t===T.WATER;
        if(match(get(tx,ty-1)))segments.push([0,2,16,2]);
        if(match(get(tx,ty+1)))segments.push([0,14,16,14]);
        if(match(get(tx-1,ty)))segments.push([2,0,2,16]);
        if(match(get(tx+1,ty)))segments.push([14,0,14,16]);
      }
      if(!segments.length&&tile!==T.HEDGE)continue;
      const [canvas,c]=makeCanvas(36,40),offset={x:18,y:20};
      const p=(x:number,y:number,z=0)=>{const point=projectWorld(x,y,z);return{x:point.x+offset.x,y:point.y+offset.y};};
      if(tile===T.HEDGE){
        pixelPolygon(c,[p(1,15),p(15,15),p(15,15,11),p(1,15,11)],'#487542');
        pixelPolygon(c,[p(15,1),p(15,15),p(15,15,11),p(15,1,11)],'#375f38');
        pixelPolygon(c,[p(1,1,11),p(15,1,11),p(15,15,11),p(1,15,11)],'#6c984a');
        for(let n=0;n<9;n++){const at=p(2+hash2(tx+n,ty)*12,2+hash2(tx,ty+n)*12,12);R(c,n%2?'#86b663':'#588b44',Math.round(at.x),Math.round(at.y),2,1);}
      }
      for(const [x,y,xx,yy]of segments){
        const metal=tile===T.RAIL_FENCE||tile===T.RAIL_GUARD;
        for(const t of [0.1,0.6]){const px=x+(xx-x)*t,py=y+(yy-y)*t;pixelLine(c,p(px,py),p(px,py,13),'#4e6966');pixelLine(c,p(px+1,py),p(px+1,py,13),'#ced7bf');}
        for(const z of [5,11]){pixelLine(c,p(x,y,z),p(xx,yy,z),metal?'#607975':'#708a78');pixelLine(c,p(x,y,z+1),p(xx,yy,z+1),'#dce3c9');}
      }
      items.push(placement({canvas,ox:-offset.x,oy:-offset.y},tx*TILE,ty*TILE,{x:tx*TILE,y:ty*TILE,w:TILE,h:TILE}));
    }
    return items;
  }

  private index(area:AreaRuntime):AreaIndex{
    const cached=this.indices.get(area);if(cached&&sameSource(cached,area))return cached;
    const work=this.workFor(area);
    let result=work.build.next();
    while(!result.done)result=work.build.next();
    this.indices.set(area,result.value);this.indexWork.delete(area);return result.value;
  }

  private workFor(area: AreaRuntime): IndexWork {
    const previous=this.indexWork.get(area);
    if(previous&&sameSource(previous,area))return previous;
    const work={objects:area.objects,interactions:area.interactions,ground:area.ground,build:this.buildIndex(area)};
    this.indexWork.set(area,work);return work;
  }

  private *buildIndex(area:AreaRuntime):Generator<void,AreaIndex>{
    const items=this.terrain(area);
    yield;
    if(area.def.kind==='indoor')items.push(...projectedInteriorTerrain(area).map(placedPart));
    yield;
    for(const source of area.objects){
      const o=seasonalObject(source,this.season);
      if(area.def.kind==='outdoor'){
        const decoration=projectedSchoolOutdoorDecor(o);
        if(decoration){items.push(placedPart(decoration));continue;}
      }
      if(area.def.kind==='indoor'){
        const parts=projectedInteriorFurniture(o);
        if(parts){items.push(...parts.map(placedPart));yield;continue;}
      }
      yield;
      const ground=objectGroundFootprint(o),footprint={x:ground.x*TILE,y:ground.y*TILE,w:ground.w*TILE,h:ground.h*TILE};
      if(isExteriorBuilding(o)){
        const sprite=projectedObjectBuilding(o,facadeDoor(area,o));
        if(sprite)items.push({...placement(sprite,o.x*TILE,o.y*TILE,footprint),highRise:o.kind==='office'});
      }else{
        const legacy=objectSprite(o);
        if(o.layer==='decal')items.push(placement(onGround(legacy),o.x*TILE,o.y*TILE,footprint,true));
        else{
          const sprite=projectedPropSprite(o,legacy);
          if(sprite)items.push(placement(sprite,o.x*TILE,o.y*TILE,footprint));
          else items.push(placement({canvas:legacy.canvas,ox:legacy.ox-o.w*TILE/2,oy:legacy.oy-o.h*TILE},(o.x+o.w/2)*TILE,(o.y+o.h)*TILE,footprint));
        }
      }
    }
    for(const npc of area.interactions){
      if(npc.kind!=='npc')continue;
      const feet=feetAtTile(npc.x,npc.y),id=npc.sprite??'friend',seated=id.split('@')[0].endsWith('-seated');
      const seat=seated?seatedInteriorPose(area,feet.x,feet.y):undefined;
      const pose={heading:facingToHeading(npc.facing??'down'),action:'idle' as const,frame:0,stage:this.stageId,actorId:npc.id,areaId:area.def.id,seat};
      const first=projectedCharacterSprite(id,pose);
      const sprite=id.includes('-reading-')?animatedSprite([first,projectedCharacterSprite(id,{...pose,frame:1})],.7):first;
      const item=placement(sprite,feet.x,feet.y,characterGround(feet.x,feet.y,seat));item.character=true;item.actorId=npc.id;items.push(item);
      yield;
    }
    const buckets=new Map<string,IsometricItem[]>();
    for(const item of items)for(let cy=Math.floor(item.y/CHUNK_PX);cy<=Math.floor((item.y+item.sprite.canvas.height-1)/CHUNK_PX);cy++)for(let cx=Math.floor(item.x/CHUNK_PX);cx<=Math.floor((item.x+item.sprite.canvas.width-1)/CHUNK_PX);cx++){
      const key=`${cx},${cy}`,list=buckets.get(key)??[];list.push(item);buckets.set(key,list);
    }
    return {items,buckets,objects:area.objects,interactions:area.interactions,ground:area.ground};
  }

  draw(view:RenderView,time:number,zoom:number,stats:Renderer['stats'],stageId?:string,camera?:RenderCamera):void{
    const area=view.area,indoor=area.def.kind==='indoor',profiling=!!stats.timings,start=profiling?performance.now():0,timing=stats.timings;
    if(timing)for(const key of Object.keys(timing) as (keyof typeof timing)[])timing[key]=0;
    let mark=start;
    this.setStage(stageId);
    if(this.area!==area||this.inactive){this.fadeAt=this.area?time:null;if(this.area!==area)this.fringeChunks.clear();this.area=area;this.inactive=false;}
    this.chunks=this.chunksFor(area);
    if(view.instant||stationScene.isFadeSuppressed())this.fadeAt=null;
    const c=this.c,viewW=Math.ceil(this.canvas.width/zoom),viewH=Math.ceil(this.canvas.height/zoom);
    const scene=stationScene.get(area.def.id),actor=scene?.actor,focus=actor??view.player;
    const center=projectWorld(camera?.centerX??focus.x,camera?.centerY??focus.y);
    let camX=Math.round(center.x)-Math.floor(viewW/2),camY=Math.round(center.y)-(camera?Math.floor(viewH/2):Math.floor(viewH*0.58));
    if(indoor&&!camera){
      const bounds=interiorProjectedBounds(area);
      const clamp=(value:number,min:number,size:number,viewport:number)=>size<=viewport?
        Math.floor(min+(size-viewport)/2):Math.max(min,Math.min(min+size-viewport,value));
      camX=clamp(camX,bounds.x,bounds.width,viewW);camY=clamp(camY,bounds.y,bounds.height,viewH);
    }
    Object.assign(stats,{projection:'isometric',zoom,viewW,viewH,camX,camY,indoor,chunksBakedThisFrame:0,chunksDrawn:0,spritesDrawn:0});
    stats.trains.length=0;stats.crossings.length=0;
    const right=camX+viewW,bottom=camY+viewH;
    const visible=(x:number,y:number,w:number,h:number)=>x<right&&x+w>camX&&y<bottom&&y+h>camY;
    c.setTransform(1,0,0,1,0,0);R(c,indoor?'#000000':'#8fbd70',0,0,this.canvas.width,this.canvas.height);
    c.setTransform(zoom,0,0,zoom,-camX*zoom,-camY*zoom);c.imageSmoothingEnabled=false;
    if(timing){const now=performance.now();timing.clearMs=now-mark;mark=now;}
    const corners=[unprojectWorld(camX,camY),unprojectWorld(right,camY),unprojectWorld(right,bottom),unprojectWorld(camX,bottom)];
    const rawMinCX=Math.floor(Math.min(...corners.map(p=>p.x))/CHUNK_PX),rawMaxCX=Math.floor(Math.max(...corners.map(p=>p.x))/CHUNK_PX);
    const rawMinCY=Math.floor(Math.min(...corners.map(p=>p.y))/CHUNK_PX),rawMaxCY=Math.floor(Math.max(...corners.map(p=>p.y))/CHUNK_PX);
    const fringeNeeded=new Set<string>();
    if(!indoor)for(let cy=rawMinCY;cy<=rawMaxCY+1;cy++)for(let cx=rawMinCX;cx<=rawMaxCX+1;cx++){
      if(cx>=0&&cy>=0&&(cx+1)*CHUNK_TILES<=area.width&&(cy+1)*CHUNK_TILES<=area.height)continue;
      const p=projectWorld(cx*CHUNK_PX,cy*CHUNK_PX);if(!visible(p.x-CHUNK_PX,p.y-40,CHUNK_PX*2,CHUNK_PX+40))continue;
      const key=`${cx},${cy}`;fringeNeeded.add(key);
      const before=timing?performance.now():0,baking=!this.fringeChunks.has(key),chunk=this.fringe(area,cx,cy);
      if(timing&&baking)timing.bakeMs+=performance.now()-before;
      c.drawImage(chunk.canvas,chunk.x,chunk.y);
    }
    const fringeLimit=Math.max(CACHE_LIMIT,fringeNeeded.size);
    for(const key of this.fringeChunks.keys())if(this.fringeChunks.size>fringeLimit&&!fringeNeeded.has(key))this.fringeChunks.delete(key);
    const minCX=Math.max(0,rawMinCX), maxCX=Math.min(Math.ceil(area.width/CHUNK_TILES)-1,rawMaxCX);
    const minCY=Math.max(0,rawMinCY), maxCY=Math.min(Math.ceil(area.height/CHUNK_TILES)-1,rawMaxCY);
    const needed=new Set<string>(),visibleChunks:Chunk[]=[];
    for(let cy=minCY;cy<=maxCY;cy++)for(let cx=minCX;cx<=maxCX;cx++){
      const p=projectWorld(cx*CHUNK_PX,cy*CHUNK_PX);if(!visible(p.x-CHUNK_PX,p.y,CHUNK_PX*2,CHUNK_PX))continue;
      const key=`${cx},${cy}`,baking=!this.chunks.has(key);needed.add(key);if(baking)stats.chunksBakedThisFrame++;
      const before=timing&&baking?performance.now():0,chunk=this.ground(area,cx,cy);
      if(timing&&baking)timing.bakeMs+=performance.now()-before;
      c.drawImage(chunk.canvas,chunk.x,chunk.y);stats.chunksDrawn++;visibleChunks.push(chunk);
    }
    const limit=Math.max(CACHE_LIMIT,needed.size);
    for(const key of this.chunks.keys())if(this.chunks.size>limit&&!needed.has(key))this.chunks.delete(key);
    stats.chunksCached=this.chunks.size;
    if(timing){const now=performance.now();timing.groundMs=Math.max(0,now-mark-timing.bakeMs);mark=now;}
    for(const chunk of visibleChunks)for(const point of chunk.water){
      const wave=Math.sin(time*2.1+point.phase);if(wave<0.2)continue;
      pixelLine(c,projectWorld(point.x,point.y),projectWorld(point.x+(wave>0.8?4:2),point.y),wave>0.8?'#def3de':'#9ad7df');
    }
    if(timing){const now=performance.now();timing.waterMs=now-mark;mark=now;}
    const index=this.index(area),items:IsometricItem[]=[],seen=new Set<IsometricItem>();
    for(let cy=Math.floor(camY/CHUNK_PX);cy<=Math.floor(bottom/CHUNK_PX);cy++)for(let cx=Math.floor(camX/CHUNK_PX);cx<=Math.floor(right/CHUNK_PX);cx++)for(const item of index.buckets.get(`${cx},${cy}`)??[]){
      if(item.actorId&&view.hiddenActorIds?.has(item.actorId))continue;
      if(seen.has(item)||!visible(item.x,item.y,item.sprite.canvas.width,item.sprite.canvas.height))continue;seen.add(item);
      if(item.decal){c.drawImage(spriteCanvas(item.sprite,time),item.x,item.y);stats.spritesDrawn++;}else items.push(item);
    }
    const push=(sprite:Sprite,x:number,y:number,footprint:GroundRect,character=false,depth?:number)=>{
      const item=placement(sprite,x,y,footprint);item.character=character;if(depth!==undefined)item.depth=depth;
      if(visible(item.x,item.y,sprite.canvas.width,sprite.canvas.height)){items.push(item);return item;}
    };
    const pushPart=(part:ProjectedItem)=>push(part.sprite,part.worldX,part.worldY,part.footprint,part.character,part.depth);
    if(view.ambientLife){
      for(const item of projectedTraffic(view.ambientLife,{areaId:area.def.id,stage:stageId})){
        if(item.decal){const p=placement(item.sprite,item.worldX,item.worldY,item.footprint,true);c.drawImage(p.sprite.canvas,p.x,p.y);}
        else pushPart(item);
      }
      for(const walker of view.ambientLife.journeys.walkers){
        if(!walker.visible)continue;
        const vector=walker.facingVector,heading=vector?worldVectorToHeading(vector.x,vector.y,facingToHeading(walker.facing)):facingToHeading(walker.facing);
        const walking=walker.frame>0,sprite=projectedCharacterSprite(walker.sprite,{heading,action:walking?'walk':'idle',
          frame:walking?Math.floor((walker.walkTime??0)/.12)%4:0,stage:stageId,actorId:walker.id,areaId:area.def.id});
        push(sprite,walker.x,walker.y,characterGround(walker.x,walker.y),true);
      }
    }
    for(const actor of view.scriptedActors??[]){
      const seat=actor.seated?seatedInteriorPose(area,actor.x,actor.y):undefined;
      const sprite=projectedCharacterSprite(actor.sprite,{heading:facingToHeading(actor.facing),
        action:actor.seated?'seated':actor.moving?'walk':'idle',frame:actor.moving?Math.floor(actor.walkTime/.12)%4:0,
        stage:stageId,actorId:actor.id,areaId:area.def.id,seat});
      push(sprite,actor.x,actor.y,characterGround(actor.x,actor.y,seat),true);
    }
    for(const train of townTrainPaints(area,time)){
      const f=train.frame;
      for(const item of projectedTrainParts(f,train.layout))pushPart(item);
      stats.trains.push({x:f.x,y:f.footY-f.height,w:f.length,h:f.height,areaId:area.def.id,heading:f.heading,doorOpen:0,direction:f.direction});
    }
    const trackRow=stationTrackRow(area.def.id);
    if(trackRow!==null)for(const train of scene?.trains??[]){
      const footY=(trackRow+1)*TILE,heading=trainHeading(train),x=Math.round(train.x);
      const frame:TrainFrame={x,y:footY-TRAIN_HEIGHT_PX,length:TRAIN_LENGTH_PX,height:TRAIN_HEIGHT_PX,footY,heading,
        direction:train.direction??(heading==='right'?'down':'up'),strip:{left:0,right:area.width*TILE,top:trackRow*TILE,bottom:footY}};
      const parts=projectedTrainParts(frame,undefined,train.doorOpen);
      for(const part of parts)pushPart(part);
      if(parts.length)stats.trains.push({x,y:frame.y,w:frame.length,h:frame.height,areaId:area.def.id,heading,doorOpen:train.doorOpen,direction:frame.direction});
    }
    const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    for(const crossing of getCrossings(area)){
      const state=crossingState(area,crossing,time);drawProjectedCrossingStopLines(c,crossing);
      for(const item of projectedCrossingGates(crossing,state,time,reduced))pushPart(item);
      stats.crossings.push({id:crossing.id,left:crossing.left,right:crossing.right,northWaitY:crossing.northWaitY,southWaitY:crossing.southWaitY,northGateY:crossing.northGateY,southGateY:crossing.southGateY,time,state});
    }
    const moving=actor?actor.walking:view.moving,running=!actor&&!view.riding&&!!view.running;
    const seated=!actor&&!!view.seated,seat=seated?seatedInteriorPose(area,focus.x,focus.y):undefined;
    const vector=actor?actor.facingVector:view.visualFacingVector??view.facingVector;
    const fallback=facingToHeading(actor?actor.facing:view.player.facing);
    const heading=vector?worldVectorToHeading(vector.x,vector.y,fallback):fallback;
    const frame=moving?Math.floor((actor?actor.walkTime??0:view.walkTime)/(running?.09:.12))%4:0;
    let playerItem:IsometricItem|undefined;
    // A hidden-player comparison must keep the same building opacity as the visible frame.
    const highRiseInView=!indoor&&items.some(item=>item.highRise);
    if((!view.hidePlayer||highRiseInView)&&(!actor||actor.visible)){
      const sprite=projectedPlayerSprite(view.appearance,{heading,action:seated?'seated':!actor&&view.riding?'ride':moving?running?'run':'walk':'idle',
        frame,stage:stageId,actorId:'player',areaId:area.def.id,seat});
      playerItem=push(sprite,focus.x,focus.y,characterGround(focus.x,focus.y,seat),true);
      if (indoor && playerItem && !seated) {
        const stair=area.objects.find(o=>o.kind==='stairs' && focus.x>=o.x*TILE && focus.x<(o.x+o.w)*TILE
          && focus.y>=o.y*TILE && focus.y<(o.y+o.h)*TILE);
        if (stair) playerItem.y-=Math.round(stairHeightAt(stair,focus.x,focus.y));
      }
    }
    if(timing){const now=performance.now();timing.gatherMs=now-mark;mark=now;}
    const sorted=sortIsometricItems(items);
    if(timing){const now=performance.now();timing.sortMs=now-mark;mark=now;}
    let playerDrawn=false;
    for(const item of sorted){
      if(item===playerItem){playerDrawn=true;if(view.hidePlayer)continue;}
      const obscures=playerDrawn&&item.highRise&&playerItem&&this.coversPlayer(item,playerItem);
      c.globalAlpha=(item.opacity??1)*(obscures?.3:1);
      // 人物は細かいドットの絵があれば、同じ大きさに縮めて描く（拡大表示なので細かい点が見える）。
      const fine=(item.sprite as {fine?:HTMLCanvasElement}).fine,canvas=spriteCanvas(item.sprite,time);
      if(fine&&canvas===item.sprite.canvas)c.drawImage(fine,Math.round(item.x),Math.round(item.y),canvas.width,canvas.height);
      else c.drawImage(canvas,Math.round(item.x),Math.round(item.y));
      stats.spritesDrawn++;
    }c.globalAlpha=1;
    if(timing){const now=performance.now();timing.spritesMs=now-mark;mark=now;}
    for(const portal of area.def.portals){
      // Stair noses and the open stairwell already identify the route; a ground-level
      // portal dot would float through the raised steps or obscure the recessed opening.
      if(indoor&&area.objects.some(o=>o.kind==='stairs'&&portal.from.x>=o.x&&portal.from.x<o.x+o.w
        &&portal.from.y>=o.y&&portal.from.y<o.y+o.h))continue;
      const x=(portal.from.x+(portal.from.w??1)/2)*TILE,y=indoor?portal.from.y*TILE+10:(portal.from.y+1)*TILE+4,p=projectWorld(x,y);
      if(!visible(p.x-4,p.y-7,9,12))continue;
      groundQuad(c,x-3,y-3,6,6,'#526d6a');groundQuad(c,x-2,y-2,4,4,'#fff1bf');
    }
    if(!view.dialog)for(const interaction of area.interactions){
      if(view.hiddenActorIds?.has(interaction.id))continue;
      const feet=feetAtTile(interaction.x,interaction.y);if(Math.hypot(feet.x-view.player.x,feet.y-view.player.y)>3*TILE)continue;
      const p=projectWorld(feet.x,feet.y,interaction.kind==='npc'?39:24),x=Math.round(p.x),y=Math.round(p.y);
      R(c,'#526d6a',x-5,y,10,7);R(c,'#fff1db',x-4,y+1,8,5);R(c,'#526d6a',x-1,y+7,2,2);
      for(const dx of [-2,0,2])R(c,'#526d6a',x+dx,y+3,1,1);
    }
    c.setTransform(1,0,0,1,0,0);
    if(timing){const now=performance.now();timing.markersMs=now-mark;mark=now;}
    const fade=this.fadeAt===null?0:Math.max(0,Math.min(1,1-(time-this.fadeAt)/0.2));stats.fading=fade>0;
    if(fade)R(c,`rgba(0,0,0,${fade})`,0,0,this.canvas.width,this.canvas.height);else this.fadeAt=null;
    if(timing){const now=performance.now();timing.fadeMs=now-mark;timing.totalMs=now-start;}
  }
}
