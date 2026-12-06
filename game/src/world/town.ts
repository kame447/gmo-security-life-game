import { hash2 } from '../core/coords';
import type { AreaDef, FacilityDef, ObjectDef } from '../core/types';
import { INTERIOR_ENTRIES } from './interiors';
import { LANDMARKS, MAIN_STATION_LAYOUT } from './landmarks';
import { SHOP_ENTRANCES } from './shops';
import { isRoad, isSolidGround, T } from './tiles';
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
  const horizontal = [[9, 2, 128], [23, 2, 82], [38, 3, 128], [55, 3, 82], [76, 3, 128]];
  const vertical = [[26, 3, 0, 58], [44, 2, 9, 41], [62, 2, 9, 41], [79, 3, 9, height], [56, 2, 55, height], [125, 3, 0, height]];
  horizontal.forEach(([y, h, w]) => rect(0, y, w, h, T.ASPHALT));
  vertical.forEach(([x, w, y, end]) => rect(x, y, w, end - y, T.ASPHALT));
  const roadMask = ground.slice();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (at(x, y) !== T.GRASS) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && roadMask[(y + dy) * width + x + dx] === T.ASPHALT) ground[y * width + x] = T.SIDEWALK;
    }
  }
  // Markings stop at junctions; crossings flank each junction instead of painting its center.
  horizontal.forEach(([y, h, w]) => {
    if (h === 3) for (let x = 0; x < w; x++) {
      if (!vertical.some(([vx, vw, vy, end]) => x >= vx - 1 && x <= vx + vw && y >= vy && y < end)) rect(x, y + 1, 1, 1, T.LANE_H);
    }
  });
  vertical.forEach(([x, w, y, end]) => {
    if (w === 3) for (let yy = y; yy < end; yy++) {
      if (!horizontal.some(([hy, hh, hw]) => yy >= hy - 1 && yy <= hy + hh && x < hw)) rect(x + 1, yy, 1, 1, T.LANE_V);
    }
    horizontal.forEach(([hy, hh, hw]) => {
      if (hy < y || hy >= end || x >= hw) return;
      if (x > 0) rect(x - 1, hy, 1, hh, T.ZEBRA_H);
      if (x + w < hw) rect(x + w, hy, 1, hh, T.ZEBRA_H);
      if (hy > y) rect(x, hy - 1, w, 1, T.ZEBRA_V);
      if (hy + hh < end) rect(x, hy + hh, w, 1, T.ZEBRA_V);
    });
  });
  const water = (x: number, y: number, w: number, h: number) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      ground[yy * width + xx] = isRoad(at(xx, yy)) || at(xx, yy) === T.BRIDGE ? T.BRIDGE : T.WATER;
    }
  };
  water(84, 0, 5, 46); water(84, 44, 37, 5); water(116, 44, 5, height - 44);
  rect(100, 41, 2, 14, T.PARKPATH); rect(100, 44, 2, 5, T.BRIDGE);
  for (let y = MAIN_STATION_LAYOUT.trackY; y < MAIN_STATION_LAYOUT.trackY + MAIN_STATION_LAYOUT.trackRows; y++) for (let x = 0; x < width; x++) {
    // The same ground tile controls rendering and collision. Include the public sidewalks in each crossing.
    const previous = at(x, y);
    ground[y * width + x] = previous === T.WATER ? T.RAIL_BRIDGE
      : isRoad(previous) || previous === T.SIDEWALK ? T.CROSSING : T.RAIL;
  }
  // 駅の区間は北の行の1線。両端のポイントを経て、外側は上下線の2線。
  applyRailSwitches(ground, width, townRailLayout(MAIN_STATION_LAYOUT));
  // Signal posts stand on blocked railway land, preserving the public door fronts alongside it.
  for (const y of [MAIN_STATION_LAYOUT.trackY, MAIN_STATION_LAYOUT.trackY + MAIN_STATION_LAYOUT.trackRows - 1]) for (let x = 0; x < width; x++) {
    if (at(x, y) === T.RAIL && ((x > 0 && at(x - 1, y) === T.CROSSING) || (x + 1 < width && at(x + 1, y) === T.CROSSING))) {
      ground[y * width + x] = T.CROSSING_SIGNAL;
    }
  }

  // Two rows share a narrow garden/lane in deep blocks. Short frontages remain one row.
  const blocks = [
    ...[[1, 7], [12, 21], [26, 36]].flatMap(([y, end]) => [[1, 24], [30, 42], [47, 60], [65, 77]].map(([x, right]) => [x, y, right, end])),
    [90, 1, 123, 7], [1, 42, 24, 53], [30, 42, 77, 45],
  ];
  for (const [left, top, right, bottom] of blocks) {
    const depth = bottom - top + 1;
    const rows = depth >= 10 ? [top, bottom - 3] : [top];
    for (let row = 0; row < rows.length; row++) {
      const rowTop = rows[row], maxH = rows.length === 2 ? (row === 0 ? 5 : 4) : Math.min(6, depth);
      let x = left + (row === 1 ? Math.floor(hash2(left, top, 42) * 2) : 0);
      while (x + 4 <= right) {
        const r = hash2(x, rowTop, 5);
        // Tall northern rows compensate for the four-tile southern rows, which fit houses only.
        const apartment = maxH >= 5 && r >= 0.45 && r < 0.85;
        const w = apartment ? 6 + Math.floor(hash2(x, rowTop, 3) * 2) : 5 + Math.floor(hash2(x, rowTop, 9) * 2);
        const h = apartment ? Math.min(6, maxH) : Math.min(maxH, 4 + Math.floor(hash2(x, rowTop, 8) * 2));
        if (x + w - 1 > right) break;
        // Reserve the entire home garden independently of procedural neighbors.
        if (top === 26 && x <= 39 && x + w > 31) { x = 40; continue; }
        const y = rowTop;
        if (r < 0.85) {
          object(apartment ? 'apartment' : 'house', x, y, w, h, String(Math.floor(hash2(x, y, 13) * (apartment ? 4 : 5))));
          // Leave the shop-back lane and street sidewalks intact at the block edge.
          if (y + h <= bottom) rect(x, y + h, w, 1, T.GARDEN);
          const door = x + Math.floor(w / 2);
          const pathEnd = rows.length === 2 ? rows[1] - 1 : bottom + 1;
          for (let yy = y + h; yy <= Math.min(bottom, pathEnd); yy++) rect(door, yy, 1, 1, T.PARKPATH);
          if (y + h <= bottom && y + h !== rows[1] - 1 && w >= 6 && hash2(x, y, 21) < 0.5) object('car', x, y + h, 2, 1, String(Math.floor(hash2(x, y) * 4)));
        } else {
          rect(x, rowTop, w, maxH, T.GARDEN);
          if (r <= 0.93) {
            rect(x, rowTop, w, 2, T.PARKING);
            object('car', x + 1, rowTop + 1, 2, 1, String(Math.floor(hash2(x, rowTop) * 4)));
          }
          else object('tree', x + 1, rowTop + 1, 1, 1, 'green');
        }
        // One-tile breaks and irregular hedge fragments soften the street grid.
        if (x + w <= right) {
          rect(x + w, rowTop + 1, 1, Math.max(1, h - 2), T.HEDGE);
          object('tree', x + w, rowTop, 1, 1, hash2(x, rowTop) > 0.7 ? 'dark' : 'green');
        }
        x += w + 1;
      }
    }
    if (rows.length === 2) {
      for (let x = left; x <= right; x++) {
        if (top === 26 && x >= 31 && x <= 39) continue;
        rect(x, rows[1] - 1, 1, 1, T.PARKPATH);
      }
    }
  }
  rect(31, 26, 9, 11, T.GARDEN);
  rect(31, 26, 9, 1, T.HEDGE); rect(31, 36, 9, 1, T.HEDGE);
  rect(31, 26, 1, 11, T.HEDGE); rect(39, 26, 1, 11, T.HEDGE);
  // Inset the neighborhood notice board cleanly along the front hedge line without overlapping HEDGE tiles.
  rect(37, 36, 2, 1, T.GRASS);
  rect(35, 32, 1, 5, T.PARKPATH);
  object('house', 32, 27, 6, 5, '1', true, 'home-family');
  object('flowerbed', 32, 34, 2, 1, undefined, false);
  // Slivers beside the reserved family lot are neighboring gardens, not broad vacant grass.
  rect(30, 26, 1, 8, T.GARDEN); rect(40, 26, 3, 10, T.GARDEN);
  object('tree', 30, 27, 1, 1, 'green'); object('tree', 30, 31, 1, 1, 'dark');
  object('tree', 41, 27, 1, 1, 'green'); object('tree', 42, 30, 1, 1, 'green');
  object('flowerbed', 40, 31, 2, 1, undefined, false);

  rect(30, 46, 48, 1, T.PARKPATH);
  shops.forEach(([style], i) => {
    if (style !== 'konbini') object('shop', 30 + i * 7, 47, 6, 6, style, true, `shop-${style}`);
  });
  // Turn the former konbini lot (51,47) into a shopping-street pocket plaza while keeping x=51 and x=56 open.
  object('tree', 52, 48, 1, 1, 'green');
  object('flowerbed', 53, 48, 2, 1);
  object('tree', 55, 48, 1, 1, 'green');
  object('bench', 53, 50, 2, 1);
  object('lamp', 52, 52, 1, 1);
  object('lamp', 55, 52, 1, 1);
  // The one-tile gaps between shop footprints are paved alleys connecting both sides.
  rect(30, 47, 48, 7, T.PLAZA);
  rect(2, 59, 53, 9, T.PLAZA);
  // The station faces south; its north side adjoins the railway in the new southern area.
  const station = MAIN_STATION_LAYOUT.building;
  rect(station.x - 3, station.y, station.w + 6, height - station.y, T.PLAZA);
  // Connect the station forecourt to the two existing level crossings.
  rect(58, station.y + station.h, 20, 2, T.PARKPATH);
  // Keep the old object ID even though the building moved.
  object('station', station.x, station.y, station.w, station.h, undefined, true, 'station', 'town-station-12-59');
  object('busstop', 72, 91, 1, 1);
  object('vending', 50, 53, 1, 1);
  object('board', 37, 36, 2, 1);
  object('postbox', 41, 36, 1, 1);
  // The old cafe lot is a background residence, separate from the six linked shops.
  // Keep its stable ID so saved editor layouts continue to refer to the same object.
  objects.push({ id: 'town-shop-60-59', kind: 'apartment', x: 60, y: 59, w: 6, h: 6, style: '0',
    solid: true, facilityId: undefined, layer: 'sorted' });
  object('house', 70, 59, 5, 4, '3');
  object('apartment', 70, 66, 6, 5, '2');
  // Retain #69's relocated konbini, shop ID, front plaza, paths, and parking.
  object('shop', 60, 67, 6, 6, 'konbini', true, 'shop-konbini', 'town-shop-51-47');
  rect(59, 73, 8, 2, T.PLAZA);
  rect(67, 70, 3, 5, T.PARKING);
  rect(59, 65, 7, 1, T.PARKPATH);
  rect(72, 63, 6, 1, T.PARKPATH);
  rect(73, 71, 1, 4, T.PARKPATH);
  object('car', 67, 71, 2, 1, '2');

  rect(90, 12, 33, 1, T.HEDGE);
  rect(90, 13, 1, 23, T.FENCE); rect(122, 13, 1, 23, T.FENCE);
  rect(90, 35, 33, 1, T.FENCE); rect(100, 35, 3, 2, T.SIDEWALK);
  rect(98, 35, 2, 1, T.DIRT); rect(103, 35, 2, 1, T.DIRT);
  const gateNameplate = { x: 98, y: 35, w: 2 };
  object('school-gatepost', gateNameplate.x, gateNameplate.y, gateNameplate.w, 1, 'nameplate', true, undefined, 'town-sign-102-20');
  object('school-gatepost', 103, 35, 2, 1);
  rect(91, 21, 31, 14, T.DIRT);
  object('school', 94, 13, 20, 7, undefined, true, 'school');
  rect(103, 20, 2, 1, T.PARKPATH);
  object('gym', 115, 14, 6, 7, undefined, true, 'school-gym');
  object('track', 98, 23, 16, 9, undefined, false);
  object('goal', 94, 26, 1, 2); object('goal', 118, 26, 1, 2);
  object('tree', 92, 17, 1, 1, 'cherry'); object('tree', 92, 33, 1, 1, 'cherry');
  object('tree', 120, 22, 1, 1, 'cherry'); object('tree', 120, 33, 1, 1, 'cherry');

  rect(83, 58, 10, 2, T.PARKPATH); rect(93, 55, 11, 8, T.PARKPATH);
  rect(104, 61, 8, 7, T.SAND);
  object('gazebo', 96, 56, 4, 3, undefined, true, 'park');
  object('slide', 106, 64, 2, 2); object('swing', 106, 61, 3, 1);
  object('bench', 92, 63, 2, 1); object('bench', 102, 58, 2, 1);
  object('lamp', 92, 57, 1, 1); object('lamp', 103, 62, 1, 1);
  for (let x = 86; x <= 113; x += 3) for (const y of [51, 68]) {
    if (x === 101) continue;
    object('tree', x, y, 1, 1, hash2(x, y, 11) > 0.7 ? 'cherry' : 'green');
  }
  for (let y = 53; y <= 66; y += 3) {
    if (y < 58 || y > 59) object('tree', 85, y, 1, 1, 'green');
    object('tree', 113, y, 1, 1, 'cherry');
  }
  // Sparse roadside trees: avoid roads, sidewalks, bridges and the walking landmarks.
  for (let x = 1; x < 125; x += 3) if (at(x, 0) === T.GRASS) object('tree', x, 0, 1, 1, 'dark');
  const beforeBank = ground.slice();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (at(x, y) !== T.GRASS && at(x, y) !== T.SIDEWALK) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && beforeBank[(y + dy) * width + x + dx] === T.WATER) ground[y * width + x] = T.BANK;
    }
  }
  const buildings = objects.filter(o => ['house', 'apartment', 'shop', 'school', 'gym', 'station'].includes(o.kind));
  const doorFront = (x: number, y: number, w = 1) => buildings.some(b => y === b.y + b.h && x <= b.x + Math.floor(b.w / 2) && x + w > b.x + Math.floor(b.w / 2));
  // Decorations stay off door fronts, roadways, sidewalks, crosswalks, paths, parking and bridges.
  const decorate = (kind: string, x: number, y: number, w = 1, style?: string) => {
    if (doorFront(x, y, w) || Object.values(LANDMARKS).some(p => p.y === y && p.x >= x && p.x < x + w)) return;
    for (let xx = x; xx < x + w; xx++) {
      const g = at(xx, y);
      if (isSolidGround(g) || isRoad(g) || g === T.SIDEWALK || g === T.PARKPATH || g === T.BRIDGE || g === T.PARKING || objects.some(o => o.solid && xx >= o.x && xx < o.x + o.w && y >= o.y && y < o.y + o.h)) return;
    }
    object(kind, x, y, w, 1, style);
  };
  for (let x = 3; x < 78; x += 7) {
    decorate('tree', x, 36, 1, 'green'); decorate('tree', x + 2, 42, 1, 'green');
    decorate('tree', x, 59, 1, hash2(x, 59) > 0.75 ? 'cherry' : 'green');
  }
  for (const x of [30, 44, 58, 72]) decorate('lamp', x, 53);
  decorate('bench', 38, 53, 2);
  for (const [x, y] of [[5, 61], [8, 66], [48, 66], [53, 60], [67, 61], [77, 67]]) decorate('tree', x, y, 1, 'green');
  decorate('bench', 4, 65, 2); decorate('bench', 41, 66, 2);
  decorate('lamp', 9, 64); decorate('lamp', 46, 66);
  for (let y = 14; y < 68; y += 8) {
    decorate(y % 3 === 0 ? 'lamp' : 'tree', 83, y, 1, 'cherry');
    decorate('tree', 123, y + 1, 1, 'cherry');
  }
  for (const x of [88, 95, 103, 111]) decorate(x === 103 ? 'lamp' : 'tree', x, 69, 1, 'cherry');
  applyRailProtection(ground, width, height, townRailLayout(MAIN_STATION_LAYOUT));
  return {
    id: 'town-main', name: 'いつもの町', kind: 'outdoor', width, height, ground, objects,
    districts: [
      { id: 'town-residential-west', name: '住宅街', x: 0, y: 0, w: 84, h: 41 },
      { id: 'town-center', name: '駅前・商店街', x: 0, y: 41, w: 84, h: height - 41 },
      { id: 'town-school-north', name: '学校の周り', x: 84, y: 0, w: 44, h: 42 },
      { id: 'town-riverside-park', name: '川沿い公園', x: 84, y: 42, w: 44, h: 38 },
    ],
    portals: [
      { id: 'home-enter', from: { x: 35, y: 31 }, to: { ...INTERIOR_ENTRIES.home }, facilityId: 'home-family' },
      { id: 'school-enter', from: { x: 103, y: 19, w: 2 }, to: { ...INTERIOR_ENTRIES.classroom }, facilityId: 'school' },
      { id: 'konbini-enter', from: { x: 63, y: 72 }, to: { ...INTERIOR_ENTRIES.konbini }, facilityId: 'shop-konbini' },
      ...SHOP_ENTRANCES,
      { id: 'station-enter', from: { ...MAIN_STATION_LAYOUT.entrance }, to: { ...INTERIOR_ENTRIES.station }, facilityId: 'station' },
    ],
    interactions: [
      { id: 'neighbor-grandma', kind: 'npc', name: '近所のおばあさん', x: 40, y: 33, sprite: 'grandma', facing: 'left', solid: true, eventKey: 'neighborhood.grandma', lines: ['おかえり。今日も学校は楽しかった？'] },
      { id: 'neighborhood-board', kind: 'sign', name: '町の掲示板', x: 37, y: 36, w: 2, solid: true, eventKey: 'neighborhood.board', lines: ['今度の日曜日は、公園の掃除だって。'] },
      { id: 'neighborhood-cat', kind: 'npc', name: 'ねこ', x: 42, y: 36, sprite: 'cat', facing: 'down', solid: true, eventKey: 'neighborhood.cat', lines: ['にゃあ。日なたでのんびりしている。'] },
      { id: 'school-route-sign', kind: 'sign', name: '中学校の正門', ...gateNameplate, solid: true, eventKey: 'school.route', lines: ['中学校の正門だ。'] },
      { id: 'school-guard', kind: 'npc', name: '見守りの人', x: 104, y: 36, sprite: 'guard', facing: 'left', solid: true, eventKey: 'school.guard', lines: ['おはよう！ 車をよく見て渡ろうね。'] },
      { id: 'park-friend', kind: 'npc', name: '友達', x: 100, y: 61, sprite: 'friend', facing: 'left', solid: true, eventKey: 'park.friend', lines: ['一緒に遊ぼう！ 何をして遊ぶ？'] },
      { id: 'park-slide', kind: 'object', name: '滑り台', x: 106, y: 64, w: 2, h: 2, solid: true, eventKey: 'park.slide', lines: ['てっぺんから、川と電車が見えるよ。'] },
      { id: 'candy-shopkeeper', kind: 'npc', name: '駄菓子屋の店主', x: 48, y: 53, sprite: 'shopkeeper', facing: 'down', solid: true, eventKey: 'shopping.candy', lines: ['いらっしゃい。今日のおやつはどれにする？'] },
      { id: 'shopping-vending', kind: 'object', name: '自動販売機', x: 50, y: 53, solid: true, eventKey: 'shopping.vending', lines: ['冷たい飲み物が並んでいる。どれにしようかな。'] },
      { id: 'neighborhood-postbox', kind: 'object', name: 'ポスト', x: 41, y: 36, solid: true, eventKey: 'neighborhood.postbox', lines: ['手紙はここから旅に出るんだね。'] },
      { id: 'station-busstop', kind: 'sign', name: 'バス停', x: 72, y: 91, solid: true, eventKey: 'station.busstop', lines: ['次のバスは、駅から図書館まで行くんだって。'] },
    ],
  };
}
