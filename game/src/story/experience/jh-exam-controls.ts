/**
 * 「高校入試」の手のつけ方の操作画面。問題用紙を開いて、分からない問題に印をつけて先へ進み最後に戻る、
 * または分かっていることを図に書き込む、のどちらも試せる。どちらが正解かは決めない。
 * 終えたところで従来の選択 ID（mark / draw）を渡す。問題は架空で、採点や保存には使わない。
 */
import type { PendingLifeChoice } from '../../events/director';
import { JH_ADMISSIONS } from './jh-admissions';
import { JH_EXAM_SUBMIT_PREFIX, jhExamSubmitId } from './jh-admissions-scenes';
import type { JhExamEvent } from './jh-exam';
import { JH_EXAM_QUESTIONS, jhExamCorrectCount, type JhExamAttempt } from './jh-exam-questions';
import { button, node, row } from './jh-practice-controls';
import './jh-account-controls.css';

const GIVENS = [
  { id: 'a', text: 'えんぴつ3本とノート2冊で480円', draw: '［えんぴつ×3］＋［ノート×2］＝480円' },
  { id: 'b', text: 'えんぴつ1本とノート2冊で320円', draw: '［えんぴつ×1］＋［ノート×2］＝320円' },
] as const;
const EASY = [
  { id: 'q2', text: '問2：12 + 15 は？', options: ['25', '27', '29'] },
  { id: 'q3', text: '問3：正方形の1辺が4cmのとき、まわりの長さは？', options: ['8cm', '12cm', '16cm'] },
] as const;

/** 提出前の解答。パネルを閉じても、同じ人生の同じ試験を開き直すと続きから再開できる。 */
const DRAFTS = new WeakMap<object, (number | undefined)[]>();

/**
 * 本番・二次募集の試験。問題に答え、見直して、一度だけ提出する。試験中と提出直後は正誤も正答数も見せない
 * （正答数は合否に加点され、結果は後日の発表で伝える）。提出の選択 ID は正答数に合わせて渡す。
 */
