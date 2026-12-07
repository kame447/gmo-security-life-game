/**
 * C案のタイトル画面の町（480×270）。元の生成画像と同じ構図（上3分の1の空・遠くの山並み・駅と線路・
 * 奥へ続く商店街・手前の家並み）のまま、家を本編の町（game/src/render/）と同じモダンな雰囲気で描く。
 * 瓦屋根の和風の家は描かず、クリーム色や白の壁に寄棟屋根の家、れんがや白のマンションを並べる。
 */
import { hash } from './core';

type C2D = CanvasRenderingContext2D;
const W = 480, H = 270;

const R = (c: C2D, color: string, x: number, y: number, w: number, h: number): void => {
  c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
/** 上辺 y0 の幅 [l0, r0] から下辺 y1 の幅 [l1, r1] まで、行ごとに塗る台形（輪郭をなめらかにしない）。 */
function trap(c: C2D, color: string, y0: number, y1: number, l0: number, r0: number, l1: number, r1: number): void {
  c.fillStyle = color;
  for (let y = Math.round(y0); y < Math.round(y1); y++) {
    const k = (y - y0) / Math.max(1, y1 - y0);
    const l = Math.round(l0 + (l1 - l0) * k), r = Math.round(r0 + (r1 - r0) * k);
    if (r > l) c.fillRect(l, y, r - l, 1);
  }
}
function blob(c: C2D, color: string, cx: number, cy: number, rx: number, ry: number): void {
  c.fillStyle = color;
  for (let y = -Math.ceil(ry); y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    if (half > 0) c.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2, 1);
  }
}

/** 本編の町の配色。 */
const P = {
  outline: '#3a3440',
  glass: '#8fc3dd', glassLit: '#c6e4f1', frame: '#f4f1e8',
  cream: ['#efe3c8', '#d9c9a9'], white: ['#f1f0ea', '#d3d2cb'], beige: ['#e6d6bd', '#c9b79b'],
  brick: ['#a8584a', '#86443a'], grey: ['#c9ccd0', '#a9adb3'],
  roofBrown: ['#7a5c4c', '#5e463a'], roofSlate: ['#5d6873', '#47515b'], roofOlive: ['#727c58', '#596244'],
  flat: '#9ba1a7',
  grass: '#8fcf6a', grassDark: '#78b85a', hedge: ['#4f8a3f', '#3f7333'], tree: ['#5a9a50', '#3f7a3d', '#78b864'],
  road: '#8e939c', walk: '#d9d0c0', walkDark: '#c4baa8', line: '#f2efe4',
} as const;
type Pair = readonly [string, string];

function windowAt(c: C2D, x: number, y: number, w = 5, h = 6, lit = false): void {
  R(c, P.frame, x - 1, y - 1, w + 2, h + 2);
  R(c, lit ? P.glassLit : P.glass, x, y, w, h);
  R(c, 'rgba(255,255,255,0.45)', x, y, 1, h);
}

/**
 * 正面と右側面が見える2階建ての家。屋根は勾配のゆるい寄棟。
 * x は正面の左端、base は地面の高さ、fw・sw は正面・側面の幅、h は壁の高さ。
 */
function house(c: C2D, x: number, base: number, fw: number, sw: number, h: number, wall: Pair, roof: Pair, seed: number): void {
  const top = base - h;
  R(c, wall[0], x, top, fw, h);
  // 側面は奥へ少しせり上がる。
  trap(c, wall[1], top - 2, base, x + fw, x + fw + sw, x + fw, x + fw + sw);
  R(c, P.outline, x, base - 1, fw + sw, 1);
  const rh = Math.max(6, Math.round(h * 0.42));
  trap(c, roof[0], top - rh, top + 1, x + 5, x + fw - 4, x - 3, x + fw + 2);
  trap(c, roof[1], top - rh, top - 1, x + fw - 4, x + fw + sw - 2, x + fw + 2, x + fw + sw + 3);
  R(c, P.outline, x - 3, top + 1, fw + sw + 6, 1);
  R(c, 'rgba(255,255,255,0.16)', x + 5, top - rh, fw - 9, 1);
  // 窓：1階と2階に並べ、1階の中央付近に玄関。
  const floors = h >= 22 ? 2 : 1, cols = Math.max(1, Math.floor((fw - 6) / 10));
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const wx = x + 4 + i * ((fw - 8) / cols) + ((fw - 8) / cols - 6) / 2;
      const wy = top + 4 + f * Math.round(h / 2);
      if (f === floors - 1 && i === Math.floor(cols / 2) && floors > 1) {
        R(c, '#6d5442', wx, base - 10, 6, 10); R(c, '#8a6a52', wx + 1, base - 9, 4, 9);
      } else windowAt(c, wx, wy, 6, 6, hash(seed + f * 7 + i) > 0.7);
    }
  }
  if (sw >= 6) windowAt(c, x + fw + Math.round(sw / 2) - 2, top + 5, 3, 5);
}

