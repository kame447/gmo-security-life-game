/**
 * 高校入試の本番・二次募集の試験。合否は出願ではなく、試験の提出で確定する（hs-career-flow と同じ型）。
 * 出願時に判定済みの旧セーブは、旧い試験（mark/draw、outline/example）を結果固定のまま続ける。
 */
import { narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import { JH_ADMISSIONS, JH_CHECK_ID, JH_COURSES } from './jh-admissions';
import { JH_EXAM, JH_RETRY_EXAM, admissionCheck } from './jh-admissions-scenes';
import { JH_EXAM_QUESTIONS, type JhExamAttempt } from './jh-exam-questions';

export const JH_EXAM_SUBMIT_PREFIX = 'submit-';
export const jhExamSubmitId = (correct: number) => `${JH_EXAM_SUBMIT_PREFIX}${correct}`;

const EXAMS = {
  1: { event: JH_EXAM, application: JH_ADMISSIONS.application },
  2: { event: JH_RETRY_EXAM, application: JH_ADMISSIONS.retryApplication },
} as const;

type ExamLife = Pick<LifeState, 'chose' | 'checkResult'>;

const INTRO: Record<JhExamAttempt, StoryEventDef['intro']> = {
  1: [narrationLine('（受験票と同じ番号の席に座り、筆記用具を机に並べた。）'),
    'これから国語・数学・英語の問題を配ります。どれも選択式で、全部で4問です。',
    '解答を終えたら、見直しの時間があります。提出したあとは、解答を変えられません。結果は後日の発表でお伝えします。',
    '始めてください。'],
  2: [narrationLine('二次募集の受験番号の席に座った。'),
    '二次募集の試験を始めます。国語・数学・英語の選択式で、全部で4問です。',
    '見直してから提出してください。提出したあとは、解答を変えられません。結果は後日の発表でお伝えします。',
    '始めてください。'],
};

function submitChoices(attempt: JhExamAttempt, courseId: string): StoryChoiceDef[] {
  const course = JH_COURSES.find(candidate => candidate.id === courseId)!;
  const total = JH_EXAM_QUESTIONS[attempt].length;
  return Array.from({ length: total + 1 }, (_, correct) => ({
    id: jhExamSubmitId(correct), label: '解答を提出する',
    check: admissionCheck(course, attempt, { label: '入試の解答', correct, total }),
    result: ['解答を提出した。', '試験監督の「そこまでです」を聞いて鉛筆を置いた。合格発表は数日後だ。'],
    memory: attempt === 1 ? '高校入試で、国語・数学・英語の問題に答えた。' : '二次募集の試験で、国語・数学・英語の問題に答えた。',
  }));
}

/** The course the player applied for, or undefined when this save resolved its check at the application. */
export function jhExamCourse(attempt: JhExamAttempt, life: ExamLife): string | undefined {
  if (life.checkResult(JH_CHECK_ID, attempt)) return undefined;
  return JH_COURSES.find(course => life.chose(EXAMS[attempt].application, course.id))?.id;
}

/** Read the saved application when the exam opens. */
export function bindJuniorHighExam(events: readonly StoryEventDef[], life: ExamLife): StoryEventDef[] {
  return events.map(event => {
    const attempt = event.id === JH_ADMISSIONS.exam ? 1 : event.id === JH_ADMISSIONS.retryExam ? 2 : undefined;
    if (!attempt) return event;
    return { ...event,
      get intro() { return jhExamCourse(attempt, life) ? INTRO[attempt] : event.intro; },
      get prompt() { return jhExamCourse(attempt, life) ? '問題に解答しよう' : event.prompt; },
      get choices() {
        const course = jhExamCourse(attempt, life);
        return course ? submitChoices(attempt, course) : event.choices;
      } };
  });
}
