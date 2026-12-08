import type { AreaDef, SpawnPoint } from '../core/types';
import { NEIGHBOR_PLACES } from './towns/neighbor-plan';
import { T } from './tiles';
import { campusChair as chair, campusFixture as f, campusNotice as notice, campusPerson as person,
  campusPortal as door, campusRoom as room, campusWall as wall } from './campus-rooms';

/** Event IDs stay in the story registry; these are the physical destinations it shares. */
export const UNIVERSITY_LOCATIONS = {
  lecture: { areaId: 'university-interior', x: 9, y: 2 },
  seminar: { areaId: 'university-seminar-interior', x: 8, y: 10 },
  circle: { areaId: 'university-lounge-interior', x: 10, y: 10 },
  sharedPc: { areaId: 'university-computer-interior', x: 9, y: 10 },
  career: { areaId: 'university-career-interior', x: 11, y: 5 },
  application: { areaId: 'university-career-interior', x: 7, y: 10 },
  notes: { areaId: 'university-career-interior', x: 3, y: 9 },
  research: { areaId: 'university-research-interior', x: 8, y: 6 },
  services: { areaId: 'university-services-interior', x: 5, y: 5 },
  workshop: { areaId: 'university-workshop-interior', x: 14, y: 9 },
} as const;

export const UNIVERSITY_ENTRY: SpawnPoint = { areaId: 'university-lobby-interior', x: 34, y: 15, facing: 'up' };
const HALL_WIDTH = 68;
interface RoomSpec { id: string; name: string; floor: 1 | 2; bayX: number; side: 'north' | 'south';
  w: number; h: number; entryX: number; code: string; wood?: boolean }
const ROOMS: readonly RoomSpec[] = [
  { id: 'university-interior', name: '101 講義室', floor: 1, bayX: 4, side: 'north', w: 24, h: 18, entryX: 11, code: '101' },
  { id: 'university-services-interior', name: '102 教務・学生窓口', floor: 1, bayX: 28, side: 'north', w: 18, h: 14, entryX: 8, code: '102' },
  { id: 'university-career-interior', name: '103 キャリア支援室', floor: 1, bayX: 46, side: 'north', w: 18, h: 15, entryX: 8, code: '103' },
  { id: 'university-lounge-interior', name: '104 学生ラウンジ・サークル室', floor: 1, bayX: 4, side: 'south', w: 24, h: 18, entryX: 11, code: '104', wood: true },
  { id: 'university-toilets-interior', name: '1階 お手洗い', floor: 1, bayX: 46, side: 'south', w: 16, h: 14, entryX: 7, code: 'WC' },
  { id: 'university-library-interior', name: '201 図書室・閲覧室', floor: 2, bayX: 4, side: 'north', w: 24, h: 18, entryX: 11, code: '201', wood: true },
  { id: 'university-computer-interior', name: '202 共用PC室', floor: 2, bayX: 28, side: 'north', w: 20, h: 16, entryX: 9, code: '202' },
  { id: 'university-research-interior', name: '203 教員研究室', floor: 2, bayX: 48, side: 'north', w: 16, h: 14, entryX: 7, code: '203' },
  { id: 'university-seminar-interior', name: '204 ゼミ室', floor: 2, bayX: 4, side: 'south', w: 20, h: 16, entryX: 9, code: '204' },
  { id: 'university-workshop-interior', name: '205 実習・制作室', floor: 2, bayX: 24, side: 'south', w: 24, h: 18, entryX: 11, code: '205' },
  { id: 'university-toilets-2f-interior', name: '2階 お手洗い', floor: 2, bayX: 48, side: 'south', w: 16, h: 14, entryX: 7, code: 'WC' },
];
const hallId = (floor: number) => floor === 1 ? UNIVERSITY_ENTRY.areaId : 'university-corridor-2f';

export const UNIVERSITY_ROOM_DIRECTORY = ROOMS.map(spec => ({ ...spec, doorX: spec.bayX + spec.entryX }));

function shell(spec: RoomSpec): AreaDef {
  const a = room(spec.id, `隣町大学 ${spec.name}`, spec.w, spec.h, spec.wood);
  const y = spec.side === 'north' ? a.height - 1 : 0;
  door(a, `${a.id}-exit`, { x: spec.entryX, y, w: 2 },
    { areaId: hallId(spec.floor), x: (spec.bayX + spec.entryX), y: spec.side === 'north' ? 4 : 6, facing: spec.side === 'north' ? 'down' : 'up' });
  if (spec.code !== 'WC') notice(a, spec.side === 'north' ? a.width - 5 : 2, 0, 3, spec.name,
    [`${spec.floor}階 ${spec.name}。入口の部屋番号と廊下の案内が対応している。`], spec.code);
  return a;
}

