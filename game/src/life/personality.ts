import { ABILITY_LABELS, type AbilityId } from './types';

interface PersonalityRule {
  label: string;
  favored?: AbilityId;
  tradeoff?: AbilityId;
}

/** 暫定値。初期能力と成長の有利・不利は、能力の組み合わせだけが異なる。 */
export const PERSONALITY_TUNING = {
  initialBase: 1,
  initialBias: 1,
  growth: { neutral: 1, favored: 1.25, tradeoff: 0.75 },
  profiles: {
    curious: { label: '好奇心旺盛', favored: 'creativity', tradeoff: 'living' },
    steady: { label: 'コツコツ型', favored: 'study', tradeoff: 'communication' },
    sociable: { label: '社交的', favored: 'communication', tradeoff: 'study' },
    active: { label: '行動派', favored: 'fitness', tradeoff: 'creativity' },
    balanced: { label: 'バランス型' },
  } satisfies Record<string, PersonalityRule>,
} as const;

export type PersonalityId = keyof typeof PERSONALITY_TUNING.profiles;
export type GenderId = 'female' | 'male' | 'unspecified';

export interface LifeProfile {
  readonly gender: GenderId;
  readonly personality: PersonalityId;
}

export interface PersonalityDescription {
  readonly id: PersonalityId;
  readonly label: string;
  readonly initialAbilities: Readonly<Record<AbilityId, number>>;
  readonly growthMultipliers: Readonly<Record<AbilityId, number>>;
}

export const PERSONALITY_IDS: readonly PersonalityId[] = Object.keys(PERSONALITY_TUNING.profiles) as PersonalityId[];
export const DEFAULT_LIFE_PROFILE: Readonly<LifeProfile> = Object.freeze({ gender: 'unspecified', personality: 'balanced' });

const abilityIds = Object.keys(ABILITY_LABELS) as AbilityId[];

export function isPersonalityId(value: unknown): value is PersonalityId {
  return typeof value === 'string' && Object.hasOwn(PERSONALITY_TUNING.profiles, value);
}

export function normalizeLifeProfile(raw: unknown): LifeProfile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_LIFE_PROFILE };
  const data = raw as Record<string, unknown>;
  return {
    gender: data.gender === 'female' || data.gender === 'male' ? data.gender : DEFAULT_LIFE_PROFILE.gender,
    personality: isPersonalityId(data.personality) ? data.personality : DEFAULT_LIFE_PROFILE.personality,
  };
}

function abilityValues(valueFor: (ability: AbilityId) => number): Record<AbilityId, number> {
  return Object.fromEntries(abilityIds.map(ability => [ability, valueFor(ability)])) as Record<AbilityId, number>;
}

export function personalityGrowthMultiplier(id: PersonalityId, ability: AbilityId): number {
  const rule: PersonalityRule = PERSONALITY_TUNING.profiles[id];
  const { growth } = PERSONALITY_TUNING;
  if (ability === rule.favored) return growth.favored;
  if (ability === rule.tradeoff) return growth.tradeoff;
  return growth.neutral;
}

export function describePersonality(id: PersonalityId): PersonalityDescription {
  const rule: PersonalityRule = PERSONALITY_TUNING.profiles[id];
  const { initialBase, initialBias } = PERSONALITY_TUNING;
  return {
    id,
    label: rule.label,
    initialAbilities: abilityValues(ability => {
      if (ability === rule.favored) return initialBase + initialBias;
      if (ability === rule.tradeoff) return initialBase - initialBias;
      return initialBase;
    }),
    growthMultipliers: abilityValues(ability => personalityGrowthMultiplier(id, ability)),
  };
}
