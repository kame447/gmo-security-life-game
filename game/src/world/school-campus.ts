import type { Facing } from '../core/coords';
import type { AreaDef, ObjectDef, PortalDef, SpawnPoint } from '../core/types';
import { furnish, room } from './indoor-room';
import { LANDMARKS } from './landmarks';
import { T } from './tiles';
import { NEIGHBOR_PLACES } from './towns/neighbor-plan';
import { SCHOOL_CLASSROOM as CLASS, SCHOOL_GYM as GYM, SCHOOL_HALL as HALL, schoolClassDoorX } from './school-layout';
import { connectHighSchoolSpecialRooms, HIGH_SCHOOL_SPECIAL_AREA_FACTORIES } from './campus-high-school';
import { addSchoolHallLife, decorateSchoolWelcome } from './school-welcome';
import { furnishHighSchoolClassroom, furnishHighSchoolHall } from './high-school-details';

const GRADES = [1, 2, 3] as const;
type Grade = (typeof GRADES)[number];

const ENTRY_DOOR = HALL.entryDoor;
const STAIR_UP_X = HALL.stairsUpX, STAIR_DOWN_X = HALL.stairsDownX, STAIR_LANDING_X = HALL.stairLandingX;
const NORTH_DOOR_Y = 1;
const STUDENT_SPRITES = ['school-student-short', 'school-student-bob', 'school-student-tied'] as const;
const DESK_COLUMNS = [6, 10, 14, 18] as const;
const SCHOOL_ROOMS = [
  { id: 'staff-room', name: '職員室', doorX: 7, entryX: 7, width: 16, height: 12, floor: T.FLOOR_CLASS, label: 'staff-room' },
  { id: 'toilets', name: '男子トイレ', doorX: 20, entryX: 4, width: 14, height: 13, floor: T.FLOOR_CLASS, label: 'toilet-boys' },
  { id: 'girls-toilets', name: '女子トイレ', doorX: 56, entryX: 9, width: 14, height: 13, floor: T.FLOOR_CLASS, label: 'toilet-girls' },
  { id: 'gym', name: '体育館', doorX: 65, entryX: 4, width: GYM.width, height: GYM.height, floor: T.FLOOR_WOOD, label: 'gym' },
] as const;

const PUPIL_REMARKS = {
  'junior-high': [
    '時間割を見てた。理科の実験、最初は何をするんだろう。',
    '休み時間に校庭を見てこようかな。どの階段が近いんだろう？',
    '給食の献立を見た？ カレーの日が楽しみだな。',
    '新しい上履き、まだちょっと足になじまないんだ。',
    '図書委員になるか、放送委員になるか迷ってる。',
    '駅で買ったノート、表紙が同じ子がいてびっくりしたよ。',
    '黒板の字が見やすい席でよかった。窓の外もよく見えるし。',
    '体育館まで行ってみた？ 1階の廊下から行けるよ。',
    '放課後は寄り道せず帰るつもり。今日は家で夕飯を手伝うんだ。',
    '教室の掲示、昨日と違うところがあるよ。気づいた？',
    '漢字がうまく書けなかったから、昼休みにもう一回練習しようかな。',
    '次の授業、教科書は机の上に出しておけばいいんだっけ？',
    '朝の学活で配られたプリント、保護者に見せるのを忘れないようにしなきゃ。',
    '席が決まると、前後の人の顔と名前が少しずつ覚えられるね。',
    'ロッカーの鍵、うまく回らなくて朝から手間取ったよ。',
    '部活の見学、いくつ回ろうか迷ってる。一緒に行かない？',
  ],
  'high-school': [
    '朝の電車、今日は空いてたよ。一本早いと違うんだね。',
    'お昼に駅前の本屋で見かけた本、帰りにもう一度見てくる。',
    '文化祭の写真係、引き受けようかな。去年の展示を見て気になってたんだ。',
    '選んだ科目の課題、どこまで書いた？ 参考にした資料を交換しない？',
    '駅からの近道を見つけたけど、雨の日は大通りの方が歩きやすいね。',
    '昨日のお弁当の卵焼き、砂糖と塩を間違えたんだ。今日は大丈夫。',
    '放課後に文化部の見学へ行くんだ。途中から入ってもいいって。',
    '体育のあと、次の教室へ急がなくて済むように持ち物をまとめておく。',
    '自習のとき、先に目標を一つ書いておくと集中しやすかったよ。',
    '昼休みに話したラジオ、今夜も放送するって。時間があったら聞いてみて。',
    '今朝、階段で先輩に挨拶したら覚えてくれてた。うれしかったな。',
    '荷物が多い日はロッカーを使うといいよ。体育着は持ち帰るのを忘れずにね。',
    '席替えのあと、黒板が見やすくなった。窓ぎわの席はちょっと眩しいけど。',
    '課題の提出は端末からだったよね。締め切りを手帳に写しておこう。',
    '小テストの範囲、今日のうちに見直しておくつもり。',
    '学食のメニュー、今日は何があるか知ってる？ 食券は先に買うんだって。',
  ],
} as const;

