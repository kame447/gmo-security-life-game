import type { AreaDef, PortalDef, SpawnPoint } from '../core/types';
import { furnish, room } from './indoor-room';
import { LANDMARKS } from './landmarks';
import { T } from './tiles';

const GRADES = [1, 2, 3] as const;
type Grade = (typeof GRADES)[number];

const CORRIDOR_WIDTH = 25, CORRIDOR_HEIGHT = 8;
const CLASS_WIDTH = 18, CLASS_HEIGHT = 12;
const CLASS_DOOR = { x: 8, y: CLASS_HEIGHT - 1, w: 2 };
const ENTRY_DOOR = { x: 12, y: CORRIDOR_HEIGHT - 1, w: 2 };
const STAIR_UP_X = 22, STAIR_DOWN_X = 19, STAIR_LANDING_X = 21;
const NORTH_DOOR_Y = 1;
const STUDENT_SPRITES = ['school-student-short', 'school-student-bob', 'school-student-tied'] as const;
const DESK_COLUMNS = [[2, 5, 8, 11, 14], [2, 5, 9, 12, 15], [2, 6, 8, 11, 15]] as const;
const CLASS_PUPILS = [9, 7, 8, 7, 10, 8, 9, 6, 8];
const SCHOOL_ROOMS = [
  { id: 'staff-room', name: '職員室', doorX: 4, signX: 3, width: 14, height: 10, floor: T.FLOOR_CLASS },
  { id: 'toilets', name: 'トイレ', doorX: 8, signX: 7, width: 12, height: 9, floor: T.FLOOR_CLASS },
  { id: 'gym', name: '体育館', doorX: 19, signX: 21, width: 20, height: 14, floor: T.FLOOR_WOOD },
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
  prefix: 'high-school', name: '隣町高校', profiles: HIGH_SCHOOL_PROFILES,
  exterior: { portalId: 'high-school-exit', facilityId: 'high-school', to: { areaId: 'town-neighbor', x: 7, y: 25, facing: 'down' } },
};

const HIGH_SCHOOL_PREVIEW: Campus = {
  prefix: 'school-preview-high-school', name: '高校', profiles: HIGH_SCHOOL_PROFILES,
};

const corridorId = (campus: Campus, grade: Grade) => `${campus.prefix}-corridor-${grade}f`;
const classroomId = (campus: Campus, grade: Grade, section: Grade) =>
  campus === JUNIOR_HIGH && grade === 1 && section === 1
    ? 'school-classroom-interior'
    : campus === HIGH_SCHOOL && grade === 1 && section === 1 ? 'high-school-interior'
      : `${campus.prefix}-classroom-${grade}-${section}`;
const schoolRoomId = (campus: Campus, key: string) => `${campus.prefix}-${key}-interior`;

const entry = (campus: Campus): SpawnPoint =>
  ({ areaId: corridorId(campus, 1), x: ENTRY_DOOR.x, y: ENTRY_DOOR.y - 1, facing: 'up' });
export const JUNIOR_HIGH_ENTRY = entry(JUNIOR_HIGH);
export const HIGH_SCHOOL_PREVIEW_ENTRY = entry(HIGH_SCHOOL_PREVIEW);
export const HIGH_SCHOOL_ENTRY = entry(HIGH_SCHOOL);
export const HIGH_SCHOOL_FIRST_ROOM_DOOR = { x: 9, y: 13, w: 2 };
export const HIGH_SCHOOL_FIRST_ROOM_RETURN: SpawnPoint = { areaId: corridorId(HIGH_SCHOOL, 1), x: 5, y: NORTH_DOOR_Y + 1, facing: 'down' };

const doorX = (section: Grade) => 5 * section;
const paintThreshold = (area: AreaDef, from: Required<PortalDef['from']>) => {
  const start = from.y * area.width + from.x;
  area.ground.fill(T.MAT, start, start + from.w);
};

function bulletin(area: AreaDef, x: number, y: number, width: number, name: string, lines: string[]) {
  furnish(area, 'school-bulletin', x, y, width, 1, false);
  area.interactions.push({ id: `${area.id}-notice`, kind: 'sign', name, x, y, w: width,
    solid: false, eventKey: `${area.id}.notice`, lines });
}

