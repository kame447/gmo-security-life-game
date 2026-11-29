/**
 * ホームの「のりば」看板。16px の tile に収まらない文字を canvas の文字で描くと、はみ出して潰れて読めない。
 * そこで 5px 四方のドット絵の文字を矩形で描く（「のり」の1行目と「ば」の2行目）。#111 の試作・暫定の見た目。
 */
type Rect = (color: string, x: number, y: number, w?: number, h?: number) => void;

/** 看板の板（枠込み）と、文字を置ける内側の面。tile 内の座標。 */
export const BOARDING_SIGN_BOARD = { x: 0, y: 0, w: 16, h: 14 } as const;
export const BOARDING_SIGN_FACE = { x: 1, y: 1, w: 14, h: 12 } as const;

const GLYPHS: readonly { readonly rows: readonly string[]; readonly x: number; readonly y: number }[] = [
  { rows: ['.###.', '#.#.#', '#.##.', '#...#', '.###.'], x: 3, y: 2 }, // の
  { rows: ['#..#.', '#..#.', '#..#.', '...#.', '.##..'], x: 9, y: 2 }, // り
  { rows: ['#.#..#.#', '###..#.#', '#.###...', '#.#.#...', '#.###...'], x: 4, y: 8 }, // ば
];

export function drawBoardingSign(r: Rect): void {
  const { x, y, w, h } = BOARDING_SIGN_BOARD;
  r('#496a79', x, y, w, h);
  const face = BOARDING_SIGN_FACE;
  r('#d6e6d6', face.x, face.y, face.w, face.h);
  r('#486875', 7, 14, 2, 2);
  for (const glyph of GLYPHS) {
    glyph.rows.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) if (row[dx] === '#') r('#294754', glyph.x + dx, glyph.y + dy);
    });
  }
}
