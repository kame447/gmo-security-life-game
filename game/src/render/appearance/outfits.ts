/**
 * 段階ごとの主人公の服（試作）。制服・スーツは一般的なブレザーとネクタイで、実在の学校や会社には似せない。
 * 正面だけ専用の図案で、背面・横向きは既存の上着・シャツの図案を使う（player-sprite.ts の BODIES に登録する）。
 * 髪・肌・かたちは利用者の選んだものを保つ。ここで決めるのは服の図案と配色だけ。
 */
import type { Grid } from '../player-sprite';

export const UNIFORM_FRONT: Grid = [
  '....oocwwwwcoo....',
  '...occcwjjwccco...',
  '..occoCwjjwCocco..',
  '..occoCcjjcCocco..',
  '..oCcoCcjjcCocCo..',
  '..oCcoCcyycCocCo..',
  '..osooCCCCCCooso..',
  '..ossopppppposso..',
  '....oppPPppppo....',
];

export const SUIT_FRONT: Grid = [
  '....oocwwwwcoo....',
  '...occcwjjwccco...',
  '..occoLwjjwLocco..',
  '..occoCLjjLCocco..',
  '..oCcoCCjjCCocCo..',
  '..oCcoCCccCCocCo..',
  '..osooCCCCCCooso..',
  '..ossopppppposso..',
  '....oppPPppppo....',
];

/** 服の ID（outfit）→ 正面の図案。背面・横向きは player-sprite 側で既存の図案を割り当てる。 */
export const STAGE_OUTFIT_FRONT: Readonly<Record<string, Grid>> = { uniform: UNIFORM_FRONT, suit: SUIT_FRONT };

/** 段階の服の色（outfitColor）。coat は上着、tie はネクタイ、pants はズボン。 */
export const STAGE_COLORS: Readonly<Record<string, { coat: string; tie: string; pants: string }>> = {
  'uniform-jh': { coat: '#2f4a7c', tie: '#c4554b', pants: '#59606e' },
  'uniform-hs': { coat: '#3c4150', tie: '#3f8f8a', pants: '#7a7f8c' },
  suit: { coat: '#2e3445', tie: '#7a2f3f', pants: '#2e3445' },
};

/** ズボンを履く服（脚に肌を出さない）。 */
export function isLongPants(outfit: string): boolean {
  return Object.hasOwn(STAGE_OUTFIT_FRONT, outfit);
}
