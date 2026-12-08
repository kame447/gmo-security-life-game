import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { WORK_TIMELINE } from './work-timeline';
import './work-payday-controls.css';

const UNIT_YEN = 10_000;
const TOTAL_UNITS = 10;
const yen = (units: number) => `${(units * UNIT_YEN).toLocaleString('ja-JP')}円`;

const CATEGORIES = [
  { id: 'saving', label: '貯金', start: 5 },
  { id: 'hobby', label: '趣味・楽しみ', start: 3 },
  { id: 'people', label: '人と会う', start: 2 },
] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 給与日の予算。明細を見て、残りの10万円を1万円単位で配分する。
 * 貯金が半分以上なら save、それ未満なら balance と同じ結果（どちらも所持金は +100,000円）。
 */
export const renderWorkPaydayChoiceContent: RenderLifeChoiceContent = (container, pending: PendingLifeChoice, choose) => {
  if (pending.event.id !== WORK_TIMELINE.payday) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('save') || !ids.has('balance')) return false;

  const root = el('section', 'work-payday app-screen');
  root.setAttribute('aria-label', '書類：給与明細と今月の予算');
  const bar = el('header', 'work-payday-bar');
  bar.append(el('span', 'work-payday-app', '書類'), el('strong', '', '給与明細と今月の予算'));
  const body = el('div', 'work-payday-body');
  body.append(el('p', 'work-payday-line', '今月の給与から生活費を取り分け、残りの使い方を考えます。'));
  const table = el('table', 'work-payday-table');
  const rows = [['手取り給与', '200,000円'], ['住居・食費などの生活費', '−100,000円'], ['今回、所持金に加わる残り', '100,000円']];
  const tbody = el('tbody', '');
  for (const [name, value] of rows) {
    const row = el('tr', '');
    const head = el('th', 'work-payday-cell', name);
    head.scope = 'row';
    row.append(head, el('td', 'work-payday-cell', value));
    tbody.append(row);
  }
  table.append(tbody);
  body.append(table, el('p', 'work-payday-line', '残りの10万円を、1万円単位で配分します。'));

  const amounts = new Map<string, number>(CATEGORIES.map(category => [category.id, category.start]));
  const list = el('div', 'work-payday-list');
  const outlook = el('ul', 'work-payday-outlook');
  outlook.setAttribute('aria-label', '来月の予定');
  const status = el('p', 'work-payday-status');
  status.setAttribute('role', 'status');
  const save = el('button', 'work-payday-save');
  save.type = 'button';
  const values = new Map<string, HTMLElement>();
  const used = () => [...amounts.values()].reduce((sum, value) => sum + value, 0);

  const update = () => {
    for (const category of CATEGORIES) values.get(category.id)!.textContent = yen(amounts.get(category.id)!);
    const saving = amounts.get('saving')!, hobby = amounts.get('hobby')!, people = amounts.get('people')!;
    outlook.replaceChildren(
      el('li', '', `貯金：口座に ${yen(saving)} が残る`),
      el('li', '', hobby ? `趣味・楽しみ：${hobby}回分（1回 ${yen(1)}）` : '趣味・楽しみ：今月は使わない'),
      el('li', '', people ? `人と会う：${people}回分（1回 ${yen(1)}）` : '人と会う：今月は予算を取らない'));
    const left = TOTAL_UNITS - used();
    status.textContent = left > 0 ? `まだ配分していない分：${yen(left)}` : '残りは、すべて配分しました。';
    save.textContent = 'この配分で決める';
    save.disabled = left !== 0;
    if (left === 0) save.dataset.choiceId = amounts.get('saving')! >= TOTAL_UNITS / 2 ? 'save' : 'balance';
    else delete save.dataset.choiceId;
  };
  for (const category of CATEGORIES) {
    const row = el('div', 'work-payday-row');
    const less = el('button', 'work-payday-step', '−');
    less.type = 'button';
    less.dataset.category = category.id;
    less.dataset.step = 'less';
    less.setAttribute('aria-label', `${category.label}を1万円減らす`);
    const more = el('button', 'work-payday-step', '＋');
    more.type = 'button';
    more.dataset.category = category.id;
    more.dataset.step = 'more';
    more.setAttribute('aria-label', `${category.label}を1万円増やす`);
    const value = el('span', 'work-payday-value');
    values.set(category.id, value);
    less.addEventListener('click', () => { const now = amounts.get(category.id)!; if (now > 0) { amounts.set(category.id, now - 1); update(); } });
    more.addEventListener('click', () => { if (used() < TOTAL_UNITS) { amounts.set(category.id, amounts.get(category.id)! + 1); update(); } });
    row.append(el('span', 'work-payday-label', category.label), less, value, more);
    list.append(row);
  }
  save.addEventListener('click', () => {
    const id = save.dataset.choiceId;
    if (id) choose(id);
  });
  update();

  body.append(list, outlook, status, save);
  root.append(bar, body);
  container.replaceChildren(root);
  return true;
};
