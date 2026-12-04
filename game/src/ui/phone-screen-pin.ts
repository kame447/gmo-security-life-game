import type { PhoneModel } from '../phone/model';
import { pinDisplay, type ScreenPinId } from '../phone/screen-pin';
import './phone-screen-pin.css';

const practiceIds: ScreenPinId[] = Array.from({ length: 9 }, (_, i): ScreenPinId => `pin-${Math.floor(i / 3)}-${i % 3}`);

export function renderPhoneScreenPin(model: PhoneModel, mode: 'setup' | 'unlock', onDone: () => void): HTMLElement {
  const root = document.createElement('section'); root.className = 'phone-pin-card'; root.dataset.phonePin = mode;
  const text = (tag: 'h3' | 'p', value: string) => { const node = document.createElement(tag); node.textContent = value; return node; };
  const button = (value: string) => { const node = document.createElement('button'); node.type = 'button'; node.textContent = value; return node; };
  const setup = mode === 'setup';
  let practiceIndex = 0;
  let entry = '';
  const status = text('p', '4桁の数字を押してください。'); status.setAttribute('role', 'status');
  const preview = text('p', '○ ○ ○ ○'); preview.className = 'phone-pin-preview'; preview.setAttribute('aria-label', '0桁入力済み');
  const submit = button(setup ? '設定する' : 'ロックを解除'); submit.dataset.pinSubmit = ''; submit.disabled = true;
  const sample = text('p', pinDisplay(practiceIds[practiceIndex])); sample.className = 'phone-pin-sample'; sample.dataset.pinSample = '';
  function update(message = '4桁の数字を押してください。') {
    preview.textContent = Array.from({ length: 4 }, (_, i) => i < entry.length ? '●' : '○').join(' ');
    preview.setAttribute('aria-label', `${entry.length}桁入力済み`);
    submit.disabled = entry.length !== 4;
    status.textContent = message;
  }
  root.append(text('h3', setup ? 'スマホの暗証番号を決めよう' : '画面ロック'),
    text('p', setup ? 'ほかの人が勝手にスマホを開かないように、4桁の番号を設定します。' : 'スマホを開くために、設定した4桁の番号を入力してください。'));
  if (setup) {
    const next = button('別の練習用番号にする'); next.dataset.pinNext = '';
    next.addEventListener('click', () => {
      practiceIndex = (practiceIndex + 1) % practiceIds.length;
      sample.textContent = pinDisplay(practiceIds[practiceIndex]);
      entry = ''; update();
    });
    root.append(text('p', 'ゲーム用の番号を下の数字キーで入力してください。本物の暗証番号は使わないでください。'), sample, next);
  }
  root.append(preview);
  const keypad = document.createElement('div'); keypad.className = 'phone-pin-options'; keypad.setAttribute('role', 'group'); keypad.setAttribute('aria-label', '数字キー');
  for (const digit of '1234567890') {
    const key = button(digit); key.dataset.pinDigit = digit;
    key.addEventListener('click', () => { if (entry.length < 4) { entry += digit; update(); } });
    keypad.append(key);
  }
  const erase = button('1桁消す'); erase.dataset.pinErase = '';
  erase.addEventListener('click', () => { entry = entry.slice(0, -1); update(); });
  keypad.append(erase);
  submit.addEventListener('click', () => {
    if (entry.length !== 4) return;
    const id = practiceIds.find(candidate => pinDisplay(candidate) === entry);
    entry = '';
    if (id && (setup ? id === practiceIds[practiceIndex] && model.configureScreenPin(id) : model.unlockScreen(id))) onDone();
    else update(setup ? '表示されたゲーム用の番号と違います。もう一度入力してください。' : '番号が違います。もう一度入力してください。');
  });
  root.append(keypad, status, submit);
  if (setup && model.screenPinStatus === 'setup') {
    const later = button('あとで設定する'); later.dataset.pinLater = '';
    later.addEventListener('click', () => { model.deferScreenPin(); onDone(); }); root.append(later);
  }
  if (!setup) {
    const hint = button('ゲーム内の番号を確認'); hint.dataset.pinReminder = '';
    hint.addEventListener('click', () => { entry = ''; update(`練習用の番号：${model.screenPinReminder() ?? '未設定'}。もう一度入力してください。`); }); root.append(hint);
  }
  return root;
}
