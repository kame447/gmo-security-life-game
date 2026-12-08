import type { AreaDef, FacilityDef, ObjectDef } from '../../core/types';
import { T } from '../tiles';
import { applyRailSwitches, townRailLayout } from '../rail-layout';
import { applyRailProtection } from '../rail-protection';
import { getStationFlow, NEIGHBOR_FLOW_LAYOUT, stationStaffDesk } from '../station-flow';
import { applyStationToilet, createStationToiletRoom, stationFacilities } from '../station-facilities';
import { plantStreetTrees } from './street-trees';
import { CAMPUS_BUILDINGS, CAMPUS_ENTRANCES, CAMPUS_SIGNS } from '../campus';
import { NEIGHBOR_LIVING_BUILDINGS, NEIGHBOR_LIVING_ENTRANCES } from '../neighbor-living';
import { NEIGHBOR_PLAN, NEIGHBOR_PLACES, NEIGHBOR_RESIDENTIAL_PLOTS } from './neighbor-plan';
import { layBuildingWalkways } from './building-grounds';

/** Shared geometry keeps railway switches, the façade and arrival coordinates aligned. */
export const NEIGHBOR_STATION_LAYOUT = {
  townHeight: NEIGHBOR_PLAN.height,
  trackY: NEIGHBOR_PLAN.rail.y,
  trackRows: NEIGHBOR_PLAN.rail.rows,
  building: NEIGHBOR_PLACES.station.building,
  entrance: NEIGHBOR_PLACES.station.door,
  front: NEIGHBOR_PLACES.station.front,
} as const;

/** The station concourse is entered from the square; boarding stays inside the paid area. */
export const NEIGHBOR_STATION_ACCESS = {
  stationId: 'station-neighbor',
  name: '隣町',
  boarding: { ...getStationFlow('station-neighbor').front, interactionId: getStationFlow('station-neighbor').gate.interactionId,
    eventKey: getStationFlow('station-neighbor').gate.eventKey },
  // 到着後に操作を戻す位置 = 改札の外。
  arrival: { areaId: 'station-neighbor-interior', ...getStationFlow('station-neighbor').gate.outside },
  entrance: { areaId: 'station-neighbor-interior', x: 6, y: 14, facing: 'up' },
  townFront: { areaId: 'town-neighbor', ...NEIGHBOR_STATION_LAYOUT.front, facing: 'down' },
} as const;

/** Public landmarks of the neighboring university town. */
export const NEIGHBOR_FACILITIES: readonly FacilityDef[] = [
  { id: NEIGHBOR_STATION_ACCESS.stationId, name: '隣町の駅', areaId: NEIGHBOR_STATION_ACCESS.townFront.areaId,
    kind: 'station', interior: 'full', state: 'open' },
  { id: 'high-school-gym', name: '高校の体育館', areaId: 'town-neighbor', kind: 'gym', interior: 'background', state: 'open' },
];

