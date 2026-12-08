/**
 * 人生イベントの定義（データ）の型と検証。
 * イベントの中身（台詞・選択肢・影響）はデータとして分け、進行処理（director.ts）に個別イベントの分岐を書かない。
 * 共通仕様：docs/features/events.md、実装の範囲：docs/features/life-events.md。
 */

import { lifePerson } from '../life/people';
import { isLifeId } from '../life/progress';
import { LIFE_TUNING } from '../life/tuning';
import type { DialogLine } from './dialog';
import { ABILITY_LABELS, RELATIONSHIP_LABELS, type LifeCheckDef, type LifeGrowthCondition, type LifeGrowthEffect } from '../life/types';

/** 日常イベントとセキュリティイベントの区別。配分（7:3〜6:4 目安）の集計に使う。 */
export type LifeEventCategory = 'daily' | 'security';

/** 選択に伴う状態の変化。stat と flag は既存イベントも使う。 */
export type LifeEffect =
  | { kind: 'stat'; stat: string; add: number }
  | { kind: 'flag'; flag: string; value?: boolean }
  | LifeGrowthEffect;

/** 発生条件。すべて満たしたときだけ発生する。過去の選択を後のイベントの条件にできる。 */
export type LifeCondition =
  | { kind: 'flag'; flag: string; value?: boolean }
  | { kind: 'experienced'; eventId: string; value?: boolean }
  | { kind: 'chose'; eventId: string; choiceId: string }
  | LifeGrowthCondition;

export interface LifeChoiceDef {
  id: string;
  /** 選択肢の短い表示名。 */
  label: string;
  /** 選んだ後に会話欄で順に表示する結果。 */
  result: DialogLine[];
  effects?: LifeEffect[];
  check?: LifeCheckDef;
  /** 判定はせず、選択肢に「試験前の見込み」だけを表示する（合否は後の試験の提出で決まる）。 */
  estimate?: LifeCheckDef;
  /** 同じイベントの判定がすでに確定していても、その結果を引き継がず通常の選択として記録する（判定済みの旧い選択肢用）。 */
  noReplay?: true;
  /** Close the choice and return to preparation without completing the event. */
  defer?: true;
}

export interface LifeEventDef {
  id: string;
  title: string;
  category: LifeEventCategory;
  /** きっかけ：この eventKey を持つ NPC・物に話しかけたとき（core/types の InteractionDef.eventKey）。 */
  trigger: { eventKey: string };
  /** 一度経験したら再発生しない。省略時は true。 */
  once?: boolean;
  when?: LifeCondition[];
  /** 省略時は話しかけた相手の名前。 */
  speaker?: string;
  /** 選択肢の前に会話欄で順に表示する導入。 */
  intro: DialogLine[];
  /** 選択肢と一緒に表示する問いかけ。choices がないイベントでは使わない。 */
  prompt?: string;
  /** この出来事で、話者を指定していない結果は地の文として扱う。 */
  narrateResults?: true;
  /** Show the current wallet when money is part of the decision. */
  showWallet?: boolean;
  /** 省略または空なら、導入だけで終わる会話イベント（経験と影響は記録する）。 */
  choices?: LifeChoiceDef[];
  /** 選択肢がないイベントの影響。 */
  effects?: LifeEffect[];
}

