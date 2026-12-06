import type { AreaDef, FacilityDef, ObjectDef, PortalDef, SpawnPoint } from '../core/types';
import { createKonbini } from './interiors';
import { createShopInterior, SHOP_INTERIORS } from './shops';
import { T } from './tiles';

export const NEIGHBOR_HOME_ID = 'neighbor-home';
export const NEIGHBOR_HOME_AREA = 'neighbor-home-interior';
export const NEIGHBOR_HOME_BED_KEY = 'neighbor.home.bed';
export const NEIGHBOR_HOME_START: Readonly<SpawnPoint> = { areaId: NEIGHBOR_HOME_AREA, x: 3, y: 3, facing: 'down' };
export const NEIGHBOR_IZAKAYA_ID = 'neighbor-izakaya';
export const NEIGHBOR_IZAKAYA_AREA = 'neighbor-izakaya-interior';
/** 歓迎会で到着する位置（座敷の手前）。 */
export const NEIGHBOR_IZAKAYA_START: Readonly<SpawnPoint> = { areaId: NEIGHBOR_IZAKAYA_AREA, x: 7, y: 8, facing: 'up' };

const shops = [
  { kind: 'cafe', name: 'カフェ', x: 26, y: 3, w: 6, h: 6, doorX: 29 },
  { kind: 'bookstore', name: '本屋', x: 28, y: 15, w: 7, h: 5, doorX: 31 },
  { kind: 'konbini', name: 'コンビニ', x: 3, y: 29, w: 7, h: 6, doorX: 6 },
] as const;
const home = { kind: 'home', name: 'アパート', x: 15, y: 15, w: 7, h: 6, doorX: 18 } as const;
/**
 * 駅の南西にある居酒屋（社会人の歓迎会の場面）。駅の南は駅前広場なので、広場の西どなりの草地に置く。
 * 建物の下に敷く歩道が、そのまま駅前広場につながる。
 */
const izakaya = { kind: 'izakaya', name: '居酒屋', x: 6, y: 44, w: 6, h: 5, doorX: 8 } as const;
const places = [...shops, home, izakaya];
type Place = typeof places[number];
const facilityId = (place: Place) => place.kind === 'home' ? NEIGHBOR_HOME_ID : place.kind === 'izakaya' ? NEIGHBOR_IZAKAYA_ID : `neighbor-shop-${place.kind}`;

