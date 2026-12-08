import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { Game } from '../src/session/game';
import { buildWorld, findPath, getStationFlow } from '../src/world';
import { interactionFacing, isSolidTile } from '../src/world/runtime';
import { T } from '../src/world/tiles';

describe('single-platform stations with distinct public and service rooms',()=>{
  it.each(['station','station-neighbor'])('%s preserves ticket and train contracts while adding usable waiting and toilet spaces',id=>{
    const world=buildWorld(),flow=getStationFlow(id),area=world.areas.get(flow.gate.areaId)!;
    const exit=area.def.portals[0].from,entry={x:exit.x,y:exit.y-1};
    const railRows=new Set(Array.from(area.ground).flatMap((tile,index)=>tile===T.RAIL?[Math.floor(index/area.width)]:[]));
    expect([...railRows]).toEqual([flow.platform.track.y]);
    expect(flow.platforms[0].door).toEqual(flow.platforms[1].door);
    const machine=area.objects.find(o=>o.id===flow.machine.object.id)!;
    expect(machine).toMatchObject({kind:'station-ticket-machine',x:flow.machine.object.x,y:flow.machine.object.y,w:2,h:1});
    expect(interactionFacing(area,flow.machine.front.x,flow.machine.front.y,'up')?.eventKey).toBe('travel.ticket-machine');
    const staff=area.interactions.find(i=>i.sprite==='staff')!;
    const staffFront={x:staff.x,y:staff.y+2};
    for(const point of [flow.machine.front,flow.gate.front,flow.gate.outside,staffFront,
      ...area.objects.filter(o=>o.kind==='facility-door')]) {
      expect(isSolidTile(area,point.x,point.y)).toBe(false);
      const path=findPath(area,entry,point)!;expect(path,`${id}/${point.x},${point.y}`).not.toBeNull();
      expect(path.every(p=>p.y>flow.gate.tile.y)).toBe(true);
    }
    const game=new Game(world);game.player={areaId:area.def.id,...feetAtTile(staffFront.x,staffFront.y),facing:'up'};
    expect(game.facingInteraction()?.id).toBe(staff.id);
    game.action();expect(game.dialog?.speaker).toBe('駅員さん');
    expect(area.objects.some(o=>o.id?.includes('waiting-bench'))).toBe(true);
    // トイレは中の見えない小部屋にし、扉から入るとトイレの部屋に切り替わる（#290）。便器は駅の中ではなく部屋の中にある。
    expect(area.objects.filter(o=>o.kind==='school-toilet')).toHaveLength(0);
    const toiletDoor=area.def.portals.find(p=>p.id===`${area.def.id}-toilet-enter`)!;
    expect(findPath(area,entry,toiletDoor.from)).not.toBeNull();
    const toilet=world.areas.get(toiletDoor.to.areaId)!;
    expect(toilet.objects.filter(o=>o.kind==='school-toilet')).toHaveLength(2);
    expect(toilet.def.portals[0].to.areaId).toBe(area.def.id);
    // Neither the public-room partitions nor fixtures enter the boarding/arrival corridor.
    expect(findPath(area,flow.platform.doorFront,flow.gate.inside)).not.toBeNull();
  });
});
