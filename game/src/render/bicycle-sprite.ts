/**
 * 自転車に乗った主人公のドット絵（26×30 ドット）。頭・胴・配色は player-sprite.ts と共有し、
 * 脚の代わりにペダルをこぐ脚を、足元に自転車を描く。frame（0・1・2）でペダルと車輪のスポークが回る。
 * 横向きは右向きで描き、左向きは左右反転する。
 */
import type { Facing } from '../core/coords';
import type { PlayerAppearance } from '../core/appearance';
import type { C2D } from './draw';
import { bareLegs, BODIES, head, lookPalette, paint, palette, slim, viewOf, YOUNG_LOOK, type Palette, type StageLook } from './player-sprite';

export const RIDER_W = 26;
export const RIDER_H = 30;

const BIKE = { frame: '#2f8f9d', dark: '#1f5f68', tire: '#2b2a30', spoke: '#c9ced6', seat: '#3b2318', reflector: '#e2566a' };

function dot(c: C2D, color: string, x: number, y: number, w = 1, h = 1): void {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

/** Bresenham's line, one dot wide. */
function line(c: C2D, color: string, x0: number, y0: number, x1: number, y1: number): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    dot(c, color, x0, y0);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/** 横から見た車輪（直径 9 ドット）。スポークは frame ごとに十字と斜めを切り替える。 */
function wheel(c: C2D, cx: number, cy: number, frame: number): void {
  for (let dy = -4; dy <= 4; dy++) {
    const a = Math.abs(dy);
    if (a === 4) dot(c, BIKE.tire, cx - 2, cy + dy, 5, 1);
    else { const dx = a === 3 ? 3 : 4; dot(c, BIKE.tire, cx - dx, cy + dy); dot(c, BIKE.tire, cx + dx, cy + dy); }
  }
  const spokes = frame === 1 ? [[-2, -2], [2, -2], [-2, 2], [2, 2]] : [[0, -2], [0, 2], [-2, 0], [2, 0]];
  for (const [dx, dy] of spokes) line(c, BIKE.spoke, cx, cy, cx + dx, cy + dy);
  dot(c, BIKE.dark, cx, cy);
}

/** 手前・奥の脚の膝とペダルの位置。frame 0 は水平、1・2 は手前の足が下・上。 */
type Leg = { knee: [number, number]; pedal: [number, number] };
const PEDALS: Record<number, { near: Leg; far: Leg }> = {
  0: { near: { knee: [14, 22], pedal: [13, 25] }, far: { knee: [12, 22], pedal: [9, 25] } },
  1: { near: { knee: [13, 23], pedal: [11, 27] }, far: { knee: [13, 21], pedal: [11, 23] } },
  2: { near: { knee: [13, 21], pedal: [11, 23] }, far: { knee: [13, 23], pedal: [11, 27] } },
};

function drawSide(c: C2D, a: PlayerAppearance, colors: Palette, frame: number, look: StageLook): void {
  const bare = bareLegs(a, look);
  const pedals = PEDALS[frame];
  // Thigh from the saddle to the knee, then the shin down to the pedal, two dots thick.
  const leg = ({ knee, pedal }: Leg, skin: string) => {
    for (const dy of [0, 1]) line(c, skin, 10, 20 + dy, knee[0], knee[1] + dy);
    for (const dx of [0, 1]) line(c, skin, knee[0] + dx - 1, knee[1], pedal[0] + dx, pedal[1] - 1);
    dot(c, colors.k, pedal[0], pedal[1], 3, 1);
  };
  leg(pedals.far, bare ? colors.S : colors.P);
  wheel(c, 5, 25, frame);
  wheel(c, 20, 25, frame);
  line(c, BIKE.frame, 5, 25, 11, 25);   // chain stay
  line(c, BIKE.frame, 5, 25, 9, 21);    // seat stay
  line(c, BIKE.frame, 11, 25, 9, 21);   // seat tube
  line(c, BIKE.frame, 9, 21, 18, 21);   // top tube
  line(c, BIKE.frame, 11, 25, 18, 22);  // down tube
  line(c, BIKE.dark, 18, 22, 20, 25);   // fork
  line(c, BIKE.dark, 18, 18, 18, 22);   // stem
  dot(c, BIKE.tire, 17, 18, 3, 1);      // handlebar
  dot(c, BIKE.seat, 7, 20, 4, 1);       // saddle
  dot(c, BIKE.dark, 11, 25);            // crank
  paint(c, BODIES.side[a.outfit] ?? BODIES.side.jacket, colors, 1, 13);
  paint(c, head('side', a.hairStyle, look.aged), colors, 2, 0);
  line(c, colors.C, 13, 16, 16, 18);    // arm on the handlebar
  dot(c, colors.s, 17, 18);
  leg(pedals.near, bare ? colors.s : colors.p);
}

/**
 * 正面・背面：車輪は縦の帯に見え、細い脚が車輪の左右でペダルをこぐ。
 * 正面はハンドルを両手の間に収める。泥よけは共通で、背面には反射板を付ける。
 */
function drawFrontBack(c: C2D, a: PlayerAppearance, colors: Palette, front: boolean, frame: number, look: StageLook): void {
  const view = front ? 'front' : 'back';
  const skin = bareLegs(a, look) ? colors.s : colors.p;
  const [left, right] = frame === 1 ? [26, 28] : frame === 2 ? [28, 26] : [27, 27];
  for (const [x, bottom] of [[9, left], [15, right]] as const) {
    dot(c, colors.o, x - 1, 22, 4, bottom - 21);
    dot(c, skin, x, 22, 2, bottom - 23);
    dot(c, colors.k, x, bottom - 1, 2, 1);
  }
  dot(c, BIKE.tire, 12, 22, 2, 8);
  dot(c, BIKE.spoke, 12, 26, 2, 1);
  paintBody(c, a, colors, view, look.aged);
  dot(c, BIKE.frame, 11, 22, 4, 1);     // mudguard
  if (front) {
    dot(c, BIKE.dark, 12, 20, 2, 2);    // stem
    dot(c, BIKE.tire, 8, 19, 10, 1);    // handlebar, held at both ends
    dot(c, colors.s, 7, 19); dot(c, colors.s, 18, 19);
    dot(c, BIKE.seat, 6, 19); dot(c, BIKE.seat, 19, 19);
  }
  else dot(c, BIKE.reflector, 12, 23, 2, 1);
}

function paintBody(c: C2D, a: PlayerAppearance, colors: Palette, view: 'front' | 'back', aged: boolean): void {
  const body = BODIES[view][a.outfit] ?? BODIES[view].jacket;
  paint(c, a.silhouette === 'type-b' ? slim(body) : body, colors, 4, 13);
  paint(c, head(view, a.hairStyle, aged), colors, 5, 0);
}

/** look は人生の段階の見た目（player-sprite.ts の stageLook）。座っているので背は変えず、色・長ズボン・白髪としわを使う。 */
export function drawRider(c: C2D, a: PlayerAppearance, facing: Facing, frame: 0 | 1 | 2, look = YOUNG_LOOK): void {
  const colors = lookPalette(palette(a), look);
  const view = viewOf(facing);
  if (view !== 'side') { drawFrontBack(c, a, colors, view === 'front', frame, look); return; }
  if (facing === 'left') { c.translate(RIDER_W, 0); c.scale(-1, 1); }
  drawSide(c, a, colors, frame, look);
}
