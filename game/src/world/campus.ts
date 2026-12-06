import type { Facing } from '../core/coords';
import type { AreaDef, FacilityDef, InteractionDef, ObjectDef, PortalDef } from '../core/types';
import { T } from './tiles';
import { NEIGHBOR_PLACES } from './towns/neighbor-plan';
import { addEntranceClassroomSeat, HIGH_SCHOOL_ENTRY, HIGH_SCHOOL_FIRST_ROOM_DOOR, HIGH_SCHOOL_FIRST_ROOM_RETURN, seatSchoolPupils } from './school-campus';

/**
 * 隣町の学校と職場。外観・出入口・屋内の名前を同じデータから組み立てる。
 * 大学と会社は、建物の見た目を高校と分け、屋内を白い床と壁にする（surfaces、当たり判定は変えない）。
 */
export const CAMPUS_PLACES = [
  { id: 'high-school', name: '隣町高校', areaId: 'high-school-interior', kind: 'school', style: 'high-school',
    building: NEIGHBOR_PLACES.highSchool.building, door: NEIGHBOR_PLACES.highSchool.door, entry: { x: 9, y: 12 }, width: 20, height: 14 },
  { id: 'university', name: '隣町大学', areaId: 'university-interior', kind: 'university', white: true,
    building: NEIGHBOR_PLACES.university.building, door: NEIGHBOR_PLACES.university.door, entry: { x: 11, y: 14 }, width: 24, height: 16 },
  { id: 'office', name: '会社', areaId: 'office-interior', kind: 'office', white: true,
    building: NEIGHBOR_PLACES.office.building, door: NEIGHBOR_PLACES.office.door, entry: { x: 10, y: 12 }, width: 22, height: 14 },
] as const;

export const CAMPUS_FACILITIES: readonly FacilityDef[] = CAMPUS_PLACES.map(place => ({
  id: place.id, name: place.name, kind: place.kind, areaId: 'town-neighbor', interior: 'full', state: 'open',
}));

export const CAMPUS_BUILDINGS: readonly ObjectDef[] = CAMPUS_PLACES.map(place => ({
  id: `${place.id}-building`, kind: place.kind, ...place.building, solid: true,
  ...('style' in place ? { style: place.style } : {}),
  facilityId: place.id,
}));

export const CAMPUS_ENTRANCES: readonly PortalDef[] = CAMPUS_PLACES.map(place => ({
  id: `${place.id}-enter`, facilityId: place.id, from: { ...place.door },
  to: place.id === 'high-school' ? { ...HIGH_SCHOOL_ENTRY } : { areaId: place.areaId, ...place.entry, facing: 'up' },
}));

export const CAMPUS_SIGNS: readonly InteractionDef[] = CAMPUS_PLACES.map(place => ({
  id: `${place.id}-sign`, kind: 'sign', name: `${place.name}の案内`,
  ...(place.id === 'high-school'
    ? { x: place.door.x + place.door.w, y: place.door.y, w: 2, solid: false }
    : { x: place.door.x + (place.id === 'university' ? 4 : place.door.w), y: place.door.y, w: 2, solid: false }),
  eventKey: `campus.${place.id}.sign`, lines: [`${place.name}。正面の入口から入れる。`,
    place.id === 'office' ? '仕事の合間に、同僚と話してみよう。' : '授業の合間や放課後には、先生や友達と話してみよう。'],
}));

function campusRoom(place: typeof CAMPUS_PLACES[number]): AreaDef {
  const { width, height } = place;
  const ground = new Uint8Array(width * height).fill(T.FLOOR_CLASS);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (x === 0 || x === width - 1 || y === height - 1) ground[y * width + x] = T.WALL_TOP;
    if (y === 0) ground[y * width + x] = T.WALL;
  }
  for (let x = place.entry.x; x <= place.entry.x + 1; x++) ground[(height - 1) * width + x] = T.MAT;
  // 1 = オフィスの白い床、2 = 白い壁（render/surfaces.ts）。玄関マットと壁の上端はそのまま。
  const surfaces = 'white' in place ? {
    palette: ['floor-office-white', 'wall-shop-white'],
    cells: ground.map(tile => tile === T.FLOOR_CLASS ? 1 : tile === T.WALL ? 2 : 0),
  } : undefined;
  return {
    id: place.areaId, name: place.id === 'high-school' ? `${place.name}の教室` : place.id === 'university' ? `${place.name}の講義室・交流室` : '会社のオフィス',
    kind: 'indoor', width, height, ground, objects: [], interactions: [], ...(surfaces ? { surfaces } : {}),
    portals: [{ id: `${place.id}-exit`, facilityId: place.id, from: { x: place.entry.x, y: height - 1, w: 2 },
      to: { areaId: 'town-neighbor', x: place.door.x, y: place.door.y + 1, facing: 'down' } }],
  };
}

function furnish(area: AreaDef, kind: string, x: number, y: number, w = 1, h = 1, solid = true, facing?: Facing): void {
  area.objects.push({ id: `${area.id}-${kind}-${x}-${y}`, kind, x, y, w, h, solid, layer: solid ? 'sorted' : 'decal', ...(facing ? { facing } : {}) });
}

function person(area: AreaDef, id: string, name: string, x: number, y: number, sprite: string, eventKey: string, lines: string[]): void {
  area.interactions.push({ id, kind: 'npc', name, x, y, solid: true, sprite, facing: 'down', eventKey, lines });
}

