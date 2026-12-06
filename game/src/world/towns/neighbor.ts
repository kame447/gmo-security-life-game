import type { AreaDef, FacilityDef, ObjectDef } from '../../core/types';
import { isRoad, T } from '../tiles';
import { applyRailSwitches, townRailLayout } from '../rail-layout';
import { applyRailProtection } from '../rail-protection';
import { getStationFlow, NEIGHBOR_FLOW_LAYOUT, NEIGHBOR_FLOW_PLATFORMS, stationAlightingSign, stationStaffDesk } from '../station-flow';
import { CAMPUS_BUILDINGS, CAMPUS_ENTRANCES, CAMPUS_SIGNS } from '../campus';
import { NEIGHBOR_LIVING_BUILDINGS, NEIGHBOR_LIVING_ENTRANCES } from '../neighbor-living';

/** Provisional geometry, shared by the outdoor station, entrance and tests. */
export const NEIGHBOR_STATION_LAYOUT = {
  townHeight: 52,
  trackY: 38,
  trackRows: 2,
  building: { x: 18, y: 40, w: 12, h: 5 },
  entrance: { x: 24, y: 44 },
  front: { x: 24, y: 45 },
} as const;

/** 名前・配置は比較用の暫定案。線路へ歩いて入らず、看板に向かって乗車する。 */
export const NEIGHBOR_STATION_ACCESS = {
  stationId: 'station-neighbor',
  name: '隣町',
  boarding: { areaId: 'station-neighbor-interior', x: NEIGHBOR_FLOW_PLATFORMS[0].sign.x, y: NEIGHBOR_FLOW_PLATFORMS[0].sign.y + 1, facing: 'up', interactionId: NEIGHBOR_FLOW_PLATFORMS[0].sign.interactionId,
    eventKey: NEIGHBOR_FLOW_PLATFORMS[0].sign.eventKey },
  // 到着後に操作を戻す位置 = 改札の外。
  arrival: { areaId: 'station-neighbor-interior', ...getStationFlow('station-neighbor').gate.outside },
  entrance: { areaId: 'station-neighbor-interior', x: 6, y: 14, facing: 'up' },
  townFront: { areaId: 'town-neighbor', ...NEIGHBOR_STATION_LAYOUT.front, facing: 'down' },
} as const;

/** 既存の施設一覧とは別に追加する、隣町駅の暫定メタデータ。 */
export const NEIGHBOR_FACILITIES: readonly FacilityDef[] = [
  { id: NEIGHBOR_STATION_ACCESS.stationId, name: '隣町の駅', areaId: NEIGHBOR_STATION_ACCESS.townFront.areaId,
    kind: 'station', interior: 'full', state: 'open' },
];

