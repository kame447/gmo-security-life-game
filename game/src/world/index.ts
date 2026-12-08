/**
 * ワールドの組み立て口。エリア定義の登録、年代差分の適用、実行時索引への変換を行う。
 * 経路探索・検証・座標の目印は個別モジュールにあり、ここから再公開する。
 */
import type { AreaDef, SpawnPoint, VariantDef } from '../core/types';
import { createHome, createHomeUpstairs, createKonbini, createStation, createStationToilet } from './interiors';
import { HIGH_SCHOOL_AREA_FACTORIES, HIGH_SCHOOL_PREVIEW_AREA_FACTORIES, JUNIOR_HIGH_AREA_FACTORIES } from './school-campus';
import { START as GENERATED_START } from './landmarks';
import { resolveLandmarks } from './landmark-resolve';
import { applyAreaLayout } from './layouts';
import { toRuntime, type AreaRuntime, type World } from './runtime';
import { createTown, FACILITIES } from './town';
import { SHOP_AREA_FACTORIES } from './shops';
import { createNeighborStation, createNeighborStationToilet, createNeighborTown, NEIGHBOR_FACILITIES } from './towns/neighbor';
import { CAMPUS_AREA_FACTORIES, CAMPUS_FACILITIES } from './campus';
import { NEIGHBOR_LIVING_AREA_FACTORIES, NEIGHBOR_LIVING_FACILITIES } from './neighbor-living';

export { officeLiftConnections } from './office-lift-network';
export { STATION_ACCESS } from './landmarks';
export { districtAt, isSolidTile, type AreaRuntime, type World } from './runtime';
export { findPath } from './path';
export { getStationFlow, type StationFlow, type StationPlatform } from './station-flow';
export { RAIL_DIRECTIONS, RAIL_ORDER, headingOf, trackRowOf, type RailDirection, type RailHeading } from './rail-geometry';
export { validateWorld, stationGateLinks, type RailPoint, type RailLink, type WorldValidationOptions } from './validate';

export const CHILDHOOD_VARIANT: VariantDef = {
  id: 'childhood',
  stage: 'childhood',
  edgeMessage: '今日はこの辺りを探検しよう。',
};

/** 読み込むエリアの一覧。新しいエリアはここに定義関数を追加する。 */
export const AREA_FACTORIES: readonly (() => AreaDef)[] = [
  createTown, createHome, createHomeUpstairs, ...JUNIOR_HIGH_AREA_FACTORIES, createKonbini,
  ...SHOP_AREA_FACTORIES,
  createStation, createNeighborTown, createNeighborStation, createStationToilet, createNeighborStationToilet,
  ...CAMPUS_AREA_FACTORIES, ...HIGH_SCHOOL_AREA_FACTORIES,
  ...NEIGHBOR_LIVING_AREA_FACTORIES,
];

/** 生成用の定数とは分け、配置を適用した出口から公開用の目印と開始位置を導く。 */
export const LANDMARKS = resolveLandmarks(AREA_FACTORIES.map(create => applyAreaLayout(create())));
export const START: SpawnPoint = { ...GENERATED_START, ...LANDMARKS.homeFront };

/** 年代差分で無効化された出入口・調査対象を除き、追加分を足した定義を返す。 */
function applyVariant(base: AreaDef, variant: VariantDef, isClosed: (facilityId: string) => boolean): AreaDef {
  return {
    ...base,
    portals: base.portals.filter(p => !variant.disabledPortals?.includes(p.id) && (!p.facilityId || !isClosed(p.facilityId))),
    interactions: [...base.interactions, ...(variant.extraInteractions?.[base.id] ?? [])]
      .filter(i => !variant.disabledInteractions?.includes(i.id)),
  };
}

export function buildWorld(variant: VariantDef = CHILDHOOD_VARIANT, options: { includeHighSchoolPreview?: boolean } = {}): World {
  const facilities = new Map([...FACILITIES, ...NEIGHBOR_FACILITIES, ...CAMPUS_FACILITIES, ...NEIGHBOR_LIVING_FACILITIES].map(f => [f.id, { ...f, state: variant.facilityStates?.[f.id] ?? f.state }]));
  const isClosed = (id: string) => facilities.get(id)?.state === 'closed';
  const areas = new Map<string, AreaRuntime>();
  const factories = options.includeHighSchoolPreview ? [...AREA_FACTORIES, ...HIGH_SCHOOL_PREVIEW_AREA_FACTORIES] : AREA_FACTORIES;
  for (const create of factories) {
    const runtime = toRuntime(applyVariant(applyAreaLayout(create()), variant, isClosed));
    areas.set(runtime.def.id, runtime);
  }
  return { areas, facilities, start: { ...START }, variant };
}
