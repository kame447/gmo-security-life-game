import type { Facing } from '../core/coords';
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

/**
 * 自宅の1階。左上に三人がけソファ（前にラグ）、左下にテレビ、右上に横長の流し台の対面キッチン、右下に横長の大きな食卓のダイニング。
 * 2階への階段は左上の角、玄関は下の壁のまんなか（docs/features/story.md）。
 */
export function createHome(): AreaDef {
  const a = room('home-family-interior', '自宅 1階', 16, T.FLOOR_WOOD);
  const facing = (kind: string, x: number, y: number, w: number, h: number, to: Facing) => {
    furnish(a, kind, x, y, w, h); a.objects[a.objects.length - 1].facing = to;
  };
  // 床は全部フローリング（和室は置かない）。仕切りの壁はなくし、リビングとダイニングをひと続きにする。
  // 左上の角：上の壁へ向かって上る縦長の階段（横 1 × 縦 2 マス）。
  furnish(a, 'stairs', 1, 1, 1, 2, false);
  furnish(a, 'bookshelf', 4, 1, 1, 1); furnish(a, 'plant', 5, 1, 1, 1);
  // 左上：三人がけソファ。左下のテレビの方を向き、間にラグを敷く。
  furnish(a, 'sofa-3seat', 3, 4, 3, 1);
  furnish(a, 'rug', 3, 6, 3, 2, false);
  // 左下：ソファと同じ幅の台に載せたテレビ。ソファとラグの真ん中で、ソファの方へ画面を向ける。
  facing('tv-stand-wide', 3, 9, 3, 1, 'up'); furnish(a, 'toybox', 1, 10, 1, 1);
  // 右上：対面キッチン。奥の壁に冷蔵庫など、手前の横長の流し台はダイニングの方を向く。
  furnish(a, 'window', 10, 0, 2, 1, false);
  furnish(a, 'fridge', 14, 1, 1, 1);
  furnish(a, 'kitchen-sink-long', 10, 3, 3, 1);
  // 右下：ダイニング。横長の大きな食卓と、まわりに 6 脚のいす。
  furnish(a, 'table-dining-long', 10, 7, 4, 2);
  facing('chair-wood', 11, 6, 1, 1, 'down'); facing('chair-wood', 12, 6, 1, 1, 'down');
  facing('chair-wood', 11, 9, 1, 1, 'up'); facing('chair-wood', 12, 9, 1, 1, 'up');
  facing('chair-wood', 9, 7, 1, 1, 'right'); facing('chair-wood', 14, 7, 1, 1, 'left');
  furnish(a, 'plant', 14, 10, 1, 1);
  a.portals = [
    { id: 'home-exit', from: { x: 7, y: 11, w: 2 }, to: toTown(LANDMARKS.homeFront), facilityId: 'home-family' },
    { id: 'home-stairs-up', from: { x: 1, y: 1 }, to: { ...INTERIOR_ENTRIES.homeUpstairs } },
  ];
  a.interactions = [
    // お母さんは対面キッチンのカウンターの奥に立ち、ダイニングの方を向く。
    { id: 'home-mother', kind: 'npc', name: 'お母さん', x: 12, y: 2, sprite: 'mother', facing: 'down', solid: true, eventKey: 'home.mother', lines: ['おかえり！ 手を洗ったら、おやつにしよう。'] },
    { id: 'home-father', kind: 'npc', name: 'お父さん', x: 7, y: 4, sprite: 'father', facing: 'down', solid: true, eventKey: 'home.father',
      lines: ['いすの脚がぐらついててね。いっしょに直すなら、どの脚が浮くか見てくれる？'] },
    // 家族のタブレットは食卓の上に置いてある。
    { id: 'home-tablet', kind: 'object', name: '家族のタブレット', x: 10, y: 7, w: 4, h: 2, solid: true, eventKey: 'home.tablet', lines: ['家族で使うタブレットだ。次は何を見ようかな。'] },
  ];
  return a;
}

/** 自宅の2階。主人公の部屋で、新しく始めると、ここのベッドの横で目を覚ます。外への出口はなく、階段で1階へ降りる。 */
export function createHomeUpstairs(): AreaDef {
  const a = room('home-family-2f', '自分の部屋（2階）', 10, T.FLOOR_WOOD, 8);
  // room() makes a door mat on the bottom wall; the upstairs room has no outside door.
  for (let x = 1; x < a.width - 1; x++) a.ground[(a.height - 1) * a.width + x] = T.WALL_TOP;
  furnish(a, 'bed', 1, 1, 2, 3); furnish(a, 'desk', 4, 1, 2, 1);
  furnish(a, 'bookshelf', 3, 1, 1, 1); furnish(a, 'window', 4, 0, 2, 1, false);
  furnish(a, 'rug', 2, 5, 3, 2, false); furnish(a, 'plant', 1, 6, 1, 1);
  // ベッドの足元におもちゃ箱、机の横に本棚、下の壁ぎわに部屋の内側を向いた小さなソファと観葉植物。
  // 目を覚ます場所 (3, 2) と、階段への通り道は空けておく。
  furnish(a, 'toybox', 1, 4, 1, 1); furnish(a, 'bookshelf', 6, 1, 1, 1);
  furnish(a, 'sofa', 6, 6, 2, 1); a.objects[a.objects.length - 1].facing = 'up';
  furnish(a, 'plant', 8, 6, 1, 1);
  // 1 階と同じ、上の壁へ向かって上る縦長の階段（横 1 × 縦 2 マス）。
  furnish(a, 'stairs', 8, 1, 1, 2, false);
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
  a.objects.push(...counterSides(a.id, 10, 2));
  furnish(a, 'counter-side-panel', 12, 2, 1, 1);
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