/** 定義の不備を見つけて文で返す。空配列なら妥当。 */
export function validateLifeEvents(defs: readonly LifeEventDef[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const def of defs) {
    const at = `イベント ${def.id || '(id なし)'}`;
    if (!def.id) errors.push(`${at}: id が空です`);
    if (ids.has(def.id)) errors.push(`${at}: id が重複しています`);
    ids.add(def.id);
    if (!def.title) errors.push(`${at}: title が空です`);
    if (!def.trigger?.eventKey) errors.push(`${at}: trigger.eventKey が空です`);
    const choices = def.choices ?? [];
    if (!def.intro.length && !choices.length) errors.push(`${at}: intro も choices も空です`);
    if (choices.length && !def.prompt) errors.push(`${at}: 選択肢があるのに prompt が空です`);
    if (choices.length === 1) errors.push(`${at}: 選択肢が 1 つだけです`);
    const choiceIds = new Set<string>();
    for (const choice of choices) {
      if (!choice.id || choiceIds.has(choice.id)) errors.push(`${at}: 選択肢の id が空か重複しています（${choice.id}）`);
      choiceIds.add(choice.id);
      if (!choice.label) errors.push(`${at}: 選択肢 ${choice.id} の label が空です`);
      if (choice.defer && (choice.check || choice.effects?.length)) errors.push(`${at}: 準備に戻る選択に判定や効果を設定できません`);
      if (!choice.result.length) errors.push(`${at}: 選択肢 ${choice.id} の result が空です`);
      for (const e of choice.effects ?? []) errors.push(...effectErrors(e, `${at} / ${choice.id}`));
    }
    for (const e of def.effects ?? []) errors.push(...effectErrors(e, at));
  }
  // Conditions may refer to events defined later, so check references after collecting ids.
  for (const def of defs) {
    for (const c of def.when ?? []) {
      if (c.kind !== 'experienced' && c.kind !== 'chose') continue;
      const target = defs.find(d => d.id === c.eventId);
      if (!target) { errors.push(`イベント ${def.id}: 条件が存在しないイベント ${c.eventId} を参照しています`); continue; }
      if (c.kind === 'chose' && !(target.choices ?? []).some(ch => ch.id === c.choiceId)) {
        errors.push(`イベント ${def.id}: 条件が存在しない選択肢 ${c.eventId}/${c.choiceId} を参照しています`);
      }
    }
  }
  errors.push(...checkErrors(defs));
  return errors;
}

function effectErrors(e: LifeEffect, at: string): string[] {
  if (e.kind === 'ability') {
    return Object.hasOwn(ABILITY_LABELS, e.ability) && Object.hasOwn(LIFE_TUNING.growth, e.gain) && nonblank(e.reason)
      ? [] : [`${at}: 能力の効果に能力 ID・増加量・理由が必要です`];
  }
  if (e.kind === 'relationship') {
    const gain = e.gain === undefined || Object.hasOwn(LIFE_TUNING.growth, e.gain);
    const memory = !e.memory || (isLifeId(e.memory.id) && nonblank(e.memory.label));
    return lifePerson(e.personId) && nonblank(e.reason) && (e.gain || e.memory) && gain && memory
      ? [] : [`${at}: 関係の効果に登録済みの人物・変化・理由が必要です`];
  }
  if (e.kind === 'stat') {
    if (!e.stat) return [`${at}: stat の名前が空です`];
    if (!Number.isFinite(e.add)) return [`${at}: stat ${e.stat} の add が数値ではありません`];
    return [];
  }
  return e.kind !== 'flag' || e.flag ? [] : [`${at}: flag の名前が空です`];
}

const nonblank = (v: unknown): v is string => typeof v === 'string' && Boolean(v.trim());
const attemptKey = (id: string, attempt = 1): string => `${id}:${attempt}`;
type CheckReferences = { eventId: string; success: Set<string>; failure: Set<string> };

