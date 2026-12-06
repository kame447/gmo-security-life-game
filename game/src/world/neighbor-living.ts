import type { AreaDef, FacilityDef, ObjectDef, PortalDef, SpawnPoint } from '../core/types';
import { createShopInterior, type ShopInteriorDefinition } from './shops';
import { NEIGHBOR_PLACES } from './towns/neighbor-plan';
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
  { kind: 'cafe', name: 'カフェ', ...NEIGHBOR_PLACES.cafe.building, doorX: NEIGHBOR_PLACES.cafe.door.x },
  { kind: 'bookstore', name: '本屋', ...NEIGHBOR_PLACES.bookstore.building, doorX: NEIGHBOR_PLACES.bookstore.door.x },
  { kind: 'konbini', name: 'コンビニ', ...NEIGHBOR_PLACES.konbini.building, doorX: NEIGHBOR_PLACES.konbini.door.x },
] as const;
const home = { kind: 'home', name: 'アパート', ...NEIGHBOR_PLACES.home.building, doorX: NEIGHBOR_PLACES.home.door.x } as const;
/** The evening venue uses its reserved station-south plot, away from the relocated railway. */
const izakaya = { kind: 'izakaya', name: '居酒屋', ...NEIGHBOR_PLACES.izakaya.building, doorX: NEIGHBOR_PLACES.izakaya.door.x } as const;
const places = [...shops, home, izakaya];
type Place = typeof places[number];
const facilityId = (place: Place) => place.kind === 'home' ? NEIGHBOR_HOME_ID : place.kind === 'izakaya' ? NEIGHBOR_IZAKAYA_ID : `neighbor-shop-${place.kind}`;

