import type { LifeState } from '../../events/life-state';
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
export const JH_AOI_MEET_ID = 'story.jh.aoi.meet';
const ACTOR = 'school.classmate';

const meet: StoryEventDef = {
  id: JH_AOI_MEET_ID, title: 'クラスメイトと自己紹介', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_AOI_MEET_ID },
  intro: ['同じクラスだね。私はアオイ。休み時間によく本を読んでるんだ。', 'また時間が合ったら話そうね。'],
  effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'クラスでアオイと自己紹介した' }],
};

const prepare: StoryEventDef = {
  id: JH_GIFT_PREPARE_ID, title: 'クラスメイトとの放課後', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_GIFT_PREPARE_ID },
  intro: ['この前、話せてよかった。最近は文庫本をよく読んでるんだ。', 'そういえば、もうすぐ誕生日なんだ。'],
  prompt: '放課後、どう過ごす？',
  choices: [
    { id: 'plan-gift', label: '今度会ったときにお祝いする', result: ['文庫本を買うなら本屋へ。手作りのカードや、お祝いの言葉だけでも大丈夫。', '用意できたら教室のアオイに話しかけよう。'],
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'medium', reason: 'アオイの近況を聞き、お祝いを考えた' }] },
    { id: 'chat', label: '少し自己紹介してから帰る', result: ['本の話を少しした。また学校で会ったら話そう。'],
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: '放課後にアオイと自己紹介した' }] },
    { id: 'skip', label: '今日は自分の予定を優先する', result: ['今日は自分の予定を進めよう。また学校で会える。'] },
  ],
};

const gift: StoryEventDef = {
  id: JH_GIFT_ID, title: '友達の誕生日', category: 'daily', speaker: AOI.name,
  trigger: { eventKey: JH_GIFT_ID },
  intro: ['また話せてうれしいな。どうしたの？'],
  prompt: 'アオイに何を渡す？',
  choices: [
    { id: BOOK, label: 'かばんの文庫本を渡す', result: ['文庫本をアオイに手渡した。', 'あ、この本！ 帰ったらさっそく読もう。'],
      score: { ties: 1 }, memory: 'アオイの誕生日に、本屋で選んだ文庫本を手渡した。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイに文庫本を贈った',
        memory: { id: 'jh.gift.book', label: 'アオイに文庫本を手渡した' } }] },
    { id: CARD, label: '手作りのカードを渡す', result: ['紙に小さな絵とお祝いの言葉を書いて渡した。',
      'ありがとう。机の前に飾ろうかな。'],
      score: { ties: 1 }, memory: 'アオイの誕生日に、手描きのカードを贈った。',
      effects: [{ kind: 'relationship', personId: AOI.id, gain: 'small', reason: 'アオイに手作りのカードを贈った',
        memory: { id: 'jh.gift.card', label: 'アオイに手描きのカードを渡した' } }] },
    { id: 'congratulate', label: 'お祝いの言葉だけ伝える', result: ['誕生日おめでとう、と伝えた。', '覚えていてくれたんだね。ありがとう！'] },
    { id: 'keep-looking', label: 'いったん贈り物を探しに戻る', result: ['用意ができたら、またアオイに声をかけよう。'], defer: true },
  ],
};

export function juniorHighGiftRegistration(classroom: StoryPlace) {
  const steps: readonly StoryStep[] = [JH_GIFT_PREPARE_ID, JH_GIFT_ID]
    .map(eventId => ({ eventId, trigger: { kind: 'place', place: classroom } }));
  const scene = (event: StoryEventDef): ExperienceScene => ({
    event, trigger: { type: 'interact', eventKey: ACTOR, areaIds: classroom.areaIds },
  });
  return {
    events: [meet, prepare, gift],
    steps,
    scenes: [
      { scene: scene(meet), mode: 'preparation' as const, at: { stageId: 'junior-high', stepIds: ['story.jh.club', 'story.jh.first-account', 'story.jh.app-permission'] } },
      ...[prepare, gift].map(event => ({ scene: scene(event), mode: 'required' as const, at: { stageId: 'junior-high', stepIds: [event.id] } })),
    ],
  };
}

/** Both the panel and the choice commit see live inventory and earlier acquaintance. */
export function bindJuniorHighGiftInventory(events: readonly StoryEventDef[], bookQuantity: () => number,
  life?: Pick<LifeState, 'experienced' | 'relationship'>): StoryEventDef[] {
  const known = () => !!life && (life.experienced(JH_AOI_MEET_ID) || life.relationship(AOI.id).points > 0);
  return events.map(event => {
    if (event.id === JH_GIFT_PREPARE_ID && life) return {
      ...event,
      get intro() { return known() ? event.intro : ['同じクラスだね。私はアオイ。よかったら少し話さない？']; },
      get choices() { return event.choices?.filter(choice => choice.id === 'skip' || choice.id === (known() ? 'plan-gift' : 'chat')); },
    };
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
