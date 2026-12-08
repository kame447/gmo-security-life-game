import { LIFE_TUNING } from './tuning';
import { ABILITY_LABELS, type AbilityId, type FriendshipLevel, type LifeCheckContribution, type LifeCheckDef, type LifeCheckPreview,
  type PersonId, type RelationshipSnapshot } from './types';

export interface LifeCheckInputs {
  ability(id: AbilityId): number;
  relationship(id: PersonId): RelationshipSnapshot;
  flag(name: string): boolean;
}

/** This hash and its encoding must stay fixed for already saved lives. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return value >>> 0;
}

/** Fallback for standalone or unreadable state; normal game saves persist a random seed. */
export function emptyRollSeed(): number { return hash('slg-life-empty-v1'); }

export function newLifeRollSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function isLifeRollSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}

export function deterministicPercent(rollSeed: number, id: string, attempt = 1): number {
  return hash(JSON.stringify([rollSeed, id, attempt])) % 100;
}

export function relationshipPoints(level: FriendshipLevel): number {
  return LIFE_TUNING.relationship[level];
}

export function relationshipMeetsLevel(relationship: RelationshipSnapshot, level: FriendshipLevel): boolean {
  return relationship.level === 'family' || relationship.points >= relationshipPoints(level);
}

export function previewLifeCheck(def: LifeCheckDef, inputs: LifeCheckInputs): LifeCheckPreview {
  const tuning = LIFE_TUNING.check;
  const contributions: LifeCheckContribution[] = [{ kind: 'base', label: '基本', points: tuning.base[def.base] }];
  let abilityRemaining = tuning.abilityMaximum as number;
  for (const { ability, weight } of def.abilities ?? []) {
    const points = Math.min(abilityRemaining, inputs.ability(ability) * tuning.abilityWeight[weight]);
    abilityRemaining -= points;
    contributions.push({ kind: 'ability', label: ABILITY_LABELS[ability], points });
  }
  let helpRemaining = tuning.helpMaximum as number;
  for (const help of def.help ?? []) {
    const relationship = inputs.relationship(help.personId);
    const levelMet = relationshipMeetsLevel(relationship, help.minLevel ?? (help.memoryId ? 'unmet' : 'met'));
    const memoryMet = !help.memoryId || relationship.memories.some(memory => memory.id === help.memoryId);
    const points = levelMet && memoryMet ? Math.min(helpRemaining, tuning.helpBonus) : 0;
    helpRemaining -= points;
    contributions.push({ kind: 'help', label: help.label, points });
  }
  let preparationRemaining = tuning.preparationMaximum as number;
  for (const preparation of def.preparation ?? []) {
    const points = inputs.flag(preparation.flag) ? Math.min(preparationRemaining, tuning.preparation[preparation.bonus]) : 0;
    preparationRemaining -= points;
    contributions.push({ kind: 'preparation', label: preparation.label, points });
  }
  if (def.answers) {
    const { label, correct, total } = def.answers;
    contributions.push({ kind: 'preparation', label: `${label}（${correct}/${total}）`, points: Math.max(0, Math.min(correct, total)) * tuning.answerBonus });
  }
  const sum = contributions.reduce((total, row) => total + row.points, 0);
  const probability = Math.min(tuning.maximum, Math.max(tuning.minimum, sum));
  if (sum !== probability) contributions.push({ kind: 'adjustment', label: '上下限の調整', points: probability - sum });
  return { probability, contributions };
}
