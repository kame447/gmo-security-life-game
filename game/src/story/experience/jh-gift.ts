import type { LifeState } from '../../events/life-state';
import type { LifeEventOutcome } from '../../events/director';
import { characterLine, innerLine, narrationLine } from '../../events/dialog';
import type { FriendshipLevel } from '../../life/types';
import type { PhoneModel } from '../../phone/model';
import type { PlayerAssets } from '../../state/assets';
import { juniorHighClassroom, type JuniorHighGrade } from '../jh-classrooms';
import type { StoryEventDef } from '../score';
import type { StorySave } from '../state';

export const JH_GIFT_ID = 'story.jh.gift';
export const JH_GIFT_PREPARE_ID = 'story.jh.gift.prepare';
export const JH_GIFT_BOOK_ITEM = 'paperback-book';
/** 要利用者判断。既存の「気軽に話せる」（3点）を提案値とする。 */
export const JH_BIRTHDAY_MIN_RELATIONSHIP: FriendshipLevel = 'familiar';
const BOOK = 'give-paperback';
const CARD = 'give-handmade-card';
const AOI = { id: 'school.junior-high.classmate', name: 'アオイ', icon: 'friend' };
const THREAD = 'aoi';
export const JH_AOI_MEET_ID = 'story.jh.aoi.meet';
const ACTOR = 'school.classmate';

const meet: StoryEventDef = {
  id: JH_AOI_MEET_ID, title: 'クラスメイトと自己紹介', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_AOI_MEET_ID },
  intro: ['こんにちは。私はアオイ。休み時間によく本を読んでるんだ。'],
  effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'クラスでアオイと自己紹介した' }],
};

const CLASSMATES = 'クラスメイト';

/** アオイ本人は誕生日を告げない。雑談に加わったクラスメイトの一言で、数日前に知る。 */
const prepare: StoryEventDef = {
  id: JH_GIFT_PREPARE_ID, title: 'アオイとクラスメイトの雑談', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_GIFT_PREPARE_ID },
  intro: ['この前の本、もうすぐ読み終わりそう。', characterLine('アオイ、もうすぐ誕生日だよね？', CLASSMATES), 'え、覚えてたの？'],
  prompt: 'どうする？',
  choices: [
    { id: 'plan-gift', label: '覚えておく', result: [innerLine('アオイは文庫本をよく読んでいる。何か考えてみようかな。')] },
    { id: 'skip', label: '聞き流す', result: [innerLine('そのうち、また話す機会もあるだろう。')] },
  ],
};

const gift: StoryEventDef = {
  id: JH_GIFT_ID, title: 'アオイの誕生日', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_GIFT_ID },
  intro: [narrationLine('数日後。今日はアオイの誕生日だ。'), characterLine('今日は風が冷たいね。')],
  prompt: 'アオイに声をかける',
  choices: [
    { id: BOOK, label: 'かばんの文庫本を渡す', result: [narrationLine('文庫本をアオイに手渡した。'), characterLine('あ、この本！ 帰ったらさっそく読もう。')],
      score: { ties: 1 }, memory: 'アオイの誕生日に、本屋で選んだ文庫本を手渡した。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイに文庫本を贈った',
        memory: { id: 'jh.gift.book', label: 'アオイに文庫本を手渡した' } }] },
    { id: CARD, label: '手作りのカードを渡す', result: [narrationLine('紙に小さな絵とお祝いの言葉を書いて渡した。'),
      characterLine('ありがとう。机の前に飾ろうかな。')],
      score: { ties: 1 }, memory: 'アオイの誕生日に、手描きのカードを贈った。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイに手作りのカードを贈った',
        memory: { id: 'jh.gift.card', label: 'アオイに手描きのカードを渡した' } }] },
    { id: 'congratulate', label: '「誕生日おめでとう」と伝える', result: [characterLine('誕生日おめでとう！', '自分'),
      characterLine('覚えていてくれたんだね。ありがとう！')],
      score: { ties: 1 }, memory: 'アオイの誕生日に、お祝いの言葉を伝えた。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイにお祝いの言葉を伝えた',
        memory: { id: 'jh.gift.words', label: 'アオイにおめでとうと伝えた' } }] },
    { id: 'keep-looking', label: 'あとで声をかける', result: [innerLine('また話しかけよう。')], defer: true },
  ],
};