const CLASSROOM_PROFILES = [
  [
    { board: '学級目標', notice: 'あいさつから始めよう。今月の学級目標が貼ってある。', talk: '新しい時間割、もう覚えた？' },
    { board: '係活動', notice: '園芸係の当番表。今週は教室の花に水をやる。', talk: '窓ぎわの鉢、今朝つぼみが開いたよ。' },
    { board: '読書記録', notice: 'おすすめの本と、みんなが書いた紹介カードが並ぶ。', talk: '本の紹介カード、どれから読もうか迷うな。' },
  ],
  [
    { board: '実験ノート', notice: '理科で観察した葉のスケッチが貼ってある。', talk: '次の理科までに、観察ノートをまとめておこうね。' },
    { board: '体育祭', notice: 'リレーの順番と応援の練習予定が書いてある。', talk: '放課後にバトンの練習するんだ。見に来る？' },
    { board: '文化祭', notice: '展示に使う紙や道具の分担表が貼ってある。', talk: '展示の見出し、どんな色にしようかな。' },
  ],
  [
    { board: '進路資料', notice: '進路の資料と、面談を申し込む用紙が並ぶ。', talk: '気になる学校や仕事があったら、資料を手に取ってね。' },
    { board: '自習予定', notice: '今週の自習時間と、質問を受け付ける時間が書いてある。', talk: 'この問題、あとで一緒に考えない？' },
    { board: '卒業制作', notice: '卒業制作に載せる写真と、寄せ書きの下書きがある。', talk: '入学したころの写真、ずいぶん前に感じるな。' },
  ],
] as const;

const HIGH_SCHOOL_PROFILES = [
  [
    { board: '部活動紹介', notice: '部活動の見学日程と新入生向けの案内が貼ってある。', talk: '放課後、写真部と吹奏楽部を見に行くつもり。' },
    { board: '学習計画', notice: '科目ごとの提出日と小テストの範囲が書いてある。', talk: '中学より科目が増えたから、手帳に提出日を書いたよ。' },
    { board: '図書だより', notice: '図書委員が選んだ新着の本を紹介している。', talk: '図書室の新刊、昼休みに見に行かない？' },
  ],
  [
    { board: '探究発表', notice: '班ごとの発表テーマと、資料提出の締切が貼ってある。', talk: '発表資料には、調べた資料の出典も書き添えてね。' },
    { board: '校外学習', notice: '校外学習の班分けと集合時刻が書いてある。', talk: '班で見学する場所、地図に印をつけておこうよ。' },
    { board: '文化祭公演', notice: '公演の配役と、舞台の練習予定が並ぶ。', talk: '大道具を教室の後ろで組み立てるんだ。' },
  ],
  [
    { board: '進路面談', notice: '進学と就職の資料、それぞれの面談日程が並ぶ。', talk: '面談では、興味を持った理由も聞かせてね。' },
    { board: '模試日程', notice: '模試の教室割りと、持ち物の一覧が貼ってある。', talk: '模試のあと、苦手だった問題を持ち寄る予定だよ。' },
    { board: '卒業文集', notice: '文集の原稿締切と、写真の候補が貼ってある。', talk: '文集に何を書こうかな。文化祭の話にしようかな。' },
  ],
] as const;

type ClassroomEquipment = readonly [windowLeft: number, windowRight: number, rearStorage: string, cornerSupply: string];
const JUNIOR_HIGH_EQUIPMENT: readonly ClassroomEquipment[] = [
  [2, 14, 'shelf', 'plant'], [1, 15, 'cabinet-low', 'plant'], [3, 13, 'bookshelf', 'bookshelf-tall'],
  [1, 14, 'cabinet-low', 'toybox'], [2, 15, 'shelf', 'toybox'], [3, 13, 'cabinet-low', 'toybox'],
  [1, 13, 'bookshelf', 'bookshelf-tall'], [2, 15, 'bookshelf', 'tv-stand'], [3, 14, 'cabinet-low', 'bookshelf-tall'],
];
const HIGH_SCHOOL_EQUIPMENT: readonly ClassroomEquipment[] = [
  [2, 14, 'shelf', 'plant'], [2, 13, 'cabinet-low', 'tv-stand'], [3, 14, 'bookshelf', 'bookshelf-tall'],
  [1, 15, 'cabinet-low', 'tv-stand'], [3, 14, 'shelf', 'bookshelf-tall'], [2, 13, 'cabinet-low', 'toybox'],
  [1, 13, 'bookshelf', 'bookshelf-tall'], [2, 15, 'cabinet-low', 'bookshelf-tall'], [3, 14, 'bookshelf', 'tv-stand'],
];

interface Campus {
  prefix: string;
  name: string;
  profiles: typeof CLASSROOM_PROFILES | typeof HIGH_SCHOOL_PROFILES;
  exterior?: { portalId: string; facilityId: string; to: SpawnPoint };
}

