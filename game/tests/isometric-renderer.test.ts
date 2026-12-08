import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { feetAtTile } from '../src/core/coords';
import { facingToHeading, projectWorld, screenVectorToWorld, unprojectWorld } from '../src/core/projection';
import { Renderer, type RenderView } from '../src/render/renderer';
import { sortIsometricItems, type IsometricItem } from '../src/render/isometric';
import { facadeDoor, projectedObjectBuilding } from '../src/render/sprites';
import { buildWorld } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';
import { projectedCharacterSprite } from '../src/render/people/isometric';
import { characterSprite } from '../src/render/sprites';

class Context {
  fillStyle=''; imageSmoothingEnabled=false; globalAlpha=1;
  readonly images:{canvas:Canvas;x:number;y:number;alpha:number}[]=[];
  readonly rectangles:{x:number;y:number;w:number;h:number;alpha:number}[]=[];
  fillRect(x:number,y:number,w:number,h:number){
    const alpha=this.fillStyle.startsWith('rgba')?Number(this.fillStyle.split(',')[3]?.replace(')','')):1;
    this.rectangles.push({x,y,w,h,alpha:Math.round(alpha*255)});
  }
  clearRect(){}fillText(){}setTransform(){}save(){}restore(){}beginPath(){}rect(){}clip(){}translate(){}scale(){}
  drawImage(canvas:Canvas,x:number,y:number){this.images.push({canvas,x,y,alpha:this.globalAlpha});}
  getImageData(x:number,y:number,w:number,h:number){
    const data=new Uint8ClampedArray(w*h*4);
    for(const p of this.rectangles){
      const left=Math.max(0,Math.ceil(p.x-x)),right=Math.min(w,Math.ceil(p.x+p.w-x));
      const top=Math.max(0,Math.ceil(p.y-y)),bottom=Math.min(h,Math.ceil(p.y+p.h-y));
      for(let row=top;row<bottom;row++)for(let col=left;col<right;col++)data[(row*w+col)*4+3]=p.alpha;
    }
    return{data};
  }
}
class Canvas {
  width=640;height=480;clientWidth=640;clientHeight=480;style:Record<string,string>={};
  readonly context=new Context();getContext(){return this.context;}
}

function view():RenderView{
  return {area:toRuntime({id:'isometric-test',name:'Town',kind:'outdoor',width:128,height:96,
    ground:new Uint8Array(128*96).fill(T.GRASS),objects:[],interactions:[],portals:[]}),
    player:{x:800,y:700,facing:'down'},appearance:DEFAULT_APPEARANCE,moving:false,walkTime:0,dialog:null,hidePlayer:true,instant:true};
}

function room(id: string) {
  return toRuntime({ id, name: id, kind: 'indoor', width: 16, height: 16,
    ground: new Uint8Array(16 * 16).fill(T.FLOOR_WOOD), objects: [], portals: [], interactions: [
      { id: 'classmate', kind: 'npc', name: '生徒', x: 7, y: 7, facing: 'down', sprite: 'friend', solid: true, eventKey: 'test.friend', lines: ['おはよう。'] },
    ] });
}