export function juniorHighGiftRegistration() {
  return { events: [meet, prepare, gift] };
}

/** After students have settled into school, with a completed conversation or shared activity. */
export function availableJuniorHighBirthday(story: StorySave, stageId: string,
  life: Pick<LifeState, 'meets' | 'experienced' | 'chose' | 'history'>, areaId: string, eventKey: string,
  juniorGrade: JuniorHighGrade = 1): string | undefined {
  if (stageId !== 'junior-high' || (story.phase !== 'stage' && story.phase !== 'milestone') ||
      !story.stepsDone.includes('story.jh.club') || eventKey !== ACTOR || !juniorHighClassroom(juniorGrade).areaIds.includes(areaId) ||
      !life.meets([{ kind: 'relationship', personId: AOI.id, minLevel: JH_BIRTHDAY_MIN_RELATIONSHIP }])) return;
  if (Object.hasOwn(story.choices, JH_GIFT_ID) || story.stepsDone.includes(JH_GIFT_ID) || life.experienced(JH_GIFT_ID)) return;
  const plan = story.choices[JH_GIFT_PREPARE_ID];
  if (plan === 'plan-gift' || life.chose(JH_GIFT_PREPARE_ID, 'plan-gift')) return daysPassedSince(life, JH_GIFT_PREPARE_ID) ? JH_GIFT_ID : undefined;
  if (plan === 'skip' || life.chose(JH_GIFT_PREPARE_ID, 'skip')) return;
  return JH_GIFT_PREPARE_ID;
}

/** 知った当日に誕生日は来ない。ほかの出来事（授業や放課後など）を挟んでから当日になる。履歴にない旧セーブは挟んだものとみなす。 */
function daysPassedSince(life: Pick<LifeState, 'history'>, eventId: string): boolean {
  const at = life.history.findIndex(entry => entry.eventId === eventId);
  return at < 0 || at < life.history.length - 1;
}

/** Both the panel and the choice commit see live inventory. */
export function bindJuniorHighGiftInventory(events: readonly StoryEventDef[], bookQuantity: () => number): StoryEventDef[] {
  return events.map(event => {
    if (event.id !== JH_GIFT_ID) return event;
    return { ...event, get choices() {
      return bookQuantity() > 0 ? event.choices : event.choices?.filter(choice => choice.id !== BOOK);
    } };
  });
}

/** Append retired choices to the evaluation catalog using their original definitions. */
export function juniorHighGiftEvaluationEvents(events: readonly StoryEventDef[], legacy: readonly StoryEventDef[]): StoryEventDef[] {
  const previous = legacy.find(event => event.id === JH_GIFT_ID)?.choices ?? [];
  return events.map(event => event.id === JH_GIFT_ID ? {
    ...event, choices: [...(event.choices ?? []), ...previous],
  } : event);
}

export function juniorHighGiftKind(choiceId: string | undefined): 'book' | 'card' | undefined {
  if (choiceId === BOOK || choiceId === 'book') return 'book';
  if (choiceId === CARD || choiceId === 'card') return 'card';
}

/** Call during choice finalization, before writing story progress. The shop has already charged for the book. */
export function finishJuniorHighGift(assets: Pick<PlayerAssets, 'removeItem'>,
  outcome: LifeEventOutcome): 'book' | 'card' | undefined {
  if (outcome.event.id !== JH_GIFT_ID || outcome.deferred || outcome.replayed) return;
  if (outcome.choice.id === CARD) return 'card';
  if (outcome.choice.id === BOOK) {
    if (!assets.removeItem(JH_GIFT_BOOK_ITEM, 1).ok) throw new Error('Cannot hand over a missing birthday book');
    return 'book';
  }
}

/** Deliver after the story step has been recorded, so phone change listeners save the completed handoff. */
export function deliverJuniorHighGiftThanks(phone: Pick<PhoneModel, 'ensureChatThread' | 'deliverChatMessage'>,
  kind: 'book' | 'card', atMs: number): void {
  if (!phone.ensureChatThread(THREAD, AOI)) return;
  phone.deliverChatMessage(THREAD, {
    id: 'jh-birthday-thanks', from: AOI.id, atMs,
    text: kind === 'book' ? '文庫本ありがとう。最初の章を読んだよ。読み終わったら感想を話したいな。'
      : 'カードありがとう。見るたびにお祝いしてくれたことを思い出すよ。机の前に飾ったよ。',
  });
}
