import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { JH_ACCOUNT_ID } from './jh-account';
import './jh-account-controls.css';

type Route = 'reuse' | 'unique';
export const renderAccountChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  if (pending.event.id === 'story.jh.app-permission') return renderPermissionSettings(container, choose);
  if (pending.event.id !== JH_ACCOUNT_ID) return false;
  const root = document.createElement('section'); root.className = 'jh-account-form';
  const paragraph = (text: string) => { const p = document.createElement('p'); p.textContent = text; return p; };
  const title = document.createElement('h3'); title.textContent = 'GAME STATION / 新規登録';
  const notice = paragraph('ゲーム内の架空アカウントです。実際のパスワードは入力しないでください。');
  const user = paragraph('ユーザー名：プレイヤー');
  const label = document.createElement('label'); label.textContent = 'パスワード（8文字以上・練習用）';
  const field = document.createElement('input'); field.type = 'password'; field.readOnly = true;
  field.autocomplete = 'off'; field.placeholder = '下の方法から設定'; label.append(field);
  const options = document.createElement('div'); options.className = 'jh-account-options';
  const status = paragraph('登録方法を選んでください。'); status.setAttribute('role', 'status');
  const submit = document.createElement('button'); submit.type = 'button'; submit.textContent = '登録して対戦部屋へ'; submit.disabled = true;
  let selected: Route | undefined; let committed = false;
  const buttons = (['reuse', 'unique'] as const).map(route => {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.accountPreset = route;
    button.textContent = route === 'reuse' ? '通販で使った8桁を入力' : '端末で新しい文字列を作成・保存';
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      if (committed) return;
      selected = route;
      // Fictional fixed training examples only; never accept or persist a real password.
      field.value = route === 'reuse' ? '20000101' : 'R7m!d2Q9v#4x';
      status.textContent = route === 'reuse' ? '通販と同じ文字列を入力しました。' : 'このゲーム専用の文字列を端末に保存する設定です。';
      for (const option of buttons) option.setAttribute('aria-pressed', String(option.dataset.accountPreset === route));
      submit.disabled = false; submit.dataset.choiceId = route;
    });
    options.append(button); return button;
  });
  submit.addEventListener('click', () => {
    if (!selected || committed) return;
    committed = true; field.value = ''; choose(selected);
  });
  root.append(title, notice, user, label, options, status, submit);
  container.replaceChildren(root); return true;
};


// The simulated app offers bundled optional permissions. No real browser/device permission is requested.
function renderPermissionSettings(container: HTMLElement, choose: (id: string) => void): boolean {
  const root = document.createElement('section'); root.className = 'jh-account-form jh-permission-form';
  const text = (tag: 'h3' | 'p', value: string) => { const node = document.createElement(tag); node.textContent = value; return node; };
  const button = (label: string) => { const node = document.createElement('button'); node.type = 'button'; node.textContent = label; return node; };
  const features = document.createElement('div'); features.className = 'jh-permission-details';
  const rows = [ ['連絡先', '友達の招待先を探すため'], ['SMS', '招待メッセージを送るため'], ['位置情報（常時）', '地域ランキングに参加するため'] ];
  const states = rows.map(([permission, purpose]) => {
    const row = document.createElement('div'); row.className = 'jh-permission-row';
    const status = text('p', '未設定');
    row.append(text('p', `${permission}：${purpose}`), status); features.append(row); return status;
  });
  const options = document.createElement('div'); options.className = 'jh-account-options';
  const status = text('p', '遊び方を選ぶと、要求されるアクセスが変わります。'); status.setAttribute('role', 'status');
  const submit = button('この設定で始める'); submit.disabled = true;
  let selected: 'allow' | 'deny' | undefined; let committed = false;
  const modes = (['allow', 'deny'] as const).map(mode => {
    const b = button(mode === 'allow' ? '友達招待・地域ランキングを有効にする' : '追加機能は後で設定する（一人用）');
    b.dataset.permissionMode = mode; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      if (committed) return;
      selected = mode;
      for (const option of modes) option.setAttribute('aria-pressed', String(option.dataset.permissionMode === mode));
      for (const state of states) state.textContent = mode === 'allow' ? '許可する' : '許可しない';
      status.textContent = mode === 'allow' ? '追加機能の3つのアクセスを一括で許可します。' : '基本パズルは3つのアクセスなしで遊べます。';
      submit.disabled = false; submit.dataset.choiceId = mode;
    });
    options.append(b); return b;
  });
  const preview = button('基本パズルを試す'); preview.dataset.permissionPreview = '';
  const puzzle = document.createElement('div'); puzzle.dataset.permissionPuzzle = ''; puzzle.hidden = true;
  const puzzleStatus = text('p', '数字を1から順にタップしよう。'); puzzleStatus.setAttribute('role', 'status');
  const tiles = document.createElement('div'); tiles.className = 'jh-permission-tiles';
  let next = 1;
  for (const value of [3, 1, 2]) {
    const tile = button(String(value)); tile.dataset.permissionTile = String(value);
    tile.addEventListener('click', () => {
      if (value !== next) { puzzleStatus.textContent = `${next}から順に選ぼう。`; return; }
      tile.disabled = true; next++;
      puzzleStatus.textContent = next === 4 ? 'クリア！ 基本パズルは追加機能なしでも遊べます。' : `次は${next}。`;
    }); tiles.append(tile);
  }
  puzzle.append(puzzleStatus, tiles);
  preview.addEventListener('click', () => { puzzle.hidden = !puzzle.hidden; preview.textContent = puzzle.hidden ? '基本パズルを試す' : 'パズルを閉じる'; });
  submit.addEventListener('click', () => { if (selected && !committed) { committed = true; choose(selected); } });
  root.append(text('h3', 'クラスパズル / 初回設定'), text('p', '参加コードは受け取り済み。基本パズルと追加機能を選べます。'), features, options, status, preview, puzzle, submit);
  container.replaceChildren(root); return true;
}
