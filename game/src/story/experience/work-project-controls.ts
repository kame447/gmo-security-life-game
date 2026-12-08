import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { WORK_TIMELINE } from './work-timeline';
import './work-project-controls.css';

const BUDGET_HOURS = 6;
const TASK_HOURS = 2;

const TASKS = [
  { id: 'progress', kind: 'adjust', label: '各担当に進み具合を聞く', note: '3人のうち、誰の作業がどこまで進んでいるかが分かる。', later: '遅れが早めに分かり、店舗への連絡を前倒しできる。' },
  { id: 'deadline', kind: 'adjust', label: '遅れそうな分の納期を相談する', note: '遅れそうな店舗の納品日を、先方と話し合える。', later: '変更した納期を、先方と合意した形で残せる。' },
  { id: 'window', kind: 'adjust', label: '店舗ごとの受け取り時間を確かめる', note: '同じ日に届ける店舗の、受け取れる時間帯がそろう。', later: '当日の配送順を、受け取り時間に合わせて組める。' },
  { id: 'sheets', kind: 'records', label: '店舗ごとの納品資料をまとめる', note: '店舗ごとの数量と届け先が、1枚で見られる。', later: '納品当日、店舗ごとの確認が早く済む。' },
  { id: 'changes', kind: 'records', label: '変更した箇所の一覧を作る', note: '注文の変更が、誰でも見直せる形で残る。', later: '後から数量を聞かれても、変更の経緯をすぐ示せる。' },
  { id: 'checklist', kind: 'records', label: '引き継ぎ用の確認表を作る', note: '担当が代わっても、同じ手順で確認できる。', later: '次の案件や後輩への引き継ぎで、同じ確認表を使い回せる。' },
] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * チーム案件の今週の作業計画。持ち時間6時間で、調整系と資料系から3件（1件2時間）を選ぶ。
 * 調整系が2件以上なら schedule、そうでなければ records と同じ結果。
 */
export const renderWorkProjectChoiceContent: RenderLifeChoiceContent = (container, pending: PendingLifeChoice, choose) => {
  if (pending.event.id !== WORK_TIMELINE.project) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('schedule') || !ids.has('records')) return false;

  const root = el('section', 'work-project app-screen');
  root.setAttribute('aria-label', 'チーム案件の今週の作業計画');
  const bar = el('header', 'work-project-bar');
  bar.append(el('span', 'work-project-app', '書類'), el('strong', '', '今週の作業計画'));
  const body = el('div', 'work-project-body');
  body.append(el('p', 'work-project-line', `複数の店舗へ同じ日に届ける案件。今週の持ち時間は${BUDGET_HOURS}時間で、1件${TASK_HOURS}時間かかります。`));

  const picked = new Set<string>();
  const buttons = new Map<string, HTMLButtonElement>();
  const list = el('div', 'work-project-list');
  const outlook = el('ul', 'work-project-outlook');
  outlook.setAttribute('aria-label', 'この計画のあと');
  const status = el('p', 'work-project-status');
  status.setAttribute('role', 'status');
  const save = el('button', 'work-project-save');
  save.type = 'button';
  save.textContent = 'この計画で進める';
  const limit = BUDGET_HOURS / TASK_HOURS;

  const update = () => {
    for (const task of TASKS) buttons.get(task.id)!.setAttribute('aria-checked', String(picked.has(task.id)));
    const used = picked.size * TASK_HOURS;
    const adjust = TASKS.filter(task => task.kind === 'adjust' && picked.has(task.id)).length;
    status.textContent = `使う時間：${used}／${BUDGET_HOURS}時間（調整 ${adjust}件・資料 ${picked.size - adjust}件）`;
    outlook.replaceChildren(...TASKS.filter(task => picked.has(task.id)).map(task => el('li', '', `${task.label}：${task.later}`)));
    save.disabled = picked.size !== limit;
    if (picked.size === limit) save.dataset.choiceId = adjust >= 2 ? 'schedule' : 'records';
    else delete save.dataset.choiceId;
  };
  for (const kind of ['adjust', 'records'] as const) {
    list.append(el('h3', 'work-project-heading', kind === 'adjust' ? '調整' : '資料'));
    for (const task of TASKS.filter(item => item.kind === kind)) {
      const option = el('button', 'work-project-option');
      option.type = 'button';
      option.dataset.task = task.id;
      option.setAttribute('role', 'checkbox');
      option.append(el('strong', '', task.label), el('span', 'work-project-note', task.note));
      option.addEventListener('click', () => {
        if (picked.has(task.id)) picked.delete(task.id);
        else if (picked.size < limit) picked.add(task.id);
        update();
      });
      buttons.set(task.id, option);
      list.append(option);
    }
  }
  save.addEventListener('click', () => { const id = save.dataset.choiceId; if (id) choose(id); });
  update();
  body.append(list, status, outlook, save);
  root.append(bar, body);
  container.replaceChildren(root);
  return true;
};