const JUNIOR_HIGH: Campus = {
  prefix: 'school', name: '中学校', profiles: CLASSROOM_PROFILES,
  exterior: { portalId: 'school-exit', facilityId: 'school',
    to: { areaId: 'town-main', ...LANDMARKS.schoolDoorFront, facing: 'down' } },
};

// The review prefix is reserved for #100. #86 can choose the permanent identifiers and outside connection.
const HIGH_SCHOOL: Campus = {
  prefix: 'high-school', name: 'みなと高校', profiles: HIGH_SCHOOL_PROFILES,
  exterior: { portalId: 'high-school-exit', facilityId: 'high-school', to: { areaId: 'town-neighbor', ...NEIGHBOR_PLACES.highSchool.front, facing: 'down' } },
};

const HIGH_SCHOOL_PREVIEW: Campus = {
  prefix: 'school-preview-high-school', name: '高校', profiles: HIGH_SCHOOL_PROFILES,
};

const corridorId = (campus: Campus, grade: Grade) => `${campus.prefix}-corridor-${grade}f`;
const classroomId = (campus: Campus, grade: Grade, section: Grade) =>
  campus === JUNIOR_HIGH && grade === 1 && section === 1 ? 'school-classroom-interior'
    : campus === HIGH_SCHOOL && grade === 1 && section === 1 ? 'high-school-interior'
      : `${campus.prefix}-classroom-${grade}-${section}`;
const schoolRoomId = (campus: Campus, key: string, grade: Grade = 1) =>
  `${campus.prefix}-${key}${grade === 1 ? '' : `-${grade}f`}-interior`;
const servicesOnFloor = (grade: Grade) => SCHOOL_ROOMS.filter(service => grade === 1 || service.id.includes('toilets'));

const entry = (campus: Campus): SpawnPoint =>
  ({ areaId: corridorId(campus, 1), x: ENTRY_DOOR.x, y: ENTRY_DOOR.y - 2, facing: 'up' });
export const JUNIOR_HIGH_ENTRY = entry(JUNIOR_HIGH);
export const HIGH_SCHOOL_PREVIEW_ENTRY = entry(HIGH_SCHOOL_PREVIEW);
export const HIGH_SCHOOL_ENTRY = entry(HIGH_SCHOOL);
export const HIGH_SCHOOL_FIRST_ROOM_DOOR = CLASS.frontDoor;
export const HIGH_SCHOOL_FIRST_ROOM_RETURN: SpawnPoint = {
  areaId: corridorId(HIGH_SCHOOL, 1), x: schoolClassDoorX(1), y: NORTH_DOOR_Y + 2, facing: 'down',
};

function paintThreshold(area: AreaDef, from: PortalDef['from']): void {
  const start = from.y * area.width + from.x;
  area.ground.fill(T.MAT, start, start + (from.w ?? 1));
  area.surfaces?.cells.fill(0, start, start + (from.w ?? 1));
}

function fixture(area: AreaDef, kind: string, x: number, y: number, w = 1, h = 1,
  solid = true, facing?: Facing, style?: string, id?: string): ObjectDef {
  furnish(area, kind, x, y, w, h, solid, style);
  const object = area.objects[area.objects.length - 1];
  if (facing) object.facing = facing;
  if (id) object.id = id;
  return object;
}

function bulletin(area: AreaDef, x: number, y: number, width: number, name: string, lines: string[]) {
  furnish(area, 'school-bulletin', x, y, width, 1, false);
  area.interactions.push({ id: `${area.id}-notice`, kind: 'sign', name, x, y, w: width,
    solid: false, eventKey: `${area.id}.notice`, lines });
}

function serviceSignStyle(campus: Campus, label: string): string {
  return campus === HIGH_SCHOOL && label.startsWith('toilet-') ? `${label}-ja` : label;
}