function corridor(campus: Campus, grade: Grade): AreaDef {
  const a = room(corridorId(campus, grade), `${campus.name} ${grade}階 廊下`, CORRIDOR_WIDTH, T.FLOOR_CLASS, CORRIDOR_HEIGHT);
  const lastRow = (a.height - 1) * a.width;
  a.ground.fill(T.WALL_TOP, lastRow, lastRow + a.width);
  a.ground.fill(T.WALL, a.width + 1, 2 * a.width - 1);
  // Soft tile bands distinguish the corridor and the stair landing from classroom parquet.
  const cells = new Uint8Array(a.ground.length);
  for (let y = 2; y < a.height - 1; y++) cells.fill(1, y * a.width + 1, (y + 1) * a.width - 1);
  a.surfaces = { palette: ['floor-shop-white'], cells };

  furnish(a, 'school-label', 1, 1, 3, 1, false, `floor-${grade}`);
  furnish(a, 'window', 1, 7, 2, 1, false);
  furnish(a, 'plant', 1, 6, 1, 1);
  if (grade !== 1) furnish(a, 'bench', 16, 6, 3, 1);
  bulletin(a, 7, 1, 3, `${campus.name} 校舎案内`, [
    '1階は1年生、2階は2年生、3階は3年生の教室です。',
    '各階の教室は左から1組、2組、3組。右手の階段で上下の階へ移動できます。',
    campus.exterior ? '昇降口から左右の廊下へ進むと教室です。1階の手前には職員室・トイレ・体育館への扉があります。' : 'ここは高校の校内プレビューです。昇降口から左右の廊下を見渡せます。',
  ]);

  for (const section of GRADES) {
    const from = { x: doorX(section), y: NORTH_DOOR_Y, w: 2 };
    paintThreshold(a, from);
    furnish(a, 'school-label', from.x, 0, from.w, 1, false, `class-${grade}-${section}`);
    furnish(a, 'school-door', from.x, from.y, from.w, 1, false);
    a.portals.push({ id: `${a.id}-class-${section}`, from,
      to: { areaId: classroomId(campus, grade, section), ...(campus === HIGH_SCHOOL && grade === 1 && section === 1
        ? { x: HIGH_SCHOOL_FIRST_ROOM_DOOR.x, y: HIGH_SCHOOL_FIRST_ROOM_DOOR.y - 1 }
        : { x: CLASS_DOOR.x, y: CLASS_DOOR.y - 1 }), facing: 'up' } });
  }

  // Both flights meet at the same landing. Holding the movement key after a transition bypasses both triggers.
  for (const floor of GRADES.filter(floor => Math.abs(floor - grade) === 1)) {
    const goingUp = floor > grade;
    const from = { x: goingUp ? STAIR_UP_X : STAIR_DOWN_X, y: NORTH_DOOR_Y, w: 2 };
    paintThreshold(a, from);
    furnish(a, 'school-label', from.x, 0, from.w, 1, false, `${goingUp ? 'up' : 'down'}-${floor}`);
    furnish(a, 'stairs', from.x, from.y, from.w, 1, false);
    a.portals.push({ id: `${a.id}-stairs-${goingUp ? 'up' : 'down'}`, from,
      to: { areaId: corridorId(campus, floor), x: STAIR_LANDING_X, y: NORTH_DOOR_Y + 1, facing: 'down' } });
  }

  if (grade === 1) {
    for (let x = 9; x <= 15; x++) {
      a.ground[4 * a.width + x] = T.WALL_TOP;
      cells[4 * a.width + x] = 0;
    }
    for (let y = 5; y <= 6; y++) cells.fill(0, y * a.width + 9, y * a.width + 16);
    furnish(a, 'shelf', 9, 5, 2, 1);
    furnish(a, 'shelf', 15, 5, 2, 1);
    // Keep every tile in front of the class list clear between the shoe lockers.
    const classList = { x: 11, y: 4, w: 4 };
    furnish(a, 'school-bulletin', classList.x, classList.y, classList.w, 1, false);
    if (campus === JUNIOR_HIGH || campus === HIGH_SCHOOL) {
      a.interactions.push({ id: campus === JUNIOR_HIGH ? 'school-class-list' : 'high-school-class-list', kind: 'sign', name: '下駄箱・クラス案内', ...classList, solid: false, eventKey: campus === JUNIOR_HIGH ? 'school.class-list' : 'high-school.class-list', lines: ['新入生のクラス案内。1年1組は昇降口の左側の廊下です。'] });
    }
    furnish(a, 'school-label', ENTRY_DOOR.x + ENTRY_DOOR.w, ENTRY_DOOR.y, 3, 1, false, 'entrance');
    if (campus.exterior) {
      paintThreshold(a, ENTRY_DOOR);
      a.portals.push({ id: campus.exterior.portalId, from: { ...ENTRY_DOOR },
        to: { ...campus.exterior.to }, facilityId: campus.exterior.facilityId });
      for (const service of SCHOOL_ROOMS) {
        const from = { x: service.doorX, y: ENTRY_DOOR.y, w: 2 };
        const id = schoolRoomId(campus, service.id);
        paintThreshold(a, from);
        furnish(a, 'school-door', from.x, from.y, from.w, 1, false);
        furnish(a, 'school-bulletin', service.signX, from.y, 1, 1, false);
        a.interactions.push({ id: `${id}-sign`, kind: 'sign', name: service.name, x: service.signX, y: from.y, solid: false,
          eventKey: `${id}.sign`, lines: [`「${service.name}」と書いてある。隣の扉から入れる。`] });
        // Leave a free tile between the landing and the return portal for held touch input.
        a.portals.push({ id: `${id}-enter`, from, to: { areaId: id, x: service.width / 2 - 1, y: service.height - 3, facing: 'up' } });
      }
    }
  }
  return a;
}

