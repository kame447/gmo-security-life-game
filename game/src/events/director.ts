/**
 * 人生イベントの進行：きっかけの判定 → 導入の会話 → 選択 → 結果・状態変化・履歴。
 * session/game.ts の MapEventSink として接続し、該当するイベントがなければ既定の台詞に任せる。
 * 表示は ui/life-event-panel.ts が担当する（ここは DOM に依存しない）。
 */
import type { MapEvent, MapEventSink } from '../core/types';
import type { LifeChange, LifeCheckResult } from '../life/types';
import { validateLifeEvents, type LifeChoiceDef, type LifeEventDef } from './life-events';
import { LifeState } from './life-state';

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
  check?: LifeCheckResult;
  changes?: LifeChange[];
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

  onMapEvent(e: MapEvent): { speaker?: string; lines: string[] } | void {
    if (e.type !== 'interact' || this.current) return;
    const event = this.available(e.eventKey);
    if (!event) return;
    if (!event.choices?.length) {
      this.state.apply(event.effects);
      this.state.record(event.id, null);
      return { speaker: event.speaker, lines: [...event.intro] };
    }
    this.current = { event, areaId: e.areaId, interactionId: e.interactionId };
    return { speaker: event.speaker, lines: event.intro.length ? [...event.intro] : [event.prompt ?? ''] };
  }

  /**
   * 話しかけずに始めるイベント（ストーリーの強制イベントなど）。条件・発生回数はここでは見ない（呼び出し側が判断する）。
   * 選択肢があれば選択待ちにし、導入の台詞を返す。選択待ちの間や未定義の id なら null。
   */
  begin(eventId: string, origin: { areaId: string; interactionId?: string; speaker?: string }): { speaker?: string; lines: string[] } | null {
    if (this.current) return null;
    const event = this.defs.find(def => def.id === eventId);
    if (!event) return null;
    const speaker = origin.speaker ?? event.speaker;
    if (!event.choices?.length) {
      this.state.apply(event.effects);
      this.state.record(event.id, null);
      return { speaker, lines: [...event.intro] };
    }
    this.current = { event, areaId: origin.areaId, interactionId: origin.interactionId ?? '', speaker: origin.speaker };
    return { speaker, lines: event.intro.length ? [...event.intro] : [event.prompt ?? ''] };
  }

  /** 選択を確定し、影響と履歴を反映して結果の台詞を返す。選択待ちでない・不明な選択肢なら null。 */
  choose(choiceId: string): LifeEventOutcome | null {
    const event = this.current?.event;
    let choice = event?.choices?.find(c => c.id === choiceId);
    if (!event || !choice) return null;
    this.current = null;
    const previous = choice.check && this.state.checkResult(choice.check.id, choice.check.attempt);
    if (previous?.choiceId) choice = event.choices?.find(item => item.id === previous.choiceId) ?? choice;
    const def = choice.check;
    const check = def && (previous ?? this.state.resolveCheck(def, choice.id));
    const route = check && def && (check.succeeded ? def.success : def.failure);
    const changes = previous ? [] : this.state.apply([...(choice.effects ?? []), ...(route?.effects ?? [])]);
    if (!previous) this.state.record(event.id, choice.id);
    const lines = def?.reveal === 'later' || !route ? choice.result : route.result;
    return { event, choice, lines: [...lines], ...(check ? { check } : {}), ...(changes.length ? { changes } : {}) };
  }

  /** 選ばずに中断した（やり直し等）。経験として記録しないので、次に話しかけたとき再発生する。 */
  cancel(): void { this.current = null; }
}
