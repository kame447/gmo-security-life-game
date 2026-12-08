/**
 * 「友達の誕生日」の操作画面。アオイの話・かばんの中身・方法ごとの手間を見比べ、
 * カードは絵柄と言葉を選んで作ってから渡す。どの贈り方でも従来の選択 ID を渡し、
 * 正解の品は一つに決めない。カードの絵柄と言葉は見た目だけで、保存や評価には使わない。
 */
import type { PendingLifeChoice } from '../../events/director';
import { JH_GIFT_ID } from './jh-gift';
import './jh-account-controls.css';

const PICTURES = ['本', '花', '星'] as const;
const MESSAGES = ['誕生日おめでとう', 'これからもよろしくね', '本の話をまた聞かせてね'] as const;

function node(tag: 'h3' | 'p', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

/** ボタンを横に並べて高さを抑え、スマホでも一画面に収める。 */
function row(buttons: HTMLElement[], basis = 45): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
  for (const item of buttons) item.style.cssText = `flex:1 1 ${basis}%;min-height:38px;padding:4px 8px;width:auto;text-align:center`;
  wrap.append(...buttons);
  return wrap;
}

function button(label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', run);
  return el;
}

export function renderJuniorHighGift(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void): boolean {
  if (pending.event.id !== JH_GIFT_ID) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('give-handmade-card') || !ids.has('congratulate')) return false;
  const hasBook = ids.has('give-paperback');

  const root = document.createElement('section');
  root.className = 'jh-account-form';
  let picture: typeof PICTURES[number] | undefined;
  let message: typeof MESSAGES[number] | undefined;

  function show(...nodes: HTMLElement[]): void {
    const give = (label: string, id: string, enabled = true): HTMLButtonElement => {
      const b = button(label, () => choose(id));
      b.dataset.choiceId = id;
      b.disabled = !enabled;
      return b;
    };
    const nav = [button('アオイの話を思い出す', recall), button('かばんの中を見る', bag),
      button('贈り方を見比べる', compare), button('カードを作る', card)];
    root.replaceChildren(...nodes, row(nav),
      row([...(hasBook ? [give('かばんの文庫本を渡す', 'give-paperback')] : []),
        give('作ったカードを渡す', 'give-handmade-card', Boolean(picture && message)),
        give('お祝いの言葉だけ伝える', 'congratulate'),
        ...(ids.has('keep-looking') ? [give('いったん贈り物を探しに戻る', 'keep-looking')] : [])]));
    root.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  function home(): void {
    show(node('h3', 'アオイへの贈り物'), node('p', '今日はアオイの誕生日。何を渡そう？ 見比べてから決められる。'));
  }
  function recall(): void {
    show(node('h3', 'アオイの話'), node('p', '休み時間によく本を読んでいる。'), node('p', '最近は文庫本をよく読んでいると言っていた。'),
      node('p', '「そういえば、今日、私の誕生日なんだ。」'));
  }
  function bag(): void {
    show(node('h3', 'かばんの中'), node('p', hasBook ? '文庫本：ある（本屋で選んだもの）' : '文庫本：ない'),
      node('p', '色紙と色鉛筆：ある'));
  }
  function compare(): void {
    show(node('h3', '贈り方を見比べる'),
      node('p', `文庫本：アオイの好みに近い。${hasBook ? '手元にある。' : '手元にないので、今日は渡せない。'}`),
      node('p', '手作りのカード：絵柄と言葉を自分で選べる。作る手間がかかる。'),
      node('p', 'お祝いの言葉だけ：すぐ伝えられる。形には残らない。'));
  }
  function card(): void {
    const status = node('p', picture && message ? `カード：「${message}」と、${picture}の絵` : 'カード：まだ作っていない');
    status.setAttribute('role', 'status');
    const pictures = PICTURES.map(item => {
      const b = button(`絵：${item}`, () => { picture = item; card(); });
      b.setAttribute('aria-pressed', String(picture === item));
      return b;
    });
    const messages = MESSAGES.map(item => {
      const b = button(`言葉：${item}`, () => { message = item; card(); });
      b.setAttribute('aria-pressed', String(message === item));
      return b;
    });
    show(node('h3', 'カードを作る'), status, row(pictures, 28), row(messages, 90));
  }

  container.replaceChildren(root);
  home();
  return true;
}