export const NEIGHBOR_LIVING_FACILITIES: readonly FacilityDef[] = places.map(place => ({
  id: facilityId(place), name: place.name, kind: place.kind === 'izakaya' ? 'cafe' : place.kind, areaId: 'town-neighbor', interior: 'full', state: 'open',
}));
export const NEIGHBOR_LIVING_BUILDINGS: readonly ObjectDef[] = places.map(place => ({
  id: `${facilityId(place)}-building`, kind: place.kind === 'home' ? 'apartment' : 'shop', style: place.kind === 'home' ? '2' : place.kind === 'izakaya' ? 'izakaya' : place.kind,
  x: place.x, y: place.y, w: place.w, h: place.h, solid: true, facilityId: facilityId(place),
}));
function exit(place: Place, from: PortalDef['from']): PortalDef {
  return { id: `${facilityId(place)}-exit`, facilityId: facilityId(place), from,
    to: { areaId: 'town-neighbor', x: place.doorX, y: place.y + place.h, facing: 'down' } };
}
function apartment(): AreaDef {
  const width = 12, height = 10, ground = new Uint8Array(width * height).fill(T.FLOOR_WOOD);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!y) ground[y * width + x] = T.WALL;
    else if (!x || x === width - 1 || y === height - 1) ground[y * width + x] = T.WALL_TOP;
  }
  for (const x of [5, 6]) ground[(height - 1) * width + x] = T.MAT;
  const area: AreaDef = {
    id: NEIGHBOR_HOME_AREA, name: '自宅（隣町のアパート）', kind: 'indoor', width, height, ground,
    portals: [exit(home, { x: 5, y: height - 1, w: 2 })], interactions: [], objects: [],
  };
  const furnish = (kind: string, x: number, y: number, w = 1, h = 1, solid = true) =>
    area.objects.push({ id: `${area.id}-${kind}-${x}-${y}`, kind, x, y, w, h, solid, layer: solid ? 'sorted' : 'decal' });
  furnish('bed', 1, 1, 2, 3); furnish('desk', 4, 1, 2); furnish('kitchen', 7, 1, 3); furnish('fridge', 10, 1);
  furnish('table', 8, 4, 2, 2); furnish('sofa', 1, 6, 2); furnish('lowtable', 3, 6, 2);
  furnish('window', 4, 0, 2, 1, false); furnish('rug', 2, 6, 4, 2, false);
  area.interactions.push({ id: 'neighbor-home-bed', name: 'ベッド', kind: 'object', x: 1, y: 1, w: 2, h: 3,
    solid: true, eventKey: NEIGHBOR_HOME_BED_KEY, lines: ['自分の部屋のベッドだ。'] });
  return area;
}
function shopRoom(place: typeof shops[number]): AreaDef {
  const source = place.kind === 'konbini' ? createKonbini() : createShopInterior(SHOP_INTERIORS.find(shop => shop.id === place.kind)!);
  const id = `${facilityId(place)}-interior`;
  return { ...source, id, name: `隣町の${place.name}`,
    objects: source.objects.map(item => ({ ...item, id: `neighbor-${item.id}` })),
    interactions: source.interactions.map(item => ({ ...item, id: `neighbor-${item.id}` })),
    portals: [exit(place, source.portals[0].from)] };
}
function izakayaRoom(): AreaDef {
  const width = 16, height = 11, ground = new Uint8Array(width * height).fill(T.FLOOR_WOOD);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!y) ground[y * width + x] = T.WALL;
    else if (!x || x === width - 1 || y === height - 1) ground[y * width + x] = T.WALL_TOP;
  }
  for (const x of [7, 8]) ground[(height - 1) * width + x] = T.MAT;
  const area: AreaDef = {
    id: NEIGHBOR_IZAKAYA_AREA, name: '隣町の居酒屋', kind: 'indoor', width, height, ground,
    portals: [exit(izakaya, { x: 7, y: height - 1, w: 2 })], interactions: [], objects: [],
  };
  const furnish = (kind: string, x: number, y: number, w = 1, h = 1, solid = true) =>
    area.objects.push({ id: `${area.id}-${kind}-${x}-${y}`, kind, x, y, w, h, solid, layer: solid ? 'sorted' : 'decal' });
  // 奥にカウンターと厨房、手前に座敷の長机。
  furnish('kitchen', 1, 1, 5); furnish('fridge', 6, 1); furnish('kitchen', 10, 1, 5);
  furnish('rug', 2, 4, 12, 4, false); furnish('lowtable', 3, 5, 4); furnish('lowtable', 9, 5, 4);
  area.interactions.push({ id: 'neighbor-izakaya-staff', kind: 'npc', name: '店員さん', x: 8, y: 2, solid: true, sprite: 'shopkeeper',
    facing: 'down', eventKey: 'izakaya.clerk', lines: ['いらっしゃいませ！ 奥の座敷へどうぞ。'] });
  return area;
}
export const NEIGHBOR_LIVING_AREA_FACTORIES: readonly (() => AreaDef)[] = [
  ...shops.map(place => () => shopRoom(place)), apartment, izakayaRoom,
];
export const NEIGHBOR_LIVING_ENTRANCES: readonly PortalDef[] = places.map((place, index) => {
  const area = NEIGHBOR_LIVING_AREA_FACTORIES[index]();
  const door = area.portals[0].from;
  return { id: `${facilityId(place)}-enter`, facilityId: facilityId(place),
    from: { x: place.doorX, y: place.y + place.h - 1 },
    to: { areaId: area.id, x: door.x, y: door.y - 1, facing: 'up' } };
});
