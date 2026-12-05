import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { JH_CLUB_ID } from './jh-club';
import './jh-club-controls.css';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, content?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}
function button(label: string, run: () => void) {
  const node = el('button', label); node.type = 'button'; node.addEventListener('click', run); return node;
}

/** Trials are optional, reversible and never change the life state. Only submitting a route commits it. */
export const renderClubChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  if (pending.event.id !== JH_CLUB_ID) return false;
  const root = el('section'); root.className = 'club-visit';
  root.append(el('h3', '放課後の活動体験'));
  const tabs = el('div'); tabs.className = 'club-tabs';
  const workspace = el('div'); workspace.className = 'club-workspace';
  const status = el('p', '気になる活動を試してみよう。'); status.setAttribute('role', 'status');
  const results = new Set<string>();
  let current: 'sports' | 'culture' | 'none' = 'sports';
  let passes = 0; let last = '自分';
  let motif = ''; let ink = '';
  let committed = false;
  const labels = { sports: '運動部', culture: '文化部', none: '部活なし' } as const;
  const tabButtons = Object.entries(labels).map(([id, label]) => {
    const b = button(label, () => { current = id as typeof current; render(); });
    b.dataset.clubTab = id; tabs.append(b); return b;
  });
  const submit = el('div'); submit.className = 'club-submit';
  for (const choice of pending.event.choices ?? []) {
    const label = choice.id === 'none' ? '部活に入らない' : `${choice.label}の入部届を出す`;
    const b = button(label, () => { if (!committed) { committed = true; choose(choice.id); } });
    b.className = 'life-choice-option'; b.dataset.choiceId = choice.id; submit.append(b);
  }
  function render() {
    for (const b of tabButtons) b.setAttribute('aria-pressed', String(b.dataset.clubTab === current));
    workspace.replaceChildren();
    if (current === 'sports') {
      workspace.append(el('p', 'パス練習：仲間にボールを回してみよう。'));
      const court = el('div'); court.className = 'club-court';
      for (const name of ['自分', '先輩', '同級生']) {
        const b = button(`${name}${last === name ? '（ボール）' : ''}`, () => {
          if (last === name) return; last = name; passes = Math.min(3, passes + 1);
          if (passes === 3) results.add('sports'); render();
        });
        b.dataset.clubPass = name; b.disabled = last === name; court.append(b);
      }
      workspace.append(court, el('p', `${passes}/3 パス　${passes === 3 ? '練習おつかれさま！' : '別の仲間へパスしよう。'}`),
        el('p', '体を動かし、仲間と練習する時間が増える。放課後の自由時間は少なくなる。'));
    } else if (current === 'culture') {
      workspace.append(el('p', '作品体験：展示用の小さなカードを作ろう。'));
      const options = el('div'); options.className = 'club-options';
      for (const shape of ['星', '葉', '波']) {
        const b = button(shape, () => { motif = shape; render(); });
        b.dataset.clubMotif = shape; b.setAttribute('aria-pressed', String(motif === shape)); options.append(b);
      }
      const colors = el('div'); colors.className = 'club-options';
      for (const color of ['青', '緑', '橙']) {
        const b = button(color, () => { ink = color; render(); });
        b.dataset.clubInk = color; b.setAttribute('aria-pressed', String(ink === color)); colors.append(b);
      }
      const preview = el('div', ({ 星: '★', 葉: '❧', 波: '≈' } as Record<string, string>)[motif] ?? '＋');
      preview.className = 'club-art'; preview.style.color = ({ 青: '#28619c', 緑: '#286442', 橙: '#9c4914' } as Record<string,string>)[ink] ?? '#555';
      preview.setAttribute('aria-label', `${ink || '色未選択'} ${motif || '模様未選択'}`);
      if (motif && ink) results.add('culture');
      workspace.append(options, colors, preview, el('p', '好きな作品を仲間と作る時間が増える。活動日には予定を合わせる必要がある。'));
    } else {
      workspace.append(el('p', '放課後は自分で予定を決められる。町を歩いたり、友達と遊んだり、家で好きなことをしたりできる。'),
        el('p', '部活で毎日活動する仲間はできないけれど、学校や町で交流する機会は残る。'));
    }
    status.textContent = results.size ? `体験済み：${[...results].map(id => labels[id as keyof typeof labels]).join('・')}。何度試しても入部はまだ確定しないよ。` : '活動を試さず決めることもできます。';
  }
  root.append(tabs, workspace, status, el('h4', '希望を提出する'), submit);
  container.replaceChildren(root); render(); return true;
};
