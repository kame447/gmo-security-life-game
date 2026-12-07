/**
 * 人生の段階で着替える主人公の服と持ち物。assets/images/characters/player/age-variants/ の立ち絵を参考にする。
 * - ブレザー（高校生）：紺のブレザーに胸の校章、白いシャツ、赤い縞のネクタイ、灰色のズボン。実在の学校には似せない。
 *   タイプB はネクタイが消えて白い襟元になる。
 * - 私服（大学生）：前を開けた上着、白い T シャツ、ベージュのズボン、青いスニーカー、肩かけかばん。
 *   上着の色は利用者の選んだ服の色のまま。
 * - スーツ（社会人）：紺の上着とズボン、白いシャツ、青いネクタイ、書類かばん。正面の形は #119 の試作のスーツを土台にした。
 *   タイプB は胴の中央を詰める（player-sprite.ts の slim）ので、ネクタイが消えて白いブラウスの襟元になる（女性の立ち絵と同じ）。
 * - カーディガン（中年・老後）：前を開けたカーディガンと、ひし形の柄のベスト、茶色のズボン、杖。
 *   カーディガンの色は、利用者の選んだ服の色を落ち着かせて使う。
 * 正面だけ専用の図案で、背面・横向きは player-sprite.ts の無地のシャツの図案を同じ色で塗る。
 */
import type { Grid, Palette, View } from './player-sprite';

export type StageOutfit = 'jh-uniform' | 'blazer' | 'casual' | 'suit' | 'cardigan';

/** 正面の胴（幅 18 × 9 行）。n・N はネクタイ、y は校章、q はかばんのひも、v・V はベストの柄。 */
const BLAZER_FRONT: Grid = [
  '....oocwwwwcoo....',
  '...occcwnnwccco...',
  '..occoywNNwCocco..',
  '..occoCcnncCocco..',
  '..oCcoCcNNcCocCo..',
  '..oCcoCcnncCocCo..',
  '..osooCCCCCCooso..',
  '..ossopppppposso..',
  '....oppPPppppo....',
];

export const STAGE_OUTFIT_FRONT: Readonly<Record<StageOutfit, Grid>> = {
  // 中学の制服は高校のブレザーと同じ形で、色だけ中学校の生徒と同じ青みがかったグレー（stageOutfitColors）。
  'jh-uniform': BLAZER_FRONT,
  blazer: BLAZER_FRONT,
  casual: [
    '....oocwsswcoo....',
    '...occLwwwwLqco...',
    '..occoLwwwwqocco..',
    '..occocwwwwqocco..',
    '..oCcocwwwwqocCo..',
    '..oCcocwwwwqocCo..',
    '..osooCwwwwCooso..',
    '..ossopppppposso..',
    '....oppPPppppo....',
  ],
  suit: [
    '....oocwwwwcoo....',
    '...occcwnnwccco...',
    '..occoLwnnwLocco..',
    '..occoCLnnLCocco..',
    '..oCcoCCnnCCocCo..',
    '..oCcoCCccCCocCo..',
    '..osooCCCCCCooso..',
    '..ossopppppposso..',
    '....oppPPppppo....',
  ],
  cardigan: [
    '....oocwwwwcoo....',
    '...occcwvvwccco...',
    '..occocvVVvcocco..',
    '..occocVvvVcocco..',
    '..oCcocvVVvcocCo..',
    '..oCcocVvvVcocCo..',
    '..osooCCCCCCooso..',
    '..ossopppppposso..',
    '....oppPPppppo....',
  ],
};

function mix(hex: string, target: string, t: number): string {
  const a = Number.parseInt(hex.slice(1), 16), b = Number.parseInt(target.slice(1), 16);
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** 服の色。上着（c・C・L）・ズボン（p・P）・靴（k）・靴下（x）を塗り替え、ネクタイやベストの色を足す。 */
export function stageOutfitColors(outfit: StageOutfit, colors: Palette): Palette {
  if (outfit === 'jh-uniform') {
    return {
      c: '#5b6b91', C: '#3e4b6a', L: '#7684a8', n: '#3e4b6a', N: '#dad8be', y: '#dad8be',
      p: '#454b5a', P: '#303543', k: '#3b2a24', x: '#2f3448', z: '#6b6f7f', Z: '#4f5262',
    };
  }
  if (outfit === 'blazer') {
    return {
      c: '#34477a', C: '#25335a', L: '#4d6299', n: '#b2393f', N: '#e8d8a8', y: '#e0b44a',
      p: '#6f7482', P: '#565a66', k: '#3b2a24', x: '#2f3448', z: '#767b8c', Z: '#585c6b',
    };
  }
  if (outfit === 'casual') {
    return { w: '#f8f6f0', q: '#5d5650', p: '#c9a062', P: '#a8844c', k: '#4f6fb5', x: '#f6f4ee' };
  }
  if (outfit === 'suit') {
    return {
      c: '#2f3b5e', C: '#212a44', L: '#47557e', n: '#4f7fc9',
      p: '#2b3552', P: '#1f263b', k: '#2a2422', x: '#2f3448', q: '#3b302b',
    };
  }
  const coat = mix(colors.c, '#8f8466', 0.55);
  return {
    c: coat, C: mix(coat, '#2b2420', 0.3), L: mix(coat, '#ffffff', 0.3),
    v: '#8b5a3c', V: '#64402a',
    p: '#55402f', P: '#3f2f23', k: '#6b4a33', x: '#4d3a2c', q: '#9a6a3e',
  };
}

/**
 * 手に持つ物。私服は肩かけかばん、スーツは書類かばん、カーディガンは杖、ブレザーは持たない。hands は正面・背面の左右の手の x（胴の中の位置）。
 * 本人の右手に杖、左手にかばんを持つので、正面では杖が画面の左、背面では右になる。横向きは体の前に持つ（肩かけかばんは腰の後ろ）。
 */
export function drawStageProp(paint: (grid: Grid, x: number, y: number) => void, outfit: StageOutfit,
  view: View, hands: readonly [number, number], bottom: number): void {
  if (outfit === 'blazer' || outfit === 'jh-uniform') return;
  if (outfit === 'casual') {
    const x = view === 'side' ? 4 : view === 'front' ? hands[1] : hands[0] - 3;
    paint(['oooo', 'oqqo', 'oqqo', 'oooo'], x, 19);
    return;
  }
  if (outfit === 'suit') {
    const x = view === 'side' ? 8 : view === 'front' ? hands[1] : hands[0] - 3;
    paint(['.oo.', 'oqqo', 'oqqo', 'oooo'], x, 20);
    return;
  }
  const x = view === 'side' ? 12 : view === 'front' ? hands[0] - 1 : hands[1] + 1;
  paint(['qq', ...Array<string>(bottom - 19).fill('q.')], view === 'back' ? x - 1 : x, 19);
}
