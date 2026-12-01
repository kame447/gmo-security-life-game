/**
 * イベントで変わる人生の状態（数値・目印・選択の履歴）。DOM・保存先に依存しない。
 * 所持金・持ち物は PlayerAssets が管理する。
 */
import type { LifeCondition, LifeEffect } from './life-events';
import { legacyRollSeed, relationshipPoints } from '../life/checks';
import { LifeProgress, type LifeProgressData } from '../life/progress';
import type { AbilityId, LifeChange, LifeCheckDef, LifeCheckPreview, LifeCheckResult, PersonId, RelationshipSnapshot } from '../life/types';

export interface LifeHistoryEntry {
  eventId: string;
  /** 選択肢のないイベントでは null。 */
  choiceId: string | null;
}

export interface LifeStateData {
  v: 1;
  stats: Record<string, number>;
  flags: Record<string, boolean>;
  history: LifeHistoryEntry[];
  progress?: LifeProgressData;
}

export class LifeState {
  readonly stats = new Map<string, number>();
  readonly flags = new Map<string, boolean>();
  readonly history: LifeHistoryEntry[] = [];
  private readonly progress: LifeProgress;

  constructor(progress?: unknown, worldId?: string) {
    this.progress = new LifeProgress(progress, legacyRollSeed(worldId));
  }

  static fresh(): LifeState {
    return new LifeState({ rollSeed: crypto.getRandomValues(new Uint32Array(1))[0] });
  }

  ability(id: AbilityId): number { return this.progress.ability(id); }
  relationship(id: PersonId): RelationshipSnapshot { return this.progress.relationship(id); }
  changeHistory(): readonly LifeChange[] { return this.progress.changeHistory(); }
  previewCheck(def: LifeCheckDef): LifeCheckPreview { return this.progress.previewCheck(def, this); }
  resolveCheck(def: LifeCheckDef, choiceId?: string): LifeCheckResult {
    return this.progress.resolveCheck(def, this, choiceId);
  }
  checkResult(id: string, attempt = 1): LifeCheckResult | undefined { return this.progress.checkResult(id, attempt); }

  stat(name: string): number { return this.stats.get(name) ?? 0; }
  flag(name: string): boolean { return this.flags.get(name) ?? false; }
  experienced(eventId: string): boolean { return this.history.some(h => h.eventId === eventId); }
  chose(eventId: string, choiceId: string): boolean {
    return this.history.some(h => h.eventId === eventId && h.choiceId === choiceId);
  }

  meets(conditions: readonly LifeCondition[] = []): boolean {
    return conditions.every(c => {
      switch (c.kind) {
        case 'flag': return this.flag(c.flag) === (c.value ?? true);
        case 'experienced': return this.experienced(c.eventId) === (c.value ?? true);
        case 'chose': return this.chose(c.eventId, c.choiceId);
        case 'relationship': return this.relationship(c.personId).points >= relationshipPoints(c.minLevel);
        case 'shared-memory': return this.relationship(c.personId).memories.some(memory => memory.id === c.memoryId);
        case 'check-route': return this.checkResult(c.checkId, c.attempt)?.routeId === c.routeId;
      }
    });
  }

  apply(effects: readonly LifeEffect[] = []): LifeChange[] {
    const changes: LifeChange[] = [];
    for (const e of effects) {
      if (e.kind === 'stat') this.stats.set(e.stat, this.stat(e.stat) + e.add);
      else if (e.kind === 'flag') this.flags.set(e.flag, e.value ?? true);
      else {
        const change = this.progress.recordEffect(e);
        if (change) changes.push(change);
      }
    }
    return changes;
  }

  record(eventId: string, choiceId: string | null): void {
    this.history.push({ eventId, choiceId });
  }

  toJSON(): LifeStateData {
    const progress = this.progress.save();
    return { v: 1, stats: Object.fromEntries(this.stats), flags: Object.fromEntries(this.flags),
      history: this.history.map(h => ({ ...h })), ...(progress ? { progress } : {}) };
  }

  /** 壊れた・形式違いのデータは空の状態として扱う（不正な値だけを捨てる）。 */
  static from(raw: unknown, worldId?: string): LifeState {
    if (!isRecord(raw) || raw.v !== 1) return new LifeState(undefined, worldId);
    const data = raw as Partial<LifeStateData>;
    const state = new LifeState(data.progress, worldId);
    for (const [k, v] of Object.entries(isRecord(data.stats) ? data.stats : {})) {
      if (typeof v === 'number' && Number.isFinite(v)) state.stats.set(k, v);
    }
    for (const [k, v] of Object.entries(isRecord(data.flags) ? data.flags : {})) {
      if (typeof v === 'boolean') state.flags.set(k, v);
    }
    for (const h of Array.isArray(data.history) ? data.history : []) {
      if (h && typeof h.eventId === 'string' && (typeof h.choiceId === 'string' || h.choiceId === null)) {
        state.history.push({ eventId: h.eventId, choiceId: h.choiceId });
      }
    }
    return state;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