/** A compact station town: separate campuses north of the railway, homes and workplaces around it. */
export function createNeighborTown(): AreaDef {
  const { width, height } = NEIGHBOR_PLAN;
  const ground = new Uint8Array(width * height).fill(T.GRASS);
  const objects: ObjectDef[] = [];
  const rect = (x: number, y: number, w: number, h: number, tile: number) => {
    for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx++) ground[yy * width + xx] = tile;
    }
  };
  const object = (id: string, kind: string, x: number, y: number, w: number, h: number,
    solid = true, style?: string, facilityId?: string) => objects.push({ id, kind, x, y, w, h, solid, style, facilityId, layer: solid ? 'sorted' : 'decal' });

  // The river bends between districts. Its embankments remain separate from the public promenades.
  for (const river of NEIGHBOR_PLAN.river) rect(river.x - 1, river.y, river.w + 2, river.h, T.BANK);
  for (const river of NEIGHBOR_PLAN.river) rect(river.x, river.y, river.w, river.h, T.WATER);
  rect(86, 25, 6, 2, T.WATER); rect(86, 50, 6, 2, T.WATER);
  for (const [y, h] of [[0, 44], [50, 30]]) rect(94, y, 2, h, T.PARKPATH);

  // Two avenues carry traffic; two north–south streets cross the railway clear of its switches.
  for (const x of NEIGHBOR_PLAN.streets) {
    rect(x - 2, 0, 7, height, T.SIDEWALK);
    rect(x, 0, 3, height, T.ASPHALT); rect(x + 1, 0, 1, height, T.LANE_V);
  }
  for (const y of NEIGHBOR_PLAN.avenues) {
    rect(0, y - 2, width, 7, T.SIDEWALK);
    rect(0, y, width, 3, T.ASPHALT); rect(0, y + 1, width, 1, T.LANE_H);
    for (const x of [3, 16, 33, 38, 53, 72, 77, 94]) rect(x, y, 2, 3, T.ZEBRA_H);
    for (const x of NEIGHBOR_PLAN.streets) {
      rect(x, y - 2, 3, 2, T.ZEBRA_V); rect(x, y + 3, 3, 2, T.ZEBRA_V);
    }
    rect(84, y - 2, 10, 7, T.BRIDGE);
  }
  for (const y of [12, 26, 43, 54, 61, 78]) {
    for (const x of NEIGHBOR_PLAN.streets) rect(x, y, 3, 1, T.ZEBRA_V);
  }

  // Short local lanes serve actual front doors instead of extending a uniform road grid.
  rect(3, 33, 2, 47, T.SIDEWALK);
  rect(16, 34, 2, 46, T.SIDEWALK);
  for (const y of [43, 62, 78]) rect(0, y, 40, y === 78 ? 2 : 1, T.SIDEWALK);
  rect(40, 43, 45, 1, T.SIDEWALK);
  rect(40, 78, 45, 2, T.SIDEWALK);
  rect(52, 67, 2, 13, T.SIDEWALK); rect(64, 67, 2, 13, T.SIDEWALK);
  const vocational = NEIGHBOR_PLACES.vocationalSchool;
  rect(vocational.building.x, vocational.front.y, vocational.building.w, 1, T.SIDEWALK);
  rect(79, 12, 6, 1, T.SIDEWALK); rect(79, 26, 7, 1, T.SIDEWALK);
  rect(79, 62, 7, 1, T.SIDEWALK);
  for (const y of [10, 26, 43, 62, 78]) rect(94, y, 10, y === 78 ? 2 : 1, T.SIDEWALK);
  // Keep zebra markings where local lanes meet an avenue.
  for (const y of NEIGHBOR_PLAN.avenues) for (const x of [3, 16, 53, 94]) rect(x, y, 2, 3, T.ZEBRA_H);

  // One high school, its own gym and playing field, enclosed by a fence with a visible main gate.
  rect(2, 2, 31, 26, T.GRASS);
  rect(2, 2, 31, 1, T.FENCE); rect(2, 2, 1, 26, T.FENCE); rect(32, 2, 1, 26, T.FENCE);
  rect(2, 27, 31, 1, T.FENCE); rect(15, 27, 4, 3, T.SIDEWALK);
  rect(3, 12, 2, 15, T.SIDEWALK); rect(3, 12, 29, 3, T.SIDEWALK); rect(3, 26, 29, 1, T.SIDEWALK);
  const field = NEIGHBOR_PLAN.schoolGround;
  rect(field.x, field.y, field.w, field.h, T.DIRT);
  object('neighbor-school-track', 'track', 8, 17, 20, 8, false);
  for (const [side, x, facing] of [['west', 6, 'right'], ['east', 29, 'left']] as const) {
    objects.push({ id: `neighbor-school-goal-${side}`, kind: 'goal', x, y: 20, w: 1, h: 2, solid: true, layer: 'sorted', facing });
  }
  const gym = NEIGHBOR_PLAN.schoolGym;
  object('high-school-gym-building', 'gym', gym.x, gym.y, gym.w, gym.h, true, 'high-school', 'high-school-gym');
  object('neighbor-school-bikes', 'bike-rack', 26, 14, 3, 1);
  // 中学と同じく、正門の左右に門柱を立て、左の門柱の表札に「高校」と書く。
  rect(13, 27, 2, 1, T.DIRT); rect(19, 27, 2, 1, T.DIRT);
  object('neighbor-school-gatepost-west', 'school-gatepost', 13, 27, 2, 1, true, 'nameplate-high');
  object('neighbor-school-gatepost-east', 'school-gatepost', 19, 27, 2, 1, true);
  object('neighbor-school-gate-west', 'planter', 12, 28, 2, 1);
  object('neighbor-school-gate-east', 'planter', 20, 28, 2, 1);

  // The university faces an open planted court with a direct walk to the station-side shops.
  const court = NEIGHBOR_PLAN.universityCourt;
  rect(court.x, court.y, court.w, court.h, T.PLAZA);
  rect(53, 13, 4, 17, T.SIDEWALK);
  rect(44, 16, 8, 6, T.GARDEN); rect(59, 16, 7, 6, T.GARDEN);
  rect(40, 26, 31, 2, T.SIDEWALK);
  object('neighbor-university-bench-west', 'bench', 45, 24, 3, 1);
  object('neighbor-university-bench-east', 'bench', 61, 24, 3, 1);
  object('neighbor-university-bikes', 'bike-rack', 68, 25, 3, 1);
  object('neighbor-university-planter', 'planter', 54, 19, 2, 1);

  // Each residence has its own dimensions, roof profile, setback and access lane.
  for (const plot of NEIGHBOR_RESIDENTIAL_PLOTS) {
    object(plot.id, plot.kind, plot.x, plot.y, plot.w, plot.h, true, plot.style);
    rect(plot.x, plot.y + plot.h, plot.w, 1, T.SIDEWALK);
    const doorX = plot.x + Math.floor(plot.w / 2);
    rect(doorX, plot.y + plot.h, 1, plot.streetY - plot.y - plot.h + 1, T.SIDEWALK);
  }
  rect(6, 60, 5, 2, T.PLAZA); rect(14, 58, 7, 4, T.GARDEN); rect(17, 58, 1, 5, T.SIDEWALK);
  rect(96, 9, 7, 1, T.PLAZA); rect(96, 24, 7, 2, T.GARDEN); rect(99, 24, 1, 3, T.SIDEWALK);
  object('neighbor-home-bikes', 'bike-rack', 29, 38, 3, 1);
  object('neighbor-lofts-bikes', 'bike-rack', 1, 59, 3, 1);
  object('neighbor-pale-tile-planter', 'planter', 14, 59, 2, 1);
  object('neighbor-patio-planter', 'planter', 101, 10, 2, 1);
  object('neighbor-corner-garden-tree', 'tree', 101, 25, 1, 1, true, 'green');
  object('neighbor-studio-planter', 'planter', 6, 42, 2, 1);

  // The café and bookshop share a station-side lane, with different frontage depths and pockets.
  rect(40, 34, 2, 10, T.SIDEWALK); rect(51, 34, 4, 10, T.SIDEWALK); rect(67, 34, 5, 10, T.SIDEWALK);
  // The wide shared apron has a narrow planted margin, keeping a clear two-tile walk.
  rect(53, 35, 1, 7, T.GARDEN); rect(71, 35, 1, 7, T.GARDEN);
  rect(15, 35, 3, 8, T.GARDEN); rect(18, 35, 1, 9, T.SIDEWALK);
  object('neighbor-bookshop-bikes', 'bike-rack', 68, 39, 3, 1);
  object('neighbor-cafe-planter', 'planter', 51, 38, 1, 2);
  object('neighbor-cafe-lane-flowers', 'flowerbed', 53, 36, 1, 2, false);
  object('neighbor-bookshop-lane-flowers', 'flowerbed', 71, 36, 1, 2, false);
  rect(23, 60, 10, 2, T.SIDEWALK);
  rect(23, 51, 10, 2, T.PARKING);
  object('neighbor-konbini-delivery', 'car', 24, 51, 2, 1, true, '2');

  // A bus loop and a pedestrian apron make a recognisable south station entrance.
  const square = NEIGHBOR_PLAN.stationSquare;
  rect(square.x, square.y, square.w, square.h, T.PLAZA);
  rect(38, 54, 34, 2, T.SIDEWALK);
  rect(43, 57, 16, 5, T.ASPHALT);
  // A pair of vehicle entrances connects the loop to the avenue across marked footway crossings.
  for (const x of [43, 56]) {
    rect(x, 61, 3, 4, T.ASPHALT);
    rect(x, 62, 3, 2, T.ZEBRA_V);
  }
  rect(47, 58, 8, 2, T.GARDEN);
  rect(51, 56, 2, 7, T.SIDEWALK);
  rect(51, 57, 2, 1, T.ZEBRA_H); rect(51, 60, 2, 2, T.ZEBRA_H);
  rect(56, 56, 3, 2, T.SIDEWALK);
  object('neighbor-station-island-tree', 'tree', 48, 58, 1, 1, true, 'green');
  object('neighbor-station-busstop', 'busstop', NEIGHBOR_PLAN.landmarks.busStop.x, NEIGHBOR_PLAN.landmarks.busStop.y, 1, 1);
  object('neighbor-board-object', 'board', NEIGHBOR_PLAN.landmarks.board.x, NEIGHBOR_PLAN.landmarks.board.y, 1, 1);
  object('neighbor-bench', 'bench', 40, 59, 2, 1);
  object('neighbor-station-bench-east', 'bench', 59, 63, 2, 1);
  rect(61, 61, 10, 1, T.SIDEWALK);
  // The future evening venue gets its own plot, outside both the square and residential buildings.
  const evening = NEIGHBOR_PLACES.izakaya;
  rect(evening.building.x, evening.building.y, evening.building.w, evening.building.h, T.GRASS);
  rect(evening.building.x, evening.front.y, evening.building.w, 1, T.SIDEWALK);

  // Riverside seating sits beside the promenade, leaving its two-tile walking width clear.
  object('neighbor-river-bench', 'bench', 96, 14, 3, 1);
  object('neighbor-river-bench-south', 'bench', 91, 72, 2, 1);
  object('neighbor-river-planter', 'planter', 92, 20, 1, 2);
  for (const [id, x, y, style] of [
    ['school-cherry-west', 4, 4, 'cherry'], ['school-cherry-east', 30, 3, 'cherry'],
    ['university-court-west', 47, 18, 'green'], ['university-court-east', 62, 18, 'green'],
    ['university-lawn', 69, 9, 'green'], ['station-lane', 30, 35, 'green'],
    ['west-homes', 1, 54, 'green'], ['south-homes', 1, 72, 'cherry'],
    ['river-north', 92, 3, 'green'], ['river-middle', 92, 17, 'cherry'],
    ['river-south', 92, 56, 'green'], ['river-park', 91, 76, 'cherry'],
  ] as const) object(`neighbor-tree-${id}`, 'tree', x, y, 1, 1, true, style);

  const station = NEIGHBOR_STATION_LAYOUT.building;
  object('neighbor-station-building', 'station', station.x, station.y, station.w, station.h, true, undefined, NEIGHBOR_STATION_ACCESS.stationId);
  objects.push(...CAMPUS_BUILDINGS.map(building => ({ ...building })), ...NEIGHBOR_LIVING_BUILDINGS.map(building => ({ ...building })));
  // Use the surrounding lawn or paved public forecourt, not a visible dirt rectangle.
  // Solid footprints still come from the building objects; entrances and street coordinates are unchanged.
  for (const building of objects.filter(item => ['house', 'apartment', 'shop', 'school', 'university', 'office', 'gym', 'station'].includes(item.kind))) {
    const paved = building.kind === 'station' || building.kind === 'office' || building.kind === 'university';
    rect(building.x, building.y, building.w, building.h, paved ? T.SIDEWALK : T.GRASS);
  }
  for (const building of NEIGHBOR_LIVING_BUILDINGS) rect(building.x, building.y + building.h, building.w, 1, T.SIDEWALK);

  // Rear access uses small paths around the ground footprint, never a whole paved lot.
  // Railway protection below retains final ownership of the station's northern edge.
  layBuildingWalkways(ground, width, height, objects);

  // Railway geometry is painted last: only the two street crossings cross its protected verge.
  for (let y = NEIGHBOR_STATION_LAYOUT.trackY; y < NEIGHBOR_STATION_LAYOUT.trackY + NEIGHBOR_STATION_LAYOUT.trackRows; y++) {
    for (let x = 0; x < width; x++) {
      const previous = ground[y * width + x];
      ground[y * width + x] = previous === T.WATER || previous === T.BANK ? T.RAIL_BRIDGE
        : NEIGHBOR_PLAN.crossingColumns.includes(x as typeof NEIGHBOR_PLAN.crossingColumns[number]) ? T.CROSSING : T.RAIL;
    }
  }
  applyRailSwitches(ground, width, townRailLayout(NEIGHBOR_STATION_LAYOUT));
  applyRailProtection(ground, width, height, townRailLayout(NEIGHBOR_STATION_LAYOUT));
  const town: AreaDef = {
    id: 'town-neighbor', name: '隣町', kind: 'outdoor', width, height, ground, objects,
    districts: [
      { id: 'neighbor-school-district', name: '高校と校庭', x: 0, y: 0, w: 33, h: 28 },
      { id: 'neighbor-university-district', name: '大学通り', x: 40, y: 0, w: 32, h: 35 },
      { id: 'neighbor-station-district', name: '駅前と仕事の街', x: 40, y: 35, w: 32, h: 34 },
      { id: 'neighbor-west-district', name: '学生の住む住宅街', x: 0, y: 28, w: 33, h: 52 },
      { id: 'neighbor-south-district', name: '駅南の路地', x: 40, y: 69, w: 32, h: 11 },
      { id: 'neighbor-river-district', name: '川沿いの集合住宅', x: 79, y: 0, w: 15, h: 80 },
      { id: 'neighbor-east-district', name: '対岸の遊歩道', x: 94, y: 0, w: 10, h: 80 },
    ],
    portals: [{ id: 'neighbor-station-enter', from: { ...NEIGHBOR_STATION_LAYOUT.entrance }, to: { ...NEIGHBOR_STATION_ACCESS.entrance }, facilityId: NEIGHBOR_STATION_ACCESS.stationId },
      ...[...CAMPUS_ENTRANCES, ...NEIGHBOR_LIVING_ENTRANCES].map(entrance => ({ ...entrance, from: { ...entrance.from }, to: { ...entrance.to } }))],
    interactions: [
      ...CAMPUS_SIGNS.map(sign => ({ ...sign, lines: [...sign.lines] })),
      { id: 'neighbor-town-board', kind: 'sign', name: '町の掲示板', ...NEIGHBOR_PLAN.landmarks.board, solid: true,
        eventKey: 'neighbor.board', lines: ['北口のカフェと本屋から大学通りへ。高校は西の踏切を渡った先、会社はこの駅前広場の東側です。川沿いの遊歩道へは大通りの橋を渡ってください。'] },
      { id: 'neighbor-town-friend', kind: 'npc', name: '町の人', x: 60, y: 62, sprite: 'friend', facing: 'down', solid: true,
        eventKey: 'neighbor.friend', lines: ['この広場から大学や会社へ通う人が多いんだ。高校は西の通り、川辺の散歩道は東の橋へ。駅の南側にも住まいやお店が続いているよ。'] },
      { id: 'neighbor-busstop', kind: 'sign', name: '駅前バス停', ...NEIGHBOR_PLAN.landmarks.busStop, solid: true,
        eventKey: 'neighbor.busstop', lines: ['駅前から大学通り、川辺の住宅地を巡るバスの停留所。ベンチのある広場で待てる。'] },
    ],
  };
  // いつもの町と同じく、通り沿いに街路樹を等間隔に植える（2026-12-08 のテストプレイの指摘）。
  town.objects.push(...plantStreetTrees(town));
  return town;
}

