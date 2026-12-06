import type { AreaDef, PortalDef } from '../core/types';
import { LANDMARKS, STATION_ACCESS } from './landmarks';
import { getStationFlow, STATION_FLOW_LAYOUT, STATION_FLOW_PLATFORMS, stationAlightingSign, stationStaffDesk } from './station-flow';
import { T } from './tiles';
import { shopCustomers } from './shop-customers';
import { counterSides } from './shops';
import { furnish, room } from './indoor-room';
import { JUNIOR_HIGH_ENTRY } from './school-campus';

export { createClassroom } from './school-campus';

/** 屋外から入ったときの屋内の到着位置。出口マットのすぐ北。 */
export const INTERIOR_ENTRIES = {
  home: { areaId: 'home-family-interior', x: 7, y: 10, facing: 'up' },
  // Arrive beside the stairs, not in front of them, so a held key cannot bounce the player straight back.
  /** 1階の階段から2階へ上がったときの位置（2階の階段の左横）。 */
  homeUpstairs: { areaId: 'home-family-2f', x: 7, y: 1, facing: 'left' },
  /** 2階の階段から1階へ降りたときの位置（1階の階段の右横）。 */
  homeDownstairs: { areaId: 'home-family-interior', x: 2, y: 1, facing: 'right' },
  // The existing town entrance now opens onto the school entrance hall.
  classroom: JUNIOR_HIGH_ENTRY,
  konbini: { areaId: 'shop-konbini-interior', x: 6, y: 8, facing: 'up' },
  station: { ...STATION_ACCESS.entry },
} as const satisfies Record<string, PortalDef['to']>;

/** 屋内から出たときは、入った入口の前へ下向きで戻る。 */
const toTown = (front: { x: number; y: number }): PortalDef['to'] => ({ areaId: 'town-main', ...front, facing: 'down' });

/** 自宅の1階。玄関・リビング・台所と、2階への階段（docs/features/story.md）。 */
export function createHome(): AreaDef {
  const a = room('home-family-interior', '自宅 1階', 16, T.FLOOR_WOOD);
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 6; x++) a.ground[y * a.width + x] = T.FLOOR_TATAMI;
  // A partial partition leaves an open passage between the tatami room and family spaces.
  for (let y = 1; y <= 3; y++) a.ground[y * a.width + 7] = T.WALL_TOP;
  furnish(a, 'stairs', 1, 1, 1, 1, false);
  furnish(a, 'bookshelf', 6, 1, 1, 1); furnish(a, 'toybox', 1, 5, 1, 1);
  furnish(a, 'kitchen', 9, 1, 4, 1); furnish(a, 'fridge', 14, 1, 1, 1);
  furnish(a, 'table', 10, 3, 2, 2); furnish(a, 'tv', 1, 7, 2, 1);
  furnish(a, 'sofa', 1, 9, 3, 1); furnish(a, 'rug', 4, 7, 3, 2, false);
  furnish(a, 'lowtable', 5, 8, 2, 1); furnish(a, 'plant', 14, 9, 1, 1);
  furnish(a, 'window', 10, 0, 2, 1, false);
  a.portals = [
    { id: 'home-exit', from: { x: 7, y: 11, w: 2 }, to: toTown(LANDMARKS.homeFront), facilityId: 'home-family' },
    { id: 'home-stairs-up', from: { x: 1, y: 1 }, to: { ...INTERIOR_ENTRIES.homeUpstairs } },
  ];
  a.interactions = [
    { id: 'home-mother', kind: 'npc', name: 'お母さん', x: 13, y: 4, sprite: 'mother', facing: 'left', solid: true, eventKey: 'home.mother', lines: ['おかえり！ 手を洗ったら、おやつにしよう。'] },
    // Occupy the former partition-end tile so existing saves keep the same walkable floor.
    { id: 'home-father', kind: 'npc', name: 'お父さん', x: 7, y: 4, sprite: 'father', facing: 'down', solid: true, eventKey: 'home.father',
      lines: ['いすの脚がぐらついててね。いっしょに直すなら、どの脚が浮くか見てくれる？'] },
    { id: 'home-tablet', kind: 'object', name: '家族のタブレット', x: 5, y: 8, w: 2, solid: true, eventKey: 'home.tablet', lines: ['家族で使うタブレットだ。次は何を見ようかな。'] },
  ];
  return a;
}

