import type { PhoneModel } from '../phone/model';
import { PICDAYS_NICKNAME_MAX, PICDAYS_SAFETY_ACTIONS, normalizePicDaysNickname, picDaysNickname, picDaysSafetyComplete, type PicDaysProfile, type PicDaysSafety, type PicDaysSafetyAction } from '../phone/picdays-story';
import { HS_TRIP_THREAD } from '../data/hs-phone';
import { renderTripAlbum, type TripAlbumState } from './event-evidence-view';

export interface PicDaysStoryScene {
  profile?: boolean;
  festival?: boolean;
  trip?: 'current' | 'visible';
  /** アルバムの公開状態（削除を頼んだ・友達だけにしてもらった・そのまま）。 */
  tripAlbum?: TripAlbumState;
  /** アルバムを開いたことを記録する。トークで相談の返信候補が出る。 */
  seeTrip?: () => void;
  dm?: 'pending' | 'ignore' | 'consult';
  respond?: (choice: 'ignore' | 'consult') => boolean;
  safety?: Readonly<PicDaysSafety>;
  takeSafetyAction?: (action: PicDaysSafetyAction) => boolean;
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
  info.append(el('p', '', picDaysNickname(profile) + ' · ' + (model.socialPrivacy.privateAccount || profile.audience === 'friends' ? '友達だけ' : '全員')));
  for (const [key, name, value] of fields) if (profile[key]) info.append(el('p', '', name + '：' + value));
  return info;
}
export function renderPicDaysProfileEditor(model: PhoneModel, saved: () => void, cancel: () => void): HTMLElement {
  const previous = model.installedAppState.picDaysProfile;
  const locked = model.socialPrivacy.privateAccount;
  const form = el('form', 'social-compose');
  form.dataset.picdaysProfileEditor = '';
  form.append(el('h2', '', 'プロフィールを編集'),
    el('p', 'social-muted', 'ゲーム内の架空の情報です。ニックネームは自由に付けられます。プロフィールに載せる項目を選んでください。'));
  const nickname = el('input'); nickname.type = 'text'; nickname.name = 'nickname'; nickname.id = 'picdays-profile-nickname';
  nickname.maxLength = PICDAYS_NICKNAME_MAX; nickname.required = true; nickname.autocomplete = 'off'; nickname.value = picDaysNickname(previous);
  nickname.dataset.picdaysProfileNickname = '';
  // 日本語入力と文字の編集を、ゲームのキー操作より先に受ける。
  nickname.addEventListener('keydown', event => event.stopPropagation());
  nickname.addEventListener('keyup', event => event.stopPropagation());
  const nicknameLabel = el('label', 'settings-field', 'ニックネーム（架空の名前）'); nicknameLabel.append(nickname); form.append(nicknameLabel);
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
    const name = normalizePicDaysNickname(nickname.value);
    if (!name) { status.textContent = `ニックネームは1〜${PICDAYS_NICKNAME_MAX}文字で入力してください。`; return; }
    const profile: PicDaysProfile = { nickname: name, audience: audience.value, birthday: inputs.birthday.checked, pet: inputs.pet.checked, school: inputs.school.checked };
    if (model.savePicDaysProfile(profile)) saved();
    else status.textContent = '保存できませんでした。通信状況やログイン状態を確認してください。';
  });
  return form;
}

export function renderPicDaysTrip(model: PhoneModel, scene: PicDaysStoryScene): HTMLElement {
  const card = el('article', 'social-post'); card.dataset.picdaysTripPost = '';
  card.append(renderTripAlbum(scene.tripAlbum));
  if (scene.trip === 'current') scene.seeTrip?.();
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
    const actions = el('div', 'picdays-safety-actions');
    const showSafety = () => {
      actions.replaceChildren();
      const completed = scene.safety?.completed ?? [];
      const labels: Record<PicDaysSafetyAction, string> = {
        'save-message': '相手・メッセージ・投稿の記録を保存する', consult: '保存した記録を担任と家族に見せる',
        'remove-photo': '自分の文化祭の投稿を削除する', block: 'このアカウントをブロックする', report: 'このメッセージをPicDaysに報告する',
      };
      const result: Record<PicDaysSafetyAction, string> = {
        'save-message': '相手のアカウントとメッセージを保存しました。投稿を消しても、この記録は残ります。',
        consult: '担任「返信や待ち合わせはせず、まず一緒に記録を確認しよう。家族にも話しておこう。」家族と担任が、これからの対応を一緒に確かめてくれた。',
        'remove-photo': '文化祭の投稿はプロフィールから削除しました。すでに保存された画像まで取り消せるわけではありません。',
        block: 'このアカウントからの新しいメッセージを受け取らない設定にしました。',
        report: 'このメッセージを運営へ報告しました。確認結果を待ち、また困った連絡が来たら一人で抱えず相談します。',
      };
      const list = el('ol', 'picdays-safety-progress');
      for (const id of PICDAYS_SAFETY_ACTIONS) list.append(el('li', completed.includes(id) ? 'is-done' : '',
        (completed.includes(id) ? '済 · ' : '') + labels[id]));
      actions.append(list);
      const latest = completed.at(-1);
      if (latest) actions.append(el('p', 'picdays-safety-result', result[latest]));
      if (picDaysSafetyComplete(scene.safety)) {
        actions.append(button('対応の記録を確認して閉じる', () => { if (scene.respond?.('consult')) refresh(); }, 'social-primary'));
      } else {
        const next = PICDAYS_SAFETY_ACTIONS[completed.length];
        const status = el('p', 'social-muted'); status.setAttribute('role', 'status');
        const take = button(labels[next], () => {
          if (scene.takeSafetyAction?.(next)) refresh();
          else status.textContent = '処理できませんでした。通信状況を確認して、もう一度試してください。';
        }, 'social-primary');
        take.dataset.picdaysSafetyAction = next;
        actions.append(take, status);
      }
    };
    if (scene.safety?.completed.length) showSafety();
    else actions.append(button('返信せず、様子を見る', () => { if (scene.respond?.('ignore')) refresh(); }),
      button('メッセージを残し、担任と家族に相談する', showSafety));
    card.append(actions);
  } else card.append(el('p', 'social-muted', scene.dm === 'consult'
    ? '記録を残して相談し、投稿の削除とブロック・報告を行いました。困ったときには、続けて周りの人に相談できます。'
    : '返信していません。相手に追加の情報を送る必要はありません。'));
  view.append(card); return view;
}
