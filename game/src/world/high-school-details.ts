import type { AreaDef, ObjectDef } from '../core/types';
import { SCHOOL_HALL } from './school-layout';
import { T } from './tiles';

function fixture(area: AreaDef, kind: string, x: number, y: number, w: number, h: number,
  facing: ObjectDef['facing'] = 'down', solid = true): ObjectDef {
  const object: ObjectDef = { id: `${area.id}-${kind}-${x}-${y}`, kind, x, y, w, h, facing, solid,
    layer: solid ? 'sorted' : 'decal' };
  area.objects.push(object);
  return object;
}

function describe(area: AreaDef, object: ObjectDef, name: string, lines: string[]): void {
  area.interactions.push({ id: `${object.id}-info`, kind: 'object', name,
    x: object.x, y: object.y, w: object.w, h: object.h, solid: false,
    eventKey: `${area.id}.equipment.${object.kind}`, lines });
}

function finishes(area: AreaDef): void {
  const cells = area.ground.map(tile => tile === T.FLOOR_CLASS || tile === T.FLOOR_WOOD ? 1
    : tile === T.WALL || tile === T.WALL_TOP ? 2 : 0);
  area.surfaces = { palette: ['floor-office-white', 'wall-shop-white'], cells };
}

/** Ordinary classrooms keep saved seats and doors, with equipment arranged for older pupils. */
export function furnishHighSchoolClassroom(area: AreaDef): void {
  finishes(area);
  area.objects = area.objects.filter(object => !(object.kind === 'shelf' && object.x === 18 && object.y === 1));
  for (const object of area.objects) {
    if (object.kind === 'blackboard') object.kind = 'high-school-teaching-board';
    else if (object.kind === 'tdesk') object.kind = 'high-school-teacher-console';
    else if (object.kind === 'sdesk') object.style = 'high-school-desk';
    else if (object.x === 20 && object.y === 4) {
      object.kind = 'high-school-print-station';
      object.h = 3;
    } else if (object.x === 20 && object.y === 11) object.kind = 'high-school-supply-cabinet';
  }
  const lockers = fixture(area, 'high-school-lockers', 16, 1, 4, 1);
  describe(area, lockers, '個人用ロッカー', ['教科書や授業の道具を分けて置ける、鍵付きの個人用ロッカー。', '持ち帰る物を確かめられるよう、扉に小さなメモ欄がある。']);
  const counter = fixture(area, 'high-school-study-counter', 9, 15, 5, 1, 'up');
  describe(area, counter, '配布物と探究資料の机', ['教科ごとの配布物と、探究活動に使う資料が並んでいる。', '相談しながら資料を広げるため、教室の後ろに長い机を置いている。']);
  const rack = fixture(area, 'high-school-course-rack', 16, 15, 1, 1, 'up');
  describe(area, rack, '科目・進路の資料棚', ['選択科目の説明と、大学・専門学校・仕事についての冊子が並ぶ。', '気になった資料を見つけたら、先生への質問を考えてみよう。']);
}

/** Equipment occupies wall bays and foyer edges, leaving both procession lanes open. */
export function furnishHighSchoolHall(area: AreaDef, grade: number): void {
  finishes(area);
  for (const object of area.objects) {
    if (object.kind === 'window' && object.y === 1 && [10, 32].includes(object.x)) {
      object.kind = 'high-school-project-display';
      object.facing = 'down';
      object.style = object.x === 10 ? 'projects' : 'clubs';
    } else if (object.kind === 'bench') object.style = 'high-school-bench';
    else if (object.style === 'school-locker') object.kind = 'high-school-shoe-lockers';
    else if (object.kind === 'school-bulletin' && object.x === SCHOOL_HALL.classList.x && object.y === SCHOOL_HALL.classList.y) {
      object.kind = 'high-school-directory';
    }
  }
  if (grade !== 1) return;
  const display = fixture(area, 'high-school-achievement-case', 44, 13, 1, 2, 'left');
  describe(area, display, '生徒の活動展示', ['探究活動の模型や、部活動で受け取った表彰状を展示している。', '先輩たちが授業や放課後に取り組んだ活動を知ることができる。']);
  fixture(area, 'bench', 32, 15, 3, 1, 'up').style = 'high-school-bench';
  const rack = fixture(area, 'high-school-course-rack', 31, 10, 1, 1);
  describe(area, rack, '授業・部活の案内ラック', ['普通科・情報技術科・総合実務科の紹介と、部活動の案内を置いている。', '同じ高校でも、興味に合わせて授業や活動を選んでいける。']);
}
