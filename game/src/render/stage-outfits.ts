/**
 * 人生の段階で着替える主人公の服と持ち物。assets/images/characters/player/age-variants/ の立ち絵を参考にする。
 * - スーツ（社会人）：紺の上着とズボン、白いシャツ、青いネクタイ、書類かばん。正面の形は #119 の試作のスーツを土台にした。
 *   タイプB は胴の中央を詰める（player-sprite.ts の slim）ので、ネクタイが消えて白いブラウスの襟元になる（女性の立ち絵と同じ）。
 * - カーディガン（中年・老後）：前を開けたカーディガンと、ひし形の柄のベスト、茶色のズボン、杖。
 *   カーディガンの色は、利用者の選んだ服の色を落ち着かせて使う。
 * 正面だけ専用の図案で、背面・横向きは player-sprite.ts の無地のシャツの図案を同じ色で塗る。
 */
import type { Grid, Palette, View } from './player-sprite';

export type StageOutfit = 'suit' | 'cardigan';

/** 正面の胴（幅 18 × 9 行）。n はネクタイ、v・V はベストの柄。 */
export const STAGE_OUTFIT_FRONT: Readonly<Record<StageOutfit, Grid>> = {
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
 * 手に持つ物。スーツは書類かばん、カーディガンは杖。hands は正面・背面の左右の手の x（胴の中の位置）。
 * 本人の右手に杖、左手にかばんを持つので、正面では杖が画面の左、背面では右になる。横向きは体の前に持つ。
 */
export function drawStageProp(paint: (grid: Grid, x: number, y: number) => void, outfit: StageOutfit,
  view: View, hands: readonly [number, number], bottom: number): void {
  if (outfit === 'suit') {
    const x = view === 'side' ? 8 : view === 'front' ? hands[1] : hands[0] - 3;
    paint(['.oo.', 'oqqo', 'oqqo', 'oooo'], x, 20);
    return;
  }
  const x = view === 'side' ? 12 : view === 'front' ? hands[0] - 1 : hands[1] + 1;
  paint(['qq', ...Array<string>(bottom - 19).fill('q.')], view === 'back' ? x - 1 : x, 19);
}
