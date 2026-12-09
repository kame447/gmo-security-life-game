import { PICDAYS_DEFAULT_NICKNAME } from '../phone/picdays-story';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../core/appearance';
import type { PendingLifeChoice } from '../events/director';
import { HS_TRIP_ID } from '../story/experience/hs-daily';
import { renderHighSchoolTrip } from '../story/experience/hs-trip-controls';
import { HS_FESTIVAL_PHOTO_ID, HS_SNS_PROFILE_ID, HS_TRIP_PHOTO_ID } from '../story/experience/hs-photo';
import { FESTIVAL_PHOTO_REGIONS, festivalPhotoChoice, profileChoice, type EvidenceScene, type FestivalPhotoRegion } from './event-evidence';
import type { PicDaysFestivalPhoto, FestivalPhotoVisibility } from '../phone/picdays-story';
import type { TopicId } from '../phone/installed-apps';
import { renderPicdaysPhoto } from './picdays-art';
import './event-evidence.css';

const WIDTH = 160;
const HEIGHT = 100;
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

type Rect = (color: string, x: number, y: number, width: number, height: number) => void;

/**
 * 修学旅行の夜、旅館の部屋で眠っている自分をハルが撮った写真（2026-12-08 のテストプレイの指摘：布団の上に頭だけが
 * 乗っているように見えた。1人分の布団が大きすぎた）。人の幅に合う布団を縦向きに3組並べ、真ん中で自分が仰向けに眠る。
 * 肩と片腕が掛け布団から出て、体のふくらみが布団の中に続くように描く。
 * 壁の「旅館ひなた」の看板は、公開すると泊まっている場所が分かる手がかりなので残す。
 */
function drawInnRoom(rect: Rect, lettering: (value: string, x: number, y: number, size: number, color: string) => void): void {
  /** 横長の楕円を1行ずつの四角で塗る。 */
  const oval = (color: string, cx: number, cy: number, rx: number, ry: number) => {
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)));
      if (half > 0) rect(color, Math.round(cx - half), y, half * 2, 1);
    }
  };
  // 壁と天井際の長押（なげし）。
  rect('#d8c7a0', 0, 0, WIDTH, 52);
  rect('#c4b089', 0, 44, WIDTH, 8);
  rect('#7a5638', 0, 6, WIDTH, 3);
  for (const x of [0, 52, 104, 156]) rect('#8a6544', x, 0, 4, 52);
  // 床の間と掛け軸（左）。
  rect('#b39d74', 4, 9, 48, 39);
  rect('#efe6cc', 20, 12, 16, 28);
  rect('#6b7f8c', 24, 18, 8, 1); rect('#6b7f8c', 23, 22, 10, 1); rect('#6b7f8c', 25, 26, 6, 1);
  rect('#5a3b2e', 19, 11, 18, 2); rect('#5a3b2e', 19, 39, 18, 2);
  rect('#7a5638', 4, 46, 48, 3);
  // 障子（右）。月明かりで少し青い。
  rect('#e9ecf0', 108, 10, 46, 36);
  for (let x = 108; x <= 154; x += 11) rect('#9a8466', x, 10, 1, 36);
  for (let y = 10; y <= 46; y += 9) rect('#9a8466', 108, y, 46, 1);
  // 旅館の名前の看板（長押の上）。
  rect('#5a3b2e', 56, 11, 46, 17);
  rect('#f0e2bd', 58, 13, 42, 13);
  lettering('旅館ひなた', 60, 20, 8, '#4a2a14');
  // 畳。縁（へり）の線と目。
  rect('#bcae72', 0, 52, WIDTH, 48);
  for (let y = 55; y < HEIGHT; y += 3) rect('#b0a266', 0, y, WIDTH, 1);
  rect('#4f5b34', 0, 52, WIDTH, 2);
  rect('#4f5b34', 80, 52, 2, 48);
  // 布団は縦向きに3組並ぶ（頭が奥、足が手前）。1人分は人の幅に合う細さにする。
  const futon = (x: number, cover: string, pattern: string) => {
    rect('#8f8152', x + 2, 60, 30, 40);
    rect('#f4f1e8', x, 57, 30, 43);
    rect('#fbf8ef', x + 6, 58, 18, 7);
    rect('#ddd6c4', x + 6, 64, 18, 1);
    rect(cover, x + 1, 70, 28, 30);
    for (let y = 75; y < HEIGHT; y += 7) for (let xx = x + 4; xx < x + 27; xx += 8) rect(pattern, xx + ((y - 75) / 7 % 2) * 4, y, 2, 2);
    rect('#e9edf5', x + 1, 69, 28, 2);
  };
  const sleeper = (x: number, hair: string, back: boolean) => {
    const cx = x + 15;
    if (back) { oval(hair, cx, 64, 6, 5); oval('#dfe4ee', cx, 71, 9, 3); return; }
    // 仰向けで眠る顔（髪・閉じた目・口）と、掛け布団から出た浴衣の肩。
    oval('#edf1f7', cx, 71, 10, 3);
    rect('#9db3d4', cx - 1, 69, 2, 4);
    oval('#f2c9a0', cx, 64, 6, 6);
    oval(hair, cx, 60, 7, 4);
    rect(hair, cx - 7, 60, 2, 5); rect(hair, cx + 5, 60, 2, 5);
    rect('#5a3b2e', cx - 4, 64, 3, 1); rect('#5a3b2e', cx + 1, 64, 3, 1);
    rect('#e9a796', cx - 5, 66, 2, 1); rect('#e9a796', cx + 3, 66, 2, 1);
    rect('#c98f72', cx - 1, 67, 2, 1);
    // 体のふくらみ（掛け布団の中）と、布団の上に出した片腕。
    oval('rgba(255, 255, 255, 0.08)', cx, 84, 9, 12);
    rect('#edf1f7', cx + 6, 73, 4, 10);
    rect('#f2c9a0', cx + 6, 83, 4, 3);
  };
  futon(16, '#7aa37a', '#93b993'); sleeper(16, '#2f2420', true);
  futon(65, '#4d6d9e', '#87a3cc'); sleeper(65, '#3a2a22', false);
  futon(114, '#c98778', '#dba091'); sleeper(114, '#4a3428', true);
  // 枕元の荷物。
  rect('#4f7fb5', 2, 84, 11, 9); rect('#3c6290', 2, 84, 11, 2);
  rect('#d26a4e', 147, 86, 11, 8); rect('#a9523b', 147, 86, 11, 2);
  // 夜の部屋らしく、全体を少し暗くする。
  rect('rgba(20, 24, 48, 0.18)', 0, 0, WIDTH, HEIGHT);
}

