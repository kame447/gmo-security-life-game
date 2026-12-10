import type { AreaDef } from '../core/types';
import { campusChair as chair, campusFixture as f, campusNotice as notice, campusPerson as person,
  campusPortal as door, campusRoom as room } from './campus-rooms';
import { SCHOOL_HALL } from './school-layout';

interface SpecialRoom { key: string; name: string; floor: 1 | 2 | 3; bayX: number; width: number; height: number; wood?: boolean }
export const HIGH_SCHOOL_SPECIAL_ROOMS: readonly SpecialRoom[] = [
  { key: 'career', name: '進路資料・面談室', floor: 1, bayX: 4, width: 18, height: 14 },
  { key: 'health', name: '保健室', floor: 1, bayX: 22, width: 16, height: 16 },
  { key: 'library', name: '図書室・自習室', floor: 2, bayX: 4, width: 22, height: 16, wood: true },
  { key: 'science', name: '理科実験室・準備区画', floor: 2, bayX: 26, width: 24, height: 18 },
  { key: 'computer', name: '情報教室', floor: 2, bayX: 50, width: 20, height: 16 },
  { key: 'art', name: '美術室', floor: 3, bayX: 4, width: 22, height: 18, wood: true },
  { key: 'music', name: '音楽室・楽器庫', floor: 3, bayX: 26, width: 24, height: 18, wood: true },
  { key: 'activities', name: '文化部・制作室', floor: 3, bayX: 50, width: 20, height: 16, wood: true },
];
const id = (r: SpecialRoom) => `high-school-${r.key}-interior`;
const entryX = (r: SpecialRoom) => Math.floor(r.width / 2) - 1;
const signWidths: Readonly<Record<string, number>> = { career: 6, computer: 5, activities: 5 };
const signWidth = (r: SpecialRoom) => signWidths[r.key] ?? 4;

const wingId = (floor: number) => `high-school-special-corridor-${floor}f`;
const connectionX = (floor: number) => floor === 1 ? 26 : 31;

export function connectHighSchoolSpecialRooms(a: AreaDef, floor: 1 | 2 | 3): void {
  const x = connectionX(floor);
  a.objects = a.objects.filter(o => !(o.kind === 'bench' && o.y >= SCHOOL_HALL.hallBottom - 1
    && o.x < x + 2 && o.x + o.w > x));
  a.objects = a.objects.filter(o => !(o.kind === 'window' && o.y === SCHOOL_HALL.hallBottom
    && o.x < x + 5 && o.x + o.w > x));
  door(a, `${a.id}-special-wing`, { x, y: SCHOOL_HALL.hallBottom, w: 2 },
    { areaId: wingId(floor), x: 1, y: 2, facing: 'down' });
  notice(a, floor === 1 ? x - 3 : x + 2, SCHOOL_HALL.hallBottom, 3, '特別教室棟への連絡通路',
    [`${floor}階の特別教室棟：${HIGH_SCHOOL_SPECIAL_ROOMS.filter(r => r.floor === floor).map(r => r.name).join('・')}。`], 'hs-special-wing');
  // A second stair serves the teaching wing, without moving any existing class doors.
  for (const target of [1, 2, 3].filter(n => Math.abs(n - floor) === 1)) {
    const up = target > floor, x = up ? 1 : 4;
    door(a, `${a.id}-west-stairs-${up ? 'up' : 'down'}`, { x, y: SCHOOL_HALL.hallBottom, w: 2 },
      { areaId: `high-school-corridor-${target}f`, x: 3, y: 4, facing: 'up' });
    a.objects = a.objects.filter(o => !(o.kind === 'school-door' && o.x === x && o.y === SCHOOL_HALL.hallBottom));
    f(a, 'stairs', x, SCHOOL_HALL.hallBottom - 2, 2, 3, 'up', false, up ? 'stairs-up' : 'stairs-down');
  }
  // A room or connector replaces the corresponding window bay, including retained toilet doors.
  a.objects = a.objects.filter(o => o.kind !== 'window' || !a.portals.some(p =>
    o.x < p.from.x + (p.from.w ?? 1) && o.x + o.w > p.from.x && o.y <= p.from.y && o.y + o.h > p.from.y));
}

