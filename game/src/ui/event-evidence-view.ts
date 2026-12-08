import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../core/appearance';
import type { PendingLifeChoice } from '../events/director';
import { HS_TRIP_ID } from '../story/experience/hs-daily';
import { renderHighSchoolTrip } from '../story/experience/hs-trip-controls';
import { HS_FESTIVAL_PHOTO_ID, HS_SNS_PROFILE_ID, HS_TRIP_PHOTO_ID } from '../story/experience/hs-photo';
import { FESTIVAL_PHOTO_REGIONS, festivalPhotoChoice, profileChoice, type EvidenceScene, type FestivalPhotoRegion } from './event-evidence';
import type { PicDaysFestivalPhoto, FestivalPhotoVisibility } from '../phone/picdays-story';
import './event-evidence.css';

const WIDTH = 160;
const HEIGHT = 100;
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Based on the in-game photo illustrations in #115 (a72d3c9). */
function drawScene(ctx: CanvasRenderingContext2D, scene: EvidenceScene): void {
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  const lettering = (value: string, x: number, y: number, size: number, color: string) => {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
  };
  if (scene === 'inn-room') {
    rect('#463944', 0, 0, WIDTH, HEIGHT);
    rect('#9b7750', 0, 69, WIDTH, 31);
    for (const y of [74, 84, 94]) rect('#ad8e64', 0, y, WIDTH, 2);
    rect('#f0e2bd', 8, 8, 64, 24);
    rect('#895839', 8, 8, 64, 3);
    rect('#895839', 8, 29, 64, 3);
    lettering('旅館ひなた', 14, 20, 12, '#4a2a14');
    rect('#e8e4f2', 27, 57, 103, 32);
    rect('#c6bfdc', 28, 80, 102, 9);
    rect('#f2c9a0', 62, 54, 26, 24);
    rect('#3a2a22', 60, 50, 30, 10);
    rect('#3a2a22', 69, 66, 5, 2);
    rect('#3a2a22', 78, 66, 5, 2);
    rect('#d98b84', 72, 72, 8, 2);
    return;
  }
  rect('#9fd3f0', 0, 0, WIDTH, 62);
  rect('#7fae5a', 0, 62, WIDTH, 38);
  rect('#c9c3b0', 0, 77, WIDTH, 23);
  rect('#8a8f98', 84, 31, 8, 55);
  rect('#8a8f98', 146, 31, 8, 55);
  rect('#f4f1e6', 86, 10, 66, 24);
  rect('#4a5a78', 86, 10, 66, 3);
  lettering('みなと高校', 92, 24, 12, '#243050');
  rect('#293958', 49, 59, 38, 36);
  rect('#4c6190', 53, 61, 30, 22);
  rect('#f2c9a0', 59, 42, 18, 17);
  rect('#3a2a22', 57, 36, 22, 10);
  rect('#ffffff', 55, 64, 26, 11);
  lettering('2-B 青木', 56, 69.5, 6.8, '#243050');
  rect('#ffd36e', 6, 14, 32, 18);
  lettering('文化祭', 9, 23, 9, '#7a3a14');
}

function photoCanvas(scene: EvidenceScene, alt: string): HTMLCanvasElement {
  const canvas = element('canvas');
  const scale = 2;
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', alt);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    drawScene(ctx, scene);
  }
  return canvas;
}

export function renderTripPhoto(): HTMLElement {
  const post = element('figure', 'evidence-trip-post');
  post.append(photoCanvas('inn-room', '旅館の部屋で自分が眠っている。壁の看板には旅館ひなたと書いてある。'),
    element('figcaption', '', 'ハルがPicDaysのアルバムに投稿した写真（公開範囲：全体＝誰でも見られる）'));
  return post;
}

export function renderFestivalPhoto(choose: (choiceId: string, photo: PicDaysFestivalPhoto) => void,
  options?: { audience: FestivalPhotoVisibility; privateAccount: boolean }): HTMLElement {
  const form = element('form', options ? 'social-compose' : 'evidence-composer');
  form.setAttribute('aria-label', '文化祭の写真を投稿');
  const title = element('h2', '', options ? '文化祭の写真' : 'PicDays');
  const instruction = element('p', '', '隠したいところがあれば写真を押してください。もう一度押すと元に戻ります。');
  const frame = element('div', 'evidence-photo');
  const canvas = photoCanvas('school-gate', '文化祭の日、校門の前で撮った制服姿の写真。');
  const covered = new Set<FestivalPhotoRegion>();
  const status = element('p', 'evidence-status');
  status.setAttribute('aria-live', 'polite');
  frame.append(canvas);

  for (const region of FESTIVAL_PHOTO_REGIONS) {
    const button = element('button', 'evidence-region');
    button.type = 'button';
    button.dataset.region = region.id;
    button.setAttribute('aria-label', region.label);
    button.setAttribute('aria-pressed', 'false');
    const { x, y, width, height } = region;
    Object.assign(button.style, { left: `${100 * (x + width / 2) / WIDTH}%`, top: `${100 * (y + height / 2) / HEIGHT}%`,
      width: `${100 * width / WIDTH}%`, height: `${100 * height / HEIGHT}%` });
    button.addEventListener('click', () => {
      if (covered.has(region.id)) covered.delete(region.id);
      else covered.add(region.id);
      button.setAttribute('aria-pressed', String(covered.has(region.id)));
      status.textContent = `${region.label}を${covered.has(region.id) ? '隠しました' : '元に戻しました'}。`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawScene(ctx, 'school-gate');
      ctx.fillStyle = '#334557';
      for (const mask of FESTIVAL_PHOTO_REGIONS) {
        if (covered.has(mask.id)) ctx.fillRect(mask.x, mask.y, mask.width, mask.height);
      }
    });
    frame.append(button);
  }

  const audience = element('select');
  audience.id = 'evidence-audience';
  for (const [value, name] of [['', '選んでください'], ['public', '全体'], ['friends', '友達']] as const) {
    const option = element('option', '', name);
    option.value = value;
    audience.append(option);
  }
  const label = element('label', '', '公開範囲');
  label.htmlFor = audience.id;
  label.append(audience);
  const post = element('button', 'evidence-submit', '投稿する');
  post.type = 'submit';
  if (options) {
    audience.value = options.privateAccount ? 'friends' : options.audience;
    const publicOption = [...audience.options].find(option => option.value === 'public');
    if (publicOption) publicOption.disabled = options.privateAccount;
  }
  post.disabled = !audience.value;
  audience.addEventListener('change', () => { post.disabled = !audience.value; });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (audience.value !== 'public' && audience.value !== 'friends') return;
    choose(festivalPhotoChoice(audience.value, covered), { audience: audience.value, covered: [...covered] });
  });
  const controls = element('div', 'evidence-controls');
  controls.append(label, post);
  form.append(title, frame, instruction, status, controls);
  return form;
}

