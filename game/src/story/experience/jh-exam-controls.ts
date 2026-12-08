/**
 * 「高校入試」の手のつけ方の操作画面。問題用紙を開いて、分からない問題に印をつけて先へ進み最後に戻る、
 * または分かっていることを図に書き込む、のどちらも試せる。どちらが正解かは決めない。
 * 終えたところで従来の選択 ID（mark / draw）を渡す。問題は架空で、採点や保存には使わない。
 */
import type { PendingLifeChoice } from '../../events/director';
import { JH_ADMISSIONS } from './jh-admissions';
import './jh-account-controls.css';

const GIVENS = [
  { id: 'a', text: 'えんぴつ3本とノート2冊で480円', draw: '［えんぴつ×3］＋［ノート×2］＝480円' },
  { id: 'b', text: 'えんぴつ1本とノート2冊で320円', draw: '［えんぴつ×1］＋［ノート×2］＝320円' },
] as const;
const EASY = [
  { id: 'q2', text: '問2：12 + 15 は？', options: ['25', '27', '29'] },
  { id: 'q3', text: '問3：正方形の1辺が4cmのとき、まわりの長さは？', options: ['8cm', '12cm', '16cm'] },
] as const;

function node(tag: 'h3' | 'p', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function button(label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', run);
  return el;
}

function row(buttons: HTMLElement[], basis = 45): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  for (const item of buttons) item.style.cssText = `flex:1 1 ${basis}%;min-height:38px;padding:4px 8px;width:auto;text-align:center`;
  wrap.append(...buttons);
  return wrap;
}

export function renderJuniorHighExam(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void): boolean {
  if (pending.event.id !== JH_ADMISSIONS.exam) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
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
