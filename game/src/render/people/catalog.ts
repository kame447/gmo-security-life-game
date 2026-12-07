/** Existing game sprites; the short Japanese labels are provisional editor labels. */
export interface PersonEntry { id: string; name: string }

export const PEOPLE: readonly PersonEntry[] = Object.freeze(([
  { id: 'cat', name: 'ねこ' },
  { id: 'classmate', name: 'クラスメイト' },
  { id: 'classmate-seated', name: '席に座る生徒' },
  { id: 'clerk', name: '店員' },
  { id: 'father', name: 'おとうさん' },
  { id: 'friend', name: '友だち' },
  { id: 'friend-seated', name: '席に座る友達' },
  { id: 'grandma', name: 'おばあさん' },
  { id: 'grandma-reading-seated', name: '席で読書する客' },
  { id: 'guard', name: '見守りの人' },
  { id: 'mother', name: 'おかあさん' },
  { id: 'shopkeeper', name: '店主' },
  { id: 'staff', name: '駅員' },
  { id: 'teacher', name: '先生' },
  { id: 'teacher-seated', name: '席に座る先生' },
  { id: 'school-student-short', name: '生徒・短髪' },
  { id: 'school-student-bob', name: '生徒・おかっぱ' },
  { id: 'school-student-tied', name: '生徒・結び髪' },
  { id: 'school-student-short-seated', name: '座る短髪の生徒' },
  { id: 'school-student-bob-seated', name: '座るおかっぱ生徒' },
  { id: 'school-student-tied-seated', name: '座る結び髪の生徒' },
  { id: 'hs-student', name: '高校生' },
  { id: 'hs-student-girl', name: '高校生２' },
  { id: 'hs-student-seated', name: '席に座る高校生' },
  { id: 'hs-student-girl-seated', name: '席に座る高校生２' },
  { id: 'hs-teacher', name: '高校の先生' },
  { id: 'hs-teacher-seated', name: '座る高校の先生' },
  { id: 'univ-student', name: '大学生' },
  { id: 'univ-student-girl', name: '大学生２' },
  { id: 'professor', name: '大学の先生' },
  { id: 'office-worker', name: '会社員' },
  { id: 'office-worker-2', name: '会社員２' },
  { id: 'office-junior', name: '会社の後輩' },
  { id: 'office-senior', name: '会社の先輩' },
  { id: 'office-worker-seated', name: '席に座る会社員' },
  { id: 'office-worker-2-seated', name: '席に座る会社員２' },
  { id: 'office-junior-seated', name: '席に座る後輩' },
  { id: 'office-senior-seated', name: '席に座る先輩' },
  // アオイとハル。年代に合わせて子ども・大人・白髪交じりの姿に変わる（render/family-aging.ts）。
  { id: 'aoi', name: 'アオイ' },
  { id: 'aoi-seated', name: '席に座るアオイ' },
  { id: 'haru', name: 'ハル' },
  { id: 'haru-seated', name: '席に座るハル' },
  // characterSprite('player', ...) uses the existing default player appearance.
  { id: 'player', name: '主人公' },
] satisfies PersonEntry[]).map(entry => Object.freeze(entry)));

const ids = new Set(PEOPLE.map(entry => entry.id));

/** Unknown names that the renderer draws with its generic fallback are not catalog entries. */
export function isPersonId(id: string): boolean { return ids.has(id); }