function corridor(campus: Campus, grade: Grade, welcome = false): AreaDef {
  const a = room(corridorId(campus, grade), `${campus.name} ${grade}階 廊下`, HALL.width,
    T.FLOOR_CLASS, grade === 1 ? HALL.height : HALL.upperHeight);
  a.ground.fill(T.WALL_TOP);
  a.ground.fill(T.WALL, a.width + 1, 2 * a.width - 1);
  const cells = new Uint8Array(a.ground.length);
  for (let y = 2; y < HALL.hallBottom; y++) {
    a.ground.fill(T.FLOOR_CLASS, y * a.width + 1, (y + 1) * a.width - 1);
    cells.fill(1, y * a.width + 1, (y + 1) * a.width - 1);
  }
  a.surfaces = { palette: ['floor-shop-white'], cells };
  furnish(a, 'school-label', 1, 1, 3, 1, false, `floor-${grade}`);
  bulletin(a, 36, 1, 4, `${campus.name} 校舎案内`, [
    '1階は1年生、2階は2年生、3階は3年生の教室です。',
    `教室は左から1組、2組、3組。各教室には前と後ろの2つの扉があります。階段は${campus === HIGH_SCHOOL ? '廊下の両端' : '廊下の右端'}です。`,
    campus === HIGH_SCHOOL ? '1階は職員室・体育館。特別教室棟は1階に進路・保健、2階に図書・理科・情報、3階に美術・音楽・文化部があります。男女トイレは各階です。'
      : campus.exterior ? '男女のトイレは各階。職員室と体育館は1階の廊下の南側、昇降口は中央です。' : 'ここは高校の校内プレビューです。',
  ]);

  for (const section of GRADES) {
    for (const rear of [false, true]) {
      const from = { x: schoolClassDoorX(section, rear), y: NORTH_DOOR_Y, w: 2 };
      const door = rear ? CLASS.rearDoor : CLASS.frontDoor;
      paintThreshold(a, from);
      furnish(a, 'school-label', from.x, 0, 2, 1, false, `class-${grade}-${section}`);
      fixture(a, 'school-door', from.x, from.y, 2, 1, false, 'down');
      a.portals.push({ id: `${a.id}-class-${section}${rear ? '-rear' : ''}`, from,
        to: { areaId: classroomId(campus, grade, section), x: door.x, y: door.y - 2, facing: 'up' } });
    }
    const bay = 1 + (section - 1) * CLASS.width;
    furnish(a, 'window', bay + 9, 1, 3, 1, false);
    if (grade > 1) {
      furnish(a, 'bench', bay + 7, 7, 3, 1);
      furnish(a, 'window', bay + 9, HALL.hallBottom, 3, 1, false);
    }
  }
  furnish(a, 'plant', 68, 6, 1, 1);
  for (const floor of GRADES.filter(floor => Math.abs(floor - grade) === 1)) {
    const goingUp = floor > grade;
    const from = { x: goingUp ? STAIR_UP_X : STAIR_DOWN_X, y: NORTH_DOOR_Y, w: 2 };
    paintThreshold(a, from);
    furnish(a, 'school-label', from.x, 0, 2, 1, false, `${goingUp ? 'up' : 'down'}-${floor}`);
    fixture(a, 'stairs', from.x, from.y, 2, 3, false, 'down', goingUp ? 'stairs-up' : 'stairs-down');
    a.portals.push({ id: `${a.id}-stairs-${goingUp ? 'up' : 'down'}`, from,
      to: { areaId: corridorId(campus, floor), x: STAIR_LANDING_X, y: NORTH_DOOR_Y + 2, facing: 'down' } });
  }

  if (grade === 1) {
    for (let y = HALL.hallBottom + 1; y < a.height; y++) {
      a.ground.fill(T.VOID, y * a.width, y * a.width + HALL.lobbyLeft - 1);
      a.ground.fill(T.VOID, y * a.width + HALL.lobbyRight + 2, (y + 1) * a.width);
    }
    for (let y = HALL.hallBottom; y < a.height - 1; y++) {
      a.ground.fill(T.FLOOR_CLASS, y * a.width + HALL.lobbyLeft, y * a.width + HALL.lobbyRight + 1);
    }
    // The class list stands between two locker banks; both broad side aisles remain continuous.
    const classList = HALL.classList;
    a.ground.fill(T.WALL, classList.y * a.width + classList.x, classList.y * a.width + classList.x + classList.w);
    fixture(a, 'shelf', 32, 12, 2, 1, true, 'down', 'school-locker', `${a.id}-entrance-lockers-left`);
    fixture(a, 'shelf', 43, 12, 2, 1, true, 'down', 'school-locker', `${a.id}-entrance-lockers-right`);
    furnish(a, 'school-bulletin', classList.x, classList.y, classList.w, 1, false);
    if (campus === JUNIOR_HIGH || campus === HIGH_SCHOOL) {
      a.interactions.push({ id: `${campus.prefix}-class-list`, kind: 'sign', name: '下駄箱・クラス案内', ...classList,
        solid: false, eventKey: campus === JUNIOR_HIGH ? 'school.class-list' : 'high-school.class-list',
        lines: ['新入生のクラス案内。1年1組は昇降口を出て左側の廊下です。'] });
    }
    furnish(a, 'school-label', ENTRY_DOOR.x + 3, ENTRY_DOOR.y, 3, 1, false, 'entrance');
    if (campus.exterior) {
      paintThreshold(a, ENTRY_DOOR);
      fixture(a, 'school-door', ENTRY_DOOR.x, ENTRY_DOOR.y, 2, 1, false, 'up');
      a.portals.push({ id: campus.exterior.portalId, from: { ...ENTRY_DOOR }, to: { ...campus.exterior.to }, facilityId: campus.exterior.facilityId });
    }
  }

  if (campus.exterior) for (const service of servicesOnFloor(grade)) {
    const from = { x: service.doorX, y: HALL.hallBottom, w: 2 };
    const id = schoolRoomId(campus, service.id, grade);
    paintThreshold(a, from);
    fixture(a, 'school-door', from.x, from.y, 2, 1, false, 'up');
    const labelX = campus === HIGH_SCHOOL && grade === 1 && service.id === 'toilets' ? from.x - 3 : from.x + 2;
    fixture(a, 'school-label', labelX, from.y, 3, 1, false, undefined, serviceSignStyle(campus, service.label),
      `${a.id}-school-label-${from.x + 2}-${from.y}`);
    a.interactions.push({ id: `${id}-sign`, kind: 'sign', name: service.name, x: labelX, y: from.y, w: 3,
      solid: false, eventKey: `${id}.sign`, lines: [`${grade}階の${service.name}。隣の扉から入れる。`] });
    a.portals.push({ id: `${id}-enter`, from,
      to: { areaId: id, x: service.entryX, y: 2, facing: 'down' } });
  }
  if (campus === HIGH_SCHOOL) connectHighSchoolSpecialRooms(a, grade);
  addSchoolHallLife(a, campus !== JUNIOR_HIGH, grade, welcome);
  if (welcome) decorateSchoolWelcome(a);
  if (campus !== JUNIOR_HIGH) furnishHighSchoolHall(a, grade);
  return a;
}

