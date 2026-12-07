import type { Facing } from '../core/coords';
import type { AreaDef, SpawnPoint } from '../core/types';
import { room, furnish } from './indoor-room';
import { T } from './tiles';
import { CAFETERIA_CLERK_KEY, CAFETERIA_EAT_KEY } from '../data/office-cafeteria';
import { OFFICE_LIFT_KEY, officeLiftArrival, officeLiftId } from './office-lift-network';
export { OFFICE_LIFT_KEY, officeLiftArrival, officeLiftId, officeLiftFloor } from './office-lift-network';

export const OFFICE_FLOORS = [
  { floor: 1, name: '受付・ロビー', surface: 'floor-office-white' },
  { floor: 2, name: '業務部（配属先）', surface: 'floor-office-white' },
  { floor: 3, name: '別会社・営業オフィス', surface: 'floor-carpet-beige' },
  { floor: 4, name: '経理・総務', surface: 'floor-wood-light' },
  { floor: 5, name: '人事・採用', surface: 'floor-carpet-beige' },
  { floor: 6, name: '情報システム室', surface: 'floor-office-white' },
  { floor: 7, name: '研修室', surface: 'floor-wood-light' },
  { floor: 8, name: '会議・来客フロア', surface: 'floor-carpet-beige' },
  { floor: 9, name: '社員食堂', surface: 'floor-office-white' },
  { floor: 10, name: '開発・企画室', surface: 'floor-office-white' },
  { floor: 11, name: '役員室', surface: 'floor-wood-dark' },
  { floor: 12, name: '展望ラウンジ', surface: 'floor-wood-light' },
] as const;

export const OFFICE_LOBBY_ENTRY: SpawnPoint = { areaId: 'office-lobby', x: 10, y: 12, facing: 'up' };
export const officeFloorId = (floor: number): string => floor === 1 ? 'office-lobby' : floor === 2 ? 'office-interior' : `office-floor-${floor}`;