/**
 * 文化祭の日、校門の前で撮った制服姿の写真（2026-12-08 のテストプレイの指摘：簡素すぎた）。
 * 隠す場所（FESTIVAL_PHOTO_REGIONS）の名札（52,61〜84,79）と校門の看板（86,10〜152,34）は、その範囲の中に描く。
 */
function drawFestivalGate(rect: Rect, lettering: (value: string, x: number, y: number, size: number, color: string) => void): void {
  const oval = (color: string, cx: number, cy: number, rx: number, ry: number) => {
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)));
      if (half > 0) rect(color, Math.round(cx - half), y, half * 2, 1);
    }
  };
  // 空と雲。
  rect('#a9d8f2', 0, 0, WIDTH, 22); rect('#bfe2f5', 0, 22, WIDTH, 20);
  oval('#ffffff', 30, 10, 12, 3); oval('#ffffff', 40, 8, 7, 3); oval('#f2f8fc', 70, 16, 10, 2);
  // 奥の校舎（窓が並ぶ）。
  rect('#e8e2d2', 0, 30, WIDTH, 32); rect('#cfc7b4', 0, 30, WIDTH, 2);
  for (let x = 4; x < WIDTH; x += 14) for (const y of [35, 47]) { rect('#7fa6bf', x, y, 9, 7); rect('#b9d3e2', x, y, 9, 2); }
  // 植え込みと桜でない秋の木。
  oval('#5f8a4c', 10, 56, 14, 8); oval('#6f9a58', 22, 58, 10, 6); oval('#5f8a4c', 156, 58, 10, 7);
  // 地面（石畳）。
  rect('#cfc6b0', 0, 62, WIDTH, 38);
  for (let y = 66; y < HEIGHT; y += 6) rect('#bdb39b', 0, y, WIDTH, 1);
  for (let y = 62; y < HEIGHT; y += 6) for (let x = (y / 6 % 2) * 8; x < WIDTH; x += 16) rect('#bdb39b', x, y, 1, 6);
  // 文化祭の旗の飾り（左上から校門へ）。
  for (let i = 0; i < 12; i++) {
    const x = 4 + i * 7, y = 8 + Math.round(Math.sin(i / 11 * Math.PI) * 4);
    rect('#7a6a5a', x, y, 7, 1);
    rect(['#e5604f', '#f1c04a', '#5aa0d6', '#6fbf73'][i % 4], x + 1, y + 1, 5, 5);
  }
  // 「文化祭」の看板（左）。
  rect('#8a6544', 8, 20, 2, 26); rect('#8a6544', 38, 20, 2, 26);
  rect('#ffd36e', 6, 16, 36, 14); rect('#e0a83a', 6, 28, 36, 2);
  lettering('文化祭', 10, 23, 9, '#7a3a14');
  // 校門の門柱（石）と看板。
  for (const x of [82, 150]) { rect('#9a9b98', x, 24, 8, 64); rect('#b6b7b3', x, 24, 3, 64); rect('#7d7e7b', x, 22, 8, 3); }
  rect('#5a5d60', 86, 10, 66, 24); rect('#f4f1e6', 88, 12, 62, 20);
  lettering('みなと高校', 92, 22, 12, '#243050');
  // 門の扉（開いている）。
  for (let x = 92; x < 146; x += 5) rect('#6d7378', x, 60, 1, 24);
  rect('#6d7378', 90, 60, 58, 2); rect('#6d7378', 90, 82, 58, 2);
  // 自分：ブレザーの制服で立つ。足元の影から頭まで。
  oval('#a69c86', 68, 96, 13, 3);
  rect('#2c3446', 60, 82, 7, 14); rect('#2c3446', 69, 82, 7, 14);
  rect('#1f2430', 59, 94, 8, 3); rect('#1f2430', 69, 94, 8, 3);
  rect('#293958', 56, 57, 24, 27);
  rect('#33466c', 57, 59, 22, 24);
  rect('#f7f7f4', 64, 58, 8, 12);
  for (let i = 0; i < 6; i++) { rect('#22304a', 62 - Math.floor(i / 2), 58 + i * 2, 2, 2); rect('#22304a', 72 + Math.floor(i / 2), 58 + i * 2, 2, 2); }
  rect('#b8414a', 67, 60, 3, 10); rect('#9a333b', 67, 69, 3, 2);
  rect('#293958', 52, 59, 5, 21); rect('#293958', 79, 59, 5, 21);
  rect('#f2c9a0', 52, 80, 5, 3); rect('#f2c9a0', 79, 80, 5, 3);
  // 名札（胸）。
  rect('#ffffff', 57, 70, 15, 8); rect('#9aa6bb', 57, 70, 15, 1);
  lettering('2-B', 58, 72.5, 3.6, '#243050'); lettering('青木', 58, 76, 3.6, '#243050');
  // 首と顔、髪。
  rect('#e8b892', 64, 52, 8, 7);
  oval('#f2c9a0', 68, 45, 10, 10);
  oval('#3a2a22', 68, 38, 11, 6);
  rect('#3a2a22', 57, 38, 4, 9); rect('#3a2a22', 75, 38, 4, 9);
  rect('#3a2a22', 62, 42, 12, 2);
  rect('#2b211c', 63, 46, 2, 3); rect('#2b211c', 71, 46, 2, 3);
  rect('#e9a796', 60, 50, 3, 1); rect('#e9a796', 73, 50, 3, 1);
  rect('#b5624f', 66, 51, 4, 1);
}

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
    drawInnRoom(rect, lettering);
    return;
  }
  drawFestivalGate(rect, lettering);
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