/** 自宅の2階。主人公の部屋で、新しく始めると、ここのベッドの横で目を覚ます。外への出口はなく、階段で1階へ降りる。 */
export function createHomeUpstairs(): AreaDef {
  const a = room('home-family-2f', '自分の部屋（2階）', 10, T.FLOOR_WOOD, 8);
  // room() makes a door mat on the bottom wall; the upstairs room has no outside door.
  for (let x = 1; x < a.width - 1; x++) a.ground[(a.height - 1) * a.width + x] = T.WALL_TOP;
  for (let y = 4; y <= 6; y++) for (let x = 1; x <= 4; x++) a.ground[y * a.width + x] = T.FLOOR_TATAMI;
  furnish(a, 'bed', 1, 1, 2, 3); furnish(a, 'desk', 4, 1, 2, 1);
  furnish(a, 'bookshelf', 3, 1, 1, 1); furnish(a, 'window', 4, 0, 2, 1, false);
  furnish(a, 'rug', 2, 5, 3, 2, false); furnish(a, 'plant', 1, 6, 1, 1);
  furnish(a, 'stairs', 8, 1, 1, 1, false);
  a.portals = [{ id: 'home-stairs-down', from: { x: 8, y: 1 }, to: { ...INTERIOR_ENTRIES.homeDownstairs } }];
  a.interactions = [
    { id: 'home-study-desk', kind: 'object', name: '学習机', x: 4, y: 1, w: 2, solid: true, eventKey: 'home.desk', lines: ['鉛筆とノートをそろえた。宿題も頑張ろう。'] },
    { id: 'home-bed', kind: 'object', name: 'ベッド', x: 1, y: 1, w: 2, h: 3, solid: true, eventKey: 'home.bed', lines: ['ふかふかのベッドだ。今朝もここで目を覚ました。'] },
  ];
  return a;
}

export function createKonbini(): AreaDef {
  const a = room('shop-konbini-interior', 'コンビニ', 14, T.FLOOR_CLASS, 10);
  furnish(a, 'shop-floor', 1, 1, 12, 8, false, 'tile');
  furnish(a, 'shop-rug', 5, a.height - 2, 4, 1, false, 'konbini');
  furnish(a, 'konbini-cooler', 1, 1, 4, 1, true, 'drinks');
  furnish(a, 'konbini-cooler', 5, 1, 4, 1, true, 'chilled-food');
  furnish(a, 'konbini-magazine', 9, 1, 4, 1);
  // Two vertical shelf columns create north-south convenience aisles distinct from island layouts
  furnish(a, 'konbini-snack-shelf', 2, 3, 2, 2);
  furnish(a, 'konbini-daily-shelf', 2, 5, 2, 2);
  furnish(a, 'konbini-food-shelf', 5, 3, 2, 2);
  furnish(a, 'konbini-food-shelf', 5, 5, 2, 2);
  furnish(a, 'konbini-ice-freezer', 11, 6, 2, 1);
  furnish(a, 'konbini-counter', 8, 3, 3, 1);
  furnish(a, 'konbini-counter', 11, 3, 2, 1, true, 'side');
  a.objects.push(...counterSides(a.id, 10, 2), {
    id: `${a.id}-side-12`, kind: 'counter-side-panel', x: 12, y: 2, w: 1, h: 1, solid: true, layer: 'sorted',
  });
  a.portals = [{ id: 'konbini-exit', from: { x: 6, y: 9, w: 2 }, to: toTown(LANDMARKS.konbiniDoorFront), facilityId: 'shop-konbini' }];
  a.interactions = [
    { id: 'konbini-clerk', kind: 'npc', name: '店員さん', x: 10, y: 2, sprite: 'clerk', facing: 'down', solid: true, eventKey: 'shopping.konbini.clerk', lines: ['いらっしゃいませ。おやつも飲み物もあるよ。ゆっくり見てね。'] },
    { id: 'konbini-snacks', kind: 'object', name: 'お菓子の棚', x: 2, y: 3, w: 2, h: 2, solid: true, eventKey: 'shopping.konbini.snacks', lines: ['甘いお菓子と、しょっぱいお菓子。どちらもおいしそう！'] },
    { id: 'konbini-drinks', kind: 'object', name: '飲み物のケース', x: 1, y: 1, w: 4, solid: true, eventKey: 'shopping.konbini.drinks', lines: ['お茶にジュース、牛乳。冷たく冷えているよ。'] },
    ...shopCustomers('konbini'),
  ];
  return a;
}

