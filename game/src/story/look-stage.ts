import type { StoryPhase } from './state';

/** 序章（目覚め・お使い・帰宅）。まだ中学に入る前なので、年代の見た目（中学の制服）を使わない。 */
const PROLOGUE: ReadonlySet<StoryPhase> = new Set(['meet-mother', 'errands', 'return-home']);

/**
 * 制服を着る年代と、学校の外で着る私服。中学は年代を指定しない子どもの私服（undefined）、
 * 高校は高校の背丈・顔つきの私服。
 */
const OUT_OF_SCHOOL: Readonly<Record<string, string | undefined>> = { 'junior-high': undefined, 'high-school': 'high-school-casual' };

/** 中学校（school-…）と高校（high-school-…）の建物の中。受験などでほかの学校にいるときも、今の年代の制服を着る。 */
export const isSchoolArea = (areaId: string): boolean => areaId.startsWith('school-') || areaId.startsWith('high-school-');

/**
 * 主人公の見た目に使う年代。序章の間は undefined（子どもの私服）。中学・高校の制服は学校の建物の中だけで、
 * 学校の外では私服にする。
 */
export function lookStageFor(story: { readonly phase: StoryPhase; readonly lookStageId: string } | undefined, areaId: string): string | undefined {
  if (!story || PROLOGUE.has(story.phase)) return undefined;
  const stage = story.lookStageId;
  return Object.hasOwn(OUT_OF_SCHOOL, stage) && !isSchoolArea(areaId) ? OUT_OF_SCHOOL[stage] : stage;
}