function classroom(campus: Campus, grade: Grade, section: Grade): AreaDef {
  const a = room(classroomId(campus, grade, section), `${campus.name} ${grade}年${section}組`, CLASS_WIDTH, T.FLOOR_CLASS, CLASS_HEIGHT);
  const legacy = a.id === 'school-classroom-interior';
  const profile = campus.profiles[grade - 1][section - 1];
  const roomIndex = (grade - 1) * 3 + section - 1;
  const [windowLeft, windowRight, rearStorage, cornerSupply] =
    (campus === JUNIOR_HIGH ? JUNIOR_HIGH_EQUIPMENT : HIGH_SCHOOL_EQUIPMENT)[roomIndex];

  furnish(a, 'blackboard', 5, 0, 8, 1, false);
  furnish(a, 'tdesk', 8, 2, 2, 1);
  const columns = DESK_COLUMNS[section - 1];
  for (const [column, x] of columns.entries()) {
    for (const y of [4, 6, 8]) {
      if (!legacy && ((y === 8 && (column === section || (grade === 3 && column === 4))) ||
          (y === 4 && grade === 2 && column === 4))) continue;
      furnish(a, 'sdesk', x, y, 1, 1);
    }
  }
  furnish(a, 'shelf', 1, 10, 2, 1);
  furnish(a, rearStorage, 14, 10, 2, 1);
  // Keep the equipment layout's ID for PNG bindings and saved editor selections.
  a.objects.push({ id: `${a.id}-window-${windowLeft}-0`, kind: 'window', x: 1, y: 0, w: 2, h: 1, solid: false, layer: 'decal' });
  furnish(a, 'window', windowRight, 0, 2, 1, false);
  furnish(a, cornerSupply, 16, 2, 1, 1);
  bulletin(a, 3, 0, 2, profile.board, [profile.notice]);
  if (!legacy && section === 1) furnish(a, 'bookshelf', 1, 2, 1, 1);

  a.portals = [{ id: `${a.id}-door`, from: { ...CLASS_DOOR },
    to: { areaId: corridorId(campus, grade), x: doorX(section), y: NORTH_DOOR_Y + 1, facing: 'down' } }];
  if (legacy) {
    a.interactions.push(
      { id: 'school-teacher', kind: 'npc', name: '先生', x: 10, y: 2, sprite: 'teacher', facing: 'down', solid: true, eventKey: 'school.teacher', lines: ['おはよう。今日もいろいろなことを学ぼうね。'] },
      { id: 'school-classmate', kind: 'npc', name: 'クラスの友達', x: 12, y: 6, sprite: 'school-student-tied', facing: 'left', solid: true, eventKey: 'school.classmate', lines: ['放課後、公園で遊ぼうよ！'] },
    );
    addEntranceClassroomSeat(a, 'school', 8, 9);
  } else {
    const teacher = grade > 1 && section === 1;
    const high = campus !== JUNIOR_HIGH;
    const sprite = teacher ? (high ? 'hs-teacher' : 'teacher')
      : high ? (section === 2 ? 'hs-student' : 'hs-student-girl') : STUDENT_SPRITES[(grade + section) % STUDENT_SPRITES.length];
    const at = teacher ? { x: 10, y: 2 } : [{ x: 6, y: 5 }, { x: 13, y: 7 }, { x: 4, y: 8 }][section - 1];
    a.interactions.push({ id: `${a.id}-speaker`, kind: 'npc', name: teacher ? '先生' : `${grade}年${section}組の生徒`,
      ...at, sprite, facing: 'down', solid: true, eventKey: `${a.id}.talk`, lines: [profile.talk] });
  }
  seatSchoolPupils(a, campus === JUNIOR_HIGH ? 'junior-high' : 'high-school', roomIndex);
  return a;
}