/** ハルの修学旅行アルバムの公開状態。削除を頼むと寝顔の1枚が消え、友達限定を頼むと公開範囲が変わる。 */
export type TripAlbumState = 'public' | 'friends' | 'removed';
/** 寝顔の1枚だけを目立たせず、ほかの旅行の写真と同じ大きさ・同じ並びで出す。 */
const TRIP_ALBUM: readonly ({ topic: TopicId; caption: string; seed: number } | 'inn')[] = [
  { topic: 'town', caption: '商店街でお菓子を食べ歩き！', seed: 811 },
  { topic: 'food', caption: '旅館の夕ごはん。あたたかい鍋がおいしかった', seed: 812 },
  { topic: 'park', caption: '展望公園で、班の友達と記念に一枚', seed: 813 },
  { topic: 'sky', caption: '展望公園から見た空', seed: 814 },
  'inn',
  { topic: 'train', caption: '帰りの電車。みんな眠そう', seed: 816 },
];

/** PicDays・トーク・教室で同じアルバムを出す。ヘッダの公開範囲は、ほかの投稿と同じ書き方にする。 */
export function renderTripAlbum(state: TripAlbumState = 'public'): HTMLElement {
  const album = element('section', 'evidence-trip-album');
  album.dataset.picdaysTripAlbum = state;
  const shown = TRIP_ALBUM.filter(item => !(item === 'inn' && state === 'removed'));
  album.append(element('p', 'social-author', `ハル · 修学旅行のアルバム（${shown.length}枚） · ${state === 'friends' ? '友達だけ' : '全員'}`));
  const grid = element('div', 'evidence-trip-album-grid');
  grid.style.display = 'grid'; grid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))'; grid.style.gap = '6px';
  for (const item of shown) {
    const figure = element('figure', 'evidence-trip-album-photo');
    figure.style.margin = '0';
    if (item === 'inn') {
      const canvas = photoCanvas('inn-room', '旅館の部屋で自分が眠っている。壁の看板には旅館ひなたと書いてある。');
      canvas.style.width = '100%'; canvas.style.height = 'auto';
      figure.dataset.tripPhoto = 'inn';
      figure.append(canvas, element('figcaption', 'social-muted', '夜の旅館ひなた。みんなぐっすり'));
    } else {
      figure.dataset.tripPhoto = item.topic;
      figure.append(renderPicdaysPhoto(item.topic, item.seed, item.caption, item.caption, 'ハル', 'haru'),
        element('figcaption', 'social-muted', item.caption));
    }
    grid.append(figure);
  }
  album.append(grid);
  return album;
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
  nickname.value = PICDAYS_DEFAULT_NICKNAME;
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
  // ハルが自分のスマホでアルバムを見せる。寝顔の1枚もほかの写真と同じ並びで出す。
  view.append(renderTripAlbum());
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
