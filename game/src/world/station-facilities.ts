import type { InteractionDef, ObjectDef } from '../core/types';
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
    floor('toilet-floor',30,12,5,5);
    wall('toilet-north',30,11,5);wall('toilet-west-back',29,11,1,3);
    wall('toilet-west-front',29,15,1,2);door('toilet-door',29,14,'left','toilet');
    put('toilet-west','school-toilet',31,12);put('toilet-east','school-toilet',33,12);
    wall('toilet-privacy',32,12,1,2,'low');
    put('toilet-sign','school-label',31,11,3,1,{style:'toilet-all',solid:false,layer:'decal',facing:'down'});
    put('washbasin-west','facility-washbasin',31,16,1,1,{facing:'up'});
    put('washbasin-east','facility-washbasin',33,16,1,1,{facing:'up'});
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
    floor('toilet-floor',26,10,5,5);
    wall('toilet-north',26,9,5);wall('toilet-west-back',25,9,1,3);
    wall('toilet-west-front',25,13,1,2);door('toilet-door',25,12,'left','toilet');
    put('toilet-west','school-toilet',27,10);put('toilet-east','school-toilet',29,10);
    wall('toilet-privacy',28,10,1,2,'low');
    put('toilet-sign','school-label',27,9,3,1,{style:'toilet-all',solid:false,layer:'decal',facing:'down'});
    put('washbasin-west','facility-washbasin',27,14,1,1,{facing:'up'});
    put('washbasin-east','facility-washbasin',29,14,1,1,{facing:'up'});
  }
  return objects;
}

/**
 * 駅のトイレを「しらべる」の対象にする（2026-12-08 のテストプレイの指摘：右下の区画が何か分かりづらい）。
 * 区画の中の便器の前と、区画の外の壁の前の 2 か所から調べられる。
 */
export function stationToiletInteractions(layout: InteriorStationLayout): InteractionDef[] {
  const main = layout.areaId === 'station-main-interior', x = main ? 30 : 26, y = main ? 12 : 10;
  const lines = ['駅のトイレだ。だれでも使える。', '電車に乗る前に、寄っておくと安心だね。'];
  const prefix = main ? 'station' : 'neighbor-station';
  return [
    { id: `${prefix}-toilet`, kind: 'object', name: 'トイレ', x: x + 1, y, w: 3, solid: true, eventKey: `${prefix}.toilet`, lines },
    { id: `${prefix}-toilet-outside`, kind: 'object', name: 'トイレ', x: x - 1, y, solid: true, eventKey: `${prefix}.toilet`, lines },
  ];
}