function specialCorridor(floor: 1 | 2 | 3): AreaDef {
  const specs = HIGH_SCHOOL_SPECIAL_ROOMS.filter(r => r.floor === floor);
  const width = Math.max(...specs.map(r => r.bayX + r.width)) + 2;
  const a = room(wingId(floor), `みなと高校 ${floor}階 特別教室棟`, width, 9);
  door(a, `${a.id}-main-wing`, { x: 1, y: 0, w: 2 },
    { areaId: `high-school-corridor-${floor}f`, x: connectionX(floor), y: SCHOOL_HALL.hallBottom - 2, facing: 'up' });
  notice(a, 4, 8, 3, '普通教室棟へ', ['左端の連絡口から普通教室棟の同じ階へ戻れます。'], `${floor}F`);
  for (const spec of specs) {
    const x = spec.bayX + entryX(spec);
    door(a, `${id(spec)}-enter`, { x, y: 0, w: 2 },
      { areaId: id(spec), x: entryX(spec), y: spec.height - 3, facing: 'up' });
    notice(a, x + 2, 0, signWidth(spec), spec.name, [`${floor}階 ${spec.name}。隣の扉から入れます。`], `hs-${spec.key}`);
    f(a, 'window', spec.bayX + 5, 8, 5, 1, 'up', false);
  }
  f(a, 'bench', Math.floor(width / 2), 7, 3, 1, 'up');
  return a;
}

function career(a: AreaDef): void {
  f(a, 'bookshelf', 2, 3, 4, 1); f(a, 'campus-leaflet-rack', 2, 7, 2, 1);
  f(a, 'campus-advice-table', 9, 7, 4, 2); chair(a, 10, 6, 'down'); chair(a, 10, 9, 'up');
  f(a, 'office-partition', 8, 4, 1, 6, 'left'); f(a, 'bench', 3, 11, 3, 1);
  person(a, 'high-school-career-librarian', '進路資料係の島田先生', 4, 5, 'hs-teacher', 'high-school.career.guide',
    ['左の棚には進学と就職の資料。面談席は右側です。担任への相談も、ここで落ち着いて話せます。']);
}

function health(a: AreaDef): void {
  f(a, 'office-workstation', 10, 3, 3, 1); chair(a, 11, 4, 'up', false, true);
  for (const y of [7, 11]) f(a, 'campus-medical-bed', 2, y, 2, 3);
  f(a, 'campus-privacy-screen', 6, 7, 1, 7, 'right');
  f(a, 'kitchen-sink', 2, 3, 2, 1); f(a, 'cabinet-low', 10, 12, 3, 1);
  person(a, 'high-school-health-nurse', '養護教諭の小林先生', 11, 6, 'hs-teacher', 'high-school.health.teacher',
    ['休む場所はカーテンの奥です。入口から相談の机まで、通路を空けています。'], 'left');
}

function library(a: AreaDef): void {
  for (const x of [2, 7, 12]) for (const y of [3, 6]) f(a, 'bookshelf', x, y, 3, 1);
  f(a, 'campus-library-desk', 15, 2, 4, 1); f(a, 'campus-seminar-table', 4, 9, 6, 2);
  chair(a, 5, 11, 'up'); chair(a, 8, 11, 'up');
  f(a, 'campus-study-desk', 16, 9, 3, 2); chair(a, 17, 11, 'up');
  f(a, 'window', 15, 15, 4, 1, 'up', false);
  person(a, 'high-school-library-committee', '図書委員のレイ', 17, 5, 'hs-student-girl', 'high-school.library.committee',
    ['調べものは書架側、相談しながらの勉強は大きな机。窓側は一人で読む席だよ。'], 'left');
}

function science(a: AreaDef): void {
  f(a, 'blackboard', 3, 0, 7, 1, 'down', false); f(a, 'kitchen-sink', 3, 2, 3, 1);
  f(a, 'campus-tool-cabinet', 19, 2, 3, 1); f(a, 'office-partition', 18, 2, 1, 3, 'left');
  for (const y of [6, 11]) for (const x of [4, 13]) {
    f(a, 'campus-science-bench', x, y, 6, 2); chair(a, x + 1, y + 2, 'up'); chair(a, x + 4, y + 2, 'up');
  }
  person(a, 'high-school-science-teacher', '理科の石原先生', 11, 4, 'hs-teacher', 'high-school.science.teacher',
    ['実験台の中央にも水場がある。準備用具は右奥。通路に荷物を置かないで使おう。']);
}

