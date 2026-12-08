import { hash2 } from '../core/coords';
import type { ObjectDef } from '../core/types';

/** 物語の季節（story/season.ts が決める）。木の色に使う。 */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** 春は、普通の木のうちこの割合を桜にする（場所で決めるので、毎回同じ木が桜になる）。 */
const SPRING_CHERRY_SHARE = 0.45;

const cache: Record<Season, WeakMap<ObjectDef, ObjectDef>> = {
  spring: new WeakMap(), summer: new WeakMap(), autumn: new WeakMap(), winter: new WeakMap(),
};

/** 春なら桜を多めにし、ほかの季節は桜も緑の木にする（2026-12-08 のテストプレイの指摘）。木以外はそのまま返す。 */
export function seasonalObject(o: ObjectDef, season: Season | undefined): ObjectDef {
  if (o.kind !== 'tree' || !season) return o;
  const hit = cache[season].get(o);
  if (hit) return hit;
  let result = o;
  if (season === 'spring') {
    // 普通の木（style なし）と街路樹（green）の一部を桜にする。濃い緑の常緑樹（dark）は変えない。
    if ((o.style === undefined || o.style === 'green') && hash2(o.x, o.y, 577) < SPRING_CHERRY_SHARE) result = { ...o, style: 'cherry' };
  } else if (season === 'autumn') {
    // 秋は紅葉。普通の木・街路樹・桜を、赤い木と黄色い木に分ける。
    if (o.style === undefined || o.style === 'green' || o.style === 'cherry') {
      result = { ...o, style: hash2(o.x, o.y, 911) < 0.55 ? 'autumn-red' : 'autumn-yellow' };
    }
  } else if (o.style === 'cherry') {
    const { style, ...green } = o; void style; result = green;
  }
  cache[season].set(o, result);
  return result;
}

/** 区画の背景の草地に描く木。春は一部を桜にする。 */
export function seasonalBackgroundTreeStyle(tx: number, ty: number, season: Season | undefined): string | undefined {
  if (season === 'autumn') return hash2(tx, ty, 911) < 0.55 ? 'autumn-red' : 'autumn-yellow';
  return season === 'spring' && hash2(tx, ty, 577) < SPRING_CHERRY_SHARE ? 'cherry' : undefined;
}

/**
 * 冬の雪。画面の大きさに合わせた位置で、時間とともに降らせる（同じ時刻なら同じ絵）。
 * 屋外のときだけ、地図を描いた上に重ねる。
 */
export function drawSnow(c: CanvasRenderingContext2D, width: number, height: number, timeSec: number): void {
  c.save();
  // 冬の空気：画面全体をうっすら青白くする。
  c.fillStyle = 'rgba(225, 235, 248, 0.14)';
  c.fillRect(0, 0, width, height);
  c.fillStyle = 'rgba(255, 255, 255, 0.92)';
  const unit = Math.max(1, Math.round(width / 640)), count = Math.round(width * height / 2800);
  for (let i = 0; i < count; i++) {
    const speed = (18 + hash2(i, 1, 41) * 26) * unit, drift = hash2(i, 2, 41) * Math.PI * 2;
    const x = (hash2(i, 3, 41) * width + Math.sin(timeSec * 0.8 + drift) * 10) % width;
    const y = (hash2(i, 4, 41) * height + timeSec * speed) % height;
    const size = (hash2(i, 5, 41) < 0.3 ? 3 : 2) * unit;
    c.fillRect(Math.round(x), Math.round(y), size, size);
  }
  c.restore();
}
