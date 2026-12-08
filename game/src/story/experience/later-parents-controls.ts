import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { LATER_PARENTS_ID } from './later-parents';
import './later-parents-controls.css';

const OWNERS = [
  { id: 'me', label: '自分', note: '仕事の予定に合わせ、週末や夕方に行ける。' },
  { id: 'father', label: '父', note: '平日の昼は動ける。重い物は難しい。' },
  { id: 'community', label: '地域の支援', note: '窓口での相談と手続きが要る。費用は事前に確認する。' },
  { id: 'mother', label: '母が自分で続ける', note: '本人は続けたいが、足が弱ってきている。' },
] as const;
type Owner = (typeof OWNERS)[number]['id'];

const TASKS = [
  { id: 'shopping', label: '買い物', start: 'father' },
  { id: 'carrying', label: '重い荷物の運搬', start: 'me' },
  { id: 'night', label: '夜に困ったときの連絡', start: 'me' },
] as const satisfies readonly { id: string; label: string; start: Owner }[];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 母の暮らし方の分担表。困っていることごとに担当を決める。
 * 地域の支援が1つでも入れば community-support、入らなければ share-support と同じ結果。
 */
export const renderLaterParentsChoiceContent: RenderLifeChoiceContent = (container, pending: PendingLifeChoice, choose) => {
  if (pending.event.id !== LATER_PARENTS_ID) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('share-support') || !ids.has('community-support')) return false;

  const root = el('section', 'later-parents app-screen');
  root.setAttribute('aria-label', '母の暮らしの分担表');
  const bar = el('header', 'later-parents-bar');
  bar.append(el('span', 'later-parents-app', 'メモ'), el('strong', '', '母の暮らしの分担表'));
  const body = el('div', 'later-parents-body');
  body.append(el('p', 'later-parents-line', '母が困っていることごとに、誰が受け持つかを決めます。'));

  const assigned = new Map<string, Owner>(TASKS.map(task => [task.id, task.start]));
  const notes = new Map<string, HTMLElement>();
  const buttons = new Map<string, HTMLButtonElement>();
  const save = el('button', 'later-parents-save');
  save.type = 'button';
  save.textContent = 'この分担で決める';
  const summary = el('p', 'later-parents-summary');
  summary.setAttribute('role', 'status');

  const update = () => {
    for (const task of TASKS) {
      const owner = OWNERS.find(item => item.id === assigned.get(task.id))!;
      notes.get(task.id)!.textContent = owner.note;
      for (const candidate of OWNERS) buttons.get(`${task.id}:${candidate.id}`)!.setAttribute('aria-checked', String(candidate.id === owner.id));
    }
    const community = TASKS.filter(task => assigned.get(task.id) === 'community').length;
    summary.textContent = community
      ? `地域の支援を使うのは ${community} 件。窓口へ相談に行く日を決めます。`
      : '家族と母で受け持ちます。負担が増えたら、見直す日を決めます。';
    save.dataset.choiceId = community ? 'community-support' : 'share-support';
  };

  for (const task of TASKS) {
    const group = el('div', 'later-parents-task');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', task.label);
    group.append(el('strong', 'later-parents-task-label', task.label));
    const options = el('div', 'later-parents-options');
    for (const owner of OWNERS) {
      const option = el('button', 'later-parents-option', owner.label);
      option.type = 'button';
      option.dataset.task = task.id;
      option.dataset.owner = owner.id;
      option.setAttribute('role', 'radio');
      option.addEventListener('click', () => { assigned.set(task.id, owner.id); update(); });
      buttons.set(`${task.id}:${owner.id}`, option);
      options.append(option);
    }
    const note = el('p', 'later-parents-note');
    notes.set(task.id, note);
    group.append(options, note);
    body.append(group);
  }
  save.addEventListener('click', () => { const id = save.dataset.choiceId; if (id) choose(id); });
  update();
  body.append(summary, save);
  root.append(bar, body);
  container.replaceChildren(root);
  return true;
};