/** れんがや白の、平らな屋根のマンション。 */
function apartment(c: C2D, x: number, base: number, fw: number, sw: number, h: number, wall: Pair, seed: number, solar = false): void {
  const top = base - h;
  R(c, wall[0], x, top, fw, h);
  trap(c, wall[1], top - 3, base, x + fw, x + fw + sw, x + fw, x + fw + sw);
  trap(c, P.flat, top - 3, top, x + 2, x + fw + sw, x, x + fw);
  R(c, P.outline, x, top, fw, 1);
  if (solar) for (let i = 0; i < 3; i++) R(c, '#3b5f86', x + 4 + i * 8, top - 3, 6, 2);
  // 各階の窓とベランダの線。
  for (let y = top + 4; y < base - 6; y += 8) {
    for (let wx = x + 3; wx < x + fw - 5; wx += 7) windowAt(c, wx, y, 4, 4, hash(seed + wx * 3 + y) > 0.75);
    R(c, 'rgba(255,255,255,0.35)', x, y + 6, fw, 1);
  }
  R(c, '#5d6873', x + Math.round(fw / 2) - 3, base - 8, 6, 8);
  R(c, P.outline, x, base - 1, fw + sw, 1);
}

/** 1階に日よけのある店。 */
function shop(c: C2D, x: number, base: number, fw: number, h: number, wall: Pair, awning: string): void {
  const top = base - h;
  R(c, wall[0], x, top, fw, h);
  R(c, wall[1], x, top, fw, 2);
  R(c, P.flat, x - 1, top - 2, fw + 2, 2);
  windowAt(c, x + 3, top + 4, 5, 5); if (fw > 18) windowAt(c, x + fw - 9, top + 4, 5, 5);
  for (let i = 0; i < fw; i += 4) R(c, i % 8 ? '#fff6e6' : awning, x + i, base - 14, 4, 4);
  R(c, P.glassLit, x + 2, base - 9, fw - 4, 8);
  R(c, P.outline, x, base - 1, fw, 1);
}

function tree(c: C2D, x: number, base: number, s: number): void {
  R(c, '#6d5442', x - 1, base - 4 * s, 2, 4 * s);
  blob(c, P.tree[1], x, base - 7 * s, 5 * s, 5 * s);
  blob(c, P.tree[0], x - 1, base - 8 * s, 4 * s, 4 * s);
  blob(c, P.tree[2], x - 2, base - 9 * s, 2 * s, 2 * s);
}
function hedge(c: C2D, x: number, base: number, w: number): void {
  R(c, P.hedge[1], x, base - 6, w, 6);
  R(c, P.hedge[0], x, base - 6, w, 3);
  for (let i = 0; i < w; i += 6) R(c, P.hedge[1], x + i, base - 6, 1, 6);
}
function lamp(c: C2D, x: number, base: number, h: number): void {
  R(c, '#4a4f57', x, base - h, 1, h);
  R(c, '#4a4f57', x - 1, base - h, 4, 1);
  R(c, '#fff3c4', x + 1, base - h + 1, 2, 2);
}

function cloud(c: C2D, x: number, y: number, s: number): void {
  blob(c, '#d6ecfb', x, y + 2, 16 * s, 4 * s);
  blob(c, '#ffffff', x - 6 * s, y, 9 * s, 5 * s);
  blob(c, '#ffffff', x + 6 * s, y - 2 * s, 10 * s, 6 * s);
}

/** 木を数本かためて植える。元の絵のように、家と家のすき間を緑で埋める。 */
function grove(c: C2D, x: number, base: number, n: number, s: number, seed: number): void {
  for (let i = 0; i < n; i++) tree(c, x + i * 7 * s + Math.round(hash(seed + i) * 4), base + Math.round(hash(seed + i + 9) * 3), s);
}

