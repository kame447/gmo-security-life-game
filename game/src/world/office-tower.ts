import type { Facing } from '../core/coords';
import type { AreaDef, SpawnPoint } from '../core/types';
import { room, furnish } from './indoor-room';
import { T } from './tiles';

export const OFFICE_FLOORS = [
  { floor: 1, name: '受付・ロビー', surface: 'floor-tile-check' },
  { floor: 2, name: '主人公の職場', surface: 'floor-office-white' },
  { floor: 3, name: '営業部', surface: 'floor-carpet-beige' },
  { floor: 4, name: '経理・総務', surface: 'floor-wood-light' },
  { floor: 5, name: '人事・採用', surface: 'floor-carpet-beige' },
  { floor: 6, name: '情報システム室', surface: 'floor-office-white' },
  { floor: 7, name: '研修室', surface: 'floor-wood-light' },
  { floor: 8, name: '会議・来客フロア', surface: 'floor-carpet-beige' },
  { floor: 9, name: '社員食堂', surface: 'floor-tile-check' },
  { floor: 10, name: '開発・企画室', surface: 'floor-office-white' },
  { floor: 11, name: '役員室', surface: 'floor-wood-dark' },
  { floor: 12, name: '展望ラウンジ', surface: 'floor-wood-light' },
] as const;

export const OFFICE_LOBBY_ENTRY: SpawnPoint = { areaId: 'office-lobby', x: 10, y: 12, facing: 'up' };
export const OFFICE_LIFT_KEY = 'office.elevator.panel';
export const officeFloorId = (floor: number): string => floor === 1 ? 'office-lobby' : floor === 2 ? 'office-interior' : `office-floor-${floor}`;
export const officeLiftId = (floor: number): string => `office-elevator-${floor}`;
export function officeLiftFloor(areaId: string): number | undefined {
  const floor = OFFICE_FLOORS.find(item => officeLiftId(item.floor) === areaId);
  return floor?.floor;
}
export const officeLiftArrival = (floor: number): SpawnPoint => ({ areaId: officeLiftId(floor), x: 3, y: 3, facing: 'up' });

const WIDTH = 22, HEIGHT = 14;
const LIFT_X = 10, LEFT_STAIR = 1, RIGHT_STAIR = 19;
export function officeLabelText(style: string | undefined): string {
  if (style === 'reception') return '受付';
  const [kind, n] = (style ?? '').split('-');
  const floor = Number(n);
  if (kind === 'floor') return OFFICE_FLOORS[floor - 1]?.name.split('・')[0].slice(0, 5) ?? '';
  if (kind === 'up') return `↑${floor}F`;
  if (kind === 'down') return `↓${floor}F`;
  if (kind === 'display') return `${floor}F`;
  return '';
}
const item = (a: AreaDef, kind: string, x: number, y: number, w = 1, h = 1, solid = true, style?: string) =>
  furnish(a, kind, x, y, w, h, solid, style);
