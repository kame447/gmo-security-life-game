import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import type { PuzzlePermissionChoice } from '../../phone/puzzle-permissions';
import { renderJuniorHighBikeCheck } from './jh-father-controls';
import './jh-account-controls.css';

export const renderAccountChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  if (pending.event.id === 'story.jh.app-permission') return renderPermissionSettings(container, choose);
  if (renderJuniorHighBikeCheck(container, pending, choose)) return true;
  return false;
};

// The simulated app offers bundled optional permissions. No real browser/device permission is requested.
export function renderPermissionSettings(container: HTMLElement, choose: (id: PuzzlePermissionChoice) => void,
  app?: { current?: PuzzlePermissionChoice }): boolean {
  const root = document.createElement('section'); root.className = 'jh-account-form jh-permission-form';
  const text = (tag: 'h3' | 'p', value: string) => { const node = document.createElement(tag); node.textContent = value; return node; };
  const button = (label: string) => { const node = document.createElement('button'); node.type = 'button'; node.textContent = label; return node; };
  const features = document.createElement('div'); features.className = 'jh-permission-details';
  const rows = [ ['連絡先', '友達の招待先を探すため'], ['SMS', '招待メッセージを送るため'], ['位置情報（常時）', '地域ランキングに参加するため'] ];
  const states = rows.map(([permission, purpose]) => {
    const row = document.createElement('div'); row.className = 'jh-permission-row';
    const status = text('p', app?.current === 'allow' ? '許可済み' : app?.current === 'deny' ? '未許可' : '未設定');
    row.append(text('p', `${permission}：${purpose}`), status); features.append(row); return status;
  });
  const options = document.createElement('div'); options.className = 'jh-account-options';
  const status = text('p', '遊び方を選ぶと、要求されるアクセスが変わります。'); status.setAttribute('role', 'status');
  const submit = button(app ? 'この権限設定を保存' : 'この設定で始める'); submit.disabled = true;
  let selected: 'allow' | 'deny' | undefined; let committed = false;
  const modes = (['allow', 'deny'] as const).map(mode => {
    const label = app ? (mode === 'allow' ? '追加機能の権限を許可する' : '追加機能の権限を許可しない')
      : (mode === 'allow' ? '友達招待・地域ランキングを有効にする' : '追加機能は後で設定する（一人用）');
    const b = button(label);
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
  root.append(text('h3', app ? '追加機能の権限' : 'メモリンク / 初回設定'),
    text('p', app ? '追加機能が使う情報を確認できます。' : '参加コードは受け取り済み。基本パズルと追加機能を選べます。'),
    features, options, status, preview, puzzle, submit);
  container.replaceChildren(root); return true;
}