describe('shared isometric ground and screen coordinates',()=>{
  beforeAll(()=>{
    vi.stubGlobal('document',{createElement:()=>new Canvas()});
    vi.stubGlobal('Path2D',class { rect() {} });
  });
  afterAll(()=>vi.unstubAllGlobals());

  it('uses the same two ground axes, keeps height vertical and inverts fractional ground points',()=>{
    expect(projectWorld(16,0)).toEqual({x:16,y:8});
    expect(projectWorld(0,16)).toEqual({x:-16,y:8});
    expect(projectWorld(16,16,20)).toEqual({x:0,y:-4});
    for(const [x,y]of [[0,0],[72.25,183.125],[-16,80],[2048,1536]]){
      const p=projectWorld(x,y);expect(unprojectWorld(p.x,p.y)).toEqual({x,y});
    }
    for(const [x,y]of [[0,-1],[1,0],[1,0.5],[-1,0.5]]){
      const v=screenVectorToWorld(x,y);expect(Math.hypot(v.x,v.y)).toBeCloseTo(1);
      const p=projectWorld(v.x,v.y);expect(p.x*y-p.y*x).toBeCloseTo(0);
    }
  });

  it('uses outdoor projection by default and maps click coordinates through the displayed camera at non-integer DPR',()=>{
    const renderer=new Renderer(new Canvas() as unknown as HTMLCanvasElement);
    renderer.resize(633,477,1.25);const scene=view();renderer.draw(scene,0);
    expect(renderer.stats.projection).toBe('isometric');expect(Number.isInteger(renderer.stats.zoom)).toBe(true);
    for(const point of [scene.player,{x:784,y:668},{x:900.25,y:713.75}]){
      const screen=renderer.areaToScreen(point.x,point.y),world=renderer.screenToArea(screen.x,screen.y);
      expect(world.x).toBeCloseTo(point.x);expect(world.y).toBeCloseTo(point.y);
    }
    const a=renderer.areaToScreen(800,700),b=renderer.areaToScreen(800,700,30);
    expect(b.x).toBe(a.x);expect(b.y).toBeLessThan(a.y);
  });

  it('keeps an explicitly requested plan and switches back to outdoor projection without a stale inverse',()=>{
    const renderer=new Renderer(new Canvas() as unknown as HTMLCanvasElement),scene=view();
    renderer.draw({...scene,projection:'orthographic',camera:{centerX:600,centerY:500,zoom:2}},0);
    expect(renderer.stats.projection).toBe('orthographic');
    expect(renderer.areaToScreen(616,500).y).toBe(renderer.areaToScreen(600,500).y);
    renderer.draw(scene,1);expect(renderer.stats.projection).toBe('isometric');
    expect(renderer.areaToScreen(816,700).y).toBeGreaterThan(renderer.areaToScreen(800,700).y);
  });

  it('retains a visible whole-town terrain working set, then releases it for a walking view',()=>{
    const renderer=new Renderer(new Canvas() as unknown as HTMLCanvasElement),scene=view();
    renderer.resize(3600,1900,1);
    const overview={...scene,camera:{centerX:1024,centerY:768,zoom:1}};
    renderer.draw(overview,0);expect(renderer.stats.chunksDrawn).toBe(48);expect(renderer.stats.chunksBakedThisFrame).toBe(48);
    renderer.draw(overview,1);expect(renderer.stats.chunksBakedThisFrame).toBe(0);
    renderer.resize(640,480,1);renderer.draw(scene,2);renderer.draw(scene,3);
    expect(renderer.stats.chunksCached).toBeLessThanOrEqual(24);expect(renderer.stats.chunksBakedThisFrame).toBe(0);
  });

  it('prepares rooms in resumable slices without drawing or moving the camera, and retains their terrain through a transition', () => {
    const canvas = new Canvas(), renderer = new Renderer(canvas as unknown as HTMLCanvasElement);
    const first = room('preparation-first'), next = room('preparation-next');
    const scene = { ...view(), area: first, player: { ...feetAtTile(7, 7), facing: 'down' as const } };
    renderer.draw(scene, 0);
    const before = renderer.areaToScreen(112, 112), draws = canvas.context.images.length;
    expect(renderer.prepare(next, 0)).toBe(false);
    expect(renderer.prepare(next, Number.NaN)).toBe(false);
    let clock = 0;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => clock++);
    let ready = false, slices = 0;
    while (!ready && slices++ < 100) ready = renderer.prepare(next, 2);
    now.mockRestore();
    expect(ready).toBe(true); expect(slices).toBeGreaterThan(1);
    expect(canvas.context.images).toHaveLength(draws);
    expect(renderer.areaToScreen(112, 112)).toEqual(before);
    renderer.draw({ ...scene, area: next }, 1);
    expect(renderer.stats.chunksDrawn).toBeGreaterThan(0);
    expect(renderer.stats.chunksBakedThisFrame).toBe(0);
    renderer.draw(scene, 2);
    expect(renderer.stats.chunksBakedThisFrame).toBe(0);
    // Story placements replace the contents of an existing runtime in place.
    Object.assign(next, toRuntime({ ...next.def, ground: new Uint8Array(next.ground).fill(T.FLOOR_CLASS) }));
    renderer.draw({ ...scene, area: next }, 3);
    expect(renderer.stats.chunksBakedThisFrame).toBeGreaterThan(0);
  });

  it.each(['isometric', 'orthographic'] as const)('renders each moving classmate once in %s without cloning the map, and refreshes replaced actors', projection => {
    const canvas = new Canvas(), renderer = new Renderer(canvas as unknown as HTMLCanvasElement), area = room(`hidden-${projection}`);
    const feet = feetAtTile(7, 7), actor = { id: 'classmate', sprite: 'friend', ...feet, facing: 'down' as const, moving: false, walkTime: 0 };
    const sprite = projection === 'isometric'
      ? projectedCharacterSprite('friend', { heading: facingToHeading('down'), action: 'idle', frame: 0, actorId: actor.id, areaId: area.def.id })
      : characterSprite('friend', 'down', 0);
    const scene = { ...view(), projection, area, player: { ...feet, facing: 'down' as const }, scriptedActors: [actor] };
    // 斜め俯瞰では人物を細かいドットの絵（fine）で描く。
    const drawn = ((sprite as { fine?: HTMLCanvasElement }).fine ?? sprite.canvas) as unknown as Canvas;
    const count = () => canvas.context.images.filter(image => image.canvas === drawn).length;
    renderer.draw(scene, 0); expect(count()).toBe(2);
    canvas.context.images.length = 0;
    renderer.draw({ ...scene, hiddenActorIds: new Set([actor.id]) }, 1); expect(count()).toBe(1);
    expect(area.interactions.map(npc => npc.id)).toEqual(['classmate']);
    Object.assign(area, toRuntime({ ...area.def, interactions: [] }));
    canvas.context.images.length = 0;
    renderer.draw({ ...scene, scriptedActors: undefined }, 2); expect(count()).toBe(0);
    Object.assign(area, toRuntime({ ...area.def, interactions: [
      { id: 'classmate', kind: 'npc', name: '生徒', x: 7, y: 7, facing: 'down', sprite: 'friend', solid: true, eventKey: 'test.friend', lines: ['戻ったよ。'] },
    ] }));
    canvas.context.images.length = 0;
    renderer.draw({ ...scene, scriptedActors: undefined }, 3); expect(count()).toBe(1);
  });

  it('sorts a person beyond either near wall after a long building, including the low-depth front corner',()=>{
    const sprite={canvas:{width:300,height:300}as HTMLCanvasElement,ox:0,oy:0};
    const house:IsometricItem={sprite,x:0,y:0,depth:360,footprint:{x:100,y:100,w:100,h:60}};
    const south:IsometricItem={sprite,x:20,y:50,depth:280,footprint:{x:110,y:161,w:8,h:4}};
    const east:IsometricItem={sprite,x:30,y:20,depth:310,footprint:{x:201,y:105,w:8,h:4}};
    const rear:IsometricItem={sprite,x:10,y:-15,depth:270,footprint:{x:145,y:85,w:8,h:4}};
    const sorted=sortIsometricItems([east,south,rear,house]);
    expect(sorted.indexOf(rear)).toBeLessThan(sorted.indexOf(house));
    expect(sorted.indexOf(south)).toBeGreaterThan(sorted.indexOf(house));
    expect(sorted.indexOf(east)).toBeGreaterThan(sorted.indexOf(house));
  });

  it('reveals the real bookshop frontage only through a high-rise that covers the player',()=>{
    const area=buildWorld().areas.get('town-neighbor')!;
    const office=area.objects.find(o=>o.id==='office-building')!,bookshop=area.objects.find(o=>o.facilityId==='neighbor-shop-bookstore')!;
    const officeCanvas=projectedObjectBuilding(office,facadeDoor(area,office))!.canvas as unknown as Canvas;
    const shopCanvas=projectedObjectBuilding(bookshop,facadeDoor(area,bookshop))!.canvas as unknown as Canvas;
    const canvas=new Canvas(),renderer=new Renderer(canvas as unknown as HTMLCanvasElement);
    renderer.resize(960,640,1);
    const draw=(x:number,y:number,hidePlayer=false)=>{
      canvas.context.images.length=0;
      const player={...feetAtTile(x,y),facing:'up' as const};
      renderer.draw({...view(),area,player,hidePlayer,camera:{centerX:player.x,centerY:player.y,zoom:2}},0);
      return{office:canvas.context.images.find(i=>i.canvas===officeCanvas)?.alpha,
        bookshop:canvas.context.images.find(i=>i.canvas===shopCanvas)?.alpha};
    };
    // The twelve-floor tower is south of the bookstore, but its upper floors cover this public sidewalk.
    const hidden=draw(56,43);
    expect(hidden.office).toBeGreaterThan(0);expect(hidden.office).toBeLessThan(.5);
    expect(hidden.bookshop).toBe(1);
    expect(draw(56,43,true).office).toBe(hidden.office);
    // Bounding rectangles overlap here, but the player lies in the transparent corner above the sloped roof.
    expect(draw(40,40).office).toBe(1);
    // Leaving the projected silhouette restores the same cached tower, rather than leaving it transparent.
    expect(draw(61,43).office).toBe(1);
    expect(draw(66,62).office).toBe(1);
    expect(draw(61,38).bookshop).toBe(1);
    expect(canvas.context.globalAlpha).toBe(1);
  });
});