function hall(floor: 1 | 2): AreaDef {
  const a = room(hallId(floor), `隣町大学 ${floor}階 ${floor === 1 ? 'エントランス・中央廊下' : 'ゼミ・研究棟 廊下'}`, HALL_WIDTH, floor === 1 ? 18 : 10);
  if (floor === 1) {
    for (let y = 10; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      if (x >= 28 && x <= 41) continue;
      const cell = y * a.width + x; a.ground[cell] = T.VOID; a.surfaces!.cells[cell] = 0;
    }
    for (let y = 9; y < 17; y++) for (let x = 29; x < 41; x++) {
      a.ground[y * a.width + x] = T.FLOOR_CLASS; a.surfaces!.cells[y * a.width + x] = 1;
    }
    wall(a, 28, 10, 1, 8); wall(a, 41, 10, 1, 8);
    for (let x = 1; x < a.width - 1; x++) if (x < 29 || x > 40) wall(a, x, 9, 1);
    f(a, 'bench', 29, 12, 3, 1); f(a, 'plant', 39, 11);
    door(a, 'university-exit', { x: 34, y: 17, w: 2 }, { areaId: 'town-neighbor', ...NEIGHBOR_PLACES.university.front, facing: 'down' }, 'university');
    notice(a, 38, 13, 2, '大学の総合案内', [
      '1階北側は101講義室・102学生窓口・103キャリア支援室。南側は104ラウンジとエントランスです。',
      '2階北側は201図書室・202共用PC室・203研究室。南側は204ゼミ室・205実習室。階段は両端、お手洗いは各階の右側です。',
    ], '1F', true);
  } else {
    f(a, 'bench', 18, 8, 3, 1, 'up'); f(a, 'plant', 23, 7);
    f(a, 'window', 42, 9, 4, 1, 'up', false);
  }
  for (const spec of ROOMS.filter(r => r.floor === floor)) {
    const y = spec.side === 'north' ? 0 : 9;
    const roomY = spec.side === 'north' ? spec.h - 3 : 2;
    door(a, `${spec.id}-enter`, { x: (spec.bayX + spec.entryX), y, w: 2 }, { areaId: spec.id, x: spec.entryX, y: roomY, facing: spec.side === 'north' ? 'up' : 'down' });
    notice(a, (spec.bayX + spec.entryX) + 2, y, 3, spec.name, [`${spec.name}。隣の扉から入れます。`], spec.code);
  }
  for (const [x, side] of [[1, 'west'], [64, 'east']] as const) {
    door(a, `${a.id}-stairs-${side}`, { x, y: 0, w: 2 }, { areaId: hallId(floor === 1 ? 2 : 1), x, y: 3, facing: 'down' });
    a.objects = a.objects.filter(o => !(o.kind === 'school-door' && o.x === x && o.y === 0));
    f(a, 'stairs', x, 0, 2, 3, 'down', false, floor === 1 ? 'stairs-up' : 'stairs-down');
    notice(a, side === 'west' ? x + 3 : x - 3, 0, 2, floor === 1 ? '2階へ' : '1階へ',
      [floor === 1 ? '図書・共用PC・ゼミ・研究室のある2階へ。' : '講義室・学生窓口・キャリア支援のある1階へ。'],
      floor === 1 ? 'stair-up-2f' : 'stair-down-1f');
  }
  return a;
}

function lecture(a: AreaDef): void {
  f(a, 'screen', 3, 0, 5, 1, 'down', false); f(a, 'blackboard', 10, 0, 7, 1, 'down', false);
  f(a, 'campus-lectern', 4, 2, 2, 1); f(a, 'window', 1, 3, 1, 4, 'right', false);
  for (const y of [5, 8, 11]) for (const x of [3, 10, 17]) {
    f(a, 'lecture-desk', x, y, 4, 1);
    for (const sx of [x + 1, x + 3]) chair(a, sx, y + 1, 'up');
  }
  person(a, 'university-professor', 'ゼミの先生', 9, 2, 'professor', 'school.university.teacher', ['講義のあとに質問を聞くよ。少人数の共同発表は2階204ゼミ室で進めよう。']);
  person(a, 'university-lecture-sora', 'ソラ', 2, 13, 'univ-student', 'university.lecture.sora', ['講義室では前後の通路から席に入れるんだ。荷物は机の下へ置こう。'], 'right');
  person(a, 'university-lecture-rin', 'リン', 20, 14, 'univ-student-girl', 'university.lecture.rin', ['講義が終わったら図書室で資料を探す。2階の201だよ。'], 'left');
}

