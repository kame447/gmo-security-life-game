import type { AreaDef, FacilityDef, ObjectDef } from '../core/types';
import { plantStreetTrees } from './towns/street-trees';
import { INTERIOR_ENTRIES } from './interiors';
import { MAIN_STATION_LAYOUT } from './landmarks';
import { SHOP_ENTRANCES } from './shops';
import { isRoad, T } from './tiles';
import { MAIN_RESIDENTIAL_PLOTS, MAIN_SHOP_PLOTS, mainShopBuildings, mainShopDoor } from './towns/main-plan';
import { layBuildingWalkways } from './towns/building-grounds';
import { applyRailSwitches, townRailLayout } from './rail-layout';
import { applyRailProtection } from './rail-protection';

const shops = [
  ['greengrocer', '八百屋'], ['bookstore', '本屋'], ['candy', '駄菓子屋'],
  ['konbini', 'コンビニ'], ['bakery', 'パン屋'], ['cafe', 'カフェ'], ['pharmacy', '薬局'],
] as const;

export const FACILITIES: FacilityDef[] = [
  { id: 'home-family', kind: 'home', name: '自宅', areaId: 'town-main', interior: 'full', state: 'open' },
  { id: 'school', kind: 'school', name: '中学校', areaId: 'town-main', interior: 'full', state: 'open' },
  { id: 'school-gym', kind: 'gym', name: '体育館', areaId: 'town-main', interior: 'background', state: 'open' },
  { id: 'station', kind: 'station', name: '町の駅', areaId: 'town-main', interior: 'full', state: 'open' },
  { id: 'park', kind: 'park', name: '川沿い公園', areaId: 'town-main', interior: 'interaction', state: 'open' },
  ...shops.map(([id, name]) => ({ id: `shop-${id}`, kind: id, name, areaId: 'town-main', interior: 'full' as const, state: 'open' as const })),
];