function classroom(campus: Campus, grade: Grade, section: Grade): AreaDef {
  const a = room(classroomId(campus, grade, section), `${campus.name} ${grade}年${section}組`, CLASS.width, T.FLOOR_CLASS, CLASS.height);
  a.ground.fill(T.WALL_TOP, (a.height - 1) * a.width);
  const legacy = a.id === 'school-classroom-interior';
  const highLegacy = a.id === 'high-school-interior';
  const profile = campus.profiles[grade - 1][section - 1];
  const roomIndex = (grade - 1) * 3 + section - 1;
  const [windowLeft, windowRight, rearStorage, cornerSupply] =
    (campus === JUNIOR_HIGH ? JUNIOR_HIGH_EQUIPMENT : HIGH_SCHOOL_EQUIPMENT)[roomIndex];

  fixture(a, 'blackboard', 0, 4, 1, 8, false, 'right', undefined, `${a.id}-blackboard-5-0`);
  fixture(a, 'tdesk', CLASS.teacherDesk.x, CLASS.teacherDesk.y, CLASS.teacherDesk.w, CLASS.teacherDesk.h,
    true, 'right', undefined, `${a.id}-tdesk-8-2`);
  for (const [column, x] of DESK_COLUMNS.entries()) for (const y of [3, 6, 9, 12]) {
    if (!legacy && !highLegacy && ((y === 12 && column === section) || (grade === 3 && y === 3 && column === section - 1))) continue;
    fixture(a, 'sdesk', x, y, 1, 1, true, 'left');
  }
  fixture(a, 'shelf', 18, 1, 2, 1, true, 'down', undefined, `${a.id}-shelf-1-10`);
  fixture(a, rearStorage, 20, 4, 1, 3, true, 'left', undefined, `${a.id}-${rearStorage}-14-10`);
  // Keep the original IDs used by PNG bindings and editor selections.
  fixture(a, 'window', 6, 0, 2, 1, false, undefined, undefined, `${a.id}-window-${windowLeft}-0`);
  fixture(a, 'window', 14, 0, 2, 1, false, undefined, undefined, `${a.id}-window-${windowRight}-0`);
  furnish(a, cornerSupply, 20, 11, 1, 1);
  bulletin(a, 10, 0, 3, profile.board, [profile.notice]);

  for (const rear of [false, true]) {
    const door = rear ? CLASS.rearDoor : CLASS.frontDoor;
    paintThreshold(a, door);
    fixture(a, 'school-door', door.x, door.y, 2, 1, false, 'up');
    const id = highLegacy && !rear ? 'high-school-classroom-door' : `${a.id}-door${rear ? '-rear' : ''}`;
    a.portals.push({ id, from: { ...door },
      to: { areaId: corridorId(campus, grade), x: schoolClassDoorX(section, rear), y: NORTH_DOOR_Y + 2, facing: 'down' } });
  }
  if (legacy || highLegacy) {
    a.interactions.push({ id: legacy ? 'school-teacher' : 'high-school-teacher', kind: 'npc', name: legacy ? '先生' : '高校の先生',
      ...CLASS.teacher, sprite: legacy ? 'teacher' : 'hs-teacher', facing: 'right', solid: true,
      eventKey: legacy ? 'school.teacher' : 'school.high.teacher',
      lines: [legacy ? '時間割と今日のプリントを確認しておこう。分からないところは聞いてね。' : '分からないところがあれば、放課後に一緒に考えよう。'] });
    a.interactions.push({ id: legacy ? 'school-classmate' : 'high-school-classmate', kind: 'npc', name: legacy ? 'アオイ' : '高校のクラスメイト',
      ...CLASS.classmate, sprite: legacy ? 'school-student-bob-seated' : 'hs-student-girl-seated', facing: 'left', solid: true,
      eventKey: legacy ? 'school.classmate' : 'school.high.friend',
      lines: [legacy ? 'おはよう！ 今日はどの教室から見て回る？' : '次の授業まで少し時間があるね。昼休み、一緒に過ごさない？'] });
    schoolChair(a, CLASS.classmate.x, CLASS.classmate.y, true, 'left');
    if (highLegacy) {
      const notice = a.interactions.find(item => item.kind === 'sign')!;
      notice.id = 'high-school-main-class-notice'; notice.eventKey = 'high-school.main.notice';
    }
    addEntranceClassroomSeat(a, legacy ? 'school' : 'school.high', CLASS.ownSeat.x, CLASS.ownSeat.y, 'left');
  } else {
    const teacher = section === 1 && grade > 1;
    const high = campus !== JUNIOR_HIGH;
    const sprite = teacher ? (high ? 'hs-teacher' : 'teacher')
      : high ? (section === 2 ? 'hs-student' : 'hs-student-girl') : STUDENT_SPRITES[(grade + section) % STUDENT_SPRITES.length];
    const at = teacher ? CLASS.teacher : [{ x: 4, y: 4 }, { x: 12, y: 14 }, { x: 4, y: 12 }][section - 1];
    a.interactions.push({ id: `${a.id}-speaker`, kind: 'npc', name: teacher ? '先生' : `${grade}年${section}組の生徒`,
      ...at, sprite, facing: 'right', solid: true, eventKey: `${a.id}.talk`, lines: [profile.talk] });
  }
  seatSchoolPupils(a, campus === JUNIOR_HIGH ? 'junior-high' : 'high-school', roomIndex, highLegacy ? CLASS.examSeat : undefined);
  if (highLegacy) schoolChair(a, CLASS.examSeat.x, CLASS.examSeat.y, true, 'left');
  if (campus !== JUNIOR_HIGH) furnishHighSchoolClassroom(a);
  return a;
}

