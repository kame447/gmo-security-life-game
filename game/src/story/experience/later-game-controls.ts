import { LATER_GAME_PURCHASE_LINES } from '../../data/later-game';
import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { LATER_CHILD_GAME_ID, LATER_NEPHEW_GAME_ID } from './later-game';
import './later-game-controls.css';

/** 設定の結果 → 既存の選択ID（新規の保存ID、旧セーブのID の順）。採点・保存形式は選択肢の定義に従う。 */
const OUTCOMES = {
  [LATER_CHILD_GAME_ID]: { kept: ['pause-device', 'scold'], changed: ['configure-approval', 'rules'] },
  [LATER_NEPHEW_GAME_ID]: { kept: ['leave-card', 'pay'], changed: ['remove-card', 'settings'] },
} as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pick(pending: PendingLifeChoice, ids: readonly string[]): string | undefined {
  return ids.find(id => pending.event.choices?.some(choice => choice.id === id));
}

/** 端末の保護者設定を実際に切り替えて保存する。履歴の確認は設定の前後どちらでもできる。 */
export const renderLaterGameChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  const outcome = OUTCOMES[pending.event.id as keyof typeof OUTCOMES];
  if (!outcome) return false;
  const kept = pick(pending, outcome.kept), changed = pick(pending, outcome.changed);
  if (!kept || !changed) return false;
  const nephew = pending.event.id === LATER_NEPHEW_GAME_ID;

  const root = el('section', 'later-device app-screen');
  root.setAttribute('aria-label', '端末の購入設定');
  const bar = el('header', 'later-device-bar');
  bar.append(el('span', 'later-device-app', '設定'), el('strong', '', nephew ? '譲ったスマホの購入管理' : '子ども用スマホの購入管理'));
  const body = el('div', 'later-device-body');

  const history = el('div', 'later-device-history');
  history.append(el('h3', '', '今月の購入（支払い済み）'));
  for (const line of LATER_GAME_PURCHASE_LINES) history.append(el('p', 'later-device-line', line));

  const status = el('p', 'later-device-status');
  status.setAttribute('role', 'status');
  const state = { approval: false, card: nephew };

  const rows = el('div', 'later-device-rows');
  const switches: HTMLButtonElement[] = [];
  const addSwitch = (name: string, on: string, off: string, get: () => boolean, set: (v: boolean) => void, key: string) => {
    const row = el('div', 'later-device-row');
    const label = el('span', 'later-device-label', name);
    const toggle = el('button', 'later-device-switch');
    toggle.type = 'button';
    toggle.dataset.setting = key;
    toggle.setAttribute('role', 'switch');
    const sync = () => { toggle.setAttribute('aria-checked', String(get())); toggle.textContent = get() ? on : off; };
    sync();
    toggle.addEventListener('click', () => { set(!get()); sync(); update(); });
    switches.push(toggle);
    row.append(label, toggle);
    rows.append(row);
  };
  addSwitch('購入前の保護者の承認', 'オン', 'オフ', () => state.approval, v => { state.approval = v; }, 'approval');
  if (nephew) addSwitch('この端末に登録中のカード（自分名義）', '登録あり', '登録なし（外す）', () => state.card, v => { state.card = v; }, 'card');

  const save = el('button', 'later-device-save');
  save.type = 'button';
  const dirty = () => state.approval || (nephew && !state.card);
  const complete = () => !nephew || (state.approval === !state.card);
  const update = () => {
    const parts = [state.approval ? '購入のたびに、保護者の端末に承認の確認が届きます。' : '購入は、確認なしで完了します。'];
    if (nephew) parts.push(state.card ? '端末には自分のカードが残っています。' : '端末から自分のカードが外れます。');
    status.textContent = parts.join('');
    save.textContent = dirty() ? 'この設定を保存する' : (nephew ? '設定は変えず、次から連絡してもらう' : '設定は変えず、端末を預かる');
  };
  update();
  save.addEventListener('click', () => {
    if (!complete()) { status.textContent = '承認だけ、またはカードだけでは、甥のスマホからまだ購入できます。両方そろえるか、今回は変えずに甥と話しましょう。'; return; }
    choose(dirty() ? changed : kept);
  });

  const actions = el('div', 'later-device-actions');
  actions.append(save);
  if (pick(pending, ['review'])) {
    const review = el('button', 'later-device-back', '購入履歴をもう一度確かめる');
    review.type = 'button';
    review.dataset.choiceId = 'review';
    review.addEventListener('click', () => choose('review'));
    actions.append(review);
  }
  body.append(history, rows, status, actions);
  root.append(bar, body);
  container.replaceChildren(root);
  return true;
};
