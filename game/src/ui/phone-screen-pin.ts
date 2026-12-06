import type { PhoneModel } from '../phone/model';
import { encodeScreenPin } from '../phone/screen-pin';
import './phone-screen-pin.css';

export function renderPhoneScreenPin(model: PhoneModel, mode: 'setup' | 'unlock', onDone: () => void): HTMLElement {
  const root = document.createElement('section'); root.className = 'phone-pin-card'; root.dataset.phonePin = mode;
  const text = (tag: 'h3' | 'p', value: string) => { const node = document.createElement(tag); node.textContent = value; return node; };
  const button = (value: string) => { const node = document.createElement('button'); node.type = 'button'; node.textContent = value; return node; };
  const setup = mode === 'setup';
  let entry = '', first: string | undefined;
  const heading = text('h3', setup ? '暗証番号を設定' : '画面ロック');
  const status = text('p', setup ? '好きな4桁の数字を決めてください。' : '設定した4桁の番号を入力してください。');
  status.setAttribute('role', 'status');
  const preview = text('p', '○ ○ ○ ○'); preview.className = 'phone-pin-preview'; preview.setAttribute('aria-label', '0桁入力済み');
  const submit = button(setup ? '次へ' : 'ロックを解除'); submit.dataset.pinSubmit = ''; submit.disabled = true;
  function update(message?: string) {
    preview.textContent = Array.from({ length: 4 }, (_, i) => i < entry.length ? '●' : '○').join(' ');
    preview.setAttribute('aria-label', `${entry.length}桁入力済み`);
    submit.disabled = entry.length !== 4;
    if (message) status.textContent = message;
  }
  root.append(heading);
  if (setup) root.append(text('p', 'スマホを開くときに使う番号です。普段使っている本物の番号は入力しないでください。'));
  root.append(preview);
  const keypad = document.createElement('div'); keypad.className = 'phone-pin-options'; keypad.setAttribute('role', 'group'); keypad.setAttribute('aria-label', '数字キー');
  for (const digit of '1234567890') {
    const key = button(digit); key.dataset.pinDigit = digit;
    key.addEventListener('click', () => { if (entry.length < 4) { entry += digit; update(); } }); keypad.append(key);
  }
  const erase = button('1桁消す'); erase.dataset.pinErase = '';
  erase.addEventListener('click', () => { entry = entry.slice(0, -1); update(); }); keypad.append(erase);
  submit.addEventListener('click', () => {
    if (entry.length !== 4) return;
    if (setup && first === undefined) {
      first = entry; entry = ''; heading.textContent = '暗証番号を確認';
      submit.textContent = '設定する'; update('確認のため、同じ番号をもう一度入力してください。'); return;
    }
    if (setup && entry !== first) {
      entry = ''; first = undefined; heading.textContent = '暗証番号を設定'; submit.textContent = '次へ';
      update('番号が一致しません。最初から入力してください。'); return;
    }
    const id = encodeScreenPin(entry); entry = ''; first = undefined;
    if (id && (setup ? model.configureScreenPin(id) : model.unlockScreen(id))) onDone();
    else update('番号が違います。もう一度入力してください。');
  });
  root.append(keypad, status, submit);
  if (setup && model.screenPinStatus === 'setup') {
    const later = button('あとで設定する'); later.dataset.pinLater = '';
    later.addEventListener('click', () => { model.deferScreenPin(); onDone(); }); root.append(later);
  }
  if (!setup) {
    const hint = button('お父さんに相談する'); hint.dataset.pinReminder = '';
    hint.addEventListener('click', () => { entry = ''; update(`お父さん「ゲームのスマホの暗証番号は ${model.screenPinReminder() ?? '未設定'} だったよ。実際の暗証番号は人に教えないようにね。」`); }); root.append(hint);
  }
  return root;
}