export const NEIGHBOR_LIVING_FACILITIES: readonly FacilityDef[] = places.map(place => ({
  id: facilityId(place), name: place.name, kind: place.kind === 'izakaya' ? 'cafe' : place.kind, areaId: 'town-neighbor', interior: 'full', state: 'open',
}));
export const NEIGHBOR_LIVING_BUILDINGS: readonly ObjectDef[] = places.map(place => ({
  id: `${facilityId(place)}-building`, kind: place.kind === 'home' ? 'apartment' : 'shop', style: place.kind === 'home' ? '2' : place.kind,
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
/** The neighboring branches have authored floor plans, retaining their shared shopping/story event keys. */
const neighborShops: Readonly<Record<typeof shops[number]['kind'], ShopInteriorDefinition>> = {
  cafe: {
    id: 'cafe', name: '隣町のカフェ', width: 20, height: 15, floor: T.FLOOR_WOOD, doorX: 9,
    outdoorDoor: NEIGHBOR_PLACES.cafe.door,
    clerk: { name: 'カフェのマスター', sprite: 'clerk', x: 16, y: 1, line: '大学通りの散歩帰りかな。ひきたてのコーヒーをどうぞ。' },
    furnishings: [
      { id: 'entry-rug', kind: 'shop-rug', style: 'cafe', x: 8, y: 13, w: 4, h: 1, solid: false, layer: 'decal' },
      { id: 'lounge-rug', kind: 'shop-rug', style: 'cafe', x: 12, y: 10, w: 6, h: 3, solid: false, layer: 'decal' },
      { id: 'brew-bar', kind: 'cafe-brew-bar', x: 1, y: 1, w: 7, h: 1, name: '長いコーヒーバー', line: '豆の瓶とサイフォンが並ぶ、木造の長いカウンター。' },
      { id: 'cake-case', kind: 'cafe-cake-case', x: 9, y: 1, w: 3, h: 1, name: '今日のケーキ', line: '手書きの札を添えたケーキが、少しずつ並んでいる。' },
      { id: 'counter', kind: 'cafe-counter', x: 14, y: 2, w: 3, h: 1 },
      { id: 'counter-side', kind: 'cafe-counter', style: 'side', x: 17, y: 2, w: 2, h: 1 },
      { id: 'end-cap', kind: 'counter-side-panel', x: 18, y: 1, w: 1, h: 1 },
      { id: 'window-west', kind: 'window', x: 1, y: 0, w: 4, h: 1, solid: false, layer: 'decal' },
      { id: 'chair-nw-l', kind: 'cafe-chair', facing: 'right', x: 2, y: 4, w: 1, h: 1 },
      { id: 'table-north-west', kind: 'cafe-table', style: 'coffee-cake', x: 3, y: 4, w: 2, h: 1, name: '窓際の読書席', line: '窓から大学通りを眺められる、小さな読書席。' },
      { id: 'chair-nw-r', kind: 'cafe-chair', facing: 'left', x: 5, y: 4, w: 1, h: 1, layer: 'decal' },
      { id: 'table-north-east', kind: 'cafe-table', style: 'morning-toast', x: 10, y: 5, w: 4, h: 1, name: '大きな相席テーブル', line: 'ノートを広げる学生や、朝食を楽しむ人のための長いテーブル。' },
      { id: 'chair-study-west', kind: 'cafe-chair', facing: 'up', x: 10, y: 6, w: 1, h: 1 },
      { id: 'chair-study-east', kind: 'cafe-chair', facing: 'up', x: 13, y: 6, w: 1, h: 1 },
      // The southwest seat and adjacent aisle are also used by Aoi's story scenes.
      { id: 'chair-sw-l', kind: 'cafe-chair', facing: 'right', x: 2, y: 8, w: 1, h: 1 },
      { id: 'table-south-west', kind: 'cafe-table', style: 'teapot', x: 3, y: 8, w: 2, h: 1, name: '紅茶の席', line: 'ティーポットを囲んで、ゆっくり相談できるテーブル。' },
      { id: 'chair-sw-r', kind: 'cafe-chair', facing: 'left', x: 5, y: 8, w: 1, h: 1 },
      { id: 'chair-se-l', kind: 'cafe-chair', facing: 'right', x: 13, y: 9, w: 1, h: 1 },
      { id: 'table-south-east', kind: 'cafe-table', style: 'soda', x: 14, y: 9, w: 2, h: 1, name: '奥のソーダ席', line: 'クリームソーダを飲みながら、友達と話せる静かな席。' },
      { id: 'chair-se-r', kind: 'cafe-chair', facing: 'left', x: 16, y: 9, w: 1, h: 1, layer: 'decal' },
      { id: 'sofa', kind: 'cafe-sofa', x: 13, y: 12, w: 4, h: 1 },
      { id: 'lounge-table', kind: 'cafe-table', style: 'coffee-cake', x: 14, y: 11, w: 2, h: 1 },
      { id: 'menu-board', kind: 'cafe-menu-board', x: 7, y: 11, w: 1, h: 1, name: 'メニューボード', line: '今日のブレンド、学生向けのランチとWi-Fiの案内が書いてある。' },
      { id: 'plant', kind: 'cafe-plant', x: 18, y: 6, w: 1, h: 1 },
    ],
  },
  bookstore: {
    id: 'bookstore', name: '隣町の本屋', width: 21, height: 14, floor: T.FLOOR_WOOD, doorX: 9,
    outdoorDoor: NEIGHBOR_PLACES.bookstore.door,
    clerk: { name: '本屋の店主', sprite: 'clerk', x: 17, y: 1, line: '専門書から小説まで置いています。気になる分野を教えてください。' },
    furnishings: [
      { id: 'entry-rug', kind: 'shop-rug', style: 'bookstore', x: 8, y: 11, w: 4, h: 2, solid: false, layer: 'decal' },
      { id: 'back-books-west', kind: 'bookstore-tall-shelf', style: 'a', x: 1, y: 1, w: 5, h: 1 },
      { id: 'back-books-east', kind: 'bookstore-tall-shelf', style: 'b', x: 7, y: 1, w: 5, h: 1 },
      { id: 'humanities', kind: 'bookstore-tall-shelf', style: 'a', x: 1, y: 4, w: 5, h: 1, name: '人文書の棚', line: '歴史や言葉、まちの暮らしを考える本が並んでいる。' },
      { id: 'science', kind: 'bookstore-tall-shelf', style: 'b', x: 1, y: 7, w: 5, h: 1, name: '理工書の棚', line: '数学と情報科学の入門書から、研究用の専門書までそろっている。' },
      { id: 'flat-novels', kind: 'bookstore-flat-table', style: 'novels', x: 7, y: 4, w: 5, h: 2, name: '新刊の特集台', line: '大学の先生と学生が選んだ新刊に、おすすめの短い文章が添えられている。' },
      { id: 'picture-books', kind: 'bookstore-picture-shelf', x: 14, y: 5, w: 5, h: 1, name: '絵本と地域の本', line: '川辺の散歩や季節の行事を描いた本も置いてある。' },
      { id: 'comics-table', kind: 'bookstore-flat-table', style: 'comics', x: 7, y: 9, w: 5, h: 1, name: '文庫と漫画', line: '通学の合間に読める、小さな本のコーナー。' },
      { id: 'magazines', kind: 'bookstore-magazine-rack', x: 1, y: 10, w: 5, h: 1, name: '雑誌の棚', line: '建築、音楽、旅行の雑誌が表紙を見せて並んでいる。' },
      { id: 'reading-table', kind: 'table', x: 15, y: 8, w: 3, h: 1 },
      { id: 'reading-bench', kind: 'bench', x: 15, y: 10, w: 3, h: 1 },
      { id: 'counter', kind: 'bookstore-counter', x: 15, y: 2, w: 3, h: 1 },
      { id: 'counter-side', kind: 'bookstore-counter', style: 'side', x: 18, y: 2, w: 2, h: 1 },
      { id: 'end-cap', kind: 'counter-side-panel', x: 19, y: 1, w: 1, h: 1 },
      { id: 'plant', kind: 'plant', x: 19, y: 11, w: 1, h: 1 },
    ],
  },
  konbini: {
    id: 'konbini', name: '隣町のコンビニ', width: 17, height: 12, floor: T.FLOOR_CLASS, doorX: 8,
    outdoorDoor: NEIGHBOR_PLACES.konbini.door,
    clerk: { name: 'コンビニの店員', sprite: 'clerk', x: 13, y: 2, line: 'お昼のお弁当も、通学途中の飲み物もそろっていますよ。' },
    furnishings: [
      { id: 'floor', kind: 'shop-floor', style: 'tile', x: 1, y: 1, w: 15, h: 10, solid: false, layer: 'decal' },
      { id: 'entry-rug', kind: 'shop-rug', style: 'konbini', x: 7, y: 10, w: 4, h: 1, solid: false, layer: 'decal' },
      { id: 'drinks', kind: 'konbini-cooler', style: 'drinks', x: 1, y: 1, w: 8, h: 1, name: '飲み物のケース', line: '通学や仕事の合間に持っていけるお茶とジュースが冷えている。' },
      { id: 'magazines', kind: 'konbini-magazine', x: 10, y: 1, w: 6, h: 1 },
      { id: 'lunch', kind: 'konbini-food-shelf', x: 2, y: 4, w: 7, h: 1, name: 'お弁当の島', line: 'おにぎりやお弁当を選びやすい、横に長い陳列台。' },
      { id: 'snacks', kind: 'konbini-snack-shelf', x: 2, y: 7, w: 3, h: 1, name: 'お菓子の棚', line: '小分けのお菓子と、みんなで食べる袋のお菓子。' },
      { id: 'daily', kind: 'konbini-daily-shelf', x: 7, y: 7, w: 3, h: 1, name: '日用品の棚', line: 'ノートやペン、電池など、急に必要になったものが並ぶ。' },
      { id: 'freezer', kind: 'konbini-ice-freezer', x: 12, y: 8, w: 3, h: 1 },
      { id: 'counter', kind: 'konbini-counter', x: 11, y: 3, w: 3, h: 1 },
      { id: 'counter-side', kind: 'konbini-counter', style: 'side', x: 14, y: 3, w: 2, h: 1 },
      { id: 'end-cap', kind: 'counter-side-panel', x: 15, y: 2, w: 1, h: 1 },
    ],
  },
};

function shopRoom(place: typeof shops[number]): AreaDef {
  const source = createShopInterior(neighborShops[place.kind]);
  const id = `${facilityId(place)}-interior`;
  return { ...source, id, name: `隣町の${place.name}`,
    objects: source.objects.map(item => ({ ...item, id: `neighbor-${item.id}` })),
    interactions: source.interactions.map(item => ({ ...item,
      id: place.kind === 'konbini' && item.eventKey === 'shopping.konbini.clerk' ? 'neighbor-konbini-clerk' : `neighbor-${item.id}`,
      ...(place.kind === 'cafe' && item.eventKey === 'optional.cafe.friend' ? { x: 16, y: 9 } : {}),
    })),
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
