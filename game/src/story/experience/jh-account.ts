import type { PhoneModel } from '../../phone/model';
import { HS_TRIP_CONTACT, HS_TRIP_THREAD } from '../../data/hs-phone';
import type { StoryEventDef } from '../score';
import type { ExperiencePosition, ExperienceRegistration } from './registry';

export const JH_ACCOUNT_ID = 'story.jh.first-account';
export const JH_ACCOUNT_THREAD = HS_TRIP_THREAD;
export const JH_ACCOUNT_MESSAGE = 'jh-first-account-invite';
/** Fixed game-only pieces, not a field for real credentials. Save only their opaque choice ID. */
export const ACCOUNT_WORDS = ['Maple', 'Orbit', 'Panda'] as const;
export const ACCOUNT_SUFFIXES = ['-47Q', '-82M', '-63K'] as const;
export function accountChoiceId(word: number, suffix: number): string {
  return 'setup-' + (word + 1) + '-' + (suffix + 1);
}
export const JH_ACCOUNT: StoryEventDef = {
  id: JH_ACCOUNT_ID, title: '初めてのアカウント', category: 'daily', speaker: '自分',
  trigger: { eventKey: JH_ACCOUNT_ID },
  intro: ['ハルとゲームで遊ぶことになった。ゲームステーションで自分のアカウントを作ろう。'],
  prompt: 'ゲームステーション：新規登録',
  choices: ACCOUNT_WORDS.flatMap((word, i) => ACCOUNT_SUFFIXES.map((suffix, j) => ({
    id: accountChoiceId(i, j), label: word + suffix,
    result: ['アカウントができた。ハルに登録できたことを知らせよう。'],
  }))),
};
/** Retain scores and memories from old saves without offering those retired decisions in the new scene. */
export function juniorHighAccountEvaluationEvents(events: readonly StoryEventDef[], legacy: readonly StoryEventDef[]): StoryEventDef[] {
  const previous = legacy.find(event => event.id === JH_ACCOUNT_ID);
  return events.map(event => event.id === JH_ACCOUNT_ID && previous ? {
    ...event, category: previous.category, choices: [...(event.choices ?? []), ...(previous.choices ?? [])],
  } : event);
}
export const JH_ACCOUNT_REGISTRATION: ExperienceRegistration = {
  events: [JH_ACCOUNT],
  scenes: [{ scene: { event: JH_ACCOUNT, trigger: { type: 'chat', target: JH_ACCOUNT_THREAD } },
    mode: 'required', at: { stageId: 'junior-high', stepIds: [JH_ACCOUNT_ID] } }],
};
export function deliverJuniorHighAccountInvite(position: ExperiencePosition, phone: Pick<PhoneModel, 'ensureChatThread' | 'deliverChatMessage'>, atMs: number): void {
  if (position.stageId !== 'junior-high' || position.stepId !== JH_ACCOUNT_ID) return;
  if (!phone.ensureChatThread(JH_ACCOUNT_THREAD, HS_TRIP_CONTACT)) return;
  phone.deliverChatMessage(JH_ACCOUNT_THREAD, { id: JH_ACCOUNT_MESSAGE, from: HS_TRIP_CONTACT.id, atMs,
    text: 'ゲームステーションで対戦しない？ アカウントを作ったら、部屋を開いて待ってるよ！ トークを閉じたら登録画面に進めるよ。' });
}
