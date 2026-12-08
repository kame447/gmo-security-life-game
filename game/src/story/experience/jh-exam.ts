/**
 * 高校入試の本番・二次募集の試験。合否は出願ではなく、試験の提出で確定する（hs-career-flow と同じ型）。
 * 出願時に判定済みの旧セーブは、旧い試験（mark/draw、outline/example）を結果固定のまま続ける。
 */
import { narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { StoryEventDef } from '../score';
import { jhExamSubmittedCorrect } from './jh-admissions-scenes';
import { JH_ADMISSIONS, JH_CHECK_ID, JH_COURSES } from './jh-admissions';
import { JH_EXAM_QUESTIONS, type JhExamAttempt } from './jh-exam-questions';

const EXAMS = {
  1: { application: JH_ADMISSIONS.application },
  2: { application: JH_ADMISSIONS.retryApplication },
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

/** The course the player applied for, or undefined when this save resolved its check at the application. */
export function jhExamCourse(attempt: JhExamAttempt, life: ExamLife): string | undefined {
  if (life.checkResult(JH_CHECK_ID, attempt)) return undefined;
  return JH_COURSES.find(course => life.chose(EXAMS[attempt].application, course.id))?.id;
}

/** 合格発表のあとの場面。ここで初めて、入試の解答の正答数を伝える。 */
function announcedAttempt(id: string): JhExamAttempt | undefined {
  if (id === JH_ADMISSIONS.nextOpportunity) return 1;
  const match = new RegExp(`^${JH_ADMISSIONS.schoolChoice.replace(/\./g, '\\.')}\\.(?:admitted|alternate)\\.([12])\\.`).exec(id);
  return match ? Number(match[1]) as JhExamAttempt : undefined;
}

function scoreLine(attempt: JhExamAttempt, life: ExamLife): StoryEventDef['intro'] {
  const result = life.checkResult(JH_CHECK_ID, attempt);
  const correct = jhExamSubmittedCorrect(result?.choiceId);
  if (correct === undefined) return [];
  return [narrationLine(`入試の解答は、${JH_EXAM_QUESTIONS[attempt].length}問中${correct}問が正解だった。`)];
}

/** 試験の定義に、出願したコースを足したもの。choices は常に全件（旧い試験の選択肢を含む）で、使うものは画面が決める。 */
export type JhExamEvent = StoryEventDef & { readonly examCourse?: string };

/** Read the saved application when the exam opens. */
export function bindJuniorHighExam(events: readonly StoryEventDef[], life: ExamLife): StoryEventDef[] {
  return events.map(event => {
    const announced = announcedAttempt(event.id);
    if (announced) return { ...event, get intro() { return [...scoreLine(announced, life), ...event.intro]; } };
    const attempt = event.id === JH_ADMISSIONS.exam ? 1 : event.id === JH_ADMISSIONS.retryExam ? 2 : undefined;
    if (!attempt) return event;
    return { ...event,
      get intro() { return jhExamCourse(attempt, life) ? INTRO[attempt] : event.intro; },
      get prompt() { return jhExamCourse(attempt, life) ? '問題に解答しよう' : event.prompt; },
      get examCourse() { return jhExamCourse(attempt, life); } };
  });
}
