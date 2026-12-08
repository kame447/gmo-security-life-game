/**
 * 人生イベントの進行：きっかけの判定 → 導入の会話 → 選択 → 結果・状態変化・履歴。
 * session/game.ts の MapEventSink として接続し、該当するイベントがなければ既定の台詞に任せる。
 * 表示は ui/life-event-panel.ts が担当する（ここは DOM に依存しない）。
 */
import type { MapEvent, MapEventSink } from '../core/types';
import { lifeChangeText } from '../life/progress';
import type { LifeChange, LifeCheckResult } from '../life/types';
import { validateLifeEvents, type LifeChoiceDef, type LifeEventDef } from './life-events';
import { LifeState } from './life-state';
import { dialogReply, narrationLine, systemLine, type DialogLine, type DialogReply } from './dialog';

function resultDialogue(event: LifeEventDef, result: readonly DialogLine[]): Omit<DialogReply, 'speaker'> {
  const { lines, sources } = dialogReply(undefined, event.narrateResults
    ? result.map(line => typeof line === 'string' ? narrationLine(line) : line) : result);
  return { lines, ...(sources ? { sources } : {}) };
}

export interface PendingLifeChoice {
  event: LifeEventDef;
  /** 話しかけた相手（名前の解決に使う）。 */
  areaId: string;
  interactionId: string;
  /** 会話欄に出す名前を差し替えるとき（メールで届いた知らせの差出人など）。省略時は event.speaker。 */
  speaker?: string;
}

export interface LifeEventOutcome {
  event: LifeEventDef;
  choice: LifeChoiceDef;
  lines: string[];
  sources?: DialogReply['sources'];
  check?: LifeCheckResult;
  changes?: LifeChange[];
  replayed?: true;
  deferred?: true;
}

export class LifeEventDirector implements MapEventSink {
  private readonly defs: readonly LifeEventDef[];
  private current: PendingLifeChoice | null = null;

  constructor(defs: readonly LifeEventDef[], readonly state: LifeState = new LifeState()) {
    const errors = validateLifeEvents(defs);
    if (errors.length) throw new Error(`人生イベントの定義に不備があります:\n${errors.join('\n')}`);
    this.defs = defs;
  }

  /** 選択待ちのイベント。導入の会話中から選択が終わるまで残る。 */
  get pending(): PendingLifeChoice | null { return this.current; }

  /** その eventKey で今発生するイベント（定義順で最初の 1 件）。 */
  available(eventKey: string): LifeEventDef | undefined {
    return this.defs.find(def => def.trigger.eventKey === eventKey &&
      !((def.once ?? true) && this.state.experienced(def.id)) &&
      this.state.meets(def.when));
  }

  /** Story steps can skip a branch before calling begin(), which also supports forced events. */
  meetsConditions(eventId: string): boolean {
    const def = this.defs.find(event => event.id === eventId);
    return def !== undefined && this.state.meets(def.when);
  }

  onMapEvent(e: MapEvent): DialogReply | void {
    if (e.type !== 'interact' || this.current) return;
    const event = this.available(e.eventKey);
    if (!event) return;
    return this.begin(event.id, e) ?? undefined;
  }

  /**
   * 話しかけずに始めるイベント。呼び出し側が条件と発生回数を確認する。再挑戦の条件はここでも確認する。
   * 選択肢があれば選択待ちにし、導入の台詞を返す。選択待ちの間や未定義の id なら null。
   */
  begin(eventId: string, origin: { areaId: string; interactionId?: string; speaker?: string; choiceIds?: readonly string[] }): DialogReply | null {
    if (this.current) return null;
    const definition = this.defs.find(def => def.id === eventId);
    if (!definition) return null;
    const choices = origin.choiceIds && definition.choices?.filter(choice => origin.choiceIds!.includes(choice.id));
    if (origin.choiceIds && (!choices?.length || origin.choiceIds.some(id => !choices.some(choice => choice.id === id)))) return null;
    const event = choices ? { ...definition, choices } : definition;
    // Retries are recognized only at their authored opportunity, after its conditions are met.
    if (event.choices?.some(choice => (choice.check?.attempt ?? 1) > 1) && !this.state.meets(event.when)) return null;
    const speaker = origin.speaker ?? event.speaker;
    if (!event.choices?.length) {
      const changes = this.state.apply(event.effects);
      this.state.record(event.id, null);
      return dialogReply(speaker, [...event.intro, ...changes.map(change => systemLine(lifeChangeText(change), '成長の記録'))]);
    }
    this.current = { event, areaId: origin.areaId, interactionId: origin.interactionId ?? '', speaker: origin.speaker };
    return dialogReply(speaker, event.intro.length ? event.intro : [systemLine(event.prompt ?? '', '選択')]);
  }

  /** 選択を確定し、影響と履歴を反映して結果の台詞を返す。選択待ちでない・不明な選択肢なら null。 */
  choose(choiceId: string): LifeEventOutcome | null {
    const event = this.current?.event;
    let choice = event?.choices?.find(c => c.id === choiceId);
    if (!event || !choice) return null;
    this.current = null;
    if (choice.defer) return { event, choice, ...resultDialogue(event, choice.result), deferred: true };
    // noReplay の選択肢（判定済みの旧い試験など）は、確定済みの結果を引き継がず、通常どおり記録する。
    const previous = choice.noReplay ? undefined : event.choices?.flatMap(item => item.check ? [this.state.checkResult(item.check.id, item.check.attempt)] : [])
      .find(result => result !== undefined);
    if (previous?.choiceId) choice = event.choices?.find(item => item.id === previous.choiceId) ?? choice;
    const def = choice.check;
    const check = def && (previous ?? this.state.resolveCheck(def, choice.id));
    const route = check && def && (check.succeeded ? def.success : def.failure);
    const changes = previous ? [] : this.state.apply([...(choice.effects ?? []), ...(route?.effects ?? [])]);
    if (!previous) this.state.record(event.id, choice.id);
    const dialogue = resultDialogue(event, def?.reveal === 'later' || !route ? choice.result : route.result);
    return { event, choice, ...dialogue, ...(check ? { check } : {}), ...(changes.length ? { changes } : {}),
      ...(previous ? { replayed: true } : {}) };
  }

  /** 選ばずに中断した（やり直し等）。経験として記録しないので、次に話しかけたとき再発生する。 */
  cancel(): void { this.current = null; }
}
