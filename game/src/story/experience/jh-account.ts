import type { PhoneModel } from '../../phone/model';
import { characterLine } from '../../events/dialog';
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
// Retired registration choices are recognized only for saved history and the later leak notice.
const LEGACY_SETUP_CHOICES = ACCOUNT_WORDS.flatMap((word, i) => ACCOUNT_SUFFIXES.map((suffix, j) => ({
  id: accountChoiceId(i, j), label: word + suffix,
  result: ['アカウントができた。ハルに登録できたことを知らせよう。'],
})));
export const LEGACY_GAME_ACCOUNT_CHOICES = ['reuse', 'unique', ...LEGACY_SETUP_CHOICES.map(choice => choice.id)];

const LEGACY_GUEST_CHOICES = [
  { id: 'guest-rock', label: 'グー', result: ['ハルもグー。あいこだ！', '「また遊ぼうね！」'] },
  { id: 'guest-scissors', label: 'チョキ', result: ['ハルはグー。今回はハルの勝ち。', '「また遊ぼうね！」'] },
  { id: 'guest-paper', label: 'パー', result: ['ハルはグー。今回は自分の勝ち！', '「また遊ぼうね！」'] },
];
export const JH_ACCOUNT: StoryEventDef = {
  id: JH_ACCOUNT_ID, title: 'ハルからゲームの誘い', category: 'daily', speaker: 'ハル',
  trigger: { eventKey: JH_ACCOUNT_ID },
  intro: ['最近クラスパズルっていうゲームで遊んでるんだ。よかったら一緒にやらない？'],
  prompt: 'ハルからの誘いにどう返そう？',
  choices: [
    { id: 'friend-play', label: 'あとで一緒に遊ぶ', result: [characterLine('ストアでクラスパズルを入手してね。アプリの初回設定が済んだら、フレンドマッチで僕を選べるよ！')] },
    { id: 'guest-skip', label: '今日は遊ばない', result: [characterLine('了解！ また今度ね。')] },
  ],
};
/** Retain both generations of retired registration history without offering them to new players. */
export function juniorHighAccountEvaluationEvents(events: readonly StoryEventDef[], legacy: readonly StoryEventDef[]): StoryEventDef[] {
  const previous = legacy.find(event => event.id === JH_ACCOUNT_ID);
  return events.map(event => event.id === JH_ACCOUNT_ID && previous ? {
    ...event, category: previous.category, choices: [...(event.choices ?? []), ...LEGACY_GUEST_CHOICES, ...LEGACY_SETUP_CHOICES, ...(previous.choices ?? [])],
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
    text: '最近クラスパズルにハマってるんだ。一緒に遊ばない？ ストアから入手して、初回設定が済んだらフレンドマッチで僕を選んでね！' });
}
