/**
 * 人生の段階（story/config.ts の STORY_STAGES の id）による見た目の差分（試作）。保存データは変えず、描くときだけ使う。
 * - 主人公: 中学・高校は制服、社会人はスーツ。大学・中年以降は利用者が選んだ服のまま。
 * - 家族NPC: おかあさんの髪が段階とともに少しずつ白髪になる（NPC の ID に `@gray<段階>` を付けて区別する）。
 */
import type { PlayerAppearance } from '../../core/appearance';

const WEAR = new Map<string, Pick<PlayerAppearance, 'outfit' | 'outfitColor'>>([
  ['junior-high', { outfit: 'uniform', outfitColor: 'uniform-jh' }],
  ['high-school', { outfit: 'uniform', outfitColor: 'uniform-hs' }],
  ['work', { outfit: 'suit', outfitColor: 'suit' }],
]);

/** 利用者の外見に、その段階の服だけを重ねる。髪・肌・かたちは変えない。 */
export function wornAppearance(a: PlayerAppearance, stageId?: string): PlayerAppearance {
  const wear = stageId ? WEAR.get(stageId) : undefined;
  return wear ? { ...a, ...wear } : a;
}

/** 白髪の段階（0 なし）。 */
const GRAY_LEVEL = new Map<string, number>([['university', 1], ['work', 2], ['later', 3]]);
/** 年代で白髪が増える家族NPC。 */
const AGING_NPCS: ReadonlySet<string> = new Set(['mother']);
const GRAY_MIX = [0, 0.25, 0.55, 0.9];

export function agedNpcId(name: string, stageId?: string): string {
  const level = stageId ? GRAY_LEVEL.get(stageId) ?? 0 : 0;
  return level > 0 && AGING_NPCS.has(name) ? `${name}@gray${level}` : name;
}

function mix(hex: string, target: string, t: number): string {
  const a = Number.parseInt(hex.slice(1), 16), b = Number.parseInt(target.slice(1), 16);
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** 髪の色（h・H・d）だけを白髪の方へ寄せる。 */
export function agedHairColors<T extends Record<string, string>>(colors: T, tone: string): T {
  const level = Number(/^gray(\d)$/.exec(tone)?.[1] ?? 0);
  const t = GRAY_MIX[level] ?? 0;
  if (!t) return colors;
  return { ...colors, h: mix(colors.h, '#c9c7bf', t), H: mix(colors.H, '#e6e4dc', t), d: mix(colors.d, '#9a988e', t) };
}
