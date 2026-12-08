/**
 * 高校入試（本番・二次募集）の問題。中学の範囲の国語・数学・英語から、短い選択式を4問ずつ。
 * 数学の最初の問題は、教卓の対策プリントとアオイの出題（割合・速さ）に近い内容にしてある。
 * 解説や正誤は試験中に見せない（正答数は合否に加点されるが、結果は後日の発表で伝える）。
 */
export type JhExamSubject = '国語' | '数学' | '英語';

export interface JhExamQuestion {
  id: string;
  subject: JhExamSubject;
  text: string;
  options: readonly string[];
  /** options 内の正答の添字。 */
  correct: number;
}

export type JhExamAttempt = 1 | 2;

export const JH_EXAM_QUESTIONS: Readonly<Record<JhExamAttempt, readonly JhExamQuestion[]>> = {
  1: [
    { id: 'jp1', subject: '国語', text: '「雨が降ってきた（　）、傘を持って出かけた。」の（　）に入る言葉は？',
      options: ['ので', 'のに', 'ても'], correct: 0 },
    { id: 'math1', subject: '数学', text: '定価2000円の品物を、2割引きで買いました。代金はいくらですか？',
      options: ['400円', '1600円', '1800円'], correct: 1 },
    { id: 'math2', subject: '数学', text: '方程式 3x ＋ 5 ＝ 20 の解 x は？',
      options: ['4', '8', '5'], correct: 2 },
    { id: 'en1', subject: '英語', text: 'Tom（　）tennis every Sunday. の（　）に入る語は？',
      options: ['play', 'plays', 'playing'], correct: 1 },
  ],
  2: [
    { id: 'jp2', subject: '国語', text: '「増加」の反対の意味をもつ言葉は？',
      options: ['加速', '減少', '増進'], correct: 1 },
    { id: 'math3', subject: '数学', text: '縦3cm、横5cmの長方形の面積は？',
      options: ['15cm²', '8cm²', '16cm²'], correct: 0 },
    { id: 'math4', subject: '数学', text: '比の式 x：12 ＝ 2：3 の x は？',
      options: ['6', '18', '8'], correct: 2 },
    { id: 'en2', subject: '英語', text: 'How（　）apples do you have? の（　）に入る語は？',
      options: ['much', 'long', 'many'], correct: 2 },
  ],
};

export function jhExamCorrectCount(attempt: JhExamAttempt, answers: readonly (number | undefined)[]): number {
  return JH_EXAM_QUESTIONS[attempt].filter((question, index) => answers[index] === question.correct).length;
}
