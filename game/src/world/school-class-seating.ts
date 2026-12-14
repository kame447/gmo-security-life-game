/**
 * 教室の生徒の「今の様子」を決める純関数（#394 §1）。
 * 物語の時刻・段階は読むだけで、授業や HR の開始そのものは着席を契機にする側（#380/#387）に任せる。
 */
export type ClassroomScene = 'arrival' | 'lesson' | 'exam' | 'break' | 'dismissal';
/** seat: 自席に座る / aisle: 席のそばに立つ / gone: 退室して教室にいない */
export type PupilPlace = 'seat' | 'aisle' | 'gone';

/** 生徒の様子を切り替える対象の教室。ほかのクラスや廊下には適用しない。 */
export const CLASS_SEAT_ROOMS: readonly string[] = ['school-classroom-interior', 'school-classroom-2-1', 'school-classroom-3-1', 'high-school-interior'];

/** 今の物語の手順から、教室の場面を決める。 */
/** awaitingLesson: 物語側の「登校して自分の席に座って授業を待つ」状態（部活体験の翌朝など）。 */
export function classroomScene(stepId: string | undefined, playerSeated = false, awaitingLesson = false): ClassroomScene {
  const id = stepId ?? '';
  let scene: ClassroomScene = 'break';
  if (/(^|[.-])exam$/.test(id)) scene = 'exam';
  else if (id === 'story.jh.admissions.school-life' || id === 'story.hs.lesson') scene = 'lesson';
  else if (id === 'story.jh.aoi.meet' || id.startsWith('story.hs.arrival.')) scene = 'arrival';
  else if (id === 'story.jh.club' || id.startsWith('story.hs.club-') || id === 'story.hs.free-time'
    || id === 'story.hs.activity' || id === 'story.hs.part-time') scene = 'dismissal';
  // 部活体験の翌朝など、物語が着席待ちのときは放課後ではなく登校直後。
  if (awaitingLesson && scene === 'dismissal') scene = 'arrival';
  // 主人公が席に着いたら、授業の前でも全員が席に着いて先生を待つ。
  if (playerSeated && (scene === 'arrival' || scene === 'break')) return 'lesson';
  return scene;
}

/** rank 番目の生徒が、その場面でいる場所。 */
export function pupilPlace(scene: ClassroomScene, rank: number): PupilPlace {
  switch (scene) {
    case 'arrival': return rank % 3 === 1 ? 'aisle' : 'seat';
    case 'break': return rank % 3 === 0 ? 'aisle' : 'seat';
    case 'dismissal': return rank % 4 === 0 ? 'aisle' : 'gone';
    default: return 'seat';
  }
}