/** Pure, deterministic map data. Reference PNG is a design reference, never a runtime asset. */
export function createTown(): AreaDef {
  const width = 128, height = MAIN_STATION_LAYOUT.townHeight;
  const ground = new Uint8Array(width * height).fill(T.GRASS);
  const objects: ObjectDef[] = [];
  const at = (x: number, y: number) => ground[y * width + x];
  const rect = (x: number, y: number, w: number, h: number, tile: number) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) ground[yy * width + xx] = tile;
  };
  const object = (kind: string, x: number, y: number, w: number, h: number, style?: string, solid = true, facilityId?: string, id = `town-${kind}-${x}-${y}`) => {
    objects.push({ id, kind, x, y, w, h, style, solid, facilityId,
      layer: solid ? 'sorted' : 'decal' });
  };
  // The wider east–west avenue carries the existing traffic scene. Local streets
  // feed it from residential blocks; the station has its own smaller access loop.
  const horizontal = [
    { x: 0, y: 9, w: 128, h: 2 }, { x: 0, y: 23, w: 82, h: 2 },
    { x: 0, y: 38, w: 128, h: 3 }, { x: 0, y: 55, w: 82, h: 3 },
    { x: 0, y: 76, w: 128, h: 3 }, { x: 0, y: 90, w: 58, h: 2 },
    { x: 79, y: 92, w: 37, h: 2 },
  ];
  const vertical = [
    { x: 26, y: 0, w: 3, h: height }, { x: 44, y: 9, w: 2, h: 32 },
    { x: 62, y: 9, w: 2, h: 32 }, { x: 79, y: 9, w: 3, h: height - 9 },
    { x: 56, y: 55, w: 2, h: height - 55 }, { x: 125, y: 0, w: 3, h: height },
  ];
  for (const r of [...horizontal, ...vertical]) rect(r.x, r.y, r.w, r.h, T.ASPHALT);
  const roadMask = ground.slice();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (at(x, y) !== T.GRASS) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height &&
          roadMask[(y + dy) * width + x + dx] === T.ASPHALT) ground[y * width + x] = T.SIDEWALK;
    }
  }
  for (const r of horizontal) if (r.h === 3) for (let x = r.x; x < r.x + r.w; x++) {
    if (!vertical.some(v => x >= v.x - 1 && x <= v.x + v.w && r.y >= v.y && r.y < v.y + v.h)) rect(x, r.y + 1, 1, 1, T.LANE_H);
  }
  for (const v of vertical) {
    if (v.w === 3) for (let y = v.y; y < v.y + v.h; y++) {
      if (!horizontal.some(r => y >= r.y - 1 && y <= r.y + r.h && v.x >= r.x && v.x < r.x + r.w)) rect(v.x + 1, y, 1, 1, T.LANE_V);
    }
    for (const r of horizontal) {
      if (r.y < v.y || r.y >= v.y + v.h || v.x < r.x || v.x >= r.x + r.w) continue;
      if (v.x > r.x) rect(v.x - 1, r.y, 1, r.h, T.ZEBRA_H);
      if (v.x + v.w < r.x + r.w) rect(v.x + v.w, r.y, 1, r.h, T.ZEBRA_H);
      if (r.y > v.y) rect(v.x, r.y - 1, v.w, 1, T.ZEBRA_V);
      if (r.y + r.h < v.y + v.h) rect(v.x, r.y + r.h, v.w, 1, T.ZEBRA_V);
    }
  }
  // A continuous southern footway serves the deeper plots behind the station.
  rect(58, 94, 21, 1, T.PARKPATH);
  rect(56, 94, 2, 1, T.ZEBRA_V);
  rect(79, 94, 3, 1, T.ZEBRA_V);

  const water = (x: number, y: number, w: number, h: number) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      ground[yy * width + xx] = isRoad(at(xx, yy)) ? T.BRIDGE : T.WATER;
    }
  };
  water(84, 0, 5, 46); water(84, 44, 37, 5); water(116, 44, 5, height - 44);
  // Road bridges keep a pedestrian edge on both sides of the carriageway.
  for (const y of [8, 11, 37, 41]) rect(83, y, 7, 1, T.BRIDGE);
  for (const y of [75, 79]) rect(115, y, 7, 1, T.BRIDGE);
  // This footbridge and the protected level crossing continue the school-to-park route.
  rect(100, 41, 2, 34, T.PARKPATH); rect(100, 44, 2, 5, T.BRIDGE);

  for (const plot of MAIN_RESIDENTIAL_PLOTS) {
    const { id, kind, x, y, w, h, style, streetY, yard } = plot;
    const front = y + h, doorX = x + Math.floor(w / 2);
    // The building sprite has transparent margins: keep the surrounding lawn under it.
    rect(x, y, w, h, T.GRASS);
    rect(x, front, w, streetY - front, yard === 'court' ? T.PLAZA : T.GARDEN);
    rect(doorX, front, 1, streetY - front, T.PARKPATH);
    object(kind, x, y, w, h, style, true, undefined, id);
    if (yard === 'drive') {
      rect(x, front, 3, streetY - front, T.PARKING);
      object('car', x, front, 2, 1, style.includes('white') ? '0' : '2', true, undefined, `${id}-car`);
    } else if (yard === 'bikes') {
      const rackX = w >= 9 ? x + w - 3 : x;
      rect(rackX, front, 3, 1, T.PLAZA);
      object('bike-rack', rackX, front, 3, 1, undefined, true, undefined, `${id}-bikes`);
    } else if (yard === 'tree') {
      object('tree', x, front, 1, 1, style.includes('cedar') ? 'dark' : 'green', true, undefined, `${id}-tree`);
    } else if (yard === 'flowers') {
      object('flowerbed', x, front, 2, 1, undefined, false, undefined, `${id}-flowers`);
    } else if (streetY - front >= 2) {
      object('bench', x, front + 1, 2, 1, undefined, true, undefined, `${id}-bench`);
    }
  }

  // The family garden and neighborhood interactions stay at their familiar address.
  rect(31, 26, 9, 11, T.GARDEN);
  rect(31, 26, 9, 1, T.HEDGE); rect(31, 36, 9, 1, T.HEDGE);
  rect(31, 26, 1, 11, T.HEDGE); rect(39, 26, 1, 11, T.HEDGE);
  rect(37, 36, 2, 1, T.GRASS); rect(35, 32, 1, 5, T.PARKPATH);
  object('house', 32, 27, 6, 5, '1', true, 'home-family');
  object('flowerbed', 32, 34, 2, 1, undefined, false);
  rect(30, 26, 1, 8, T.GARDEN); rect(40, 26, 3, 10, T.GARDEN);
  object('tree', 30, 27, 1, 1, 'green'); object('tree', 30, 31, 1, 1, 'dark');
  object('tree', 41, 27, 1, 1, 'green'); object('tree', 42, 30, 1, 1, 'green');
  object('tree', 15, 34, 1, 1, 'green');
  object('flowerbed', 40, 31, 2, 1, undefined, false);
  object('board', 37, 36, 2, 1); object('postbox', 41, 36, 1, 1);

  // Individually sized shops open onto generous aprons along the market street.
  // Stable object IDs preserve existing inventory and editor references after the move.
  for (const plot of MAIN_SHOP_PLOTS) {
    // Only the frontage is paved; do not expose a rectangular dirt foundation behind the roof.
    rect(plot.x, plot.y, plot.w, plot.h, T.GRASS);
    rect(plot.x, plot.y + plot.h, plot.w, plot.streetY - plot.y - plot.h, T.PLAZA);
  }
  objects.push(...mainShopBuildings());
  // A two-tile passage and planted edges replace the oversized isolated paved strip.
  // The small north court connects the low candy shop to the taller bookshop block.
  rect(38, 43, 6, 11, T.GARDEN); rect(40, 42, 2, 12, T.PARKPATH);
  rect(43, 43, 8, 4, T.GARDEN); rect(43, 43, 8, 1, T.PARKPATH);
  rect(49, 43, 2, 7, T.PARKPATH);
  object('flowerbed', 38, 44, 2, 1, undefined, false, undefined, 'town-bookshop-side-flowers');
  object('flowerbed', 42, 44, 2, 1, undefined, false, undefined, 'town-market-lane-flowers');
  object('flowerbed', 45, 44, 2, 1, undefined, false, undefined, 'town-candy-court-flowers');
  object('bench', 45, 45, 2, 1, undefined, true, undefined, 'town-candy-court-bench');
  rect(51, 43, 9, 11, T.PLAZA);
  object('tree', 52, 48, 1, 1, 'green'); object('tree', 55, 48, 1, 1, 'green');
  object('flowerbed', 53, 48, 2, 1, undefined, false);
  object('bench', 53, 50, 2, 1); object('lamp', 52, 52, 1, 1); object('lamp', 55, 52, 1, 1);
  object('bench', 30, 52, 2, 1); object('flowerbed', 14, 52, 2, 1, undefined, false);
  object('bench', 61, 53, 2, 1); object('flowerbed', 66, 53, 2, 1, undefined, false);
  object('bike-rack', 70, 53, 3, 1); object('vending', 50, 53, 1, 1);

  const station = MAIN_STATION_LAYOUT.building;
  rect(58, 64, 4, 11, T.PLAZA); rect(74, 64, 5, 11, T.PLAZA);
  rect(62, 68, 12, 7, T.PLAZA);
  // Two approaches enter a small drop-off loop; the station door opens onto a separate forecourt.
  rect(58, 70, 21, 4, T.ASPHALT); rect(64, 71, 8, 2, T.GARDEN);
  rect(58, 70, 2, 4, T.ZEBRA_H); rect(77, 70, 2, 4, T.ZEBRA_H);
  rect(58, 74, 21, 1, T.PARKPATH);
  object('station', station.x, station.y, station.w, station.h, undefined, true, 'station', 'town-station-12-59');
  object('bike-rack', 59, 65, 3, 1); object('bench', 60, 69, 2, 1);
  object('tree', 65, 71, 1, 1, 'green'); object('flowerbed', 68, 71, 3, 1, undefined, false);
  object('busstop', 76, 69, 1, 1, undefined, true, undefined, 'town-busstop-72-91');
  object('lamp', 74, 68, 1, 1);
  // The convenience store has a short loading/parking bay. The cafe has a quiet terrace.
  rect(41, 73, 12, 2, T.PLAZA); rect(51, 69, 4, 4, T.PARKING);
  object('car', 52, 70, 2, 1, '2'); object('tree', 53, 66, 1, 1, 'green');
  rect(13, 65, 11, 2, T.PLAZA); rect(13, 74, 11, 1, T.PLAZA);
  object('bike-rack', 16, 65, 3, 1); object('bench', 14, 74, 2, 1);
  object('flowerbed', 21, 74, 2, 1, undefined, false);

  // A fenced school campus keeps the field intact and routes pedestrians around it.
  rect(90, 12, 33, 1, T.HEDGE);
  rect(90, 13, 1, 23, T.FENCE); rect(122, 13, 1, 23, T.FENCE);
  rect(90, 35, 33, 1, T.FENCE); rect(100, 35, 3, 2, T.SIDEWALK);
  rect(98, 35, 2, 1, T.DIRT); rect(103, 35, 2, 1, T.DIRT);
  const gateNameplate = { x: 98, y: 35, w: 2 };
  object('school-gatepost', gateNameplate.x, gateNameplate.y, gateNameplate.w, 1, 'nameplate', true, undefined, 'town-sign-102-20');
  object('school-gatepost', 103, 35, 2, 1);
  rect(91, 21, 31, 14, T.DIRT);
  object('school', 94, 13, 20, 7, undefined, true, 'school');
  object('gym', 115, 14, 6, 7, undefined, true, 'school-gym');
  rect(101, 20, 5, 1, T.PLAZA); rect(96, 21, 26, 2, T.PLAZA);
  rect(96, 23, 2, 12, T.PARKPATH); rect(96, 33, 7, 2, T.PARKPATH);
  object('track', 98, 23, 16, 9, undefined, false);
  for (const [x, facing] of [[94, 'right'], [118, 'left']] as const) {
    objects.push({ id: `town-goal-${x}-26`, kind: 'goal', x, y: 26, w: 1, h: 2, solid: true, layer: 'sorted', facing });
  }
  object('tree', 92, 17, 1, 1, 'cherry'); object('tree', 92, 33, 1, 1, 'cherry');
  object('tree', 120, 23, 1, 1, 'cherry', true, undefined, 'town-tree-120-22');
  object('tree', 120, 33, 1, 1, 'cherry');
  object('bike-rack', 91, 22, 3, 1);

  // River greenway: a quiet lookout north of the tracks, a play area south of them.
  rect(91, 52, 20, 2, T.PARKPATH); rect(93, 54, 5, 3, T.PLAZA);
  object('bench', 94, 55, 2, 1); object('flowerbed', 96, 54, 2, 1, undefined, false);
  rect(83, 69, 12, 3, T.PARKPATH); rect(94, 69, 11, 6, T.PLAZA);
  rect(104, 68, 9, 7, T.SAND); rect(113, 64, 2, 12, T.PARKPATH);
  rect(90, 72, 4, 2, T.PLAZA); rect(104, 74, 9, 1, T.PARKPATH);
  object('gazebo', 96, 66, 4, 3, undefined, true, 'park', 'town-gazebo-96-56');
  object('slide', 106, 72, 2, 2, undefined, true, undefined, 'town-slide-106-64');
  object('swing', 106, 69, 3, 1, undefined, true, undefined, 'town-swing-106-61');
  object('bench', 91, 73, 2, 1, undefined, true, undefined, 'town-bench-92-63');
  object('bench', 102, 67, 2, 1, undefined, true, undefined, 'town-bench-102-58');
  object('lamp', 92, 68, 1, 1, undefined, true, undefined, 'town-lamp-92-57');
  object('lamp', 103, 73, 1, 1, undefined, true, undefined, 'town-lamp-103-62');
  object('bike-rack', 93, 65, 3, 1);
  for (const [x, y, style] of [
    [86, 51, 'green'], [89, 54, 'cherry'], [92, 50, 'green'], [105, 50, 'green'],
    [110, 51, 'cherry'], [113, 55, 'green'], [85, 65, 'green'], [89, 67, 'cherry'],
    [93, 64, 'green'], [102, 65, 'cherry'], [109, 65, 'green'], [111, 73, 'cherry'],
    [85, 74, 'green'], [88, 73, 'cherry'], [11, 2, 'dark'], [24, 3, 'green'],
    [41, 3, 'green'], [59, 2, 'dark'], [76, 3, 'green'], [123, 4, 'cherry'],
    [123, 17, 'cherry'], [123, 31, 'cherry'], [83, 51, 'green'],
  ] as const) object('tree', x, y, 1, 1, style);

  const beforeBank = ground.slice();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (at(x, y) !== T.GRASS && at(x, y) !== T.SIDEWALK) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height &&
          beforeBank[(y + dy) * width + x + dx] === T.WATER) ground[y * width + x] = T.BANK;
    }
  }
  // Passage ground belongs to the plot, while the wall only occupies its lower half.
  // Lay it before railway protection so a rear lane can never punch a hole in the verge.
  layBuildingWalkways(ground, width, height, objects);
  // Rail is laid after the street plan, so its marked crossings and protection band
  // follow the exact walking network instead of leaving passable gaps in the fence.
  for (let y = MAIN_STATION_LAYOUT.trackY; y < MAIN_STATION_LAYOUT.trackY + MAIN_STATION_LAYOUT.trackRows; y++) for (let x = 0; x < width; x++) {
    const previous = at(x, y);
    ground[y * width + x] = previous === T.WATER ? T.RAIL_BRIDGE
      : isRoad(previous) || previous === T.SIDEWALK || previous === T.PARKPATH ? T.CROSSING : T.RAIL;
  }
  applyRailSwitches(ground, width, townRailLayout(MAIN_STATION_LAYOUT));
  for (const y of [MAIN_STATION_LAYOUT.trackY, MAIN_STATION_LAYOUT.trackY + MAIN_STATION_LAYOUT.trackRows - 1]) for (let x = 0; x < width; x++) {
    if (at(x, y) === T.RAIL && ((x > 0 && at(x - 1, y) === T.CROSSING) || (x + 1 < width && at(x + 1, y) === T.CROSSING))) {
      ground[y * width + x] = T.CROSSING_SIGNAL;
    }
  }
  applyRailProtection(ground, width, height, townRailLayout(MAIN_STATION_LAYOUT));
  const town: AreaDef = {
    id: 'town-main', name: 'いつもの町', kind: 'outdoor', width, height, ground, objects,
    districts: [
      { id: 'town-residential-west', name: '住宅街', x: 0, y: 0, w: 84, h: 41 },
      { id: 'town-center', name: '駅前・商店街', x: 0, y: 41, w: 84, h: 38 },
      { id: 'town-school-north', name: '学校の周り', x: 84, y: 0, w: 44, h: 42 },
      { id: 'town-riverside-park', name: '川沿い公園', x: 84, y: 42, w: 44, h: 37 },
      { id: 'town-residential-south', name: '駅南の住宅街', x: 0, y: 79, w: 128, h: height - 79 },
    ],
    portals: [
      { id: 'home-enter', from: { x: 35, y: 31 }, to: { ...INTERIOR_ENTRIES.home }, facilityId: 'home-family' },
      { id: 'school-enter', from: { x: 103, y: 19, w: 2 }, to: { ...INTERIOR_ENTRIES.classroom }, facilityId: 'school' },
      { id: 'konbini-enter', from: mainShopDoor('konbini'), to: { ...INTERIOR_ENTRIES.konbini }, facilityId: 'shop-konbini' },
      ...SHOP_ENTRANCES,
      { id: 'station-enter', from: { ...MAIN_STATION_LAYOUT.entrance }, to: { ...INTERIOR_ENTRIES.station }, facilityId: 'station' },
    ],
    interactions: [
      { id: 'neighbor-grandma', kind: 'npc', name: '近所のおばあさん', x: 40, y: 33, sprite: 'grandma', facing: 'down', solid: true, eventKey: 'neighborhood.grandma', lines: ['おかえり。今日も学校は楽しかった？'] },
      { id: 'neighborhood-board', kind: 'sign', name: '町の掲示板', x: 37, y: 36, w: 2, solid: true, eventKey: 'neighborhood.board', lines: ['今度の日曜日は、公園の掃除だって。'] },
      { id: 'neighborhood-cat', kind: 'npc', name: 'ねこ', x: 42, y: 36, sprite: 'cat', facing: 'down', solid: true, eventKey: 'neighborhood.cat', lines: ['にゃあ。日なたでのんびりしている。'] },
      { id: 'school-route-sign', kind: 'sign', name: '中学校の正門', ...gateNameplate, solid: true, eventKey: 'school.route', lines: ['中学校の正門だ。'] },
      { id: 'school-guard', kind: 'npc', name: '見守りの人', x: 104, y: 36, sprite: 'guard', facing: 'left', solid: true, eventKey: 'school.guard', lines: ['おはよう！ 車をよく見て渡ろうね。'] },
      { id: 'park-friend', kind: 'npc', name: '友達', x: 100, y: 71, sprite: 'haru', facing: 'left', solid: true, eventKey: 'park.friend', lines: ['一緒に遊ぼう！ 何をして遊ぶ？'] },
      { id: 'park-slide', kind: 'object', name: '滑り台', x: 106, y: 72, w: 2, h: 2, solid: true, eventKey: 'park.slide', lines: ['てっぺんから、川と電車が見えるよ。'] },
      { id: 'candy-shopkeeper', kind: 'npc', name: '駄菓子屋の店主', x: 48, y: 53, sprite: 'shopkeeper', facing: 'down', solid: true, eventKey: 'shopping.candy', lines: ['いらっしゃい。今日のおやつはどれにする？'] },
      { id: 'shopping-vending', kind: 'object', name: '自動販売機', x: 50, y: 53, solid: true, eventKey: 'shopping.vending', lines: ['冷たい飲み物が並んでいる。どれにしようかな。'] },
      { id: 'neighborhood-postbox', kind: 'object', name: 'ポスト', x: 41, y: 36, solid: true, eventKey: 'neighborhood.postbox', lines: ['手紙はここから旅に出るんだね。'] },
      { id: 'station-busstop', kind: 'sign', name: 'バス停', x: 76, y: 69, solid: true, eventKey: 'station.busstop', lines: ['次のバスは、駅から図書館まで行くんだって。'] },
    ],
  };
  // 通り沿いに街路樹を等間隔に植える（建物・出入口・話しかける相手を避ける）。
  town.objects.push(...plantStreetTrees(town));
  return town;
}