function library(a: AreaDef): void {
  f(a, 'campus-library-desk', 3, 12, 4, 1); f(a, 'copier', 2, 15);
  for (const x of [3, 8, 13]) { f(a, 'bookshelf', x, 3, 3, 1); f(a, 'bookshelf', x, 7, 3, 1); }
  for (const y of [4, 9]) { f(a, 'campus-study-desk', 18, y, 3, 2); chair(a, 19, y + 2, 'up'); }
  f(a, 'campus-seminar-table', 10, 12, 5, 2);
  for (const x of [11, 13]) { chair(a, x, 11, 'down'); chair(a, x, 14, 'up'); }
  f(a, 'window', 13, 0, 4, 1, 'down', false);
  person(a, 'university-librarian', '司書の深井さん', 4, 11, 'office-worker-2', 'university.library.staff', ['本は北側の棚、閲覧席は窓側です。共用PC室は隣の202。印刷してから資料を読むこともできます。']);
  notice(a, 3, 0, 5, '図書室の利用案内', ['書架の間と閲覧席の後ろは通路です。静かな閲覧と、隣室でのPC作業を分けています。'], 'LIB');
}

function computers(a: AreaDef): void {
  f(a, 'whiteboard', 4, 0, 6, 1, 'down', false);
  for (const y of [3, 7]) for (const x of [3, 8, 13]) {
    f(a, 'campus-computer-desk', x, y, 3, 1); chair(a, x + 1, y + 1, 'up', false, true);
  }
  f(a, 'copier', 16, 12); f(a, 'cabinet-low', 2, 12, 3, 1);
  // The event targets this real PC; its chair leaves the north approach passable.
  f(a, 'campus-computer-desk', 8, 10, 3, 1, 'up'); chair(a, 9, 9, 'down', true, true);
  person(a, 'university-it-assistant', '情報支援の安田さん', 16, 5, 'office-junior', 'university.computer.assistant', ['共用パソコンを離れる前に、自分のアカウントからログアウトしてください。印刷機は入口の右です。'], 'left');
}

function services(a: AreaDef): void {
  f(a, 'campus-student-counter', 3, 6, 7, 1); f(a, 'office-workstation', 12, 6, 3, 1); chair(a, 13, 7, 'up', false, true);
  f(a, 'cabinet-low', 12, 2, 4, 1); f(a, 'bench', 12, 11, 3, 1, 'up');
  f(a, 'office-partition', 10, 9, 1, 3, 'left'); f(a, 'table', 3, 10, 4, 2); chair(a, 2, 10, 'right'); chair(a, 7, 11, 'left');
  person(a, 'university-student-officer', '学務係の藤本さん', 5, 5, 'office-worker-2', 'university.services.staff', ['履修と学生証はこの窓口です。就職の相談は隣の103キャリア支援室へどうぞ。']);
}

function career(a: AreaDef): void {
  f(a, 'bookshelf', 2, 4, 3, 1); f(a, 'bookshelf', 2, 6, 3, 1);
  f(a, 'campus-advice-table', 10, 7, 4, 2); chair(a, 11, 6, 'down'); chair(a, 11, 9, 'up');
  f(a, 'office-partition', 9, 4, 1, 6, 'left'); f(a, 'window', 6, 0, 5, 1, 'down', false);
  f(a, 'campus-application-desk', 6, 10, 3, 1, 'up');
  f(a, 'campus-leaflet-rack', 3, 9, 2, 1, 'up'); f(a, 'bench', 3, 12, 3, 1);
  notice(a, 2, 0, 4, '進路資料と相談', ['左は求人資料と比較メモ、奥は面談席。応募用PCは中央の机です。先輩への相談もこの部屋で行います。'], 'CAREER');
}

function seminar(a: AreaDef): void {
  f(a, 'whiteboard', 12, 0, 6, 1, 'down', false); f(a, 'bookshelf', 16, 12, 2, 1);
  for (const y of [5, 8]) { f(a, 'campus-seminar-table', 5, y, 6, 2); chair(a, 4, y, 'right'); chair(a, 11, y + 1, 'left'); }
  for (const x of [7, 9]) { chair(a, x, 4, 'down'); chair(a, x, 10, 'up'); }
  f(a, 'window', 1, 4, 1, 4, 'right', false); f(a, 'campus-pinboard', 16, 8, 2, 1);
  person(a, 'university-classmate', 'ゼミの友達', 8, 10, 'univ-student-girl', 'school.university.friend', ['ここは204ゼミ室。少人数の発表は机を囲んで進めるんだ。一緒に資料を比べよう。'], 'up');
}

