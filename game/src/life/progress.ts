import { deterministicPercent, emptyRollSeed, isLifeRollSeed, previewLifeCheck, relationshipPoints, type LifeCheckInputs } from './checks';
import { lifePerson } from './people';
import { isPersonalityId, PERSONALITY_TUNING, personalityGrowthMultiplier, type PersonalityId } from './personality';
import { LIFE_TUNING } from './tuning';
import { ABILITY_LABELS, RELATIONSHIP_LABELS, type AbilityId, type FriendshipLevel, type LifeChange, type LifeCheckDef, type LifeCheckPreview,
  type LifeCheckResult, type LifeGrowthEffect, type PersonId, type RelationshipLevel, type RelationshipSnapshot,
  type SharedMemory } from './types';

interface RelationshipData { points: number; memories: SharedMemory[] }

export interface LifeProgressData {
  rollSeed: number;
  abilities: Partial<Record<AbilityId, number>>;
  relationships: Record<PersonId, RelationshipData>;
  checks: LifeCheckResult[];
  changes: LifeChange[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const entries = (value: unknown) => Object.entries(isRecord(value) ? value : {});
const items = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : [];
export const isLifeId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value);
const isText = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const isAbility = (value: unknown): value is AbilityId => typeof value === 'string' && Object.hasOwn(ABILITY_LABELS, value);
const isLevel = (value: unknown): value is RelationshipLevel => typeof value === 'string' && Object.hasOwn(RELATIONSHIP_LABELS, value);
const isIntegerIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
const levelFor = (points: number): FriendshipLevel =>
  (Object.keys(LIFE_TUNING.relationship) as FriendshipLevel[]).reverse().find(level => points >= relationshipPoints(level)) ?? 'unmet';

function parseMemory(value: unknown): SharedMemory | undefined {
  return isRecord(value) && isLifeId(value.id) && isText(value.label) ? { id: value.id, label: value.label } : undefined;
}

function parseCheck(value: unknown): LifeCheckResult | undefined {
  if (!isRecord(value) || !isLifeId(value.id) || !isIntegerIn(value.attempt, 1, Number.MAX_SAFE_INTEGER) ||
      !isIntegerIn(value.probability, 0, 100) || !isIntegerIn(value.threshold, 0, 99) ||
      typeof value.succeeded !== 'boolean' || !isLifeId(value.routeId) ||
      value.succeeded !== (value.threshold < value.probability)) return;
  return { id: value.id, attempt: value.attempt, probability: value.probability, threshold: value.threshold,
    succeeded: value.succeeded, routeId: value.routeId, ...(isLifeId(value.choiceId) ? { choiceId: value.choiceId } : {}) };
}

function parseChange(value: unknown): LifeChange | undefined {
  if (!isRecord(value) || !isText(value.reason)) return;
  if (value.kind === 'ability' && isAbility(value.ability) && isIntegerIn(value.delta, 1, LIFE_TUNING.ability.maximum)) {
    const personality = value.personality;
    const maximum = LIFE_TUNING.ability.maximum;
    const validAdjustment = isRecord(personality) && isPersonalityId(personality.id) &&
      isIntegerIn(personality.delta, -maximum, maximum) && personality.delta !== 0
      ? { id: personality.id, delta: personality.delta }
      : undefined;
    return { kind: 'ability', ability: value.ability, delta: value.delta, reason: value.reason,
      ...(validAdjustment ? { personality: validAdjustment } : {}) };
  }
  if (value.kind === 'relationship' && isLifeId(value.personId) && isLevel(value.previousLevel) && isLevel(value.level)) {
    const memory = parseMemory(value.memory);
    if (lifePerson(value.personId)?.family) {
      return { kind: 'relationship', personId: value.personId, previousLevel: 'family', level: 'family',
        reason: value.reason, ...(memory ? { memory } : {}) };
    }
    return { kind: 'relationship', personId: value.personId, previousLevel: value.previousLevel, level: value.level,
      reason: value.reason, ...(memory ? { memory } : {}) };
  }
}

export class LifeProgress {
  private readonly abilities = new Map<AbilityId, number>();
  private readonly relationships = new Map<PersonId, RelationshipData>();
  private readonly checks: LifeCheckResult[] = [];
  private readonly changes: LifeChange[] = [];
  private readonly rollSeed: number;
  private readonly initialized: boolean;

  constructor(raw: unknown) {
    const data = isRecord(raw) ? raw : {};
    this.rollSeed = isLifeRollSeed(data.rollSeed) ? data.rollSeed : emptyRollSeed();
    this.initialized = raw !== undefined;
    for (const [id, value] of entries(data.abilities)) {
      if (isAbility(id) && isIntegerIn(value, 0, Number.MAX_SAFE_INTEGER)) {
        this.abilities.set(id, Math.min(value, LIFE_TUNING.ability.maximum));
      }
    }
    for (const [id, value] of entries(data.relationships)) {
      if (!isLifeId(id) || !isRecord(value)) continue;
      const points = !lifePerson(id)?.family && isIntegerIn(value.points, 0, Number.MAX_SAFE_INTEGER)
        ? Math.min(value.points, LIFE_TUNING.relationship.trusted) : 0;
      const memories = new Map<string, SharedMemory>();
      for (const item of items(value.memories)) {
        const memory = parseMemory(item);
        if (memory && !memories.has(memory.id)) memories.set(memory.id, memory);
      }
      if (points || memories.size) this.relationships.set(id, { points, memories: [...memories.values()] });
    }
    for (const item of items(data.checks)) {
      const check = parseCheck(item);
      if (check && !this.checkResult(check.id, check.attempt)) this.checks.push(check);
    }
    for (const item of items(data.changes)) {
      const change = parseChange(item);
      if (change) this.changes.push(change);
    }
  }

