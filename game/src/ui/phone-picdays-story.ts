import type { PhoneModel } from '../phone/model';
import type { PicDaysProfile } from '../phone/picdays-story';
import { HS_TRIP_THREAD } from '../data/hs-phone';
import { renderTripPhoto } from './event-evidence-view';

export interface PicDaysStoryScene {
  profile?: boolean;
  festival?: boolean;
  trip?: 'current' | 'visible';
  dm?: 'pending' | 'ignore' | 'consult';
  respond?: (choice: 'ignore' | 'consult') => boolean;
}
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag); node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
function button(label: string, click: () => void, cls = 'social-button'): HTMLButtonElement {
  const node = el('button', cls, label); node.type = 'button'; node.addEventListener('click', click); return node;
}
const fields = [['birthday', '誕生日', '4月12日'], ['pet', 'ペットの名前', 'コムギ'], ['school', '出身中学', '本町中学校']] as const;
export function renderPicDaysProfileSummary(model: PhoneModel): HTMLElement {
  const info = el('div', 'social-muted');
  const profile = model.installedAppState.picDaysProfile;
  if (!profile) { info.textContent = 'プロフィール未設定'; return info; }
  info.append(el('p', '', 'ひかり · ' + (model.socialPrivacy.privateAccount || profile.audience === 'friends' ? '友達だけ' : '全員')));
  for (const [key, name, value] of fields) if (profile[key]) info.append(el('p', '', name + '：' + value));
  return info;
}
export function renderPicDaysProfileEditor(model: PhoneModel, saved: () => void, cancel: () => void): HTMLElement {
  const previous = model.installedAppState.picDaysProfile;
  const locked = model.socialPrivacy.privateAccount;
  const form = el('form', 'social-compose');
  form.dataset.picdaysProfileEditor = '';
  form.append(el('h2', '', 'プロフィールを編集'), el('p', '', 'ニックネーム：ひかり'),
    el('p', 'social-muted', 'ゲーム内の架空の情報です。プロフィールに載せる項目を選んでください。'));
  const inputs = {} as Record<typeof fields[number][0], HTMLInputElement>;
  for (const [key, name, value] of fields) {
    const row = el('label', 'evidence-checkbox', name + '：' + value);
    const check = el('input'); check.type = 'checkbox'; check.name = key; check.checked = previous?.[key] ?? false;
    inputs[key] = check; row.prepend(check); form.append(row);
  }
  const audience = el('select'); audience.id = 'picdays-profile-audience'; audience.dataset.picdaysProfileAudience = '';
  for (const [value, label] of [['public', '全員'], ['friends', '友達だけ']] as const) {
    const option = el('option', '', label); option.value = value;
    option.disabled = locked && value === 'public'; audience.append(option);
  }
  audience.value = locked ? 'friends' : previous?.audience ?? 'public';
  const label = el('label', 'settings-field', 'プロフィールの公開範囲'); label.append(audience);
  const note = el('p', 'social-muted', '非公開アカウントでは友達だけが閲覧できます。');
  const details = el('p', 'social-muted', 'パスワード再設定の質問：ペットの名前は？'); details.hidden = true;
  const settings = button('アカウント情報を確認', () => { details.hidden = !details.hidden; settings.setAttribute('aria-expanded', String(!details.hidden)); });
  settings.setAttribute('aria-expanded', 'false');
  const save = el('button', 'social-primary', 'プロフィールを保存'); save.type = 'submit'; save.dataset.picdaysProfileSave = '';
  const status = el('p', 'social-muted'); status.setAttribute('role', 'status');
  form.append(label, note, settings, details, status, save, button('キャンセル', cancel));
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (audience.value !== 'public' && audience.value !== 'friends') return;
    const profile: PicDaysProfile = { audience: audience.value, birthday: inputs.birthday.checked, pet: inputs.pet.checked, school: inputs.school.checked };
    if (model.savePicDaysProfile(profile)) saved();
    else status.textContent = '保存できませんでした。通信状況やログイン状態を確認してください。';
  });
  return form;
}

export function renderPicDaysTrip(model: PhoneModel, scene: PicDaysStoryScene): HTMLElement {
  const card = el('article', 'social-post'); card.dataset.picdaysTripPost = '';
  card.append(el('p', 'social-author', 'ハル · 修学旅行'), renderTripPhoto());
  if (scene.trip === 'current') card.append(button('ハルにトークで連絡する', () => {
    if (model.launch('messages')) model.openChatThread(HS_TRIP_THREAD);
  }));
  return card;
}
export function renderPicDaysInbox(scene: PicDaysStoryScene, close: () => void, refresh: () => void): HTMLElement {
  const view = el('section', 'social-compose'); view.dataset.picdaysInbox = '';
  view.append(button('‹ 戻る', close), el('h2', '', 'メッセージ'));
  if (!scene.dm) { view.append(el('p', 'social-muted', '新しいメッセージはありません。')); return view; }
  const card = el('article', 'social-post');
  card.append(el('h2', '', '知らないアカウント'), el('p', '', '文化祭の写真を見たよ。写り込んでいたものを手がかりに、このアカウントを見つけたよ。今度会えない？'));
  if (scene.dm === 'pending') {
    card.append(button('返信せず、様子を見る', () => { if (scene.respond?.('ignore')) refresh(); }),
      button('メッセージを残し、担任と家族に相談する', () => { if (scene.respond?.('consult')) refresh(); }));
  } else card.append(el('p', 'social-muted', scene.dm === 'consult' ? '投稿を削除し、このアカウントをブロック・報告しました。' : '返信していません。'));
  view.append(card); return view;
}