export function renderSavedFestivalPhoto(photo: PicDaysFestivalPhoto): HTMLElement {
  const view = element('figure', 'evidence-trip-post');
  const canvas = photoCanvas('school-gate', '文化祭の写真');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#334557';
    for (const region of FESTIVAL_PHOTO_REGIONS) {
      if (photo.covered.includes(region.id)) ctx.fillRect(region.x, region.y, region.width, region.height);
    }
  }
  view.append(canvas, element('figcaption', '', '文化祭の思い出 · ' + (photo.audience === 'friends' ? '友達だけ' : '全員')));
  return view;
}

function renderProfile(choose: (choiceId: string) => void): HTMLElement {
  const form = element('form', 'evidence-composer evidence-profile');
  form.setAttribute('aria-label', 'SNSのプロフィールを設定');
  const nickname = element('input');
  nickname.id = 'evidence-nickname';
  nickname.type = 'text';
  nickname.value = 'ひかり';
  nickname.maxLength = 24;
  nickname.required = true;
  // Keep native text editing and IME while guarding the game's window shortcuts.
  nickname.addEventListener('keydown', event => event.stopPropagation());
  nickname.addEventListener('keyup', event => event.stopPropagation());
  const nickLabel = element('label', '', 'ニックネーム');
  nickLabel.htmlFor = nickname.id;
  nickLabel.append(nickname);
  const options = element('fieldset');
  options.append(element('legend', '', 'プロフィールに載せる項目'));
  const fields = {
    birthday: element('input'), pet: element('input'), school: element('input'),
  };
  for (const [key, label] of [['birthday', '誕生日'], ['pet', 'ペットの名前'], ['school', '出身中学']] as const) {
    const field = element('label', 'evidence-checkbox', label);
    fields[key].type = 'checkbox';
    fields[key].name = key;
    field.prepend(fields[key]);
    options.append(field);
  }
  const settings = element('button', 'evidence-settings', 'アカウント設定を見る');
  settings.type = 'button';
  settings.setAttribute('aria-expanded', 'false');
  const details = element('p', '', 'パスワードの再設定の質問：ペットの名前は？');
  details.hidden = true;
  settings.addEventListener('click', () => {
    details.hidden = !details.hidden;
    settings.setAttribute('aria-expanded', String(!details.hidden));
  });
  const audience = element('select');
  audience.id = 'evidence-profile-audience';
  for (const [value, name] of [['friends', '友達'], ['public', '全体']]) {
    const option = element('option', '', name);
    option.value = value;
    audience.append(option);
  }
  const label = element('label', '', '公開範囲');
  label.htmlFor = audience.id;
  label.append(audience);
  const save = element('button', 'evidence-submit', 'プロフィールを保存');
  save.type = 'submit';
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!nickname.value.trim() || (audience.value !== 'friends' && audience.value !== 'public')) return;
    choose(profileChoice(audience.value, { birthday: fields.birthday.checked, pet: fields.pet.checked, school: fields.school.checked }));
  });
  const controls = element('div', 'evidence-controls');
  controls.append(label, save);
  const account = element('p', '', '友達にアカウント名を直接教えることもできます。');
  form.append(element('h2', '', 'PicDays'), nickLabel, options, settings, details, account, controls);
  return form;
}

function renderTripInPerson(pending: PendingLifeChoice, choose: (choiceId: string) => void): HTMLElement {
  const view = element('section', 'evidence-composer');
  // 写真はすぐに見える形で出す（開くボタンを挟まない）。
  view.append(renderTripPhoto());
  for (const choice of pending.event.choices ?? []) {
    const reply = element('button', 'evidence-settings', choice.label);
    reply.type = 'button';
    reply.dataset.choiceId = choice.id;
    reply.addEventListener('click', () => choose(choice.id));
    view.append(reply);
  }
  return view;
}

/** LifeEventPanel supplies its ordinary commit path for the in-game composer. */
export function renderEventEvidenceChoice(container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void, appearance: PlayerAppearance = DEFAULT_APPEARANCE): boolean {
  const { id } = pending.event;
  if (id === HS_FESTIVAL_PHOTO_ID) container.replaceChildren(renderFestivalPhoto(choose));
  else if (id === HS_SNS_PROFILE_ID) container.replaceChildren(renderProfile(choose));
  else if (id === HS_TRIP_ID) container.replaceChildren(renderHighSchoolTrip(pending, choose, appearance));
  else if (id === HS_TRIP_PHOTO_ID) container.replaceChildren(renderTripInPerson(pending, choose));
  else return false;
  return true;
}
