import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { projectWorld, screenVectorToWorld, unprojectWorld } from '../src/core/projection';
import { Renderer, type RenderView } from '../src/render/renderer';
import { sortIsometricItems, type IsometricItem } from '../src/render/isometric';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

class Context {
  fillStyle=''; imageSmoothingEnabled=false; globalAlpha=1;
  readonly images:{canvas:Canvas;x:number;y:number}[]=[];
  fillRect(){}setTransform(){}save(){}restore(){}beginPath(){}rect(){}clip(){}translate(){}scale(){}
  drawImage(canvas:Canvas,x:number,y:number){this.images.push({canvas,x,y});}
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

describe('shared isometric ground and screen coordinates',()=>{
  beforeAll(()=>vi.stubGlobal('document',{createElement:()=>new Canvas()}));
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
});
