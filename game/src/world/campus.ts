import type { AreaDef, FacilityDef, InteractionDef, ObjectDef, PortalDef } from '../core/types';
import { NEIGHBOR_PLACES } from './towns/neighbor-plan';
import { createHighSchoolClassroom, HIGH_SCHOOL_ENTRY } from './school-campus';
import { createUniversity, UNIVERSITY_AREA_FACTORIES, UNIVERSITY_ENTRY } from './university-campus';
import { createOfficeFloor, officeTowerFactories, OFFICE_LOBBY_ENTRY } from './office-tower';
import { VOCATIONAL_AREA_FACTORIES, VOCATIONAL_ENTRY, VOCATIONAL_LOCATIONS } from './vocational-campus';
export { createUniversity } from './university-campus';

/**
 * 隣町の学校と職場。外観・出入口・屋内の名前を同じデータから組み立てる。
 * 部屋の構造は各施設のモジュールで管理し、入口は必ず玄関・受付へ接続する。
 */
export const CAMPUS_PLACES = [
  { id: 'high-school', name: 'みなと高校', areaId: 'high-school-interior', kind: 'school', style: 'high-school',
    building: NEIGHBOR_PLACES.highSchool.building, door: NEIGHBOR_PLACES.highSchool.door, entry: { x: 9, y: 12 }, width: 20, height: 14 },
  { id: 'university', name: '隣町大学', areaId: 'university-interior', kind: 'university', white: true,
    building: NEIGHBOR_PLACES.university.building, door: NEIGHBOR_PLACES.university.door, entry: { x: 11, y: 14 }, width: 24, height: 16 },
  { id: 'vocational-school', name: '隣町専門学校', areaId: VOCATIONAL_LOCATIONS.workshop.areaId, kind: 'school',
    building: NEIGHBOR_PLACES.vocationalSchool.building, door: NEIGHBOR_PLACES.vocationalSchool.door },
  { id: 'office', name: '会社', areaId: 'office-interior', kind: 'office', white: true,
    building: NEIGHBOR_PLACES.office.building, door: NEIGHBOR_PLACES.office.door, entry: { x: 10, y: 12 }, width: 22, height: 14 },
] as const;

export const CAMPUS_FACILITIES: readonly FacilityDef[] = CAMPUS_PLACES.map(place => ({
  id: place.id, name: place.name, kind: place.kind, areaId: 'town-neighbor', interior: 'full', state: 'open',
}));

export const CAMPUS_BUILDINGS: readonly ObjectDef[] = CAMPUS_PLACES.map(place => ({
  id: `${place.id}-building`, kind: place.kind, ...place.building, solid: true,
  ...('style' in place ? { style: place.style } : {}),
  facilityId: place.id,
}));

const campusArrivals = {
  'high-school': HIGH_SCHOOL_ENTRY, university: UNIVERSITY_ENTRY,
  'vocational-school': VOCATIONAL_ENTRY, office: OFFICE_LOBBY_ENTRY,
};
export const CAMPUS_ENTRANCES: readonly PortalDef[] = CAMPUS_PLACES.map(place => ({
  id: `${place.id}-enter`, facilityId: place.id, from: { ...place.door },
  to: { ...campusArrivals[place.id] },
}));

export const CAMPUS_SIGNS: readonly InteractionDef[] = CAMPUS_PLACES.map(place => ({
  id: `${place.id}-sign`, kind: 'sign', name: `${place.name}の案内`,
  ...(place.id === 'high-school'
    ? { x: place.door.x + place.door.w, y: place.door.y, w: 2, solid: false }
    : { x: place.door.x + (place.id === 'university' ? 4 : place.door.w), y: place.door.y, w: 2, solid: false }),
  eventKey: `campus.${place.id}.sign`, lines: [`${place.name}。正面の入口から入れる。`,
    place.id === 'office' ? '1階は受付、配属先は2階。エレベーターで12階まで移動できる。'
      : place.id === 'university' ? '1階に講義室・学生窓口・キャリア支援・ラウンジ、2階に図書・共用PC・ゼミ・研究室がある。'
        : place.id === 'vocational-school' ? '玄関から制作実習室、共用PC室、キャリア支援室へ進める。'
          : '玄関から各階の教室・特別教室・体育館へ進める。'],
}));


export const createHighSchool = createHighSchoolClassroom;
/** Compatibility entry for the existing second-floor work events. */
export const createOffice = (): AreaDef => createOfficeFloor(2, NEIGHBOR_PLACES.office.door);

export const CAMPUS_AREA_FACTORIES: readonly (() => AreaDef)[] = [
  createHighSchool, createUniversity, ...UNIVERSITY_AREA_FACTORIES, ...VOCATIONAL_AREA_FACTORIES,
  ...officeTowerFactories(NEIGHBOR_PLACES.office.door),
];