function schoolChair(a: AreaDef, x: number, y: number, occupied = false, facing: Facing = 'up'): void {
  fixture(a, 'chair-wood', x, y, 1, 1, !occupied, facing, 'school-seat');
}

export function addEntranceClassroomSeat(a: AreaDef, school: 'school' | 'school.high', x: number, y: number, facing: Facing = 'up'): void {
  schoolChair(a, x, y, false, facing);
  a.interactions.push({ id: `${a.id}-own-seat`, kind: 'object', name: '自分の席', x, y, solid: false,
    eventKey: `${school}.classroom.seat`, lines: ['自分の名前が書かれた席だ。'] });
}

export function seatSchoolPupils(a: AreaDef, school: keyof typeof PUPIL_REMARKS, roomOffset = 0, reservedSeat?: { x: number; y: number }): void {
  const remarks = PUPIL_REMARKS[school];
  const studentSprites = school === 'high-school' ? ['hs-student-girl', 'hs-student'] : STUDENT_SPRITES;
  let pupilCount = 0;
  for (const [index, desk] of a.objects.filter(object => object.kind === 'sdesk').entries()) {
    const facing = desk.facing ?? 'up';
    const x = desk.x + (facing === 'left' ? 1 : facing === 'right' ? -1 : 0);
    const y = desk.y + (facing === 'up' ? 1 : facing === 'down' ? -1 : 0);
    if (x === reservedSeat?.x && y === reservedSeat.y) continue;
    if (a.interactions.some(npc => npc.x === x && npc.y === y)
      || a.objects.some(object => object.solid && x >= object.x && x < object.x + object.w && y >= object.y && y < object.y + object.h)) continue;
    // 机と椅子の数と在籍人数は一致させる。主人公の席（予約席・自分の席）と名前付きの同級生は上で席を取っている。
    schoolChair(a, x, y, true, facing);
    const sprite = studentSprites[(pupilCount + roomOffset) % studentSprites.length];
    a.interactions.push({ id: `${a.id}-pupil-${index}`, kind: 'npc', name: 'クラスの生徒', x, y, sprite: `${sprite}-seated`, facing, solid: true,
      eventKey: `${a.id}.pupil.${index}`, lines: [remarks[(roomOffset + pupilCount++) % remarks.length]] });
  }
}