  ability(id: AbilityId): number { return this.abilities.get(id) ?? LIFE_TUNING.ability.initial; }

  relationship(id: PersonId): RelationshipSnapshot {
    const saved = this.relationships.get(id);
    const points = saved?.points ?? 0;
    return { points, level: lifePerson(id)?.family ? 'family' : levelFor(points),
      memories: saved?.memories.map(memory => ({ ...memory })) ?? [] };
  }

  recordEffect(effect: LifeGrowthEffect, personality: PersonalityId): LifeChange | undefined {
    const change = effect.kind === 'ability' ? this.increaseAbility(effect, personality) : this.increaseRelationship(effect);
    if (change) this.changes.push(change);
    return change ? structuredClone(change) : undefined;
  }

  private increaseAbility(effect: Extract<LifeGrowthEffect, { kind: 'ability' }>, personalityId: PersonalityId): LifeChange | undefined {
    const before = this.ability(effect.ability);
    const baseGain = LIFE_TUNING.growth[effect.gain];
    const bias = baseGain * (personalityGrowthMultiplier(personalityId, effect.ability) - 1);
    // Round the distance from neutral symmetrically so +0.5 and -0.5 cancel.
    const adjustment = Math.sign(bias) * Math.round(Math.abs(bias));
    const maximum = LIFE_TUNING.ability.maximum;
    const after = Math.min(maximum, before + baseGain + adjustment);
    if (after <= before) return;
    const personalityDelta = after - Math.min(maximum, before + baseGain);
    this.abilities.set(effect.ability, after);
    return { kind: 'ability', ability: effect.ability, delta: after - before, reason: effect.reason,
      ...(personalityDelta ? { personality: { id: personalityId, delta: personalityDelta } } : {}) };
  }

  private increaseRelationship(effect: Extract<LifeGrowthEffect, { kind: 'relationship' }>): LifeChange | undefined {
    const previous = this.relationship(effect.personId);
    const points = effect.gain && previous.level !== 'family'
      ? Math.min(LIFE_TUNING.relationship.trusted, previous.points + LIFE_TUNING.growth[effect.gain]) : previous.points;
    const memory = effect.memory && !previous.memories.some(item => item.id === effect.memory?.id) ? { ...effect.memory } : undefined;
    if (points === previous.points && !memory) return;
    this.relationships.set(effect.personId, { points, memories: [...previous.memories, ...(memory ? [memory] : [])] });
    return { kind: 'relationship', personId: effect.personId, previousLevel: previous.level,
      level: previous.level === 'family' ? 'family' : levelFor(points),
      reason: effect.reason, ...(memory ? { memory } : {}) };
  }

  checkResult(id: string, attempt = 1): LifeCheckResult | undefined {
    const result = this.checks.find(check => check.id === id && check.attempt === attempt);
    return result ? { ...result } : undefined;
  }

  previewCheck(def: LifeCheckDef, inputs: LifeCheckInputs): LifeCheckPreview {
    return previewLifeCheck(def, inputs);
  }

  resolveCheck(def: LifeCheckDef, inputs: LifeCheckInputs, choiceId?: string): LifeCheckResult {
    const attempt = def.attempt ?? 1;
    const previous = this.checkResult(def.id, attempt);
    if (previous) return previous;
    if (attempt > 1 && this.checkResult(def.id, attempt - 1)?.succeeded !== false) {
      throw new Error(`前回の不合格が記録されていません（${def.id} / ${attempt}）`);
    }
    const { probability } = this.previewCheck(def, inputs);
    const threshold = deterministicPercent(this.rollSeed, def.id, attempt);
    const succeeded = threshold < probability;
    const result = { id: def.id, attempt, probability, threshold, succeeded,
      routeId: (succeeded ? def.success : def.failure).id, ...(choiceId ? { choiceId } : {}) };
    this.checks.push(result);
    return { ...result };
  }

  changeHistory(): readonly LifeChange[] { return structuredClone(this.changes); }

  save(): LifeProgressData | undefined {
    if (!this.initialized && !this.abilities.size && !this.relationships.size && !this.checks.length) return;
    return structuredClone({ rollSeed: this.rollSeed, abilities: Object.fromEntries(this.abilities),
      relationships: Object.fromEntries(this.relationships), checks: this.checks, changes: this.changes });
  }
}

export function lifeChangeText(change: LifeChange): string {
  if (change.kind === 'ability') {
    const reasons = [change.reason];
    if (change.personality) {
      const { id, delta } = change.personality;
      reasons.push(`${PERSONALITY_TUNING.profiles[id].label} ${delta > 0 ? '+' : ''}${delta}`);
    }
    return `${ABILITY_LABELS[change.ability]} +${change.delta}（${reasons.join('・')}）`;
  }
  const name = lifePerson(change.personId)?.name ?? '知り合い';
  if (change.level === 'family' && !change.memory) return change.reason;
  if (change.previousLevel !== change.level) return `${name}との関係が「${RELATIONSHIP_LABELS[change.level]}」に（${change.reason}）`;
  return change.memory ? `${name}との思い出「${change.memory.label}」（${change.reason}）` : `${name}との関係が深まった（${change.reason}）`;
}