function sign(a: AreaDef, key: string, name: string, x: number, y: number, w: number, lines: string[]) {
  a.interactions.push({ id: `${a.id}-${key}`, kind: 'sign', name, x, y, w, solid: false, eventKey: `${a.id}.${key}`, lines });
}
function person(a: AreaDef, key: string, name: string, x: number, y: number, sprite: string, lines: string[], facing: Facing = 'down') {
  a.interactions.push({ id: key, kind: 'npc', name, x, y, solid: true, sprite, facing, eventKey: key.replace(/-/g, '.'), lines });
}
function staff(a: AreaDef, name: string, x: number, y: number, lines: string[], sprite = 'office-worker-2') {
  person(a, `${a.id}-staff`, name, x, y, sprite, lines);
}
function surfaces(a: AreaDef, floor: string) {
  a.surfaces = { palette: [floor, 'wall-shop-white'], cells: a.ground.map(t => t === T.FLOOR_CLASS ? 1 : t === T.WALL ? 2 : 0) };
}
function desk(a: AreaDef, x: number, y: number, facing: Facing = 'down') {
  a.objects.push({ id: `${a.id}-desk-${x}-${y}`, kind: 'office-desk', x, y, w: 2, h: 1, solid: true, facing, layer: 'sorted' });
}
function chair(a: AreaDef, x: number, y: number) { item(a, 'office-chair', x, y); }
function meeting(a: AreaDef, x: number, y: number, w: number) {
  item(a, 'table', x, y, w, 2);
  for (let col = x; col < x + w; col += 2) { chair(a, col, y - 1); chair(a, col, y + 2); }
}
function wall(a: AreaDef, x: number, y: number, w: number, h: number) { item(a, 'office-partition', x, y, w, h); }
function label(a: AreaDef, x: number, y: number, w: number, text: string) { item(a, 'office-label', x, y, w, 1, false, text); }
function liftCore(a: AreaDef, floor: number) {
  item(a, 'office-lift-door', LIFT_X, 0, 2, 1, false);
  item(a, 'office-lift-display', 12, 0, 2, 1, false, `display-${floor}`);
  a.portals.push({ id: `office-${floor}f-lift-enter`, from: { x: LIFT_X, y: 0, w: 2 }, to: officeLiftArrival(floor) });
  if (floor > 1) {
    item(a, 'stairs', LEFT_STAIR, 0, 2, 1, false);
    label(a, 3, 0, 2, `down-${floor - 1}`);
    a.portals.push({ id: `office-${floor}f-stairs-down`, from: { x: LEFT_STAIR, y: 0, w: 2 },
      to: { areaId: officeFloorId(floor - 1), x: RIGHT_STAIR, y: 1, facing: 'down' } });
  }
  if (floor < 12) {
    item(a, 'stairs', RIGHT_STAIR, 0, 2, 1, false);
    label(a, 17, 0, 2, `up-${floor + 1}`);
    a.portals.push({ id: `office-${floor}f-stairs-up`, from: { x: RIGHT_STAIR, y: 0, w: 2 },
      to: { areaId: officeFloorId(floor + 1), x: LEFT_STAIR, y: 1, facing: 'down' } });
  }
  label(a, 6, 0, 4, `floor-${floor}`);
  sign(a, 'floor-guide', `${floor}階の案内`, 6, 0, 4, [`${floor}階：${OFFICE_FLOORS[floor - 1].name}。`, '中央のエレベーターに入ると、1〜12階の行き先を選べます。']);
}