function schoolChair(a: AreaDef, x: number, y: number, occupied = false): void {
  furnish(a, 'chair-wood', x, y, 1, 1, !occupied, 'school-seat');
  a.objects[a.objects.length - 1].facing = 'up';
}

/** Seat pupils behind desks without blocking existing story actors or doorways. */
export function addEntranceClassroomSeat(a: AreaDef, school: 'school' | 'school.high', x: number, y: number): void {
  schoolChair(a, x, y);
  a.interactions.push({ id: `${a.id}-own-seat`, kind: 'object', name: '自分の席', x, y, solid: false,
    eventKey: `${school}.classroom.seat`, lines: ['自分の名前が書かれた席だ。'] });
}

export function seatSchoolPupils(a: AreaDef, school: keyof typeof PUPIL_REMARKS, roomOffset = 0, reservedSeat?: { x: number; y: number }): void {
  const remarks = PUPIL_REMARKS[school];
  const limit = CLASS_PUPILS[roomOffset];
  const studentSprites = school === 'high-school' ? ['hs-student-girl', 'hs-student'] : STUDENT_SPRITES;
  let pupilCount = 0;
  for (const [index, desk] of a.objects.filter(object => object.kind === 'sdesk').entries()) {
    const x = desk.x, y = desk.y + 1;
    if (x === reservedSeat?.x && y === reservedSeat.y) continue;
    if (a.interactions.some(npc => npc.x === x && npc.y === y) || a.objects.some(object => object.solid && x >= object.x && x < object.x + object.w && y >= object.y && y < object.y + object.h)) continue;
    if (pupilCount >= limit || (index + roomOffset) % 4 === 3) {
      // Leave a continuous aisle at the doors and behind the desks.
      if (x > 2 && y < 9) schoolChair(a, x, y);
      continue;
    }
    schoolChair(a, x, y, true);
    const sprite = studentSprites[(pupilCount + roomOffset) % studentSprites.length];
    a.interactions.push({ id: `${a.id}-pupil-${index}`, kind: 'npc', name: 'クラスの生徒', x, y, sprite: `${sprite}-seated`, facing: 'up', solid: true,
      eventKey: `${a.id}.pupil.${index}`, lines: [remarks[(roomOffset + pupilCount++) % remarks.length]] });
  }
}

