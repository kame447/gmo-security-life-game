/**
 * 「カフェのアルバイト」のシフト決めの操作画面。授業・友達との予定が入った1週間の表で、
 * 入る曜日を自分で選び、残る時間を確かめてから決める。決められる日数は既存の many（週5日）と
 * few（週2日）に合わせ、どちらが正解かは決めない。就職ルートの手伝い版は対象外。
 */
import type { PendingLifeChoice } from '../../events/director';
import { UNIV_DAILY } from './univ-daily';
import './jh-account-controls.css';

const DAYS = [
  { day: '月', plan: '授業（午前）' }, { day: '火', plan: '授業（午後）' }, { day: '水', plan: '授業・ゼミ' },
  { day: '木', plan: '授業（午前）' }, { day: '金', plan: '授業（午後）' },
  { day: '土', plan: '友達との約束' }, { day: '日', plan: '休み' },
] as const;
/** シフトを入れた日に起きること。選んだ曜日ごとに1行ずつ表に添える。 */
const CONSEQUENCES: Readonly<Record<string, string>> = {
  月: '月曜：午前で授業が終わるので、昼からのシフトに入れる。',
  火: '火曜：午後の授業のあと、夕方の短いシフトになる。',
  水: '水曜：ゼミのあとで、帰りが遅くなる。',
  木: '木曜：午前の授業のあと、午後にゆっくり入れる。',
  金: '金曜：授業のあと、夕方から入る。週末の準備の時間は減る。',
  土: '土曜：友達との約束と重なる。',
  日: '日曜：休みの日がなくなる。',
};
const SHIFT_COUNTS: Readonly<Record<number, string>> = { 5: 'many', 2: 'few' };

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

export function renderUnivCafeShift(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void): boolean {
  if (pending.event.id !== UNIV_DAILY.partTime) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('many') || !ids.has('few')) return false;

  const picked = new Set<string>();
  const root = document.createElement('section');
  root.className = 'jh-account-form';

  function draw(focusDay?: string): void {
    const count = picked.size;
    const choiceId = SHIFT_COUNTS[count];
    const rows = DAYS.map(({ day, plan }) => {
      const on = picked.has(day);
      const b = button(`${day}：${plan}${on ? '　＋シフト' : ''}`, () => {
        if (on) picked.delete(day); else picked.add(day);
        draw(day);
      });
      b.setAttribute('aria-pressed', String(on));
      b.dataset.shiftDay = day;
      b.style.cssText = 'min-height:34px;padding:3px 8px';
      return b;
    });
    const free = DAYS.filter(({ day }) => !picked.has(day)).length;
    const status = node('p', count === 0 ? 'シフトを入れる曜日を選ぶ。マスターと決められるのは週5日か週2日。'
      : `シフト：週${count}日　シフトのない日：${free}日${choiceId ? '' : '　（週5日か週2日に合わせる）'}`);
    status.setAttribute('role', 'status');
    const decide = button(choiceId === 'many' ? '週5日で決める' : choiceId === 'few' ? '週2日で決める' : '曜日を選んで決める', () => {
      if (choiceId) choose(choiceId);
    });
    decide.disabled = !choiceId;
    if (choiceId) decide.dataset.choiceId = choiceId;
    root.replaceChildren(node('h3', 'これからの1週間'), node('p', '授業の日は、授業のあとの短いシフトになる。'), ...rows, status,
      ...DAYS.filter(({ day }) => picked.has(day)).map(({ day }) => node('p', CONSEQUENCES[day])), decide);
    root.querySelector<HTMLElement>(focusDay ? `[data-shift-day="${focusDay}"]` : 'button')?.focus({ preventScroll: true });
  }

  container.replaceChildren(root);
  draw();
  return true;
}