/** 単式ホーム1面・線路1本。乗降と改札の座標は station-flow.ts の共通契約を使う。 */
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
  ground[(height - 1) * width + f.gateXs[0]] = T.MAT;
  const { gate, machine } = getStationFlow('station-neighbor');
  const staffDesk = stationStaffDesk(f, 'neighbor-station-staff', 'neighbor.station.staff');
  const station: AreaDef = {
    id: f.areaId, name: '隣町の駅', kind: 'indoor', width, height, ground,
    objects: [{ id: 'neighbor-station-bench', kind: 'bench', x: 2, y: 5, w: 2, h: 1, solid: true }, { id: 'neighbor-station-bench-2', kind: 'bench', x: 24, y: 5, w: 2, h: 1, solid: true }, ...stationFacilities(f, machine.object, staffDesk.fixtures)],
    portals: [{ id: 'neighbor-station-exit', from: { x: f.gateXs[0], y: height - 1 }, to: { ...NEIGHBOR_STATION_ACCESS.townFront }, facilityId: NEIGHBOR_STATION_ACCESS.stationId }],
    interactions: [
      { ...machine.interaction },
      staffDesk.staff,
      { id: gate.interactionId, kind: 'object', name: '改札', x: gate.tile.x, y: gate.tile.y, w: 2, solid: true, eventKey: gate.eventKey,
        lines: ['切符を通すところだ。'] },
    ],
  };
  applyStationToilet(station);
  return station;
}

/** 隣町の駅のトイレの部屋。 */
export const createNeighborStationToilet = (): AreaDef => createStationToiletRoom('station-neighbor-interior', '隣町の駅 トイレ');
