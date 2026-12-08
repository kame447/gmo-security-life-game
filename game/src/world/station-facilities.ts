import type { AreaDef, ObjectDef } from '../core/types';
import { furnish, room } from './indoor-room';
import { T } from './tiles';
import type { InteriorStationLayout } from './station-flow';

/** Fixtures occupy only the unpaid hall; train, gate and platform geometry stay authoritative. */
export function stationFacilities(layout: InteriorStationLayout, machine: ObjectDef, staff: readonly ObjectDef[]): ObjectDef[] {
  const objects: ObjectDef[]=[];
  const put=(id:string,kind:string,x:number,y:number,w=1,h=1,options:Partial<ObjectDef>={}) =>
    objects.push({id:`${layout.areaId}-${id}`,kind,x,y,w,h,solid:true,layer:'sorted',...options});
  const floor=(id:string,x:number,y:number,w:number,h:number,style='tile-mint') =>
    put(id,'shop-floor',x,y,w,h,{style,solid:false,layer:'decal'});
  const wall=(id:string,x:number,y:number,w=1,h=1,style='plain') =>
    put(id,'facility-partition',x,y,w,h,{style,...(h>w?{facing:'right'}:{})});
  const door=(id:string,x:number,y:number,facing:'down'|'right'|'left',style='staff') =>
    put(id,'facility-door',x,y,1,1,{facing,style,solid:false,layer:'decal'});
  const main=layout.areaId==='station-main-interior';
  // トイレは中の見えない壁のかたまりにし、扉から入るとトイレの部屋に切り替わる（stationToiletRoom）。
  const toiletDoor=()=>{
    const {block,door:d}=stationToilet(layout);
    put('toilet-room','facility-partition',block.x+1,block.y,block.w-1,block.h,{style:'toilet-room'});
    wall('toilet-west-back',block.x,block.y,1,d.y-block.y);
    wall('toilet-west-front',block.x,d.y+1,1,block.y+block.h-d.y-1);
    door('toilet-door',d.x,d.y,'left','toilet');
  };
  // The clerk can leave through the side aisle, rather than being sealed between three counters.
  objects.push({...machine},...staff.filter(o=>o.x!==layout.gateXs[0]-3 || o.y!==layout.gateY+1));
  if(main) {
    floor('waiting-floor',1,11,7,6,'dark-wood');
    put('waiting-bench-north','bench',2,12,4);
    put('waiting-bench-south','bench',2,15,4,1,{facing:'up'});
    put('waiting-information','station-notice',2,11,4);
    wall('waiting-east-north',8,11,1,3,'glass');
    floor('office-floor',9,11,8,4);
    put('office-records','facility-stock-rack',9,11,3);
    put('office-worktop','desk',9,13,2);
    put('office-chair','office-chair',11,13,1,1,{facing:'left'});
    wall('office-front',9,14,4,1,'staff');door('office-door',13,14,'down');
    put('hall-information','station-notice',24,11,4);
    put('hall-bench','bench',24,13,4);
    put('recycling','facility-service-bin',25,15,2);
    toiletDoor();
  } else {
    floor('office-floor',1,9,5,3);
    put('office-records','facility-stock-rack',1,9);
    wall('office-front',1,11);door('office-door',2,11,'down');
    put('entrance-information','station-notice',1,13,3);
    floor('waiting-floor',13,9,10,6,'dark-wood');
    wall('waiting-west-back',12,9,1,2,'glass');wall('waiting-west-front',12,13,1,2,'low');
    put('waiting-information','station-notice',14,9,6);
    put('waiting-bench-west','bench',14,10,3);put('waiting-bench-east','bench',19,10,3);
    put('waiting-bench-south','bench',16,13,4,1,{facing:'up'});
    put('waiting-bin','facility-service-bin',22,13,1);
    toiletDoor();
  }
  return objects;
}

/**
 * 駅のトイレ（2026-12-08 のテストプレイの指摘）。駅の中では中の見えない小部屋の箱にし、西の扉から入ると
 * 別の部屋「駅のトイレ」に切り替わる（上から中が丸見えにならないように）。block は壁にするマス、door は扉のマス、
 * outside は部屋から出たときに立つマス。
 */
export function stationToilet(layout: Pick<InteriorStationLayout, 'areaId'>) {
  const main = layout.areaId === 'station-main-interior';
  // 隣町の駅は、一番下の行を通路として残し、右下の角まで歩けるようにする。
  const block = main ? { x: 30, y: 11, w: 5, h: 6 } : { x: 26, y: 9, w: 5, h: 5 };
  const door = { x: block.x, y: block.y + 3 };
  return { areaId: `${layout.areaId}-toilet`, block, door, outside: { x: door.x - 1, y: door.y } };
}

/** 駅の中のトイレの扉に出入口を足す（壁と小部屋の箱は stationFacilities が置く）。 */
export function applyStationToilet(area: AreaDef): void {
  const t = stationToilet({ areaId: area.id });
  area.portals.push({ id: `${area.id}-toilet-enter`, from: { ...t.door },
    to: { areaId: t.areaId, x: 3, y: STATION_TOILET_ROOM.height - 2, facing: 'up' } });
}

const STATION_TOILET_ROOM = { width: 8, height: 7 } as const;

/** 駅のトイレの部屋。洗面台と、扉の付いた個室を2つ置く。出口から駅の中のトイレの扉の前へ戻る。 */
export function createStationToiletRoom(stationAreaId: string, name: string): AreaDef {
  const t = stationToilet({ areaId: stationAreaId });
  const a = room(t.areaId, name, STATION_TOILET_ROOM.width, T.FLOOR_CLASS, STATION_TOILET_ROOM.height);
  const cells = a.ground.map(tile => tile === T.FLOOR_CLASS ? 1 : 0);
  a.surfaces = { palette: ['floor-shop-white'], cells };
  const wall = (x: number, y: number) => { a.ground[y * a.width + x] = T.WALL_TOP; cells[y * a.width + x] = 0; };
  // 奥に個室を2つ（仕切りと扉）。手前の左に洗面台。
  // 個室は2列目と5列目だけ。ほかの奥の列は壁にして、行き止まりの床を残さない。
  for (let x = 1; x < a.width - 1; x++) if (x !== 2 && x !== 5) { wall(x, 2); wall(x, 1); }
  furnish(a, 'school-door', 2, 2, 1, 1, false, 'down');
  furnish(a, 'school-door', 5, 2, 1, 1, false, 'down');
  furnish(a, 'school-toilet', 2, 1, 1, 1, true, 'down');
  furnish(a, 'school-toilet', 5, 1, 1, 1, true, 'down');
  furnish(a, 'facility-washbasin', 1, 4, 1, 1, true, 'right');
  furnish(a, 'facility-washbasin', 6, 4, 1, 1, true, 'left');
  furnish(a, 'school-label', 3, 0, 2, 1, false, 'toilet-all');
  a.portals = [{ id: `${a.id}-exit`, from: { x: 3, y: a.height - 1, w: 2 },
    to: { areaId: stationAreaId, ...t.outside, facing: 'left' } }];
  a.interactions = [{ id: `${a.id}-sink`, kind: 'object', name: '洗面台', x: 1, y: 4, solid: true,
    eventKey: `${stationAreaId}.toilet.sink`, lines: ['駅のトイレだ。使ったあとは手を洗っておこう。'] }];
  return a;
}