export function createOfficeFloor(floor: number, exterior: { x: number; y: number }): AreaDef {
  const info = OFFICE_FLOORS[floor - 1];
  if (!info) throw new RangeError(`Unknown office floor: ${floor}`);
  const a = room(officeFloorId(floor), `会社ビル ${floor}F ${info.name}`, WIDTH, T.FLOOR_CLASS, HEIGHT);
  // Only the lobby opens to the outside. All other floors have solid south walls.
  if (floor !== 1) for (const x of [10, 11]) a.ground[(HEIGHT - 1) * WIDTH + x] = T.WALL_TOP;
  if (floor === 1) a.portals.push({ id: 'office-exit', facilityId: 'office', from: { x: 10, y: HEIGHT - 1, w: 2 },
    to: { areaId: 'town-neighbor', x: exterior.x, y: exterior.y + 1, facing: 'down' } });
  liftCore(a, floor);
  switch (floor) {
    case 1:
      item(a, 'counter', 3, 4, 5); item(a, 'noticeboard', 14, 2, 5, 1, false);
      label(a, 3, 2, 5, 'reception'); person(a, 'office-receptionist', '受付スタッフ', 5, 3, 'staff', ['おはようございます。お勤めの方はエレベーターをご利用ください。', '配属先のオフィスは2階です。']);
      item(a, 'sofa', 15, 5, 4); item(a, 'lowtable', 16, 7, 2); item(a, 'sofa', 15, 9, 4);
      item(a, 'plant', 2, 10); item(a, 'plant', 19, 11); item(a, 'rug', 8, 9, 6, 3, false);
      person(a, 'office-security-guard', '警備員', 19, 4, 'office-senior', ['来訪者の方は受付で入館手続きをお願いします。']);
      sign(a, 'directory', 'フロア案内', 14, 2, 5, OFFICE_FLOORS.map(f => `${f.floor}F：${f.name}`));
      break;
    case 2:
      for (const x of [2, 5, 8]) { desk(a, x, 3); desk(a, x, 8, 'up'); }
      for (const x of [3, 7]) { chair(a, x, 4); chair(a, x, 7); }
      desk(a, 10, 7); chair(a, 11, 8);
      item(a, 'bookshelf', 2, 11, 4); item(a, 'copier', 19, 5);
      wall(a, 14, 2, 1, 3); item(a, 'whiteboard', 15, 2, 4, 1, false);
      item(a, 'table', 15, 7, 3, 1); chair(a, 15, 8); chair(a, 17, 8);
      item(a, 'sofa', 16, 11, 3); item(a, 'lowtable', 16, 12, 2); item(a, 'plant', 20, 12);
      // Stable IDs, event keys and coordinates keep existing story placements and saves valid.
      person(a, 'office-colleague', '同僚', 6, 5, 'office-worker', ['少し休憩しよう。困ったことは一人で抱え込まなくていいよ。']);
      person(a, 'office-mentor', '先輩', 16, 6, 'office-senior', ['仕事の進め方、一緒に振り返ってみようか。']);
      break;
    case 3:
      item(a, 'whiteboard', 3, 2, 5, 1, false);
      for (const y of [4, 8]) for (const x of [3, 7, 13, 17]) desk(a, x, y);
      for (const x of [3, 7, 13, 17]) chair(a, x, 5);
      item(a, 'bookshelf', 2, 11, 5); item(a, 'copier', 19, 11);
      staff(a, '営業担当', 12, 6, ['次の訪問先に向けて見積書を確認しています。']);
      break;
    case 4:
      wall(a, 10, 3, 1, 7);
      for (const x of [2, 5, 13, 16]) { desk(a, x, 4); chair(a, x, 5); }
      item(a, 'bookshelf', 2, 8, 5); item(a, 'bookshelf', 13, 8, 6);
      item(a, 'copier', 2, 11); item(a, 'counter', 13, 11, 5);
      staff(a, '経理担当', 8, 6, ['請求書の振込先は、登録済みの取引先情報と突き合わせています。']);
      break;
    case 5:
      wall(a, 10, 3, 1, 6);
      item(a, 'sofa', 3, 3, 4); item(a, 'lowtable', 4, 5, 2); item(a, 'sofa', 3, 7, 4);
      desk(a, 13, 3); desk(a, 17, 3); chair(a, 13, 4); chair(a, 17, 4);
      meeting(a, 13, 8, 4); item(a, 'bookshelf', 3, 11, 4);
      staff(a, '採用担当', 8, 9, ['面接に来た方は1階の受付からご案内しています。']);
      break;
    case 6:
      wall(a, 12, 3, 1, 8);
      for (const x of [3, 6, 9]) { item(a, 'office-server', x, 3, 1, 2); item(a, 'office-server', x, 7, 1, 2); }
      desk(a, 15, 3); desk(a, 18, 3); chair(a, 15, 4); chair(a, 18, 4);
      item(a, 'counter', 14, 8, 6); item(a, 'bookshelf', 15, 11, 4);
      staff(a, '情報システム担当', 17, 7, ['社内端末の不具合や不審なメールは、こちらへ相談してください。'], 'staff');
      break;
    case 7:
      item(a, 'screen', 4, 2, 6, 1, false); item(a, 'tdesk', 6, 3, 2);
      for (const y of [5, 8, 11]) for (const x of [3, 9, 15]) item(a, 'lecture-desk', x, y, 4);
      staff(a, '研修担当', 12, 3, ['今日は新入社員向けの情報管理研修を行います。']);
      break;
    case 8:
      wall(a, 10, 3, 1, 8);
      item(a, 'whiteboard', 3, 2, 5, 1, false); meeting(a, 3, 5, 5);
      item(a, 'screen', 14, 2, 5, 1, false); meeting(a, 13, 5, 5);
      item(a, 'sofa', 14, 10, 4); item(a, 'plant', 2, 11);
      staff(a, '会議室管理担当', 8, 10, ['空いている会議室は予約して使ってください。']);
      break;
    case 9:
      item(a, 'kitchen', 2, 2, 6); item(a, 'fridge', 9, 2); item(a, 'counter', 2, 4, 7);
      for (const x of [12, 17]) for (const y of [4, 9]) { item(a, 'table', x, y, 2, 2); chair(a, x, y - 1); chair(a, x, y + 2); }
      item(a, 'plant', 19, 12);
      staff(a, '食堂スタッフ', 5, 3, ['お昼の定食を用意しています。'], 'staff');
      break;
    case 10:
      item(a, 'whiteboard', 3, 2, 5, 1, false);
      meeting(a, 3, 6, 4); item(a, 'bookshelf', 2, 11, 5);
      for (const x of [13, 17]) { desk(a, x, 3); desk(a, x, 7, 'up'); chair(a, x, 4); }
      item(a, 'office-server', 19, 10, 1, 2);
      staff(a, '企画担当', 9, 9, ['新しいサービスの試作品をチームで検討しています。']);
      break;
    case 11:
      wall(a, 11, 3, 1, 7);
      item(a, 'rug', 3, 3, 6, 5, false); item(a, 'desk', 4, 4, 4, 2); chair(a, 5, 3);
      item(a, 'bookshelf', 2, 10, 6); item(a, 'sofa', 14, 3, 5);
      item(a, 'lowtable', 15, 5, 3); item(a, 'sofa', 14, 7, 5); item(a, 'plant', 19, 11);
      staff(a, '役員秘書', 13, 10, ['役員へのご用件は先に秘書室で確認します。']);
      break;
    case 12:
      item(a, 'window', 2, 2, 7, 1, false); item(a, 'window', 13, 2, 7, 1, false);
      item(a, 'rug', 7, 4, 8, 6, false); item(a, 'sofa', 3, 4, 4); item(a, 'sofa', 15, 4, 4);
      item(a, 'lowtable', 4, 6, 2); item(a, 'lowtable', 16, 6, 2);
      item(a, 'plant', 2, 3); item(a, 'plant', 19, 3); item(a, 'plant', 3, 11); item(a, 'plant', 18, 11);
      item(a, 'table', 9, 11, 4, 1); chair(a, 9, 10); chair(a, 12, 10);
      staff(a, '休憩中の社員', 10, 7, ['ここから隣町の景色が見渡せるね。仕事の合間に少し休もう。']);
      break;
  }
  surfaces(a, info.surface);
  return a;
}