function schoolRoom(campus: Campus, service: (typeof SCHOOL_ROOMS)[number], grade: Grade = 1, ceremony = true): AreaDef {
  const area = room(schoolRoomId(campus, service.id, grade), `${campus.name} ${grade}階 ${service.name}`, service.width, service.floor, service.height);
  area.ground.fill(T.WALL_TOP, (area.height - 1) * area.width);
  const door = { x: service.entryX, y: 0, w: 2 };
  paintThreshold(area, door);
  fixture(area, 'school-door', door.x, door.y, 2, 1, false, 'down');
  area.portals.push({ id: `${area.id}-exit`, from: door,
    to: { areaId: corridorId(campus, grade), x: service.doorX, y: HALL.hallBottom - 2, facing: 'up' } });
  switch (service.id) {
    case 'staff-room':
      furnish(area, 'window', 2, 0, 3, 1, false);
      for (const y of [5, 8]) for (const x of [3, 6, 10]) {
        furnish(area, 'office-desk', x, y, 2, 1);
        fixture(area, 'office-chair', x + 1, y + 1, 1, 1, true, 'up');
      }
      furnish(area, 'bookshelf', 1, 10, 3, 1);
      furnish(area, 'copier', 13, 9, 1, 1);
      bulletin(area, 10, 0, 3, '職員室のお知らせ', ['用事のある先生へ声をかけてください。入口の前は空けておこう。']);
      area.interactions.push({ id: `${area.id}-teacher`, kind: 'npc', name: '先生', x: 10, y: 4, solid: true,
        sprite: campus === JUNIOR_HIGH ? 'teacher' : 'hs-teacher', facing: 'down', eventKey: `${area.id}.teacher`, lines: ['次の授業のプリントを用意しているよ。用があったら声をかけてね。'] });
      break;
    case 'toilets': case 'girls-toilets': {
      const cells = area.ground.map(tile => tile === T.FLOOR_CLASS ? 1 : 0);
      area.surfaces = { palette: ['floor-shop-white'], cells };
      const wall = (x: number, y: number) => { area.ground[y * area.width + x] = T.WALL_TOP; cells[y * area.width + x] = 0; };
      // A short screen protects the cubicles without creating a blind, disconnected room.
      const screenStart = service.id === 'toilets' ? 1 : 9;
      for (let x = screenStart; x < screenStart + (service.id === 'toilets' ? 5 : 4); x++) wall(x, 4);
      fixture(area, 'kitchen-sink', 1, 2, 1, 2, true, 'right');
      fixture(area, 'kitchen-sink', 1, 5, 1, 2, true, 'right');
      for (const x of [4, 8]) for (let y = 7; y < area.height - 1; y++) wall(x, y);
      for (let x = 1; x < area.width - 1; x++) if (![2, 6, 10].includes(x)) wall(x, 7);
      for (const x of [2, 6, 10]) {
        fixture(area, 'school-door', x, 7, 1, 1, false, 'down');
        fixture(area, 'school-toilet', x, 10, 1, 1, true, 'up');
      }
      if (service.id === 'toilets') {
        for (const y of [2, 5]) fixture(area, 'school-toilet', 12, y, 1, 1, true, 'left', 'urinal');
        wall(11, 4); wall(12, 4);
      }
      bulletin(area, 6, 0, 3, service.name, ['個室と洗面台がある。使ったあとには、手を洗おう。']);
      furnish(area, 'school-label', service.id === 'toilets' ? 10 : 2, 0, 3, 1, false, serviceSignStyle(campus, service.label));
      break;
    }
    case 'gym':
      furnish(area, 'window', 7, 0, 3, 1, false);
      furnish(area, 'window', 19, 0, 3, 1, false);
      furnish(area, 'window', 31, 0, 3, 1, false);
      // An entrance/equipment strip separates outdoor shoes and stored gear from the court.
      fixture(area, 'campus-ball-cart', 1, 1, 2, 2);
      fixture(area, 'campus-mat-stack', 36, 1, 4, 2);
      for (const y of [4, 24]) furnish(area, 'school-court-line', 3, y, 36, 1, false);
      for (const x of [3, 38]) furnish(area, 'school-court-line', x, 5, 1, 19, false);
      fixture(area, 'school-stage', GYM.stage.x, GYM.stage.y, GYM.stage.w, GYM.stage.h, false, 'up');
      for (const x of [GYM.stage.x, GYM.stage.x + GYM.stage.w - 1]) {
        fixture(area, 'school-stage-curtain', x, GYM.stage.y, 1, GYM.stage.h, true, 'up');
      }
      if (campus === HIGH_SCHOOL) area.interactions.push({ id: 'high-school-clubmate', kind: 'npc', name: '部活の友達', x: 8, y: 3,
        sprite: 'hs-student', facing: 'left', solid: true, eventKey: 'school.high.club',
        lines: ['体育館の入口で待ち合わせよう。ふだんはコート、入学式の日だけ椅子を並べるんだ。'] });
      if (!ceremony) {
        fixture(area, 'goal', 2, 12, 2, 4, true, 'right');
        fixture(area, 'goal', 38, 12, 2, 4, true, 'left');
        fixture(area, 'bench', 6, 25, 5, 1, true, 'up');
        fixture(area, 'bench', 30, 25, 5, 1, true, 'up');
        bulletin(area, 11, 0, 4, '体育館の利用予定', ['通常は体育・部活動のコート。式典のときだけ椅子を設置する。用具は入口わきに戻そう。']);
        break;
      }
      for (const [section, columns] of GYM.classColumns.entries()) {
        fixture(area, 'school-ceremony-sign', columns[0], 25, 2, 1, true, 'up', `class-1-${section + 1}`);
        for (const [row, y] of GYM.rows.entries()) for (const [column, x] of columns.entries()) {
          if (x === GYM.ownSeat.x && y === GYM.ownSeat.y) continue;
          const index = row * columns.length + column;
          schoolChair(area, x, y, true, 'down');
          area.interactions.push({ id: `${area.id}-class-${section + 1}-pupil-${index}`, kind: 'npc', name: `1年${section + 1}組の生徒`,
            x, y, facing: 'down', solid: true,
            sprite: `${campus === JUNIOR_HIGH ? STUDENT_SPRITES[(index + section) % STUDENT_SPRITES.length] : ((index + section) % 2 ? 'hs-student' : 'hs-student-girl')}-seated`,
            eventKey: `${area.id}.pupil.${section + 1}.${index}`, lines: [['同じ学年のみんなが集まると、こんなにいるんだね。'],
              ['前にクラスの札があるよ。先生の話が始まるまで静かに待とう。'],
              ['入口の花も、体育館の飾りもきれいだったね。']][index % 3] });
        }
      }
      schoolChair(area, GYM.ownSeat.x, GYM.ownSeat.y, false, GYM.ownSeat.facing);
      fixture(area, 'campus-lectern', 20, 27, 2, 1, true, 'up');
      fixture(area, 'school-ceremony-sign', 12, 29, 6, 1, false, 'down', 'ceremony');
      fixture(area, 'school-ceremony-flag', 25, 28, 4, 1, false, 'down');
      for (const x of [3, 37]) fixture(area, 'school-flowers', x, 25, 2, 1, true, 'down', 'ceremony');
      for (const x of [14, 26, 38]) {
        schoolChair(area, x, 24, true, 'down');
        area.interactions.push({ id: `${area.id}-teacher-${x}`, kind: 'npc', name: '学年の先生', x, y: 24, solid: true,
          sprite: campus === JUNIOR_HIGH ? 'teacher-seated' : 'hs-teacher-seated', facing: 'down', eventKey: `${area.id}.teacher.${x}`, lines: ['自分のクラスの席へどうぞ。式の間は前を向いて座りましょう。'] });
      }
      area.interactions.push({ id: `${area.id}-principal`, kind: 'npc', name: '校長先生', x: 21, y: 28, solid: true,
        sprite: campus === JUNIOR_HIGH ? 'teacher' : 'hs-teacher', facing: 'up', eventKey: `${area.id}.principal`, lines: ['式に来たみなさんは、クラスごとの席を確認してくださいね。'] });
      area.interactions.push({ id: `${area.id}-seat`, kind: 'object', name: '1年1組の席', x: GYM.ownSeat.x, y: GYM.ownSeat.y, solid: false,
        eventKey: campus === JUNIOR_HIGH ? 'school.gym.seat' : 'school.high.gym.seat', lines: ['1年1組の札が置かれている。'] });
      break;
  }
  return area;
}

