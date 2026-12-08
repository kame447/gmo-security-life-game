import type { LifeState } from '../events/life-state';
import { HS_CAREER_CHECK, HS_CAREER_RETRY, HS_PREPARATION } from './experience/hs-career';
import { HS_STUDY_ID, HS_CONSULTATION_ID, HS_REFERENCE_BOOK } from './experience/hs-career-scenes';
import { HS_FATHER_CAREER_ID } from './experience/hs-father';

export interface HighSchoolPreparationTask { id: string; label: string; done: boolean }

/** These are suggestions while the main objective remains available, including with no money. */
export function highSchoolPreparationTasks(stepId: string | undefined,
  life: Pick<LifeState, 'flag' | 'experienced'>, quantity: (id: string) => number): HighSchoolPreparationTask[] {
  if (stepId !== HS_STUDY_ID && stepId !== HS_CAREER_CHECK && stepId !== HS_CAREER_RETRY) return [];
  return [
    { id: 'hs-guide', label: '任意イベント：Webで「みなと高校 進路案内」を読む', done: life.flag('hs.career.guide-read') },
    stepId === HS_STUDY_ID
      ? { id: 'hs-teacher', label: '任意イベント：進路相談室で担任と相談（無料）', done: life.experienced(HS_CONSULTATION_ID) }
      : { id: 'hs-practice', label: '任意イベント：2階の図書室でアオイと勉強', done: life.flag(HS_PREPARATION.group) },
    { id: 'hs-father', label: '任意イベント：自宅で父と卒業後を相談', done: life.experienced(HS_FATHER_CAREER_ID) },
    { id: 'hs-book', label: '任意イベント：隣町の本屋で参考書（2,000円）', done: quantity(HS_REFERENCE_BOOK.id) > 0 || life.flag(HS_PREPARATION.book) },
  ];
}
