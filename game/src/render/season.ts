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
  } else if (o.style === 'cherry') {
    const { style, ...green } = o; void style; result = green;
  }
  cache[season].set(o, result);
  return result;
}

/** 区画の背景の草地に描く木。春は一部を桜にする。 */
export function seasonalBackgroundTreeStyle(tx: number, ty: number, season: Season | undefined): string | undefined {
  return season === 'spring' && hash2(tx, ty, 577) < SPRING_CHERRY_SHARE ? 'cherry' : undefined;
}
