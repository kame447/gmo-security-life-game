import { describe, expect, it } from 'vitest';
import { DIR, feetAtTile } from '../src/core/coords';
import { interiorSeatPose } from '../src/render/furniture/isometric';
import { installExperiencePlacements } from '../src/story/experience/registry';
import { UNIV_EXPERIENCE } from '../src/story/experience/univ-registration';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { buildWorld, findPath, isSolidTile } from '../src/world';
import { interactionFacing, neighbors, type AreaRuntime } from '../src/world/runtime';

const stores=['shop-konbini-interior','neighbor-shop-konbini-interior','shop-cafe-interior','neighbor-shop-cafe-interior'];
function publicEntry(area:AreaRuntime) {const exit=area.def.portals[0].from;return{x:exit.x,y:exit.y-1};}
function reached(area:AreaRuntime) {
  const points=[publicEntry(area)],seen=new Set(points.map(p=>p.y*area.width+p.x));
  for(let i=0;i<points.length;i++)for(const p of neighbors(points[i])) {
    const n=p.y*area.width+p.x;if(seen.has(n)||isSolidTile(area,p.x,p.y)||area.portalAt.has(n))continue;
    seen.add(n);points.push(p);
  }
  return points;
}
function assertEveryInteractionReachable(area:AreaRuntime) {
  const accessible=new Set(reached(area).flatMap(p=>(Object.keys(DIR) as (keyof typeof DIR)[])
    .map(facing=>interactionFacing(area,p.x,p.y,facing)?.id).filter(Boolean)));
  for(const interaction of area.interactions)expect(accessible.has(interaction.id),`${area.def.id}/${interaction.id}`).toBe(true);
}

describe('authored convenience-store, cafe and izakaya plans',()=>{
  it.each(stores)('%s keeps its public register approach and both sides of the working aisle usable',id=>{
    const area=buildWorld().areas.get(id)!,clerk=area.interactions.find(i=>i.kind==='npc'&&i.eventKey?.endsWith('.clerk'))!;
    const front={x:clerk.x,y:clerk.y+2};
    expect(interactionFacing(area,front.x,front.y,'up')?.id).toBe(clerk.id);
    const publicRoute=findPath(area,publicEntry(area),front)!;
    expect(publicRoute).not.toBeNull();
    expect(publicRoute.every(p=>p.y>clerk.y)).toBe(true);
    for(const dx of [-1,1])expect(findPath(area,publicEntry(area),{x:clerk.x+dx,y:clerk.y})).not.toBeNull();
    for(const p of reached(area))expect(findPath(area,p,area.def.portals[0].from),`${id}/${p.x},${p.y}`).not.toBeNull();
    assertEveryInteractionReachable(area);
  });

  it.each(stores.filter(id=>id.includes('konbini')))('%s has wall cooling, two-sided center shelving, a stockroom and a reachable toilet',id=>{
    const area=buildWorld().areas.get(id)!;
    expect(area.objects.filter(o=>o.kind==='konbini-cooler').every(o=>o.y===1)).toBe(true);
    expect(area.objects.filter(o=>o.kind==='konbini-gondola').length).toBeGreaterThanOrEqual(2);
    expect(area.objects.some(o=>o.kind==='facility-stock-rack')).toBe(true);
    expect(area.objects.some(o=>o.style==='staff'&&o.kind==='facility-partition')).toBe(true);
    for(const door of area.objects.filter(o=>o.kind==='facility-door')) {
      expect(door.solid).toBe(false);expect(findPath(area,publicEntry(area),door)).not.toBeNull();
    }
    expect(area.interactions.find(i=>i.eventKey==='customer.konbini.after-school')).toMatchObject({x:6,y:2});
  });

  it('keeps every university cafe order, partner and reunion placement reachable with the rebuilt counter',()=>{
    const placements=[...(UNIV_EXPERIENCE.placements??[]),...WORK_REGISTRATION.placements]
      .filter(p=>p.areaId==='neighbor-shop-cafe-interior');
    expect(placements.length).toBeGreaterThanOrEqual(3);
    for(const placement of placements) {
      const world=buildWorld();installExperiencePlacements(world,[placement]);
      const area=world.areas.get(placement.areaId)!;assertEveryInteractionReachable(area);
      expect(area.interactions.find(i=>i.eventKey==='optional.cafe.friend')).toMatchObject({x:16,y:9});
      expect(area.objects.find(o=>o.id?.endsWith('table-south-west'))).toMatchObject({x:3,y:8,w:2,h:1});
    }
  });

  it('provides real floor seats and crockery tables without blocking the welcome-party actors or arrival',()=>{
    const world=buildWorld(),id='neighbor-izakaya-interior';
    installExperiencePlacements(world,WORK_REGISTRATION.placements.filter(p=>p.areaId===id));
    const area=world.areas.get(id)!;
    expect(findPath(area,{x:7,y:8},area.def.portals[0].from)).not.toBeNull();
    expect(area.objects.filter(o=>o.kind==='izakaya-table')).toHaveLength(2);
    expect(area.objects.some(o=>o.kind==='lowtable'||o.kind==='kitchen')).toBe(false);
    for(const actorId of ['work-welcome-mentor','work-welcome-manager']) {
      const actor=area.interactions.find(i=>i.id===actorId)!;
      const cushion=area.objects.find(o=>o.kind==='izakaya-zabuton'&&o.x===actor.x&&o.y===actor.y)!;
      const feet=feetAtTile(actor.x,actor.y);
      expect(interiorSeatPose(cushion,feet.x,feet.y)).toEqual({offsetX:0,offsetY:-6,height:2});
    }
    assertEveryInteractionReachable(area);
  });
});