/**
 * 単式ホーム1面・線路1本の構内。入口から改札を通ると、線路の南側にあるホームへ出る。
 * 静止した列車は置かない。列車は発車・到着の演出のときだけ描く。
 */
export function createStation(): AreaDef {
  const a = room(STATION_ACCESS.areaId, '町の駅 構内', 36, T.PLAZA, 18);
  const f = STATION_FLOW_LAYOUT;
  for (let x = 0; x < a.width; x++) {
    // 線路は1本で、部屋の左右の端まで連続する。列車は部屋の端から出入りする。
    a.ground[f.trackY * a.width + x] = T.RAIL;
    if (x === 0 || x === a.width - 1) continue;
    for (let y = 1; y < f.northFenceY; y++) a.ground[y * a.width + x] = T.VOID;
    a.ground[f.northFenceY * a.width + x] = T.RAIL_FENCE;
    for (let y = f.platformTop; y <= f.platformBottom; y++) a.ground[y * a.width + x] = T.PLATFORM;
    a.ground[f.gateY * a.width + x] = T.RAIL_FENCE;
  }
  for (const x of f.gateXs) a.ground[f.gateY * a.width + x] = T.TICKET_GATE;
  for (const p of STATION_FLOW_PLATFORMS.slice(0, 1)) a.ground[p.sign.y * a.width + p.sign.x] = T.BOARDING_SIGN;
  const alighting = stationAlightingSign(f);
  a.ground[alighting.y * a.width + alighting.x] = T.ALIGHTING_SIGN;
  furnish(a, 'bench', 3, 6, 3, 1); furnish(a, 'bench', 27, 6, 3, 1);
  const { machine } = getStationFlow(STATION_ACCESS.stationId);
  const staffDesk = stationStaffDesk(f, 'station-staff', 'station.staff');
  a.objects.push({ ...machine.object }, ...staffDesk.fixtures);
  a.portals = [{ id: STATION_ACCESS.exitPortalId, from: { x: 17, y: 17, w: 2 },
    to: toTown(LANDMARKS.stationFront), facilityId: STATION_ACCESS.stationId }];
  a.interactions = [
    { ...machine.interaction },
    staffDesk.staff,
    // 改札（2タイル）。操作の対象が solid なので、行き先を決める操作を通らずにホームへは入れない。
    { id: 'station-ticket', kind: 'object', name: '改札', x: f.gateXs[0], y: f.gateY, w: 2, solid: true, eventKey: 'station.ticket',
      lines: ['切符を通すところだ。今日は町を探検しよう。'] },
    ...STATION_FLOW_PLATFORMS.slice(0, 1).map(p => ({ id: p.sign.interactionId, eventKey: p.sign.eventKey, x: p.sign.x, y: p.sign.y, kind: 'sign' as const, name: '乗り場', solid: true, lines: ['ここが電車の乗り場だ。'] })),
    { id: 'station-alighting', eventKey: 'station.alighting-guide', kind: 'sign', name: 'おりば', ...alighting, solid: true, lines: ['電車を降りたら、改札へ進もう。'] },
  ];
  return a;
}