function computer(a: AreaDef): void {
  f(a, 'screen', 4, 0, 7, 1, 'down', false);
  for (const y of [4, 8]) for (const x of [3, 8, 13]) {
    f(a, 'campus-computer-desk', x, y, 3, 1); chair(a, x + 1, y + 1, 'up', false, true);
  }
  f(a, 'copier', 16, 12); f(a, 'campus-tool-cabinet', 2, 12, 3, 1);
  person(a, 'high-school-computer-helper', '情報技術科のユウ', 13, 12, 'hs-student', 'high-school.computer.helper',
    ['班の作品を画面で確かめているよ。机の後ろから席に入れば、ほかの人をまたがずにすむね。'], 'up');
}

function art(a: AreaDef): void {
  f(a, 'kitchen-sink', 2, 2, 3, 1); f(a, 'campus-tool-cabinet', 16, 2, 4, 1);
  for (const x of [3, 12]) {
    f(a, 'campus-art-table', x, 6, 6, 3);
    for (const sx of [x + 1, x + 4]) { chair(a, sx, 5, 'down'); chair(a, sx, 9, 'up'); }
  }
  for (const x of [3, 7]) f(a, 'campus-easel', x, 12, 2, 2);
  f(a, 'campus-pinboard', 17, 12, 2, 1);
  person(a, 'high-school-art-student', '美術部のサキ', 15, 11, 'hs-student-girl', 'high-school.art.student',
    ['大きな作品は中央の机、写生は左手のイーゼルで描いてる。水場は奥の壁側。道具を洗ってから帰ろう。'], 'left');
}

function music(a: AreaDef): void {
  f(a, 'campus-piano', 2, 4, 4, 2); chair(a, 3, 6, 'up');
  f(a, 'campus-instrument-rack', 15, 3, 6, 1); f(a, 'campus-privacy-screen', 14, 2, 1, 3, 'right');
  f(a, 'blackboard', 4, 0, 6, 1, 'down', false);
  for (const y of [9, 12]) for (const x of [8, 12, 16]) {
    f(a, 'campus-music-stand', x, y - 1, 1, 1); chair(a, x, y, 'up');
  }
  person(a, 'high-school-music-student', '吹奏楽部のトモ', 19, 7, 'hs-student', 'high-school.music.student',
    ['楽器庫は右奥。譜面台と椅子の間を通って練習場所へ行くんだ。大きな楽器のケースも通せるよ。'], 'left');
}

function activities(a: AreaDef): void {
  f(a, 'campus-club-lockers', 2, 3, 4, 1); f(a, 'campus-pinboard', 14, 3, 3, 1);
  f(a, 'campus-project-bench', 5, 5, 6, 2); chair(a, 4, 5, 'right'); chair(a, 11, 6, 'left');
  f(a, 'bookshelf', 2, 10, 3, 1); f(a, 'campus-art-table', 12, 10, 5, 2); chair(a, 13, 12, 'up');
  person(a, 'high-school-literature-student', '文芸部のコウ', 5, 9, 'hs-student', 'high-school.activities.student',
    ['冊子の原稿は大きな机で広げる。文化祭の掲示物は壁側に置いて、入口を空けているよ。'], 'right');
}

function specialRoom(spec: SpecialRoom): AreaDef {
  const a = room(id(spec), `みなと高校 ${spec.floor}階 ${spec.name}`, spec.width, spec.height, spec.wood);
  door(a, `${a.id}-exit`, { x: entryX(spec), y: spec.height - 1, w: 2 },
    { areaId: wingId(spec.floor), x: spec.bayX + entryX(spec), y: 3, facing: 'down' });
  const signX = ({ library: 8, science: 13, art: 10 } as Record<string, number>)[spec.key] ?? spec.width - signWidth(spec) - 1;
  notice(a, signX, 0, signWidth(spec), spec.name, [`${spec.floor}階の${spec.name}。活動に合わせた設備と通路がある。`], `hs-${spec.key}`);
  ({ career, health, library, science, computer, art, music, activities } as Record<string, (a: AreaDef) => void>)[spec.key](a);
  return a;
}

export const HIGH_SCHOOL_SPECIAL_AREA_FACTORIES = [
  ...([1, 2, 3] as const).map(floor => () => specialCorridor(floor)),
  ...HIGH_SCHOOL_SPECIAL_ROOMS.map(spec => () => specialRoom(spec)),
];
