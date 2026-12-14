import type { MapEvent } from '../core/types';
import type { LifeState } from '../events/life-state';
import { JH_AOI_MEET_ID, JH_GIFT_ID, JH_GIFT_PREPARE_ID } from './experience/jh-gift';
import { STORY_PLACES } from './config';
import { isJuniorHighHomeroom } from './jh-classrooms';
import type { StorySave } from './state';

export type StoryFriendId = 'haru' | 'aoi';
export type StoryInteraction = Extract<MapEvent, { type: 'interact' }>;
export const STORY_FRIEND_IDS: readonly StoryFriendId[] = ['haru', 'aoi'];
export const FRIEND_INTRODUCTIONS = {
  haru: { name: 'ハル', personId: 'town.park.friend', eventId: 'story.haru.meet',
    greeting: 'おっ、久しぶり！', contact: 'そういえば、まだ連絡先交換してなかったよね。交換しようよ！',
    newPhoneContact: 'スマホもらったんだ！ それなら連絡先交換しようよ。これからはトークで遊ぶ約束ができるね。' },
  aoi: { name: 'アオイ', personId: 'school.junior-high.classmate', eventId: JH_AOI_MEET_ID,
    greeting: 'こんにちは。私はアオイ。休み時間によく本を読んでるんだ。', contact: 'よかったら連絡先を交換しよう。あとでトークでも話そうね。' },
} as const;

export function friendAtInteraction(event: Pick<StoryInteraction, 'eventKey' | 'areaId'>): StoryFriendId | undefined {
  const { eventKey, areaId } = event;
  if (eventKey === 'park.friend' && areaId === 'town-main') return 'haru';
  if ((eventKey === 'school.classmate' || eventKey === 'story.jh.gift.aoi') && isJuniorHighHomeroom(areaId)) return 'aoi';
  if (!STORY_PLACES.highSchool.areaIds.some(id => id === areaId)) return;
  if (eventKey === 'school.high.friend') return 'aoi';
  if (eventKey === 'school.high.club') return 'haru';
}

export function friendMayIntroduce(event: StoryInteraction, story: StorySave, stageId: string): boolean {
  if (event.eventKey === 'park.friend') return story.phase !== 'meet-mother';
  if (story.phase !== 'stage' && story.phase !== 'milestone') return false;
  if (event.eventKey === 'school.classmate' || event.eventKey === 'story.jh.gift.aoi') {
    return stageId === 'junior-high' && (story.phase === 'milestone' || story.stepsDone.includes('story.jh.entrance'));
  }
  return stageId === 'high-school' && (story.phase === 'milestone' || story.stepsDone.includes('story.hs.entrance') ||
    story.stepsDone.some(id => id.startsWith('story.hs.arrival.') && id.endsWith('.classroom')));
}

export function previouslyMetFriend(id: StoryFriendId, story: StorySave, life: LifeState): boolean {
  return life.experienced(FRIEND_INTRODUCTIONS[id].eventId) ||
    (id === 'haru' ? story.errandsDone.includes('park') : [JH_GIFT_PREPARE_ID, JH_GIFT_ID].some(eventId =>
      life.experienced(eventId) || Object.hasOwn(story.choices, eventId))) ||
    life.relationship(FRIEND_INTRODUCTIONS[id].personId).points > 0;
}
