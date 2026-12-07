import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { feetAtTile, TILE, type Facing } from '../src/core/coords';
import { facingToHeading, projectWorld } from '../src/core/projection';
import type { ObjectDef } from '../src/core/types';
import { FURNITURE } from '../src/render/furniture/catalog';
import { interiorSeatPose, projectedInteriorFurniture } from '../src/render/furniture/isometric';
import { stairHeightAt } from '../src/render/furniture/isometric-stairs';
import { isSolidTile } from '../src/world/runtime';
import { interiorProjectedBounds, projectedInteriorTerrain } from '../src/render/isometric-interior';
import { interiorWallHeight } from '../src/render/isometric-interior-walls';
import { projectedPlayerSprite } from '../src/render/people/isometric';
import { Renderer, type RenderView } from '../src/render/renderer';
import type { Sprite } from '../src/render/sprites';
import { stationScene, stationTrackRow } from '../src/town-train/station-scene';
import { buildWorld } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

type Paint={color:string;x:number;y:number;w:number;h:number};
class Context{
  fillStyle='';imageSmoothingEnabled=false;globalAlpha=1;font='10px sans-serif';textBaseline='top';
  readonly painted:Paint[]=[];
  readonly images:{canvas:Canvas;x:number;y:number}[]=[];
  fillRect(x:number,y:number,w:number,h:number){this.painted.push({color:this.fillStyle,x,y,w,h});}
  fillText(text: string, x: number, y: number) {
    // A full glyph cell keeps fallback lettering in the bounds check without depending on an installed font.
    const size = Math.ceil(Number.parseFloat(this.font.match(/([\d.]+)px/)?.[1] ?? '10'));
    this.fillRect(x, y, [...text].length * size, size);
  }
  getImageData(x: number, y: number, w: number, h: number) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (const rect of this.painted) {
      const left = Math.max(0, Math.ceil(rect.x - x)), right = Math.min(w, Math.ceil(rect.x + rect.w - x));
      const top = Math.max(0, Math.ceil(rect.y - y)), bottom = Math.min(h, Math.ceil(rect.y + rect.h - y));
      for (let yy = top; yy < bottom; yy++) for (let xx = left; xx < right; xx++) data[(yy * w + xx) * 4 + 3] = 255;
    }
    return { data };
  }
  drawImage(canvas:Canvas,x:number,y:number){this.images.push({canvas,x,y});}
  setTransform(){}save(){}restore(){}beginPath(){}rect(){}clip(){}translate(){}scale(){}clearRect(){}
}
class Canvas{
  width=640;height=480;clientWidth=640;clientHeight=480;style:Record<string,string>={};
  readonly context=new Context();getContext(){return this.context;}
}
const painted=(sprite:Sprite)=>(sprite.canvas as unknown as Canvas).context.painted;
const view=(area:RenderView['area'],x=80,y=90):RenderView=>({area,player:{x,y,facing:'down'},
  appearance:DEFAULT_APPEARANCE,moving:false,walkTime:0,dialog:null,instant:true});
const officeKinds=['office-workstation','office-chair','office-sofa','office-server','office-menu-screen','office-meeting-table',
  'office-training-table','office-executive-desk','office-cafeteria-table','office-reception-counter','office-dining-counter',
  'office-digital-directory','office-lift-door','office-lift-exit','office-lift-panel','office-lift-mirror','office-lift-rail','office-partition'];

