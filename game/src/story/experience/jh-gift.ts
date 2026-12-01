import type { LifeEventOutcome } from '../../events/director';
import type { PhoneModel } from '../../phone/model';
import type { PlayerAssets } from '../../state/assets';
import type { StoryPlace, StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';

export const JH_GIFT_ID = 'story.jh.gift';
export const JH_GIFT_PREPARE_ID = 'story.jh.gift.prepare';
export const JH_GIFT_BOOK_ITEM = 'paperback-book';
const BOOK = 'give-paperback';
const CARD = 'give-handmade-card';
const AOI = { id: 'school.junior-high.classmate', name: 'アオイ', icon: 'friend' };
const THREAD = 'aoi';
const ACTOR = 'story.jh.gift.aoi';
const AREA = 'shop-bookstore-interior';

const prepare: StoryEventDef = {
  id: JH_GIFT_PREPARE_ID, title: '贈り物の支度', category: 'daily', speaker: '自分',
  trigger: { eventKey: JH_GIFT_PREPARE_ID },
  intro: ['今日はアオイの誕生日。待ち合わせは、この本屋にした。',
    '休み時間に読みたいと話していた文庫本がある。買うなら店員さんへ。カードを作るなら、かばんに紙と色鉛筆がある。',
    '用意ができたら、奥にいるアオイに声をかけよう。'],
};

const gift: StoryEventDef = {
  id: JH_GIFT_ID, title: '友達の誕生日', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_GIFT_ID },
  intro: ['待ち合わせに来てくれてありがとう。ここの本屋、放課後に寄るのが好きなんだ。'],
  prompt: 'アオイに何を渡す？',
  choices: [
    { id: BOOK, label: 'かばんの文庫本を渡す', result: ['文庫本をアオイに手渡した。', 'あ、この本！ 帰ったらさっそく読もう。'],
      score: { ties: 1 }, memory: 'アオイの誕生日に、本屋で選んだ文庫本を手渡した。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイに文庫本を贈った',
        memory: { id: 'jh.gift.book', label: 'アオイに文庫本を手渡した' } }] },
    { id: CARD, label: '手作りのカードを渡す', result: ['紙に、休み時間に一緒に描いた猫の絵とお祝いの言葉を書いて渡した。',
      'この猫、覚えてる。机の前に飾ろうかな。'],
      score: { ties: 1 }, memory: 'アオイの誕生日に、手描きのカードを贈った。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイに手作りのカードを贈った',
        memory: { id: 'jh.gift.card', label: 'アオイに手描きのカードを渡した' } }] },
    { id: 'keep-looking', label: 'いったん贈り物を探しに戻る', result: ['用意ができたら、またアオイに声をかけよう。'], defer: true },
  ],
};

export function juniorHighGiftRegistration(bookstore: StoryPlace) {
  const at = { stageId: 'junior-high', stepIds: [JH_GIFT_ID] };
  const steps: readonly StoryStep[] = [JH_GIFT_PREPARE_ID, JH_GIFT_ID]
    .map(eventId => ({ eventId, trigger: { kind: 'place', place: bookstore } }));
  const scene: ExperienceScene = {
    event: gift, trigger: { type: 'interact', eventKey: ACTOR, areaIds: [AREA] },
  };
  return {
    events: [prepare, gift],
    steps,
    scenes: [{ scene, mode: 'required' as const, at }],
    placements: [{ at, areaId: AREA, interaction: {
      id: 'jh-gift-aoi', kind: 'npc' as const, name: AOI.name, sprite: 'classmate' as const,
      x: 12, y: 8, facing: 'left' as const, solid: true, eventKey: ACTOR, lines: ['こっちだよ。'],
    } }],
  };
}

/** Both the panel and the choice commit see the live bag quantity. */
export function bindJuniorHighGiftInventory(events: readonly StoryEventDef[], bookQuantity: () => number): StoryEventDef[] {
  return events.map(event => event.id !== JH_GIFT_ID ? event : {
    ...event,
    get choices() {
      return bookQuantity() > 0 ? event.choices : event.choices?.filter(choice => choice.id !== BOOK);
    },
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
      : 'カードありがとう。あの猫の絵、見るたびに休み時間のことを思い出すよ。机の前に飾ったよ。',
  });
}
