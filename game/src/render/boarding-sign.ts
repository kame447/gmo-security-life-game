/**
 * ホームの「のりば」看板。文字は建物の看板と同じドット文字（sign-font.ts, 10×10）で、1 tile（16px）には入らない。
 * そこで横3 tile 分の板を、中央が T.BOARDING_SIGN、両隣が通常の床の tile に分けて描く。
 * 両隣の tile は歩ける床のまま（当たり判定は変えない）。#111 の試作・暫定の見た目。
 */
import { R, type C2D } from './draw';
import { drawSignText } from './sign-font';

const TILE = 16;
export const BOARDING_SIGN_TEXT = 'のりば';
export const ALIGHTING_SIGN_TEXT = 'おりば';
/** 3 tile 分の板（枠込み）と、文字を置ける内側の面。板の左端を x=0 とした座標。 */
export const BOARDING_SIGN_BOARD = { x: 0, y: 0, w: TILE * 3, h: 14 } as const;
export const BOARDING_SIGN_FACE = { x: 1, y: 1, w: TILE * 3 - 2, h: 12 } as const;
const FRAME = '#496a79';

/** slice 0・1・2 は板の左・中央・右の tile。(px, py) はその tile の左上。 */
export function drawBoardingSign(c: C2D, px: number, py: number, slice: 0 | 1 | 2, text = BOARDING_SIGN_TEXT): void {
  const left = px - slice * TILE;
  c.save();
  c.beginPath(); c.rect(px, py, TILE, TILE); c.clip();
  const { x, y, w, h } = BOARDING_SIGN_BOARD;
  R(c, FRAME, left + x, py + y, w, h);
  const face = BOARDING_SIGN_FACE;
  // 白い板に黒の太字（かなは細字だとかすれる）。床や柵の色にまぎれないようにする。
  R(c, '#f4ecd6', left + face.x, py + face.y, face.w, face.h);
  if (slice === 1) R(c, '#486875', px + 7, py + 14, 2, 2);
  // 文字の上の濁点が板の内側に入るよう、10 ドットの文字の上端を y=3 に置く。
  drawSignText(c, text, left + (x + w) / 2, py + 3, FRAME, { ink: '#1f2a33' });
  c.restore();
}