// The same physical car is represented at each landing, so floor state is part of
// the existing saved area ID. No new global state or special save migration is needed.
export function createOfficeLift(floor: number): AreaDef {
  const a = room(officeLiftId(floor), `会社ビル エレベーター ${floor}F`, 8, T.FLOOR_CLASS, 6);
  a.ground[5 * a.width + 3] = a.ground[5 * a.width + 4] = T.MAT;
  item(a, 'office-lift-mirror', 1, 0, 2, 1, false);
  item(a, 'office-lift-panel', 3, 0, 2, 1, false);
  item(a, 'office-lift-display', 5, 0, 2, 1, false, `display-${floor}`);
  item(a, 'office-lift-rail', 1, 1, 1, 3, false);
  item(a, 'office-lift-rail', 6, 1, 1, 3, false);
  item(a, 'office-lift-door', 3, 5, 2, 1, false);
  a.interactions.push({ id: `office-lift-panel-${floor}`, kind: 'object', name: 'エレベーター操作盤', x: 3, y: 0, w: 2, solid: false,
    eventKey: OFFICE_LIFT_KEY, lines: ['操作盤で行き先の階を選べます。'] });
  a.portals.push({ id: `office-${floor}f-lift-exit`, from: { x: 3, y: 5, w: 2 },
    to: { areaId: officeFloorId(floor), x: LIFT_X, y: 1, facing: 'down' } });
  surfaces(a, 'floor-office-white');
  return a;
}

export function officeTowerFactories(exterior: { x: number; y: number }): readonly (() => AreaDef)[] {
  return OFFICE_FLOORS.flatMap(({ floor }) => [() => createOfficeFloor(floor, exterior), () => createOfficeLift(floor)]);
}