function schoolRoom(campus: Campus, service: (typeof SCHOOL_ROOMS)[number]): AreaDef {
  const area = room(schoolRoomId(campus, service.id), `${campus.name} ${service.name}`, service.width, service.floor, service.height);
  area.portals.push({ id: `${area.id}-exit`, from: { x: service.width / 2 - 1, y: service.height - 1, w: 2 },
    to: { areaId: corridorId(campus, 1), x: service.doorX, y: ENTRY_DOOR.y - 1, facing: 'up' } });
  switch (service.id) {
    case 'staff-room':
      furnish(area, 'window', 1, 0, 2, 1, false);
      for (const x of [3, 7, 10]) furnish(area, 'office-desk', x, 3, 2, 1);
      furnish(area, 'bookshelf', 1, 6, 2, 1);
      furnish(area, 'copier', 11, 6, 1, 1);
      area.interactions.push({ id: `${area.id}-teacher`, kind: 'npc', name: '先生', x: 8, y: 2, solid: true,
        sprite: campus === JUNIOR_HIGH ? 'teacher' : 'hs-teacher', facing: 'down', eventKey: `${area.id}.teacher`, lines: ['次の授業のプリントを用意しているよ。用があったら声をかけてね。'] });
      break;
    case 'toilets': {
      const cells = area.ground.map(tile => tile === T.FLOOR_CLASS ? 1 : 0);
      area.surfaces = { palette: ['floor-shop-white'], cells };
      for (const x of [4, 7]) {
        for (const y of [1, 2, 3]) area.ground[y * area.width + x] = T.WALL_TOP;
        for (const y of [1, 2, 3]) cells[y * area.width + x] = 0;
      }
      for (const x of [2, 5, 9]) furnish(area, 'school-toilet', x, 2, 1, 1);
      furnish(area, 'kitchen-sink', 2, 6, 2, 1);
      bulletin(area, 1, 0, 2, 'トイレ', ['使ったあとには、手を洗おう。']);
      break;
    }
    case 'gym':
      furnish(area, 'window', 2, 0, 2, 1, false);
      furnish(area, 'window', 16, 0, 2, 1, false);
      furnish(area, 'tdesk', 9, 2, 2, 1);
      for (const y of [4, 10]) furnish(area, 'school-court-line', 2, y, 16, 1, false);
      for (const x of [2, 17]) furnish(area, 'school-court-line', x, 5, 1, 5, false);
      // Individual chairs with clear aisles, rather than unoccupied benches.
      for (const y of [6, 8]) for (const x of [3, 5, 13, 15]) {
        schoolChair(area, x, y, true);
        const sprite = campus === JUNIOR_HIGH ? STUDENT_SPRITES[(x + y) % STUDENT_SPRITES.length]
          : (x + y === 11 || x + y === 21 ? 'hs-student-girl' : 'hs-student');
        area.interactions.push({ id: `${area.id}-pupil-${x}-${y}`, kind: 'npc', name: '新入生', x, y,
          sprite: `${sprite}-seated`, facing: 'up', solid: true,
          eventKey: `${area.id}.pupil.${x}.${y}`, lines: ['もうすぐ式が始まるね。'] });
      }
      schoolChair(area, 9, 8);
      area.interactions.push({ id: `${area.id}-principal`, kind: 'npc', name: '校長先生', x: 10, y: 1, solid: true,
        sprite: campus === JUNIOR_HIGH ? 'teacher' : 'hs-teacher', facing: 'down', eventKey: `${area.id}.principal`, lines: ['式に来たみなさんは、クラスごとの席を確認してくださいね。'] });
      area.interactions.push({ id: `${area.id}-seat`, kind: 'object', name: '1年1組の席', x: 9, y: 8, solid: false,
        eventKey: campus === JUNIOR_HIGH ? 'school.gym.seat' : 'school.high.gym.seat', lines: ['1年1組の札が置かれている。'] });
      break;
  }
  return area;
}

function campusFactories(campus: Campus): readonly (() => AreaDef)[] {
  return [
    ...GRADES.flatMap(grade => [() => corridor(campus, grade), ...GRADES.map(section => () => classroom(campus, grade, section))]),
    ...(campus.exterior ? SCHOOL_ROOMS.map(service => () => schoolRoom(campus, service)) : []),
  ];
}

export const JUNIOR_HIGH_AREA_FACTORIES = campusFactories(JUNIOR_HIGH);
export const HIGH_SCHOOL_PREVIEW_AREA_FACTORIES = campusFactories(HIGH_SCHOOL_PREVIEW);
export const HIGH_SCHOOL_AREA_FACTORIES = campusFactories(HIGH_SCHOOL).filter((_, index) => index !== 1);

// Existing callers still use this entry point for the original classroom.
export const createClassroom = () => classroom(JUNIOR_HIGH, 1, 1);