function research(a: AreaDef): void {
  f(a, 'bookshelf', 2, 1, 4, 1); f(a, 'bookshelf', 1, 4, 1, 4, 'right');
  f(a, 'office-workstation', 10, 3, 3, 1); chair(a, 11, 4, 'up', false, true);
  f(a, 'campus-advice-table', 6, 7, 4, 2); chair(a, 7, 6, 'down'); chair(a, 7, 9, 'up');
  f(a, 'copier', 12, 10); f(a, 'window', 8, 0, 3, 1, 'down', false);
  person(a, 'university-research-assistant', '研究員の相原さん', 8, 5, 'professor', 'university.research.assistant', ['先生は1階101の講義へ出ています。相談用の資料はこちらで準備しておきますね。'], 'down');
}

function lounge(a: AreaDef): void {
  // Refreshments stay by the entrance; club work and quiet seating have separate bays.
  f(a, 'campus-refreshment-counter', 2, 3, 5, 1); f(a, 'kitchen-sink', 8, 3, 2, 1);
  f(a, 'campus-club-lockers', 19, 3, 3, 1); f(a, 'campus-pinboard', 15, 2, 3, 1);
  for (const x of [3, 14]) { f(a, 'campus-seminar-table', x, 7, 5, 2); chair(a, x + 1, 6, 'down'); chair(a, x + 1, 9, 'up'); }
  f(a, 'sofa', 3, 13, 4, 1, 'down'); f(a, 'lowtable', 3, 15, 4, 1);
  f(a, 'bench', 17, 13, 4, 1, 'up'); f(a, 'plant', 21, 15);
  person(a, 'university-circlemate', 'サークルの友達', 10, 10, 'univ-student', 'school.university.circle', ['交流会の準備をしているよ。サークルの道具は壁側のロッカー、打ち合わせは大きな机でできるんだ。'], 'left');
  person(a, 'university-circle-emi', '写真部のエミ', 19, 10, 'univ-student-girl', 'university.circle.emi', ['印刷した写真を机で並べてる。みんなが通れるよう、荷物は棚に寄せておこう。'], 'up');
}

function workshop(a: AreaDef): void {
  f(a, 'whiteboard', 5, 0, 5, 1, 'down', false); f(a, 'campus-tool-cabinet', 19, 2, 3, 1);
  f(a, 'kitchen-sink', 2, 2, 3, 1); f(a, 'campus-computer-desk', 16, 5, 3, 1); chair(a, 17, 6, 'up', false, true);
  for (const y of [5, 10]) { f(a, 'campus-project-bench', 4, y, 7, 2); chair(a, 5, y + 2, 'up'); chair(a, 9, y + 2, 'up'); }
  f(a, 'campus-pinboard', 19, 10, 2, 1);
  person(a, 'university-workshop-tutor', '実習担当の河村さん', 15, 9, 'teacher', 'university.workshop.tutor', ['制作机とPCを分けています。道具は右奥、手洗いは左奥。町の案内マップの実習にも使う部屋です。'], 'left');
}

function toilets(a: AreaDef): void {
  wall(a, 7, 4, 1, 9); wall(a, 1, 4, 3); wall(a, 11, 4, 4); wall(a, 8, 9, 1, 4);
  for (const x of [2, 10]) {
    f(a, 'kitchen-sink', x, 6, 2, 1);
    for (const xx of [x, x + 3]) {
      f(a, 'school-toilet', xx, 11, 1, 1, 'up'); wall(a, xx + 1, 9, 1, 4);
      wall(a, xx - 1, 9, 1);
      f(a, 'school-door', xx, 9, 1, 1, 'down', false);
    }
  }
  notice(a, 1, 0, 3, '左：男子トイレ', ['入口から左は男子トイレです。'], 'M');
  notice(a, 11, 0, 3, '右：女子トイレ', ['入口から右は女子トイレです。'], 'W');
}

function createRoom(spec: RoomSpec): AreaDef {
  const a = shell(spec);
  const builders: Record<string, (area: AreaDef) => void> = {
    'university-interior': lecture, 'university-library-interior': library, 'university-computer-interior': computers,
    'university-services-interior': services, 'university-career-interior': career, 'university-seminar-interior': seminar,
    'university-research-interior': research, 'university-lounge-interior': lounge, 'university-workshop-interior': workshop,
    'university-toilets-interior': toilets, 'university-toilets-2f-interior': toilets,
  };
  builders[spec.id](a);
  return a;
}

export const createUniversity = (): AreaDef => createRoom(ROOMS[0]);
/** campus.ts owns the retained lecture room; register these alongside it exactly once. */
export const UNIVERSITY_AREA_FACTORIES: readonly (() => AreaDef)[] = [
  () => hall(1), () => hall(2), ...ROOMS.slice(1).map(spec => () => createRoom(spec)),
];