export function paintTownPanorama(c: C2D): void {
  // 空：上ほど濃い青の段。雲は左右の端だけにし、中央はタイトルのために空ける。
  const bands = ['#6ebffd', '#72c1fd', '#76c3fd', '#7ac5fd', '#80c8fd', '#86cbfd', '#8ccefd', '#92d1fd'];
  bands.forEach((color, i) => R(c, color, 0, i * 15, W, i === bands.length - 1 ? 60 : 15));
  cloud(c, 26, 48, 1); cloud(c, 64, 62, 0.6); cloud(c, 440, 52, 1); cloud(c, 404, 64, 0.6);

  // 遠くの山並み（2重）。近い方には木の粒を散らす。
  for (let x = 0; x < W; x += 2) {
    const far = 98 - Math.sin(x / 47) * 9 - Math.sin(x / 19 + 1) * 3;
    R(c, '#6f9fae', x, far, 2, 50);
    const near = 106 - Math.sin(x / 31 + 2) * 7 - Math.sin(x / 11) * 2;
    R(c, '#4f8a5e', x, near, 2, 50);
  }
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(hash(i + 500) * W / 2) * 2, ridge = 106 - Math.sin(x / 31 + 2) * 7 - Math.sin(x / 11) * 2;
    R(c, i % 2 ? '#5f9a68' : '#427a52', x, ridge + 2 + hash(i + 600) * 12, 2, 2);
  }

  // 遠くの町：小さな家をすき間なく並べ、左右に背の高いマンションを置く。
  R(c, '#6fa86a', 0, 120, W, 46);
  for (let i = 0; i < 30; i++) {
    const x = i * 16 - 6 + Math.round(hash(i) * 6), base = 130 + Math.round(hash(i + 40) * 3);
    house(c, x, base, 11, 3, 8, [P.cream, P.white, P.beige, P.grey][i % 4], [P.roofBrown, P.roofSlate, P.roofOlive][i % 3], i);
  }
  apartment(c, 6, 136, 46, 8, 34, P.beige, 1);
  apartment(c, 96, 132, 30, 6, 40, P.white, 2, true);
  apartment(c, 360, 134, 34, 6, 26, P.white, 3);
  apartment(c, 410, 136, 44, 8, 38, P.brick, 4);
  for (let i = 0; i < 30; i++) tree(c, hash(i + 70) * W, 136 + Math.round(hash(i + 80) * 4), 1);

  // 中景：線路の奥に並ぶ家と、中央の駅。
  const mid: [number, number, number, number, Pair, Pair][] = [
    [-4, 156, 26, 6, P.white, P.roofSlate], [30, 158, 24, 6, P.cream, P.roofBrown], [62, 155, 26, 6, P.beige, P.roofOlive],
    [100, 158, 22, 6, P.grey, P.roofBrown], [132, 156, 24, 6, P.cream, P.roofSlate],
    [318, 157, 24, 6, P.white, P.roofBrown], [352, 155, 26, 6, P.cream, P.roofOlive], [388, 158, 22, 6, P.beige, P.roofSlate],
    [420, 156, 26, 6, P.white, P.roofBrown], [454, 158, 26, 6, P.grey, P.roofSlate],
  ];
  mid.forEach(([x, base, fw, sw, wall, roof], i) => house(c, x, base, fw, sw, 14, wall, roof, 100 + i));
  grove(c, 22, 160, 3, 1, 11); grove(c, 120, 160, 2, 1, 12); grove(c, 340, 160, 2, 1, 13); grove(c, 440, 160, 3, 1, 14);
  // 駅舎：白い壁に平らな屋根とガラスの入口。ホームの屋根が左右に長く伸びる。
  for (const [l, r] of [[150, 200], [282, 336]]) {
    R(c, '#d9dde0', l, 153, r - l, 3); R(c, '#5d6873', l - 2, 150, r - l + 4, 3);
    for (let x = l + 4; x < r; x += 16) R(c, '#5d6873', x, 155, 1, 9);
  }
  apartment(c, 196, 164, 82, 10, 28, P.white, 11);
  R(c, '#5d6873', 194, 133, 96, 3);
  R(c, P.glassLit, 222, 148, 30, 16); for (let x = 229; x < 252; x += 8) R(c, P.frame, x, 148, 1, 16);
  R(c, '#3b5f86', 214, 140, 46, 5); R(c, '#ffffff', 228, 142, 18, 1);

  // 線路：砂利・枕木・2本のレール。架線の柱を等間隔に立てる。
  R(c, '#a49c8c', 0, 164, W, 9);
  for (let x = 0; x < W; x += 4) R(c, '#7d6a58', x, 165, 2, 7);
  R(c, '#5b5f66', 0, 166, W, 1); R(c, '#5b5f66', 0, 170, W, 1);
  R(c, '#c9ccd0', 0, 165, W, 1);
  for (let x = 12; x < W; x += 58) { R(c, '#5b5f66', x, 142, 1, 23); R(c, '#5b5f66', x - 3, 144, 7, 1); }
  R(c, '#5b5f66', 0, 145, W, 1);

  // 手前の地面と、駅へまっすぐ続く商店街の細い道。
  R(c, P.grass, 0, 173, W, H - 173);
  for (let i = 0; i < 120; i++) R(c, P.grassDark, hash(i + 200) * W, 175 + hash(i + 300) * 95, 2, 1);
  const lerp = (a: number, b: number, y: number) => a + (b - a) * (y - 173) / (H - 173);
  const walkL = (y: number) => lerp(290, 262, y), walkR = (y: number) => lerp(318, 420, y);
  // 道の奥の右側は、店の裏に家と木を置いて芝を見せない。
  grove(c, 330, 184, 8, 1, 50); house(c, 376, 192, 30, 8, 18, P.cream, P.roofSlate, 51); house(c, 420, 190, 32, 8, 18, P.white, P.roofBrown, 52);
  grove(c, 404, 200, 5, 2, 53);
  trap(c, P.walk, 173, H, walkL(173), walkR(173), walkL(H), walkR(H));
  trap(c, P.road, 173, H, 296, 310, 300, 382);
  for (let y = 176; y < H; y += 4) {
    R(c, P.walkDark, Math.round(lerp(293, 280, y)), y, 1, 1);
    R(c, P.walkDark, Math.round(lerp(314, 402, y)), y, 1, 1);
  }

  // 道の両側に店を奥から手前へ重ねて並べる（手前ほど大きい）。
  const awnings = ['#c96a4a', '#4f7fb0', '#5f9a58'], walls: Pair[] = [P.cream, P.white, P.beige];
  [182, 189, 198, 209, 223, 240, 262, 290].forEach((base, i) => {
    const s = 0.5 + 1.6 * (base - 173) / (H - 173), fw = Math.round(30 * s), h = Math.round(26 * s);
    shop(c, Math.round(walkR(base)), base, fw, h, walls[i % 3], awnings[i % 3]);
    if (base < 250) shop(c, Math.round(walkL(base)) - Math.round(22 * s), base, Math.round(22 * s), h, walls[(i + 1) % 3], awnings[(i + 2) % 3]);
    lamp(c, Math.round(walkR(base)) - 3, base + 2, Math.round(14 * s));
  });

  // 左：手前の住宅街。本編と同じクリーム色の壁に茶色の寄棟屋根の家と、れんがのマンション。
  grove(c, 0, 186, 8, 2, 30); grove(c, 140, 188, 6, 2, 31);
  house(c, -2, 206, 40, 10, 24, P.white, P.roofSlate, 31);
  house(c, 62, 204, 46, 12, 26, P.cream, P.roofBrown, 32);
  house(c, 132, 210, 40, 10, 24, P.beige, P.roofOlive, 33);
  house(c, 186, 212, 36, 9, 22, P.grey, P.roofBrown, 34);
  hedge(c, 0, 214, 52); hedge(c, 60, 212, 62); hedge(c, 128, 218, 54);
  grove(c, 46, 214, 2, 2, 35); grove(c, 116, 220, 2, 2, 36); tree(c, 228, 222, 2);
  // いちばん手前の家並み（下端で切れる）。
  house(c, -6, 286, 70, 16, 44, P.cream, P.roofSlate, 41);
  house(c, 92, 296, 74, 16, 48, P.beige, P.roofBrown, 42);
  house(c, 190, 286, 50, 12, 38, P.white, P.roofBrown, 43);
  hedge(c, 70, 270, 22); hedge(c, 172, 270, 18); grove(c, 76, 260, 2, 2, 44); tree(c, 244, 262, 2);
}