/** Story runtime selects the ceremony setup without changing the saved room or seat IDs. */
export function createSchoolGym(prefix: 'school' | 'high-school', ceremony: boolean): AreaDef {
  return schoolRoom(prefix === 'school' ? JUNIOR_HIGH : HIGH_SCHOOL, SCHOOL_ROOMS.find(r => r.id === 'gym')!, 1, ceremony);
}

/** Rebuild only the entry floor when the welcome-day decorations change. */
export function createSchoolEntrance(prefix: 'school' | 'high-school', welcome: boolean): AreaDef {
  return corridor(prefix === 'school' ? JUNIOR_HIGH : HIGH_SCHOOL, 1, welcome);
}

function campusFactories(campus: Campus, skipFirstClass = false): readonly (() => AreaDef)[] {
  return GRADES.flatMap(grade => [() => corridor(campus, grade),
    ...GRADES.filter(section => !skipFirstClass || grade !== 1 || section !== 1).map(section => () => classroom(campus, grade, section)),
    ...(campus.exterior ? servicesOnFloor(grade).map(service => () => schoolRoom(campus, service, grade)) : []),
  ]);
}

export const JUNIOR_HIGH_AREA_FACTORIES = campusFactories(JUNIOR_HIGH);
export const HIGH_SCHOOL_PREVIEW_AREA_FACTORIES = campusFactories(HIGH_SCHOOL_PREVIEW);
export const HIGH_SCHOOL_AREA_FACTORIES = [...campusFactories(HIGH_SCHOOL, true), ...HIGH_SCHOOL_SPECIAL_AREA_FACTORIES];
export const createClassroom = () => classroom(JUNIOR_HIGH, 1, 1);
export const createHighSchoolClassroom = () => classroom(HIGH_SCHOOL, 1, 1);
