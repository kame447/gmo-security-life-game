/**
 * 教卓の「高校入試対策」プリントの紙面。問題を計算か図のどちらかで解き、採点と解き方の例を読んで終える。
 * 間違えても解き方の例を読んで終えられ、結果（能力値）は選んだ方法だけで決まる。
 * 終えたところで従来の選択 ID（evidence / diagram）を渡す。「あとで取り組む」は leave のまま未完了で戻る。
 */
import type { PendingLifeChoice } from '../../events/director';
import './jh-account-controls.css';

const EVENT_ID = 'story.jh.admissions.ask-teacher';

/** 問題表示・解答の共通部品。本番の入試も同じ部品（node / button / row と Step）を使う。 */
export interface Step { ask: string; options: readonly string[]; correct: string; example: string }
interface Method { id: 'evidence' | 'diagram'; label: string; steps: readonly Step[]; summary: string }

const METHODS: readonly Method[] = [
  {
    id: 'evidence', label: '計算で解く',
    steps: [
      { ask: 'まず、5月と4月の差（増えた人数）は？', options: ['20人', '25人', '180人'], correct: '20人', example: '解き方の例：100−80＝20。増えたのは20人。' },
      { ask: '次に、増えた人数を「もと」の4月の人数で割って、100を掛ける。20÷80×100は？', options: ['20％', '25％', '125％'], correct: '25％',
        example: '解き方の例：20÷80＝0.25。100を掛けて25％。「もと」にするのは、比べる前の4月の80人。' },
    ],
    summary: '計算して、4月に比べて5月は25％増えたと求められた。',
  },
  {
    id: 'diagram', label: '図で解く',
    steps: [
      { ask: '4月の80人を20人ずつの区画に分けると、何区画になる？', options: ['3区画', '4区画', '5区画'], correct: '4区画', example: '解き方の例：80÷20＝4。4月は4区画。' },
      { ask: '5月の100人は5区画。もとの4区画に対して、増えた1区画は何％？', options: ['10％', '25％', '100％'], correct: '25％',
        example: '解き方の例：4区画のうちの1区画なので、4分の1。つまり25％。' },
    ],
    summary: '図に描いて、もとの4区画に1区画増えたので25％増えたと分かった。',
  },
];

export function node(tag: 'h3' | 'p', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export function button(label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', run);
  return el;
}

export function row(buttons: HTMLElement[], basis = 30): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  for (const item of buttons) item.style.cssText = `flex:1 1 ${basis}%;min-height:42px;padding:4px 8px;width:auto;text-align:center`;
  wrap.append(...buttons);
  return wrap;
}

export function renderJuniorHighPractice(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void): boolean {
  if (pending.event.id !== EVENT_ID) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('evidence') || !ids.has('diagram')) return false;

  let method: Method | undefined;
  let index = 0;
  let picked: string | undefined;
  let finished = false;
  const root = document.createElement('section');
  root.className = 'jh-account-form';
  const problem = (): HTMLElement => node('p', '問題：図書室の利用者は4月が80人、5月が100人でした。4月に比べて5月は何％増えましたか？');

  function show(...nodes: HTMLElement[]): void {
    root.replaceChildren(node('h3', '高校入試対策プリント'), ...nodes);
    root.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function home(): void {
    method = undefined; index = 0; picked = undefined;
    const pick = METHODS.map(entry => {
      const b = button(entry.label, () => { method = entry; index = 0; picked = undefined; step(); });
      b.dataset.practiceMethod = entry.id;
      return b;
    });
    const later = button('あとで取り組む', () => { if (!finished) choose('leave'); });
    later.dataset.choiceId = 'leave';
    show(problem(), node('p', 'どの方法で解く？ どちらで解いても練習になる。'), row(pick, 45), row([later], 90));
  }

  function step(): void {
    if (!method) return home();
    const current = method.steps[index];
    const answered = picked !== undefined;
    const options = current.options.map(option => {
      const b = button(option, () => { if (picked === undefined) { picked = option; step(); } });
      b.dataset.practiceOption = option;
      if (answered) { b.disabled = true; b.setAttribute('aria-pressed', String(option === picked)); }
      return b;
    });
    const items: HTMLElement[] = [problem(), node('p', `${method.label}（${index + 1}/${method.steps.length}）`), node('p', current.ask), row(options)];
    if (answered) {
      const ok = picked === current.correct;
      const result = node('p', ok ? `正解。${current.correct}。` : `おしい。答えは${current.correct}だった。`);
      result.dataset.practiceResult = ok ? 'correct' : 'wrong';
      result.setAttribute('role', 'status');
      items.push(result, node('p', current.example));
      const last = index === method.steps.length - 1;
      const next = last
        ? button('このプリントを終える', () => { if (finished || !method) return; finished = true; choose(method.id); })
        : button('次の問題へ', () => { index += 1; picked = undefined; step(); });
      next.dataset.practiceNext = last ? 'finish' : 'next';
      if (last) items.push(node('p', method.summary));
      items.push(row([next], 90));
    } else if (index === 0) {
      items.push(row([button('方法を選びなおす', home)], 90));
    }
    show(...items);
  }

  container.replaceChildren(root);
  home();
  return true;
}