/** 異なる地理と探索対象を持つ、暫定の小さな町。 */
export function createNeighborTown(): AreaDef {
  const width = 48, height = NEIGHBOR_STATION_LAYOUT.townHeight;
  const ground = new Uint8Array(width * height).fill(T.GRASS);
  const objects: ObjectDef[] = [];
  const rect = (x: number, y: number, w: number, h: number, tile: number) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) ground[yy * width + xx] = tile;
  };
  const object = (id: string, kind: string, x: number, y: number, w: number, h: number,
    solid = true, style?: string, facilityId?: string) => objects.push({ id, kind, x, y, w, h, solid, style, facilityId, layer: solid ? 'sorted' : 'decal' });

  // A river and its walking bridge divide the town; the station and square are on the west bank.
  rect(37, 0, 4, height, T.WATER);
  rect(0, 10, width, 1, T.SIDEWALK); rect(0, 11, width, 3, T.ASPHALT); rect(0, 14, width, 1, T.SIDEWALK);
  rect(23, 0, 3, 32, T.ASPHALT);
  rect(22, 32, 5, 1, T.SIDEWALK);
  rect(37, 10, 4, 5, T.BRIDGE);
  rect(16, 1, 7, 8, T.PLAZA);
  // Pedestrian rail crossings flank the station. The rail bridge is closed to pedestrians.
  for (const x of [12, 34]) rect(x, 35, 2, 10, T.PARKPATH);
  for (let y = NEIGHBOR_STATION_LAYOUT.trackY; y < NEIGHBOR_STATION_LAYOUT.trackY + NEIGHBOR_STATION_LAYOUT.trackRows; y++) {
    for (let x = 0; x < width; x++) {
      const previous = ground[y * width + x];
      ground[y * width + x] = previous === T.WATER ? T.RAIL_BRIDGE
        : isRoad(previous) || previous === T.SIDEWALK || previous === T.PARKPATH ? T.CROSSING : T.RAIL;
    }
  }
  applyRailSwitches(ground, width, townRailLayout(NEIGHBOR_STATION_LAYOUT));
  rect(12, 40, 6, 5, T.PLAZA); rect(30, 40, 7, 5, T.PLAZA);
  rect(12, 45, 25, height - 45, T.PLAZA);
  // From the west rail crossing, branch towards the high school and the convenience store.
  rect(12, 25, 2, 10, T.PARKPATH); rect(3, 25, 20, 3, T.SIDEWALK);
  rect(11, 28, 1, 8, T.SIDEWALK); rect(3, 35, 10, 1, T.SIDEWALK);
  rect(13, 14, 1, 11, T.SIDEWALK); rect(13, 11, 1, 3, T.ZEBRA_H);
  rect(3, 9, 20, 1, T.SIDEWALK);
  rect(26, 9, 7, 1, T.SIDEWALK);
  // The two sides of the avenue connect the university, bookstore, apartment and office.
  rect(22, 14, 1, 22, T.SIDEWALK); rect(26, 14, 1, 18, T.SIDEWALK);
  rect(35, 14, 1, 22, T.SIDEWALK); rect(35, 11, 1, 3, T.ZEBRA_H);
  for (const y of [9, 16, 29]) rect(23, y, 3, 1, T.ZEBRA_V);
  rect(26, 20, 10, 1, T.SIDEWALK);
  rect(15, 21, 8, 1, T.SIDEWALK);
  rect(14, 22, 4, 3, T.GARDEN); rect(19, 22, 3, 3, T.GARDEN);
  rect(18, 21, 1, 5, T.SIDEWALK);
  rect(26, 29, 10, 2, T.SIDEWALK);
  // The east-bank path runs off the pedestrian side of the bridge through a small park.
  rect(41, 14, 1, 21, T.PARKPATH); rect(41, 21, 6, 2, T.PARKPATH);
  rect(41, 34, 7, 1, T.SIDEWALK);
  const station = NEIGHBOR_STATION_LAYOUT.building;
  object('neighbor-station-building', 'station', station.x, station.y, station.w, station.h, true, undefined, NEIGHBOR_STATION_ACCESS.stationId);
  objects.push(...CAMPUS_BUILDINGS.map(building => ({ ...building })), ...NEIGHBOR_LIVING_BUILDINGS.map(building => ({ ...building })));
  for (const building of NEIGHBOR_LIVING_BUILDINGS) rect(building.x, building.y + building.h, building.w, 1, T.SIDEWALK);
  for (const sign of CAMPUS_SIGNS) {
    if (sign.solid) object(`${sign.id}-board`, 'board', sign.x, sign.y, 1, 1);
  }
  object('neighbor-house', 'house', 42, 29, 6, 5, true, '1');
  object('neighbor-board-object', 'board', 10, 15, 1, 1);
  object('neighbor-bench', 'bench', 32, 21, 2, 1);
  object('neighbor-river-bench', 'bench', 44, 20, 2, 1);
  for (const [x, y] of [[1, 4], [16, 5], [33, 5], [36, 30], [43, 18], [44, 28]]) {
    object(`neighbor-tree-${x}-${y}`, 'tree', x, y, 1, 1, true, 'green');
  }

  applyRailProtection(ground, width, height, townRailLayout(NEIGHBOR_STATION_LAYOUT));
  return {
    id: 'town-neighbor', name: '隣町', kind: 'outdoor', width, height, ground, objects,
    districts: [
      { id: 'neighbor-station-district', name: '駅前', x: 0, y: NEIGHBOR_STATION_LAYOUT.trackY, w: 37, h: height - NEIGHBOR_STATION_LAYOUT.trackY },
      { id: 'neighbor-river-district', name: '川辺', x: 0, y: 0, w: 41, h: NEIGHBOR_STATION_LAYOUT.trackY },
      { id: 'neighbor-east-district', name: '橋の向こう', x: 41, y: 0, w: 7, h: height },
    ],
    portals: [{ id: 'neighbor-station-enter', from: { ...NEIGHBOR_STATION_LAYOUT.entrance }, to: { ...NEIGHBOR_STATION_ACCESS.entrance }, facilityId: NEIGHBOR_STATION_ACCESS.stationId },
      ...[...CAMPUS_ENTRANCES, ...NEIGHBOR_LIVING_ENTRANCES].map(entrance => ({ ...entrance, from: { ...entrance.from }, to: { ...entrance.to } }))],
    interactions: [
      ...CAMPUS_SIGNS.map(sign => ({ ...sign, lines: [...sign.lines] })),
      { id: 'neighbor-town-board', kind: 'sign', name: '町の掲示板', x: 10, y: 15, solid: true,
        eventKey: 'neighbor.board', lines: ['隣町高校へは駅前を西に進み、踏切を渡って校舎前の歩道へ。大学は大通りの北西、会社は川の手前にあります。'] },
      { id: 'neighbor-town-friend', kind: 'npc', name: '町の人', x: 27, y: 20, sprite: 'friend', facing: 'down', solid: true,
        eventKey: 'neighbor.friend', lines: ['こんにちは。この町には高校、大学、会社があるよ。駅から電車で元の町にも帰れる。'] },
    ],
  };
}

