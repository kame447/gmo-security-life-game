import type { PendingLifeChoice } from '../../events/director';
import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { WORK_TIMELINE } from './work-timeline';
import './work-account-controls.css';

/** ゲーム内の架空の私用パスワード。ブラウザの自動入力として最初から入っている。 */
export const WORK_PRIVATE_PASSWORD = 'hiyoko2020';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 会社用アカウントの初期設定。パスワードを自分で入力し、追加の認証を設定して保存する。
 * 専用のパスワード＋追加の認証 → unique、私用と同じ＋後回し → reuse。ほかの組み合わせは保存しない。
 */
export const renderWorkAccountChoiceContent: RenderLifeChoiceContent = (container, pending: PendingLifeChoice, choose) => {
  if (pending.event.id !== WORK_TIMELINE.accountSetup) return false;
  const ids = new Set((pending.event.choices ?? []).map(choice => choice.id));
  if (!ids.has('unique') || !ids.has('reuse')) return false;

  const root = el('section', 'work-account app-screen');
  root.setAttribute('aria-label', '設定：会社用アカウントの初期設定');
  const bar = el('header', 'work-account-bar');
  bar.append(el('span', 'work-account-app', '設定'), el('strong', '', '会社用アカウントの初期設定'));
  const body = el('div', 'work-account-body');
  body.append(el('p', 'work-account-line', '初期パスワードを変更し、この部署の業務システムを使う準備をします。'),
    el('p', 'work-account-line', `メモ：私用の「PicDays」では「${WORK_PRIVATE_PASSWORD}」を使っている。`),
    el('p', 'work-account-line', '入力欄には、ブラウザが覚えていた私用と同じパスワードが、すでに自動で入っています。会社用に、そのまま使うか、新しく作るかを選びます。'));

  // 実際のパスワードを入力させないため、ゲーム内の架空の候補から選ぶ。入力欄は置かない。
  const candidates = [
    { id: 'private', label: `私用と同じ「${WORK_PRIVATE_PASSWORD}」（自動入力・使い回し）`, shared: true },
    { id: 'new-a', label: '新しく作った「みかん-ちゃいろ-4821」', shared: false },
    { id: 'new-b', label: '新しく作った「かわせみ-7305-あさ」', shared: false },
  ] as const;
  let selected: (typeof candidates)[number] = candidates[0];
  const field = el('div', 'work-account-field');
  field.setAttribute('role', 'radiogroup');
  field.setAttribute('aria-label', '新しいパスワード');
  field.append(el('span', '', '新しいパスワード（ゲーム内の候補から選ぶ）'));
  const options = candidates.map(candidate => {
    const option = el('button', 'work-account-option', candidate.label);
    option.type = 'button';
    option.dataset.password = candidate.id;
    option.setAttribute('role', 'radio');
    option.addEventListener('click', () => { selected = candidate; update(); });
    field.append(option);
    return option;
  });
  const passwordNote = el('p', 'work-account-note');

  const mfaRow = el('div', 'work-account-row');
  const mfaToggle = el('button', 'work-account-switch');
  mfaToggle.type = 'button';
  mfaToggle.dataset.setting = 'mfa';
  mfaToggle.setAttribute('role', 'switch');
  mfaRow.append(el('span', 'work-account-label', '追加の認証（会社指定の認証アプリ）'), mfaToggle);
  const mfaNote = el('p', 'work-account-note');

  const status = el('p', 'work-account-status');
  status.setAttribute('role', 'status');
  const save = el('button', 'work-account-save');
  save.type = 'button';
  let mfa = false;

  const outcome = (): 'unique' | 'reuse' | undefined => {
    const shared = selected.shared;
    if (!shared && mfa) return 'unique';
    if (shared && !mfa) return 'reuse';
    return undefined;
  };
  const update = () => {
    const shared = selected.shared;
    for (const option of options) option.setAttribute('aria-checked', String(option.dataset.password === selected.id));
    passwordNote.textContent = shared
      ? '注意：このパスワードは、私用の「PicDays」でも使われています。どちらかが漏れると、もう一方でも不正にログインされるおそれがあります。'
      : 'このパスワードは、ほかのサービスでは使われていません。';
    mfaToggle.setAttribute('aria-checked', String(mfa));
    mfaToggle.textContent = mfa ? 'オン' : 'オフ';
    mfaNote.textContent = mfa
      ? 'ログインのたびに、認証アプリの確認コードも求められます。スマホを失くしたときは、社内の窓口で復旧します。'
      : '今は設定せず、あとから設定画面でオンにできます。';
    const kind = outcome();
    save.textContent = '保存する';
    if (kind) save.dataset.choiceId = kind; else delete save.dataset.choiceId;
    status.textContent = '';
  };
  mfaToggle.addEventListener('click', () => { mfa = !mfa; update(); });
  save.addEventListener('click', () => {
    const kind = outcome();
    if (!kind) {
      status.textContent = '専用のパスワードと追加の認証は、あわせて設定します。両方を設定するか、今回は私用と同じパスワードのまま保存します。';
      return;
    }
    choose(kind);
  });
  update();

  body.append(field, passwordNote, mfaRow, mfaNote, status, save);
  root.append(bar, body);
  container.replaceChildren(root);
  return true;
};