const WIDTH = 22, HEIGHT = 14;
const LIFT_X = 10, LIFT_WIDTH = 3, LIFT_THRESHOLD = 2;
/** Floor identity is shared by the HUD and the actual elevator landing. */
export function officeCurrentFloor(areaId: string): number | undefined {
  if (areaId === 'office-lobby') return 1;
  if (areaId === 'office-interior') return 2;
  const match = /^office-(?:floor|elevator)-([1-9]|1[012])$/.exec(areaId);
  return match ? Number(match[1]) : undefined;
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
  a.objects.push({ id: `${a.id}-desk-${x}-${y}`, kind: 'office-workstation', x, y, w: 2, h: 1, solid: true, facing, layer: 'sorted' });
}
function chair(a: AreaDef, x: number, y: number, facing: Facing = 'up') {
  item(a, 'office-chair', x, y);
  a.objects.at(-1)!.facing = facing;
}
function sofa(a: AreaDef, x: number, y: number, w: number, facing: Facing = 'down') {
  item(a, 'office-sofa', x, y, w);
  a.objects.at(-1)!.facing = facing;
}
function employee(a: AreaDef, key: string, name: string, x: number, y: number, line: string, sprite = 'office-worker', facing: Facing = 'down') {
  person(a, `${a.id}-${key}`, name, x, y, sprite, [line], facing);
}
function seated(a: AreaDef, key: string, name: string, x: number, y: number, line: string, facing: Facing = 'up', sprite = 'office-worker') {
  const seat = a.objects.find(o => ['office-chair', 'office-sofa'].includes(o.kind) && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);
  if (!seat) throw new Error(`Missing seat for ${a.id}/${key}`);
  seat.facing = facing;
  seat.layer = 'decal';
  employee(a, key, name, x, y, line, `${sprite}-seated`, facing);
}
function meeting(a: AreaDef, x: number, y: number, w: number) {
  item(a, 'office-meeting-table', x, y, w, 2);
  for (let col = x; col < x + w; col += 2) { chair(a, col, y - 1, 'down'); chair(a, col, y + 2); }
}
function wall(a: AreaDef, x: number, y: number, w: number, h: number, glass = false) {
  item(a, 'office-partition', x, y, w, h, true, glass ? 'glass' : undefined);
}
/** A two-tile opening keeps private rooms distinct without blocking their approach. */
function glazedRoomSide(a: AreaDef, x: number, from: number, to: number, opening: number) {
  wall(a, x, from, 1, opening - from, true);
  wall(a, x, opening + 2, 1, to - opening - 1, true);
}
function liftCore(a: AreaDef, floor: number) {
  // The back wall has a real 3-tile-tall elevator facade. Only its bottom row is a portal.
  for (let x = 1; x < a.width - 1; x++) a.ground[a.width + x] = T.WALL;
  item(a, 'office-lift-door', LIFT_X, 0, LIFT_WIDTH, 3, false);
  a.portals.push({ id: `office-${floor}f-lift-enter`, from: { x: LIFT_X, y: LIFT_THRESHOLD, w: LIFT_WIDTH }, to: officeLiftArrival(floor) });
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
      item(a, 'office-reception-counter', 4, 9, 5, 1);
      person(a, 'office-receptionist', '受付スタッフ', 6, 8, 'office-worker-2', ['おはようございます。ご用件をお伺いします。', 'このビルには複数の会社が入っています。2階は業務オフィス、3階は別会社の営業オフィスです。', '訪問先の会社と階を確認して、中央のエレベーターをご利用ください。']);
      item(a, 'office-digital-directory', 15, 3, 4, 2);
      sign(a, 'directory', 'デジタル案内板', 15, 3, 4, OFFICE_FLOORS.map(f => `${f.floor}F：${f.name}`));
      a.interactions.at(-1)!.h = 2;
      sofa(a, 15, 6, 4); item(a, 'lowtable', 16, 8, 2); sofa(a, 15, 10, 4, 'up');
      item(a, 'rug', 10, 10, 4, 2, false); item(a, 'plant', 2, 11); item(a, 'plant', 20, 11);
      item(a, 'plant', 2, 3); item(a, 'plant', 20, 3);
      person(a, 'office-security-guard', '警備員', 13, 11, 'guard', ['来訪者の方は左側の受付で入館手続きをお願いします。']);
      employee(a, 'visitor', '来訪者', 8, 11, '受付で担当者を呼んでもらっています。', 'office-senior', 'up');
      seated(a, 'waiting-visitor', '来訪者', 16, 6, '打ち合わせまでこちらで待つように言われました。', 'down', 'office-junior');
      employee(a, 'employee', '出社した社員', 13, 5, 'おはようございます。今日も一日頑張りましょう。', 'office-worker', 'up');
      break;
    case 2:
      for (const x of [2, 5, 8]) { desk(a, x, 3); desk(a, x, 8, 'up'); chair(a, x + 1, 4); chair(a, x + 1, 7, 'down'); }
      desk(a, 10, 7); chair(a, 11, 8);
      item(a, 'bookshelf', 2, 11, 4); item(a, 'copier', 19, 5);
      wall(a, 14, 2, 1, 3); item(a, 'whiteboard', 15, 2, 4, 1);
      item(a, 'office-meeting-table', 15, 7, 3, 1); chair(a, 15, 8); chair(a, 17, 8);
      sofa(a, 16, 11, 3); item(a, 'lowtable', 16, 12, 2); item(a, 'plant', 20, 12);
      // Stable IDs, event keys and coordinates keep existing story placements valid.
      person(a, 'office-colleague', '同僚', 6, 5, 'office-worker', ['少し休憩しよう。困ったことは一人で抱え込まなくていいよ。']);
      person(a, 'office-mentor', '先輩', 16, 6, 'office-senior', ['仕事の進め方、一緒に振り返ってみようか。']);
      seated(a, 'documents', '事務担当', 3, 4, '今朝届いた書類を整理しているところです。');
      seated(a, 'orders', '受注担当', 9, 4, '取引先からの注文を確認しています。', 'up', 'office-worker-2');
      seated(a, 'sales-report', '業務担当', 3, 7, '今週の報告書をまとめています。', 'down', 'office-junior');
      seated(a, 'review', '業務担当', 6, 7, '送信前に添付ファイルを確認しています。', 'down', 'office-worker-2');
      seated(a, 'support', '業務担当', 9, 7, '確認した内容はチームの資料に残しておきます。', 'down');
      break;
    case 3:
      item(a, 'whiteboard', 3, 2, 5, 1);
      for (const y of [4, 8]) for (const x of [3, 7, 13, 17]) { desk(a, x, y); chair(a, x + 1, y + 1); }
      item(a, 'bookshelf', 2, 11, 5); item(a, 'copier', 19, 11);
      staff(a, '営業担当', 12, 6, ['ここは3階の会社の営業オフィスです。2階の会社とは別の受付になります。', '次の訪問先に向けて見積書を確認しています。']);
      seated(a, 'phone', '営業社員', 4, 5, '午後の訪問日程を調整しています。');
      seated(a, 'proposal', '営業社員', 8, 5, '提案書を仕上げています。', 'up', 'office-worker-2');
      seated(a, 'quote', '営業社員', 14, 5, '見積金額の根拠を確認しています。', 'up', 'office-junior');
      seated(a, 'customer', '営業社員', 18, 9, 'お客様からの問い合わせに返事を書いています。', 'up', 'office-worker-2');
      employee(a, 'visit', '外回りの社員', 16, 11, 'これから取引先へ行ってきます。', 'office-senior', 'left');
      break;
    case 4:
      glazedRoomSide(a, 9, 2, 12, 6);
      for (const x of [2, 5, 13, 16]) { desk(a, x, 4); chair(a, x + 1, 5); }
      item(a, 'bookshelf', 2, 8, 5); item(a, 'bookshelf', 13, 8, 6);
      item(a, 'copier', 2, 11); item(a, 'counter', 13, 11, 5);
      staff(a, '経理担当', 8, 6, ['請求書の振込先は、登録済みの取引先情報と突き合わせています。']);
      seated(a, 'accounting', '経理社員', 3, 5, '月末の入金を照合しています。');
      seated(a, 'expense', '経理社員', 6, 5, '経費精算の申請を確認しています。', 'up', 'office-worker-2');
      seated(a, 'general', '総務社員', 14, 5, '備品の発注をまとめています。', 'up', 'office-junior');
      seated(a, 'records', '総務社員', 17, 5, '契約書の保管期限を確認しています。', 'up', 'office-worker-2');
      employee(a, 'delivery', '総務担当', 15, 10, '部署ごとに郵便物を仕分けしています。', 'office-senior');
      break;
    case 5:
      glazedRoomSide(a, 9, 2, 12, 8);
      sofa(a, 3, 3, 4); item(a, 'lowtable', 4, 5, 2); sofa(a, 3, 7, 4, 'up');
      desk(a, 13, 3); desk(a, 17, 3); chair(a, 14, 4); chair(a, 18, 4);
      meeting(a, 13, 8, 4); item(a, 'bookshelf', 3, 11, 4);
      // The personnel desks and confidential interview table have separate approaches.
      wall(a, 12, 6, 2, 1, true); wall(a, 16, 6, 5, 1, true);
      staff(a, '採用担当', 8, 9, ['面接に来た方は1階の受付からご案内しています。']);
      seated(a, 'candidate', '面接の応募者', 4, 7, '少し緊張しています。面接の時間まで待っています。', 'up', 'office-junior');
      seated(a, 'hr', '人事社員', 14, 4, '応募書類を確認しています。', 'up', 'office-worker-2');
      seated(a, 'schedule', '採用社員', 18, 4, '面接日程を調整しています。');
      seated(a, 'interview', '面接担当', 15, 10, '次の面接で聞く内容を整理しています。', 'up', 'office-senior');
      break;
    case 6:
      glazedRoomSide(a, 12, 3, 12, 6);
      for (const x of [3, 6, 9]) { item(a, 'office-server', x, 3, 1, 2); item(a, 'office-server', x, 7, 1, 2); }
      desk(a, 15, 3); desk(a, 18, 3); chair(a, 16, 4); chair(a, 19, 4);
      item(a, 'counter', 14, 8, 6); item(a, 'bookshelf', 15, 11, 4);
      staff(a, '情報システム担当', 17, 7, ['社内端末の不具合や不審なメールは、こちらへ相談してください。'], 'office-worker');
      employee(a, 'maintenance', '設備担当', 5, 5, 'サーバーの温度と稼働状況を点検しています。', 'office-junior', 'right');
      employee(a, 'network', 'ネットワーク担当', 8, 10, '機器の接続と異常通知を確認しています。', 'office-senior', 'up');
      seated(a, 'helpdesk', 'ヘルプデスク担当', 16, 4, '社員からの問い合わせに対応しています。', 'up', 'office-worker-2');
      seated(a, 'monitor', '運用担当', 19, 4, 'システムの監視画面を確認しています。');
      break;
    case 7:
      item(a, 'screen', 4, 2, 6, 1); item(a, 'tdesk', 6, 3, 2);
      for (const y of [4, 7, 10]) for (const x of [3, 9, 15]) {
        item(a, 'office-training-table', x, y, 4, 1);
        chair(a, x + 1, y + 1); chair(a, x + 3, y + 1);
      }
      staff(a, '研修担当', 12, 3, ['今日は新入社員向けの情報管理研修を行います。'], 'office-senior');
      const trainees = [[4,5], [10,5], [16,5], [6,8], [12,8], [18,8], [4,11], [16,11]];
      trainees.forEach(([x,y],i) => seated(a, `trainee-${i + 1}`, '研修中の社員', x, y,
        ['資料にメモを取っています。','今日の研修は実際の仕事にも役立ちそうです。','分からないところはあとで質問しようと思います。','個人情報の扱いには気をつけないと。'][i % 4],
        'up', ['office-worker', 'office-worker-2', 'office-junior'][i % 3]));
      break;
    case 8:
      // The central lift corridor serves two enclosed meeting rooms through wide openings.
      glazedRoomSide(a, 9, 2, 12, 8); glazedRoomSide(a, 12, 3, 12, 8);
      item(a, 'whiteboard', 2, 2, 6, 1); meeting(a, 3, 5, 5);
      item(a, 'screen', 14, 2, 6, 1); meeting(a, 13, 5, 5);
      sofa(a, 14, 10, 4); item(a, 'plant', 2, 11);
      staff(a, '会議室管理担当', 10, 11, ['空いている会議室は予約して使ってください。']);
      seated(a, 'meeting-a1', '会議中の社員', 3, 4, '前回の議事録を確認しています。', 'down', 'office-senior');
      seated(a, 'meeting-a2', '会議中の社員', 5, 7, '次の担当を決めているところです。', 'up', 'office-worker-2');
      seated(a, 'meeting-b1', '来訪者', 13, 4, '今日は新しい取引について相談に来ました。', 'down', 'office-junior');
      seated(a, 'meeting-b2', '打ち合わせ中の社員', 15, 7, '資料の内容をご説明しています。', 'up');
      seated(a, 'waiting', '来訪者', 16, 10, '担当の方が来るのを待っています。', 'down', 'office-worker-2');
      break;
    case 9:
      item(a, 'kitchen', 2, 2, 6); item(a, 'fridge', 2, 7); item(a, 'office-dining-counter', 2, 4, 7);
      item(a, 'office-menu-screen', 3, 0, 4, 2, false);
      for (const x of [12, 17]) for (const y of [4, 9]) {
        item(a, 'office-cafeteria-table', x, y, 2, 2);
        chair(a, x, y - 1, 'down'); chair(a, x, y + 2);
        a.interactions.push({ id: `office-cafeteria-table-${x}-${y}`, kind: 'object', name: '食卓', x, y, w: 2, h: 2, solid: true,
          eventKey: CAFETERIA_EAT_KEY, lines: ['食事をする場所です。'] });
      }
      item(a, 'plant', 19, 12);
      person(a, 'office-floor-9-staff', '食堂スタッフ', 5, 3, 'clerk', ['いらっしゃいませ。お好きな料理をどうぞ。']);
      a.interactions.at(-1)!.eventKey = CAFETERIA_CLERK_KEY;
      employee(a, 'kitchen', '食堂スタッフ', 7, 6, '食器を補充しています。', 'shopkeeper');
      seated(a, 'diner-a', '昼休み中の社員', 12, 6, '今日の日替わり定食、おいしいですよ。', 'up', 'office-worker-2');
      seated(a, 'diner-b', '昼休み中の社員', 17, 6, '午後の会議まで少し休憩しています。');
      seated(a, 'diner-c', '昼休み中の社員', 12, 11, 'この時間はまだ空いていて助かります。', 'up', 'office-junior');
      seated(a, 'diner-d', '昼休み中の社員', 17, 11, 'たまには同じ部署以外の人とも話せていいですね。', 'up', 'office-senior');
      break;
    case 10:
      item(a, 'whiteboard', 3, 2, 5, 1);
      meeting(a, 3, 6, 4); item(a, 'bookshelf', 2, 11, 5);
      for (const x of [13, 17]) { desk(a, x, 3); desk(a, x, 7, 'up'); chair(a, x + 1, 4); chair(a, x + 1, 6, 'down'); }
      item(a, 'office-server', 19, 10, 1, 2);
      staff(a, '企画担当', 9, 9, ['新しいサービスの試作品をチームで検討しています。']);
      seated(a, 'designer', '設計担当', 14, 4, '画面の使いやすさを検討しています。', 'up', 'office-worker-2');
      seated(a, 'developer', '開発担当', 18, 4, '新機能の動作をテストしています。', 'up', 'office-junior');
      seated(a, 'test', '検証担当', 14, 6, '不具合を再現する条件を調べています。', 'down');
      seated(a, 'reviewer', '開発担当', 18, 6, '変更内容をレビューしています。', 'down', 'office-senior');
      seated(a, 'planner', '企画社員', 5, 8, '利用者からの意見をまとめています。', 'up', 'office-worker-2');
      break;
    case 11:
      glazedRoomSide(a, 11, 4, 12, 8);
      item(a, 'rug', 3, 3, 6, 5, false); item(a, 'office-executive-desk', 4, 4, 4, 2); chair(a, 5, 3, 'down');
      item(a, 'bookshelf', 2, 10, 6); sofa(a, 14, 3, 5);
      item(a, 'lowtable', 15, 5, 3); sofa(a, 14, 7, 5, 'up'); item(a, 'plant', 19, 11);
      staff(a, '役員秘書', 13, 10, ['役員へのご用件は先に秘書室で確認します。']);
      seated(a, 'executive', '役員', 5, 3, '部署から届いた今月の報告を確認しています。', 'down', 'office-senior');
      seated(a, 'guest-a', '来客', 16, 3, '新しい事業の打ち合わせに伺いました。', 'down', 'office-junior');
      seated(a, 'guest-b', '役員', 16, 7, '事業計画について意見を交換しています。', 'up', 'office-worker-2');
      employee(a, 'secretary', '秘書室の社員', 8, 9, '次の予定を確認しています。', 'office-worker', 'up');
      break;
    case 12:
      item(a, 'window', 2, 1, 7, 1, false); item(a, 'window', 13, 1, 7, 1, false);
      item(a, 'rug', 7, 4, 8, 6, false); sofa(a, 3, 4, 4); sofa(a, 15, 4, 4);
      item(a, 'lowtable', 4, 6, 2); item(a, 'lowtable', 16, 6, 2);
      item(a, 'plant', 2, 3); item(a, 'plant', 19, 3); item(a, 'plant', 3, 11); item(a, 'plant', 18, 11);
      item(a, 'office-cafeteria-table', 9, 11, 4, 1); chair(a, 9, 10, 'down'); chair(a, 12, 10, 'down');
      staff(a, '休憩中の社員', 10, 7, ['ここから隣町の景色が見渡せるね。仕事の合間に少し休もう。']);
      seated(a, 'lounge-a', '休憩中の社員', 4, 4, '窓際で少し気分転換しています。', 'down', 'office-worker-2');
      seated(a, 'lounge-b', '休憩中の社員', 16, 4, '午後の仕事も頑張れそうです。', 'down', 'office-junior');
      seated(a, 'coffee', '休憩中の社員', 12, 10, 'コーヒーを飲んでから職場に戻ります。', 'down');
      employee(a, 'view', '休憩中の社員', 8, 3, '今日は遠くの山までよく見えます。', 'office-senior', 'up');
      break;
  }
  surfaces(a, info.surface);
  return a;
}