describe('native isometric interiors',()=>{
  beforeAll(()=>vi.stubGlobal('document',{createElement:()=>new Canvas()}));
  afterAll(()=>{stationScene.reset();vi.unstubAllGlobals();});

  it('paints every authored room furnishing and each saved catalog facing within native-pixel bounds',()=>{
    const world=buildWorld(undefined,{includeHighSchoolPreview:true}),indoor=[...world.areas.values()].filter(a=>a.def.kind==='indoor');
    const objects=indoor.flatMap(a=>a.objects);
    for(const item of FURNITURE)for(const variant of item.variants)objects.push({kind:item.id,catalogId:item.id,x:0,y:0,
      w:variant.w,h:variant.h,facing:variant.facing,solid:item.solid});
    for(const kind of officeKinds)for(const facing of ['down','left','up','right'] as Facing[])objects.push({kind,x:0,y:0,w:3,h:2,solid:true,facing});
    const missing:string[]=[],invalid:{kind:string;style?:string;facing?:string;paint:Paint[]}[]=[],seen=new Set<Sprite>();
    for(const o of objects){
      const parts=projectedInteriorFurniture(o);
      if(!parts){missing.push(o.catalogId??o.kind);continue;}
      for(const part of parts){
        if(seen.has(part.sprite))continue;seen.add(part.sprite);
        const rows=painted(part.sprite);
        expect(rows.length,`${o.kind}/${o.style??''}`).toBeGreaterThan(0);
        const bad=rows.filter(p=>![p.x,p.y,p.w,p.h].every(Number.isInteger)||p.x<0||p.y<0||p.w<=0||p.h<=0||
          p.x+p.w>part.sprite.canvas.width||p.y+p.h>part.sprite.canvas.height);
        if(bad.length)invalid.push({kind:o.kind,style:o.style,facing:o.facing,paint:bad.slice(0,2)});
      }
    }
    expect(indoor.length).toBeGreaterThanOrEqual(70);
    expect([...new Set(missing)]).toEqual([]);
    expect(invalid).toEqual([]);
  });

  it('connects each ascending and descending stair flight to its real portal and keeps its walking lane clear',()=>{
    const world=buildWorld(undefined,{includeHighSchoolPreview:true});
    let count=0;
    for(const area of world.areas.values()) {
      const stairs=area.objects.filter(o=>o.kind==='stairs');
      for(const stair of stairs){
        const portal=area.def.portals.find(p=>p.from.x===stair.x && p.from.y===(stair.facing==='up'?stair.y+stair.h-1:stair.y));
        expect(portal,stair.id).toBeDefined();
        expect(portal!.from.w??1,stair.id).toBe(stair.w);
        expect(stair.h,stair.id).toBeGreaterThanOrEqual(area.def.id.startsWith('home-')?2:3);
        for(let y=stair.y;y<stair.y+stair.h;y++)for(let x=stair.x;x<stair.x+stair.w;x++)
          expect(isSolidTile(area,x,y),stair.id).toBe(false);
        const target=world.areas.get(portal!.to.areaId)!;
        expect(isSolidTile(target,portal!.to.x,portal!.to.y),portal!.id).toBe(false);
        expect(target.portalAt.has(portal!.to.y*target.width+portal!.to.x),portal!.id).toBe(false);
        const up=area.def.id==='home-family-interior' || portal!.id.endsWith('-up') || area.def.id==='university-lobby-interior';
        const near=(stair.y+(stair.facing==='up'?0:stair.h-1))*TILE+8;
        const far=(stair.y+(stair.facing==='up'?stair.h-1:0))*TILE+8;
        const nearZ=stairHeightAt(stair,stair.x*TILE+8,near),farZ=stairHeightAt(stair,stair.x*TILE+8,far);
        expect(up?farZ>nearZ:farZ<nearZ,stair.id).toBe(true);
        expect(up?farZ>0:farZ<0,stair.id).toBe(true);
        expect(projectedInteriorFurniture(stair)!.length,stair.id).toBe(3);
        count++;
      }
    }
    expect(count).toBe(22);
  });

  it('renders home and public stairs as continuous flights without per-block dark outlines',()=>{
    for(const style of ['stairs-up-home','stairs-down-home','stairs-up','stairs-down']){
      for(const facing of ['down','up','left','right'] as Facing[]){
        const home=style.endsWith('-home'),side=facing==='left'||facing==='right';
        const o:ObjectDef={kind:'stairs',x:0,y:0,w:side?(home?2:3):(home?1:2),
          h:side?(home?1:2):(home?2:3),solid:false,facing,style};
        const surface=projectedInteriorFurniture(o)![0];
        const colors=new Set(painted(surface.sprite).map(row=>row.color));
        expect(colors.size,style+'/'+facing).toBeGreaterThan(2);
        // The standard cuboid painter outlines all edges in this dark ink.
        // A continuous stair profile must not reintroduce those block seams.
        expect(colors.has('#39464a'),style+'/'+facing).toBe(false);
      }
    }
  });

  it('preserves ground, portals and authored interaction positions while projecting every interior',()=>{
    const world=buildWorld(undefined,{includeHighSchoolPreview:true}),canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement);
    renderer.resize(633,477,1.25);
    for(const area of world.areas.values()){
      if(area.def.kind!=='indoor')continue;
      const before=JSON.stringify({ground:area.ground,objects:area.objects,portals:area.def.portals,interactions:area.interactions});
      const portal=area.def.portals[0],feet=portal?feetAtTile(portal.from.x,portal.from.y):feetAtTile(3,3);
      renderer.draw({...view(area,feet.x,feet.y),hidePlayer:true},1);
      expect(renderer.stats.projection,area.def.id).toBe('isometric');expect(renderer.stats.indoor).toBe(true);
      const point=renderer.areaToScreen(feet.x,feet.y),back=renderer.screenToArea(point.x,point.y);
      expect(back.x).toBeCloseTo(feet.x);expect(back.y).toBeCloseTo(feet.y);
      expect(JSON.stringify({ground:area.ground,objects:area.objects,portals:area.def.portals,interactions:area.interactions}),area.def.id).toBe(before);
      canvas.context.images.length=0;canvas.context.painted.length=0;
    }
  });

  it('keeps every indoor portal and the upright player head visible at the focused camera edge',()=>{
    const world=buildWorld(undefined,{includeHighSchoolPreview:true}),canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement);
    renderer.resize(391,703,2.75);
    const failures:{area:string;portal:string;foot:{x:number;y:number};head:{x:number;y:number}}[]=[];
    for(const area of world.areas.values()){
      if(area.def.kind!=='indoor')continue;
      for(const portal of area.def.portals){
        const feet=feetAtTile(portal.from.x,portal.from.y);
        renderer.draw({...view(area,feet.x,feet.y),hidePlayer:true},1);
        const foot=renderer.areaToScreen(feet.x,feet.y),head=renderer.areaToScreen(feet.x,feet.y,36);
        if(foot.x<5||foot.x>386||foot.y>703||head.y<0)failures.push({area:area.def.id,portal:portal.id,foot,head});
        canvas.context.images.length=0;canvas.context.painted.length=0;
      }
    }
    expect(failures).toEqual([]);
  });

  it('places the seated hip on the cushion and orders each rotated backrest around its occupant',()=>{
    for(const facing of ['down','right','up','left'] as Facing[]){
      const chair:ObjectDef={kind:'chair-wood',x:4,y:4,w:1,h:1,facing,solid:false,style:'school-seat',layer:'decal'};
      const area=toRuntime({id:`seat-${facing}`,name:'Seat',kind:'indoor',width:10,height:10,
        ground:new Uint8Array(100).fill(T.FLOOR_CLASS),objects:[chair],interactions:[],portals:[]});
      const feet=feetAtTile(4,4),seat=interiorSeatPose(chair,feet.x,feet.y)!;
      expect(seat).toEqual({offsetX:0,offsetY:-6,height:8});
      const player=projectedPlayerSprite(DEFAULT_APPEARANCE,{heading:facingToHeading(facing),action:'seated',frame:0,seat});
      expect(player.anchors.hip).toEqual(projectWorld(seat.offsetX,seat.offsetY,seat.height));
      const canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement);
      renderer.draw({...view(area,feet.x,feet.y),player:{...feet,facing},seated:true},0);
      const images=canvas.context.images.map(p=>p.canvas as unknown as HTMLCanvasElement),parts=projectedInteriorFurniture(chair)!;
      const body=images.indexOf(parts[0].sprite.canvas),back=images.indexOf(parts[1].sprite.canvas),person=images.indexOf(player.canvas);
      expect(body).toBeGreaterThan(-1);expect(person).toBeGreaterThan(body);
      if(facing==='up'||facing==='left')expect(back).toBeGreaterThan(person);
      else expect(back).toBeLessThan(person);
    }
  });

  it('cuts foreground wall heights and keeps mounted windows in front of a long back wall',()=>{
    const ground=new Uint8Array(14*10).fill(T.FLOOR_CLASS);
    for(let y=0;y<10;y++)for(let x=0;x<14;x++)if(x===0||x===13||y===0||y===9)ground[y*14+x]=T.WALL;
    const window:ObjectDef={kind:'window',x:3,y:0,w:3,h:1,solid:false,layer:'decal'};
    const area=toRuntime({id:'wall-test',name:'Walls',kind:'indoor',width:14,height:10,ground,objects:[window],interactions:[],portals:[]});
    expect(interiorWallHeight(area,5,0)).toBe(28);expect(interiorWallHeight(area,0,5)).toBe(28);
    expect(interiorWallHeight(area,5,9)).toBeLessThan(8);expect(interiorWallHeight(area,13,5)).toBeLessThan(8);
    const canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement);renderer.draw({...view(area),hidePlayer:true},0);
    const mounted=projectedInteriorFurniture(window)![0],images=canvas.context.images;
    const windowIndex=images.findIndex(row=>row.canvas===mounted.sprite.canvas as unknown as Canvas);
    expect(windowIndex).toBeGreaterThan(-1);
    // The long wall's near edge must be behind the window even though its X depth ends much later.
    const topWall=images.findIndex(row=>row.x===-19&&row.y===-33);
    expect(topWall).toBeGreaterThan(-1);expect(windowIndex).toBeGreaterThan(topWall);
    const bounds=interiorProjectedBounds(area);
    for(const p of projectedInteriorTerrain(area)){
      const origin=projectWorld(p.worldX,p.worldY);
      expect(origin.x+p.sprite.ox).toBeGreaterThanOrEqual(bounds.x);
      expect(origin.y+p.sprite.oy).toBeGreaterThanOrEqual(bounds.y);
    }
  });

  it('keeps animated office equipment live through the shared sorted pass',()=>{
    const object:ObjectDef={kind:'office-server',x:4,y:4,w:2,h:1,solid:true};
    const area=toRuntime({id:'office-animation',name:'Office',kind:'indoor',width:10,height:10,
      ground:new Uint8Array(100).fill(T.FLOOR_CLASS),objects:[object],interactions:[],portals:[]});
    const canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement),scene={...view(area),hidePlayer:true};
    renderer.draw(scene,0);const initial=canvas.context.images.at(-1)?.canvas;
    canvas.context.images.length=0;renderer.draw(scene,1);const later=canvas.context.images.at(-1)?.canvas;
    expect(later).not.toBe(initial);expect(painted({canvas:later as unknown as HTMLCanvasElement,ox:0,oy:0})).not.toEqual(painted({canvas:initial as unknown as HTMLCanvasElement,ox:0,oy:0}));
  });

  it('keeps saved wallpaper patterns on upright faces without decorating the wall cap as another floor',()=>{
    const area=toRuntime({id:'wallpaper-test',name:'Wallpaper',kind:'indoor',width:4,height:2,
      ground:Uint8Array.from([T.WALL,T.WALL,T.WALL,T.WALL_TOP,T.FLOOR_CLASS,T.FLOOR_CLASS,T.FLOOR_CLASS,T.FLOOR_CLASS]),
      objects:[],interactions:[],portals:[],surfaces:{palette:['wall-stripe-green','wall-wood-panel','wall-shop-white'],
        cells:Uint8Array.from([1,2,3,1,0,0,0,0])}});
    const terrain=projectedInteriorTerrain(area);
    for(const [index,color]of [[0,'#8ca486'],[1,'#c79560'],[2,'#9eaaa5']] as const){
      expect(painted(terrain[index].sprite).some(p=>p.color===color)).toBe(true);
    }
    expect(painted(terrain[3].sprite).some(p=>p.color==='#8ca486')).toBe(false);
    for(const part of terrain)expect(painted(part.sprite).every(p=>p.x>=0&&p.y>=0&&p.x+p.w<=part.sprite.canvas.width&&p.y+p.h<=part.sprite.canvas.height)).toBe(true);
  });

  it('projects both station travel directions and moving doors on the unchanged rail ground',()=>{
    const world=buildWorld(),canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement);
    for(const id of ['station-main-interior','station-neighbor-interior'])for(const heading of ['left','right'] as const){
      const area=world.areas.get(id)!,row=stationTrackRow(id)!;
      for(const doorOpen of [0,1]){
        stationScene.set(id,{trains:[{heading,x:32,doorOpen}],actor:{x:96,y:(row+2)*TILE,facing:'up',walking:false,visible:true}});
        renderer.draw(view(area,96,(row+2)*TILE),1);
        expect(renderer.stats.trains).toHaveLength(1);
        expect(renderer.stats.trains[0]).toMatchObject({areaId:id,heading,doorOpen});
        expect(renderer.stats.trains[0].y+renderer.stats.trains[0].h).toBe((row+1)*TILE);
      }
      stationScene.set(id,null);
    }
  });
});
