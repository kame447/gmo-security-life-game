import type { LifeEffect } from '../events/life-events';
import type { PersonalityId } from './personality';

export const ABILITY_LABELS = {
  study: '学力',
  fitness: '体力',
  creativity: '創造力',
  communication: 'コミュニケーション',
  living: '生活力',
} as const;

export type AbilityId = keyof typeof ABILITY_LABELS;
export type GrowthAmount = 'small' | 'medium' | 'large';
export type PersonId = string;
export interface LifePerson { id: PersonId; name: string; family?: true }

export const RELATIONSHIP_LABELS = {
  unmet: 'まだ交流がない',
  met: '顔見知り',
  familiar: '気軽に話せる',
  close: '親しい',
  trusted: '信頼し合う',
  family: '家族',
} as const;

export type RelationshipLevel = keyof typeof RELATIONSHIP_LABELS;
export type FriendshipLevel = Exclude<RelationshipLevel, 'family'>;
export interface SharedMemory { id: string; label: string }
export interface RelationshipSnapshot {
  points: number;
  level: RelationshipLevel;
  memories: readonly SharedMemory[];
}

export type LifeGrowthEffect =
  | { kind: 'ability'; ability: AbilityId; gain: GrowthAmount; reason: string }
  | { kind: 'relationship'; personId: PersonId; gain?: GrowthAmount; memory?: SharedMemory; reason: string };

export type LifeGrowthCondition =
  | { kind: 'relationship'; personId: PersonId; minLevel: FriendshipLevel }
  | { kind: 'shared-memory'; personId: PersonId; memoryId: string }
  | { kind: 'check-route'; checkId: string; attempt?: number; routeId: string; succeeded?: boolean };

export type LifeChange =
  | { kind: 'ability'; ability: AbilityId; delta: number; reason: string;
      /** Actual signed difference from neutral growth, after rounding and the ability cap. */
      personality?: { id: PersonalityId; delta: number } }
  | { kind: 'relationship'; personId: PersonId; previousLevel: RelationshipLevel; level: RelationshipLevel;
      memory?: SharedMemory; reason: string };

export interface LifeCheckRoute {
  id: string;
  label: string;
  result: readonly [string, ...string[]];
  effects?: readonly LifeEffect[];
}

export interface LifeCheckDef {
  id: string;
  attempt?: number;
  base: 'challenging' | 'standard' | 'approachable';
  abilities?: readonly { ability: AbilityId; weight: 'main' | 'supporting' }[];
  help?: readonly { personId: PersonId; label: string; minLevel?: FriendshipLevel; memoryId?: string }[];
  preparation?: readonly { flag: string; label: string; bonus: 'small' | 'large' }[];
  /** 実際に答えた問題の正答数。加点のみで、0問正解のときは加点なし。 */
  answers?: { label: string; correct: number; total: number };
  success: LifeCheckRoute;
  failure: LifeCheckRoute;
  reveal?: 'now' | 'later';
}

export interface LifeCheckContribution {
  kind: 'base' | 'ability' | 'help' | 'preparation' | 'adjustment';
  label: string;
  points: number;
}

export interface LifeCheckPreview {
  probability: number;
  contributions: readonly LifeCheckContribution[];
}

export interface LifeCheckResult {
  id: string;
  attempt: number;
  probability: number;
  threshold: number;
  succeeded: boolean;
  routeId: string;
  /** The committed option if the decision was made through a choice event. */
  choiceId?: string;
}