// The same physical car is represented at each landing, so floor state is part of
// the existing saved area ID. No new global state or special save migration is needed.
export function createOfficeLift(floor: number): AreaDef {
  const a = room(officeLiftId(floor), `会社ビル エレベーター ${floor}F`, 8, T.FLOOR_CLASS, 7);
  for (let x = 1; x < a.width - 1; x++) a.ground[a.width + x] = T.WALL;
  // Door on the south wall. Its open threshold matches the 3-tile lobby entrance.
  for (const x of [2, 3, 4]) a.ground[6 * a.width + x] = T.MAT;
  a.ground[6 * a.width + 5] = T.WALL_TOP;
  item(a, 'office-lift-mirror', 1, 0, 2, 2, false);
  item(a, 'office-lift-panel', 3, 0, 2, 2, false);
  item(a, 'office-lift-mirror', 5, 0, 2, 2, false);
  item(a, 'office-lift-rail', 0, 2, 1, 3, false);
  item(a, 'office-lift-rail', 7, 2, 1, 3, false);
  item(a, 'office-lift-exit', 2, 5, 3, 2, false);
  a.interactions.push({ id: `office-lift-panel-${floor}`, kind: 'object', name: 'エレベーター操作盤', x: 3, y: 0, w: 2, h: 2, solid: false,
    eventKey: OFFICE_LIFT_KEY, lines: ['操作盤で行き先の階を選べます。'] });
  a.portals.push({ id: `office-${floor}f-lift-exit`, from: { x: 2, y: 6, w: 3 },
    to: { areaId: officeFloorId(floor), x: LIFT_X + 1, y: LIFT_THRESHOLD + 1, facing: 'down' } });
  surfaces(a, 'floor-office-white');
  return a;
}

export function officeTowerFactories(exterior: { x: number; y: number }): readonly (() => AreaDef)[] {
  return OFFICE_FLOORS.flatMap(({ floor }) => [() => createOfficeFloor(floor, exterior), () => createOfficeLift(floor)]);
}