/** 島式1面2線の構内。北の線が下り、南の線が上り。構造は本町の駅と同じ（station-flow.ts）。 */
export function createNeighborStation(): AreaDef {
  const f = NEIGHBOR_FLOW_LAYOUT, width = f.width, height = f.height;
  const ground = new Uint8Array(width * height).fill(T.FLOOR_CLASS);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    // 線路は1本で、部屋の左右の端まで連続する。
    if (y === f.trackY) { ground[y * width + x] = T.RAIL; continue; }
    if (x === 0 || x === width - 1 || y === 0 || y === height - 1) { ground[y * width + x] = T.WALL; continue; }
    if (y === f.northFenceY || y === f.gateY) ground[y * width + x] = T.RAIL_FENCE;
    else if (y >= f.platformTop && y <= f.platformBottom) ground[y * width + x] = T.PLATFORM;
  }
  for (const x of f.gateXs) ground[f.gateY * width + x] = T.TICKET_GATE;
  for (const p of NEIGHBOR_FLOW_PLATFORMS.slice(0, 1)) ground[p.sign.y * width + p.sign.x] = T.BOARDING_SIGN;
  const alighting = stationAlightingSign(f);
  ground[alighting.y * width + alighting.x] = T.ALIGHTING_SIGN;
  ground[(height - 1) * width + f.gateXs[0]] = T.MAT;
  const { gate, machine } = getStationFlow('station-neighbor');
  const staffDesk = stationStaffDesk(f, 'neighbor-station-staff', 'neighbor.station.staff');
  return {
    id: f.areaId, name: '隣町の駅', kind: 'indoor', width, height, ground,
    objects: [{ id: 'neighbor-station-bench', kind: 'bench', x: 2, y: 5, w: 2, h: 1, solid: true }, { id: 'neighbor-station-bench-2', kind: 'bench', x: 24, y: 5, w: 2, h: 1, solid: true }, { ...machine.object }, ...staffDesk.fixtures],
    portals: [{ id: 'neighbor-station-exit', from: { x: f.gateXs[0], y: height - 1 }, to: { ...NEIGHBOR_STATION_ACCESS.townFront }, facilityId: NEIGHBOR_STATION_ACCESS.stationId }],
    interactions: [
      { ...machine.interaction },
      staffDesk.staff,
      { id: gate.interactionId, kind: 'object', name: '改札', x: gate.tile.x, y: gate.tile.y, w: 2, solid: true, eventKey: gate.eventKey,
        lines: ['切符を通すところだ。'] },
      ...NEIGHBOR_FLOW_PLATFORMS.slice(0, 1).map(p => ({ id: p.sign.interactionId, kind: 'sign' as const, name: '電車の案内', x: p.sign.x, y: p.sign.y,
        solid: true, eventKey: p.sign.eventKey, lines: ['ここから電車に乗れるよ。'] })),
      { id: 'neighbor-station-alighting', eventKey: 'neighbor-station.alighting-guide', kind: 'sign', name: 'おりば', ...alighting, solid: true, lines: ['電車を降りたら、改札へ進もう。'] },
    ],
  };
}