export function createHighSchool(): AreaDef {
  const area = campusRoom(CAMPUS_PLACES[0]);
  area.name = '隣町高校 1年1組';
  area.portals = [{ id: 'high-school-classroom-door', from: { ...HIGH_SCHOOL_FIRST_ROOM_DOOR }, to: { ...HIGH_SCHOOL_FIRST_ROOM_RETURN } }];
  furnish(area, 'blackboard', 5, 0, 8, 1, false); furnish(area, 'tdesk', 8, 2, 2);
  for (const x of [3, 6, 10, 13, 16]) for (const y of [5, 8]) furnish(area, 'sdesk', x, y);
  furnish(area, 'bookshelf', 1, 10, 3); furnish(area, 'bookshelf', 15, 11, 3);
  furnish(area, 'window', 2, 0, 2, 1, false); furnish(area, 'window', 16, 0, 2, 1, false);
  furnish(area, 'tv-stand', 17, 3);
  person(area, 'high-school-teacher', '高校の先生', 12, 2, 'hs-teacher', 'school.high.teacher', ['分からないところがあれば、放課後に一緒に考えよう。']);
  person(area, 'high-school-classmate', '高校のクラスメイト', 7, 6, 'hs-student-girl', 'school.high.friend', ['次の授業まで少し時間があるね。昼休み、一緒に過ごさない？']);
  person(area, 'high-school-clubmate', '部活の友達', 15, 9, 'hs-student', 'school.high.club', ['放課後の活動を、みんなで決めているところだよ。']);
  furnish(area, 'school-bulletin', 13, 0, 3, 1, false);
  area.interactions.push({ id: 'high-school-main-class-notice', kind: 'sign', name: '1年1組 掲示板', x: 13, y: 0, w: 3, solid: false, eventKey: 'high-school.main.notice', lines: ['時間割と部活動の案内が貼ってある。'] });
  addEntranceClassroomSeat(area, 'school.high', 10, 9);
  seatSchoolPupils(area, 'high-school', 1, { x: 6, y: 9 }); // The admissions scene uses this desk.
  return area;
}

/** 大学：左は前にスクリーンと黒板、教壇と座席付きの長机の講義室。右は掲示板とソファのある学生の交流スペース。 */
export function createUniversity(): AreaDef {
  const area = campusRoom(CAMPUS_PLACES[1]);
  furnish(area, 'screen', 2, 0, 6, 1, false); furnish(area, 'blackboard', 8, 0, 5, 1, false);
  furnish(area, 'noticeboard', 16, 0, 4, 1, false); furnish(area, 'window', 20, 0, 2, 1, false);
  furnish(area, 'tdesk', 6, 2, 2);
  for (const y of [5, 7, 9]) { furnish(area, 'lecture-desk', 2, y, 4); furnish(area, 'lecture-desk', 7, y, 4); }
  furnish(area, 'table', 16, 4, 3, 2); furnish(area, 'bookshelf', 21, 3, 1, 3, true, 'left');
  furnish(area, 'sofa', 17, 10, 3); furnish(area, 'lowtable', 17, 12, 2);
  furnish(area, 'plant', 22, 1); furnish(area, 'plant', 15, 12);
  person(area, 'university-professor', 'ゼミの先生', 9, 2, 'professor', 'school.university.teacher', ['気になったことを、自分の問いにしてみよう。']);
  person(area, 'university-classmate', 'ゼミの友達', 16, 6, 'univ-student-girl', 'school.university.friend', ['共同発表のテーマを相談しているんだ。一緒に考えてくれる？']);
  person(area, 'university-circlemate', 'サークルの友達', 20, 11, 'univ-student', 'school.university.circle', ['空き時間には、ここでサークルの相談をしているよ。']);
  return area;
}

/** 会社：向かい合わせのパソコン付きの机の島が2列。右奥はホワイトボードのある打ち合わせ机、手前はコピー機と休憩スペース。 */
export function createOffice(): AreaDef {
  const area = campusRoom(CAMPUS_PLACES[2]);
  furnish(area, 'window', 2, 0, 3, 1, false); furnish(area, 'window', 7, 0, 3, 1, false);
  furnish(area, 'whiteboard', 14, 0, 5, 1, false);
  for (const y of [3, 7]) for (const x of [2, 4, 7, 9]) {
    furnish(area, 'office-desk', x, y, 2, 1, true); furnish(area, 'office-desk', x, y + 1, 2, 1, true, 'up');
  }
  furnish(area, 'table', 14, 3, 4, 2); furnish(area, 'bookshelf', 20, 1, 1, 3, true, 'left');
  furnish(area, 'copier', 19, 6); furnish(area, 'copier', 20, 6);
  furnish(area, 'sofa', 15, 10, 3); furnish(area, 'lowtable', 15, 12, 2);
  furnish(area, 'plant', 1, 12); furnish(area, 'plant', 20, 12);
  person(area, 'office-colleague', '同僚', 6, 5, 'office-worker', 'office.colleague', ['少し休憩しよう。困ったことは一人で抱え込まなくていいよ。']);
  person(area, 'office-mentor', '先輩', 16, 6, 'office-senior', 'office.mentor', ['仕事の進め方、一緒に振り返ってみようか。']);
  return area;
}

export const CAMPUS_AREA_FACTORIES: readonly (() => AreaDef)[] = [createHighSchool, createUniversity, createOffice];