function checkErrors(defs: readonly LifeEventDef[]): string[] {
  const errors: string[] = [];
  const references = new Map<string, CheckReferences>();
  const checkFlags = new Set<string>();
  for (const event of defs) {
    const allEffects = [...(event.effects ?? [])];
    for (const choice of event.choices ?? []) {
      allEffects.push(...(choice.effects ?? []));
      const check = choice.check;
      if (!check) continue;
      const at = `イベント ${event.id} / ${choice.id}`;
      if (event.category === 'security') errors.push(`${at}: セキュリティイベントに人生判定を設定できません`);
      errors.push(...validateCheckDefinition(check, at));
      const key = attemptKey(check.id, check.attempt);
      const info = references.get(key) ?? { eventId: event.id, success: new Set<string>(), failure: new Set<string>() };
      if (info.eventId !== event.id) errors.push(`${at}: 異なるイベントで同じ判定 ID と挑戦回数を使っています（${key}）`);
      for (const [result, route] of [['success', check.success], ['failure', check.failure]] as const) {
        if (!route) continue;
        info[result].add(route.id);
        for (const effect of route.effects ?? []) {
          errors.push(...effectErrors(effect, at));
          if (effect.kind === 'flag') checkFlags.add(effect.flag);
        }
      }
      references.set(key, info);
    }
    if (event.category === 'security' && allEffects.some(e => e.kind === 'ability' || e.kind === 'relationship')) {
      errors.push(`イベント ${event.id}: セキュリティイベントに能力・人物別の関係の効果を設定できません`);
    }
  }

  for (const event of defs) {
    const at = `イベント ${event.id}`;
    const conditions = event.when ?? [];
    for (const condition of conditions) {
      if (condition.kind === 'relationship' || condition.kind === 'shared-memory') {
        if (event.category === 'security') errors.push(`${at}: セキュリティイベントに人物別の関係を条件にできません`);
        if (!lifePerson(condition.personId)) errors.push(`${at}: 条件の人物 ID が未登録です（${condition.personId}）`);
        if (condition.kind === 'relationship' && !Object.hasOwn(RELATIONSHIP_LABELS, condition.minLevel)) {
          errors.push(`${at}: 関係の段階が不正です`);
        }
        if (condition.kind === 'shared-memory' && !isLifeId(condition.memoryId)) errors.push(`${at}: 思い出の ID が不正です`);
      } else if (condition.kind === 'check-route') {
        if (event.category === 'security') errors.push(`${at}: セキュリティイベントに人生判定の結果を条件にできません`);
        const result = references.get(attemptKey(condition.checkId, condition.attempt));
        const allowed = (condition.succeeded !== false && result?.success.has(condition.routeId)) ||
          (condition.succeeded !== true && result?.failure.has(condition.routeId));
        if (!allowed) errors.push(`${at}: 判定の進路条件が未定義です（${condition.checkId}/${condition.routeId}）`);
        else if (result?.eventId === event.id) errors.push(`${at}: イベント自身の判定を発生条件にできません`);
      } else if (event.category === 'security' && condition.kind === 'flag' && checkFlags.has(condition.flag)) {
        errors.push(`${at}: セキュリティイベントに人生判定が設定するフラグを条件にできません`);
      }
    }
    for (const { check } of event.choices ?? []) {
      const attempt = check?.attempt ?? 1;
      if (!check || attempt <= 1) continue;
      const previous = references.get(attemptKey(check.id, attempt - 1));
      const failedBefore = conditions.some(c => c.kind === 'check-route' && c.checkId === check.id &&
        (c.attempt ?? 1) === attempt - 1 && previous?.failure.has(c.routeId) &&
        (c.succeeded === false || (c.succeeded === undefined && !previous.success.has(c.routeId))));
      if (!failedBefore) errors.push(`${at}: 再挑戦には前回の失敗進路を条件に指定してください（${check.id}）`);
    }
  }
  return errors;
}

function validateCheckDefinition(check: LifeCheckDef, at: string): string[] {
  const errors: string[] = [];
  if (!isLifeId(check.id) || !Number.isSafeInteger(check.attempt ?? 1) || (check.attempt ?? 1) < 1 ||
      !Object.hasOwn(LIFE_TUNING.check.base, check.base)) errors.push(`${at}: 判定の ID・挑戦回数・基本値を確認してください`);
  for (const [label, route] of [['成功', check.success], ['失敗', check.failure]] as const) {
    if (!route || !isLifeId(route.id) || !nonblank(route.label) || !Array.isArray(route.result) ||
        !route.result.length || !route.result.every(nonblank)) errors.push(`${at}: ${label}時の進路 ID・表示名・結果の台詞が必要です`);
    if (check.reveal === 'later' && route?.effects?.length) errors.push(`${at}: 発表を後で行う判定の効果は発表以降のイベントに設定してください`);
  }
  if (check.success?.id && check.success.id === check.failure?.id) errors.push(`${at}: 失敗時には別の進路が必要です`);
  for (const ability of check.abilities ?? []) {
    if (!Object.hasOwn(ABILITY_LABELS, ability.ability) || !Object.hasOwn(LIFE_TUNING.check.abilityWeight, ability.weight)) {
      errors.push(`${at}: 判定の能力または係数が不正です`);
    }
  }
  for (const help of check.help ?? []) {
    if (!lifePerson(help.personId) || !nonblank(help.label) || (help.memoryId !== undefined && !isLifeId(help.memoryId)) ||
        (help.minLevel !== undefined && !Object.hasOwn(RELATIONSHIP_LABELS, help.minLevel))) errors.push(`${at}: 手助けの定義が不正です`);
  }
  for (const prep of check.preparation ?? []) {
    if (!isLifeId(prep.flag) || !nonblank(prep.label) || !Object.hasOwn(LIFE_TUNING.check.preparation, prep.bonus)) {
      errors.push(`${at}: 準備の定義が不正です`);
    }
  }
  return errors;
}
