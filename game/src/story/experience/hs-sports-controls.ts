/**
 * 「運動部の大会」の操作画面。会場を歩いて迷う場所を確かめ、ハルと合図を決める。または、
 * 放課後の三つの時間帯を練習と勉強に割り振る。どちらを選んでも成立し、正解は決めない。
 * 終えたところで従来の選択 ID（practice / balance）を渡す。見た目は jh-account-controls.css を共用する。
 */
import type { PendingLifeChoice } from '../../events/director';
import { HS_CLUB_SPORTS_ID } from './hs-daily';
import './jh-account-controls.css';

const PLACES = [
  { name: '入口', note: '受付は左側。ここで名前を伝える。' },
  { name: '更衣室', note: 'コートへの通路が二つに分かれていて、迷いやすい。' },
  { name: 'コート', note: 'ベンチは右側。出番の前に、ここで待つ。' },
  { name: '観客席の裏', note: '応援の声がこもって、声の合図が聞こえにくい。' },
] as const;
const SIGNALS = ['手を上げる', '名前を呼ぶ', '笛を一回吹く'] as const;
const SLOTS = ['16:00', '17:00', '18:00'] as const;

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

export function renderHighSchoolSports(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void): boolean {
  if (pending.event.id !== HS_CLUB_SPORTS_ID) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('practice') || !ids.has('balance')) return false;

  const walked = new Set<string>();
  const slots: Array<'練習' | '勉強' | undefined> = [undefined, undefined, undefined];
  let signal: typeof SIGNALS[number] | undefined;
  const root = document.createElement('section');
  root.className = 'jh-account-form';

  const study = () => slots.filter(slot => slot === '勉強').length;
  const train = () => slots.filter(slot => slot === '練習').length;

  function show(...nodes: HTMLElement[]): void {
    const finish = (label: string, id: string, enabled: boolean): HTMLButtonElement => {
      const b = button(label, () => choose(id));
      b.dataset.choiceId = id;
      b.disabled = !enabled;
      return b;
    };
    const nav = row([button('会場を歩く', venue), button('放課後の時間を割り振る', plan)]);
    const done = row([
      finish('会場の動き方を決めて終える', 'practice', walked.size === PLACES.length && Boolean(signal)),
      finish('この時間割で終える', 'balance', slots.every(Boolean) && study() > 0 && train() > 0),
    ], 90);
    root.replaceChildren(...nodes, nav, done);
    root.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function home(): void {
    show(node('h3', '大会に向けて'), node('p', '大会まで練習できるのは、あと数回。会場の動き方か、放課後の時間の使い方を決められる。'));
  }
  function venue(): void {
    const status = node('p', `歩いた場所：${walked.size}/${PLACES.length}${signal ? `　合図：${signal}` : ''}`);
    status.setAttribute('role', 'status');
    const places = PLACES.map(place => {
      const b = button(`${place.name}${walked.has(place.name) ? '　（歩いた）' : ''}`, () => { walked.add(place.name); venue(); });
      return b;
    });
    const last = [...walked].map(name => PLACES.find(place => place.name === name)!);
    const signals = SIGNALS.map(item => {
      const b = button(`合図：${item}`, () => { signal = item; venue(); });
      b.setAttribute('aria-pressed', String(signal === item));
      return b;
    });
    show(node('h3', '会場を歩く'), status, row(places), ...last.map(place => node('p', `${place.name}：${place.note}`)),
      node('p', 'ハルと、迷ったときの合図を決める。'), row(signals, 28));
  }
  function plan(): void {
    const status = node('p', `練習 ${train()} 時間・勉強 ${study()} 時間`);
    status.setAttribute('role', 'status');
    const blocks = SLOTS.map((time, index) => {
      const b = button(`${time}：${slots[index] ?? '未定'}`, () => {
        slots[index] = slots[index] === '練習' ? '勉強' : '練習';
        plan();
      });
      b.dataset.slot = time;
      return b;
    });
    show(node('h3', '放課後の時間'), node('p', '時間帯を押して、練習と勉強を切り替える。テストも近い。'), row(blocks, 28), status);
  }

  container.replaceChildren(root);
  home();
  return true;
}