function renderExam(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void, attempt: JhExamAttempt, courseId: string): void {
  const questions = JH_EXAM_QUESTIONS[attempt];
  const answers = DRAFTS.get(pending.event) ?? [];
  DRAFTS.set(pending.event, answers);
  let submitted = false;
  const root = document.createElement('section');
  root.className = 'jh-account-form';
  root.dataset.jhExam = String(attempt);

  function show(...nodes: HTMLElement[]): void {
    root.replaceChildren(node('h3', attempt === 1 ? '高校入試' : '二次募集の試験'), ...nodes);
    root.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  function question(index: number): void {
    const q = questions[index];
    const options = q.options.map((option, i) => {
      const b = button(`${'ABC'[i] ?? i + 1}　${option}`, () => { answers[index] = i; question(index); });
      b.dataset.examOption = String(i);
      b.setAttribute('aria-pressed', String(answers[index] === i));
      return b;
    });
    const last = index === questions.length - 1;
    const prev = button('前の問題', () => question(index - 1));
    prev.disabled = index === 0;
    const next = button(last ? '見直しへ' : '次の問題', () => last ? review() : question(index + 1));
    next.dataset.examNext = last ? 'review' : 'next';
    show(node('p', `問${index + 1}／${questions.length}　${q.subject}`), node('p', q.text), row(options, 90), row([prev, next], 45));
  }
  function review(): void {
    const items = questions.map((q, index) => {
      const b = button(`問${index + 1}（${q.subject}）：${answers[index] === undefined ? '未解答' : '解答済み'}`, () => question(index));
      b.dataset.examReview = String(index);
      return b;
    });
    const go = button('提出に進む', confirm);
    go.dataset.examNext = 'confirm';
    show(node('p', '見直しの時間です。解答を変えたい問題や、未解答の問題があれば戻れます。'), row(items, 90), row([go], 90));
  }
  function confirm(): void {
    const blank = questions.filter((_, index) => answers[index] === undefined).length;
    const back = button('見直しに戻る', review);
    const go = button('提出する', () => {
      if (submitted) return;
      submitted = true;
      DRAFTS.delete(pending.event);
      choose(jhExamSubmitId(courseId, jhExamCorrectCount(attempt, answers)));
    });
    go.dataset.examSubmit = 'true';
    show(node('p', blank ? `未解答の問題が${blank}問あります。このまま提出しますか？` : 'すべての問題に答えました。提出しますか？'),
      node('p', '提出すると、解答は変えられません。結果は後日の発表で分かります。'), row([back, go], 45));
  }

  container.replaceChildren(root);
  question(0);
}

export function renderJuniorHighExam(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void): boolean {
  const attempt = pending.event.id === JH_ADMISSIONS.exam ? 1 : pending.event.id === JH_ADMISSIONS.retryExam ? 2 : undefined;
  if (!attempt) return false;
  const course = (pending.event as JhExamEvent).examCourse;
  if (course) {
    renderExam(container, pending, choose, attempt, course);
    return true;
  }
  // 出願時に判定済みの旧セーブは、旧い試験の選択肢だけを出す。
  const legacy = (pending.event.choices ?? []).filter(choice => !choice.id.startsWith(JH_EXAM_SUBMIT_PREFIX));
  if (attempt === 2) {
    const root = document.createElement('section');
    root.className = 'jh-account-form';
    root.append(node('h3', '二次募集の試験'), node('p', pending.event.prompt ?? ''), row(legacy.map(choice => {
      const b = button(choice.label, () => choose(choice.id));
      b.dataset.choiceId = choice.id;
      return b;
    }), 90));
    container.replaceChildren(root);
    return true;
  }
  const ids = new Set(legacy.map(choice => choice.id));
  if (!ids.has('mark') || !ids.has('draw')) return false;

  let marked = false;
  const answered = new Set<string>();
  let returned = false;
  let wrote = false;
  const drawn = new Set<string>();
  const root = document.createElement('section');
  root.className = 'jh-account-form';

  function show(...nodes: HTMLElement[]): void {
    const finish = (label: string, id: string, enabled: boolean): HTMLButtonElement => {
      const b = button(label, () => choose(id));
      b.dataset.choiceId = id;
      b.disabled = !enabled;
      return b;
    };
    const nav = row([button('問1を見る', q1), button('問2・問3を見る', easy), button('問1の図を描く', diagram)], 30);
    const done = row([
      finish('印をつけて進んだところで提出する', 'mark', marked && answered.size === EASY.length && returned && wrote),
      finish('図に描いたところで提出する', 'draw', drawn.size === GIVENS.length),
    ], 90);
    root.replaceChildren(...nodes, nav, done);
    root.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function home(): void {
    show(node('h3', '問題用紙'), node('p', '最初のページに、解き方がすぐに思いつかない問題がある。どう手をつけよう？'));
  }
  function q1(): void {
    const items: HTMLElement[] = [node('h3', '問1'),
      node('p', 'えんぴつ3本とノート2冊を買うと480円、えんぴつ1本とノート2冊では320円。えんぴつ1本は何円？'),
      node('p', marked ? '問1：印をつけた（あとで戻る）' : '問1：まだ手をつけていない')];
    if (!marked) items.push(button('問1に印をつけて、次の問題へ', () => { marked = true; easy(); }));
    if (marked && answered.size === EASY.length && !returned) {
      items.push(button('印をつけた問1に戻る', () => { returned = true; q1(); }));
    }
    if (returned && !wrote) items.push(button('途中までの考えを書く', () => { wrote = true; q1(); }));
    if (wrote) items.push(node('p', '途中までの考えを書いた。'));
    show(...items);
  }
  function easy(): void {
    const items: HTMLElement[] = [node('h3', '問2・問3')];
    for (const q of EASY) {
      items.push(node('p', `${q.text}${answered.has(q.id) ? '　（答えた）' : ''}`),
        row(q.options.map(option => button(option, () => { answered.add(q.id); easy(); })), 28));
    }
    show(...items);
  }
  function diagram(): void {
    const items: HTMLElement[] = [node('h3', '問1の図'), node('p', '分かっていることを、図に書き込む。')];
    for (const given of GIVENS) {
      items.push(button(`${drawn.has(given.id) ? '書き込んだ：' : ''}${given.text}`, () => { drawn.add(given.id); diagram(); }));
    }
    for (const given of GIVENS.filter(item => drawn.has(item.id))) items.push(node('p', given.draw));
    if (drawn.size === GIVENS.length) items.push(node('p', '二つを並べると、差の「えんぴつ2本」が160円だと分かる。'));
    show(...items);
  }

  container.replaceChildren(root);
  home();
  return true;
}
