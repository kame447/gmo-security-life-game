export type EvidenceScene = 'inn-room' | 'school-gate';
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
