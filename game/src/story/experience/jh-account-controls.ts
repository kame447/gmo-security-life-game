import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { JH_ACCOUNT_ID } from './jh-account';
import './jh-account-controls.css';

type Route = 'reuse' | 'unique';
export const renderAccountChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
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
