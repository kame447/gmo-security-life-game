import type { PhoneModel } from '../phone/model';
import { PIN_PREFIXES, PIN_SUFFIXES } from '../phone/screen-pin';
import './phone-screen-pin.css';

export function renderPhoneScreenPin(model: PhoneModel, mode: 'setup' | 'unlock', onDone: () => void): HTMLElement {
  const root = document.createElement('section'); root.className = 'phone-pin-card'; root.dataset.phonePin = mode;
  const text = (tag: 'h3' | 'p', value: string) => { const node = document.createElement(tag); node.textContent = value; return node; };
  const button = (value: string) => { const node = document.createElement('button'); node.type = 'button'; node.textContent = value; return node; };
  const setup = mode === 'setup';
  const status = text('p', '前半と後半を一つずつ選んでください。'); status.setAttribute('role', 'status');
  const preview = text('p', '– – – –'); preview.className = 'phone-pin-preview';
  const submit = button(setup ? '設定する' : 'ロックを解除'); submit.dataset.pinSubmit = ''; submit.disabled = true;
  const selected = [-1, -1];
  function update() {
    preview.textContent = selected.map((index, part) => index < 0 ? '– –' : setup ? (part ? PIN_SUFFIXES : PIN_PREFIXES)[index] : '● ●').join(' ');
    submit.disabled = selected.includes(-1);
    status.textContent = submit.disabled ? '前半と後半を一つずつ選んでください。' : setup ? 'この番号で設定できます。' : '解除できます。';
  }
  root.append(text('h3', setup ? '画面ロックの設定' : '画面ロック'),
    text('p', setup ? 'ゲーム内の暗証番号を作ります。実際の暗証番号は使いません。' : '設定したゲーム内の暗証番号を選んでください。'), preview);
  for (const [part, values] of [PIN_PREFIXES, PIN_SUFFIXES].entries()) {
    const group = document.createElement('div'); group.className = 'phone-pin-options'; group.setAttribute('role', 'group');
    group.setAttribute('aria-label', part ? '後半2桁' : '前半2桁');
    root.append(text('p', part ? '後半2桁' : '前半2桁'));
    const choices = values.map((value, index) => {
      const choice = button(value); choice.dataset.pinPart = String(part); choice.dataset.pinIndex = String(index);
      choice.setAttribute('aria-pressed', 'false');
      choice.addEventListener('click', () => {
        selected[part] = index;
        for (const item of choices) item.setAttribute('aria-pressed', String(item === choice));
        update();
      }); group.append(choice); return choice;
    });
    root.append(group);
  }
  submit.addEventListener('click', () => {
    const id = `pin-${selected[0]}-${selected[1]}`;
    if (setup ? model.configureScreenPin(id) : model.unlockScreen(id)) onDone();
    else status.textContent = '番号が違います。もう一度選んでください。';
  });
  root.append(status, submit);
  if (setup && model.screenPinStatus === 'setup') {
    const later = button('あとで設定する'); later.dataset.pinLater = '';
    later.addEventListener('click', () => { model.deferScreenPin(); onDone(); }); root.append(later);
  }
  if (!setup) {
    const hint = button('ゲーム内の番号を確認'); hint.dataset.pinReminder = '';
    hint.addEventListener('click', () => { status.textContent = `練習用の番号：${model.screenPinReminder() ?? '未設定'}。もう一度選んでください。`; }); root.append(hint);
  }
  return root;
}
