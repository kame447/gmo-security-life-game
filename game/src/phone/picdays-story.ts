export type FestivalPhotoVisibility = 'public' | 'friends';
export type FestivalPhotoChoice = 'public' | 'friends' | 'public-covered' | 'public-partial' | 'friends-visible';

export const FESTIVAL_PHOTO_REGIONS = [
  { id: 'name-tag', label: '制服の名札', x: 52, y: 61, width: 32, height: 18 },
  { id: 'gate-sign', label: '校門の看板', x: 86, y: 10, width: 66, height: 24 },
] as const;
export type FestivalPhotoRegion = typeof FESTIVAL_PHOTO_REGIONS[number]['id'];

export function festivalPhotoChoice(visibility: FestivalPhotoVisibility, covered: ReadonlySet<FestivalPhotoRegion>): FestivalPhotoChoice {
  const fullyCovered = FESTIVAL_PHOTO_REGIONS.every(region => covered.has(region.id));
  if (visibility === 'public') {
    if (fullyCovered) return 'public-covered';
    return covered.size > 0 ? 'public-partial' : 'public';
  }
  return fullyCovered ? 'friends' : 'friends-visible';
}

export function profileChoice(visibility: FestivalPhotoVisibility, fields: { birthday: boolean; pet: boolean; school: boolean }): string {
  if (visibility === 'public') {
    if (fields.pet) return fields.birthday ? 'all' : 'public-pet';
    return 'public-basic';
  }
  return fields.birthday || fields.pet || fields.school ? 'friends-extra' : 'minimal';
}

/** 旧セーブにはニックネームが無い。そのときは従来の名前を表示する（表示名だけで、IDや認証には使わない）。 */
export const PICDAYS_DEFAULT_NICKNAME = 'ひかり';
export const PICDAYS_NICKNAME_MAX = 24;
export function normalizePicDaysNickname(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return;
  // 制御・書式文字（双方向の上書きなど）は取り除く。表示はすべて textContent で行う。
  const name = raw.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim();
  return name && [...name].length <= PICDAYS_NICKNAME_MAX ? name : undefined;
}
export function picDaysNickname(profile?: Readonly<{ nickname?: string }>): string {
  return profile?.nickname ?? PICDAYS_DEFAULT_NICKNAME;
}
export interface PicDaysProfile {
  nickname?: string;
  audience: FestivalPhotoVisibility;
  birthday: boolean;
  pet: boolean;
  school: boolean;
}
export interface PicDaysFestivalPhoto {
  audience: FestivalPhotoVisibility;
  covered: FestivalPhotoRegion[];
}
export const PICDAYS_SAFETY_ACTIONS = ['save-message', 'consult', 'remove-photo', 'block', 'report'] as const;
export type PicDaysSafetyAction = typeof PICDAYS_SAFETY_ACTIONS[number];
export interface PicDaysSafety {
  completed: PicDaysSafetyAction[];
  savedPhoto?: PicDaysFestivalPhoto;
}
export function parsePicDaysSafety(raw: unknown): PicDaysSafety | undefined {
  if (!raw || typeof raw !== 'object') return;
  const state = raw as Partial<PicDaysSafety>;
  if (!Array.isArray(state.completed) || state.completed.length > PICDAYS_SAFETY_ACTIONS.length ||
      state.completed.some((action, index) => action !== PICDAYS_SAFETY_ACTIONS[index])) return;
  return { completed: [...state.completed], ...(parsePicDaysFestivalPhoto(state.savedPhoto)
    ? { savedPhoto: parsePicDaysFestivalPhoto(state.savedPhoto)! } : {}) };
}
export function picDaysSafetyComplete(safety?: Readonly<PicDaysSafety>): boolean {
  return PICDAYS_SAFETY_ACTIONS.every(action => safety?.completed.includes(action));
}
export interface PicDaysProgress {
  installed: boolean;
  signedIn: boolean;
  profileChoice?: string;
  followedAoi: boolean;
  festivalChoice?: FestivalPhotoChoice;
}
export function parsePicDaysProfile(raw: unknown): PicDaysProfile | undefined {
  if (!raw || typeof raw !== 'object') return;
  const p = raw as Partial<PicDaysProfile>;
  if ((p.audience !== 'public' && p.audience !== 'friends') || typeof p.birthday !== 'boolean' ||
      typeof p.pet !== 'boolean' || typeof p.school !== 'boolean') return;
  const nickname = normalizePicDaysNickname(p.nickname);
  return { ...(nickname ? { nickname } : {}), audience:p.audience, birthday:p.birthday, pet:p.pet, school:p.school };
}
export function parsePicDaysFestivalPhoto(raw: unknown): PicDaysFestivalPhoto | undefined {
  if (!raw || typeof raw !== 'object') return;
  const p = raw as Partial<PicDaysFestivalPhoto>;
  if ((p.audience !== 'public' && p.audience !== 'friends') || !Array.isArray(p.covered) || p.covered.length > FESTIVAL_PHOTO_REGIONS.length ||
      p.covered.some(id => !FESTIVAL_PHOTO_REGIONS.some(region => region.id === id))) return;
  return { audience:p.audience, covered:[...new Set(p.covered)] };
}
