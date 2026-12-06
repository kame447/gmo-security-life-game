import type { LifeState } from '../../events/life-state';
import type { PhoneModel } from '../../phone/model';
import type { ChatScene } from '../../ui/phone-chat';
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
/** 誘いには、会話の選択肢ではなくスマホのトークの返事ボタンで答える（juniorHighInviteChatScene）。 */
export const JH_ACCOUNT_REGISTRATION: ExperienceRegistration = { events: [JH_ACCOUNT] };

export type JuniorHighInviteChoice = 'friend-play' | 'guest-skip';
/** トークの返事ボタンで送る文と、ハルの返事。選んだ ID は従来の選択肢と同じ。 */
export const JH_ACCOUNT_ANSWERS: Readonly<Record<JuniorHighInviteChoice, { label: string; outgoing: string; reply: string }>> = {
  'friend-play': {
    label: '遊んでみる', outgoing: 'いいね、やってみる！ ストアで入れてみるよ。',
    reply: 'やった！ ストアでクラスパズルを入手して、初回設定が済んだらフレンドマッチで僕を選んでね！',
  },
  'guest-skip': { label: '今日は遊ばない', outgoing: 'ごめん、今日はやめておくね。', reply: '了解！ また今度ね。' },
};
export const JH_ACCOUNT_REPLY = 'jh-first-account-reply';

/** 誘いのステップの間だけ、ハルのトークに「遊んでみる／今日は遊ばない」の返事ボタンを出す。 */
export function juniorHighInviteChatScene(threadId: string, position: ExperiencePosition,
  life: Pick<LifeState, 'experienced'>, commit: (choice: JuniorHighInviteChoice) => void): ChatScene | undefined {
  if (threadId !== JH_ACCOUNT_THREAD || position.stageId !== 'junior-high' || position.stepId !== JH_ACCOUNT_ID ||
      life.experienced(JH_ACCOUNT_ID)) return undefined;
  return {
    replies: Object.values(JH_ACCOUNT_ANSWERS).map(answer => ({ label: answer.label, text: answer.outgoing })),
    offlineHint: '通信残量がありません。データの残量が戻ったら、ハルに返事しよう。',
    onSent: message => {
      const choice = (Object.keys(JH_ACCOUNT_ANSWERS) as JuniorHighInviteChoice[]).find(id => JH_ACCOUNT_ANSWERS[id].outgoing === message.text);
      if (choice) commit(choice);
    },
  };
}

export function deliverJuniorHighInviteReply(phone: Pick<PhoneModel, 'deliverChatMessage'>, choice: JuniorHighInviteChoice, atMs: number): void {
  phone.deliverChatMessage(JH_ACCOUNT_THREAD, { id: JH_ACCOUNT_REPLY, from: HS_TRIP_CONTACT.id, atMs, text: JH_ACCOUNT_ANSWERS[choice].reply });
}
export function deliverJuniorHighAccountInvite(position: ExperiencePosition, phone: Pick<PhoneModel, 'ensureChatThread' | 'deliverChatMessage'>, atMs: number): void {
  if (position.stageId !== 'junior-high' || position.stepId !== JH_ACCOUNT_ID) return;
  if (!phone.ensureChatThread(JH_ACCOUNT_THREAD, HS_TRIP_CONTACT)) return;
  phone.deliverChatMessage(JH_ACCOUNT_THREAD, { id: JH_ACCOUNT_MESSAGE, from: HS_TRIP_CONTACT.id, atMs,
    text: '最近クラスパズルにハマってるんだ。一緒に遊ばない？ ストアから入手して、初回設定が済んだらフレンドマッチで僕を選んでね！' });
}
