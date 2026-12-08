import type { LifeState } from '../../events/life-state';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperienceRegistration } from './registry';

export const JH_CLUB_ID = 'story.jh.club';
const AOI = 'school.junior-high.classmate';
const HARU = 'town.park.friend';

export const CLUB_GROUPS = [
  { label: '運動部', effect: '体力・ハルとの交流', companion: 'ハル', personId: HARU,
    trials: [{ id: 'soccer', label: 'サッカー部' }, { id: 'basketball', label: 'バスケ部' }] },
  { label: '文化部', effect: '創造力・アオイとの交流', companion: 'アオイ', personId: AOI,
    trials: [{ id: 'drawing', label: '美術部' }, { id: 'music', label: '吹奏楽部' }] },
] as const;
export const SPORTS_CLUB_CHOICES = ['sports', 'soccer', 'basketball'] as const;
export const CULTURE_CLUB_CHOICES = ['culture', 'drawing', 'music'] as const;
export const SELECTABLE_CLUB_IDS: readonly string[] = [...CLUB_GROUPS.flatMap(group => group.trials.map(trial => trial.id)), 'none'];

export const SPECIFIC_CLUB_CHOICES: StoryChoiceDef[] = CLUB_GROUPS.flatMap((group, index) =>
  group.trials.map(trial => {
    const sport = index === 0;
    const label = trial.label;
    const activity = sport ? '練習' : trial.id === 'drawing' ? '作品制作' : '合奏';
    return {
      id: trial.id, label,
      result: [label + 'に入部届を出した。' + group.companion + 'と次の' + activity + 'で会う約束をした。'],
      score: sport ? { growth: 1, ties: 1 } : { ties: 2 },
      memory: '中学では' + label + 'で' + activity + 'に取り組んだ。',
      effects: [
        { kind: 'ability', ability: sport ? 'fitness' : 'creativity', gain: 'small', reason: label + 'で' + activity + 'に取り組んだ' },
        { kind: 'relationship', personId: group.personId, gain: 'small', reason: group.companion + 'と部活動に取り組むことにした' },
      ],
    } satisfies StoryChoiceDef;
  }));

// The old group IDs are retained for saved routes and scoring, but are never displayed as new club choices.
export const JH_CLUB_VISIT: StoryEventDef = {
  id: JH_CLUB_ID, title: '部活を決める', category: 'daily', speaker: '担任の先生',
  trigger: { eventKey: JH_CLUB_ID },
  intro: ['みなさん、今日から部活動の体験が始まります。興味のある活動を体験してから、入りたい部活を決めましょう。',
    '運動部と文化部では、少しずつ活動を体験できます。部活に入らず、自分の時間を過ごすのも一つの選び方です。'],
  prompt: 'どの部活に入る？',
  choices: [
    ...SPECIFIC_CLUB_CHOICES,
    { id: 'sports', label: '運動部', result: ['運動部に入部届を出した。ハルと次の練習で会う約束をした。'],
      score: { growth: 1, ties: 1 }, memory: '中学では運動部で汗を流した。', effects: [
        { kind: 'ability', ability: 'fitness', gain: 'small', reason: '運動部に入って放課後に練習した' },
        { kind: 'relationship', personId: HARU, gain: 'small', reason: 'ハルと次の練習で会う約束をした' },
      ] },
    { id: 'culture', label: '文化部', result: ['文化部に入部届を出した。アオイと次に作る作品や演奏する曲を話し合った。'],
      score: { ties: 2 }, memory: '中学では文化部で、好きなことを仲間と深めた。', effects: [
        { kind: 'ability', ability: 'creativity', gain: 'small', reason: '文化部に入って作品や演奏に取り組んだ' },
        { kind: 'relationship', personId: AOI, gain: 'small', reason: '文化部で次にしたい活動をアオイと話し合った' },
      ] },
    { id: 'none', label: '帰宅部', result: ['放課後は部活に入らず、自分の時間を過ごすことにした。'], score: { growth: 1 }, memory: '中学では放課後に町を歩き回った。' },
  ],
};
/** Same id as JH_AOI_MEET_ID (jh-gift.ts); not imported to avoid a config import cycle. */
const AOI_MEET_ID = 'story.jh.aoi.meet';
const AOI_CLUB_RESULTS: Readonly<Record<string, string>> = {
  drawing: '美術部に入部届を出した。同じクラスのアオイも入るかもしれないと聞いて、次の作品制作で話してみることにした。',
  music: '吹奏楽部に入部届を出した。同じクラスのアオイも入るかもしれないと聞いて、次の合奏で話してみることにした。',
  culture: '文化部に入部届を出した。同じクラスのアオイと、次に話してみたいと思った。',
};

/** Before the player has spoken with Aoi, the result must not claim a promise made with her. */
export function bindJuniorHighClubHistory(events: readonly StoryEventDef[], life: Pick<LifeState, 'experienced' | 'relationship'>): StoryEventDef[] {
  return events.map(event => event.id !== JH_CLUB_ID ? event : { ...event, get choices() {
    const met = life.experienced(AOI_MEET_ID) || life.relationship(AOI).points > 0;
    return met ? event.choices : event.choices?.map(choice => AOI_CLUB_RESULTS[choice.id]
      ? { ...choice, result: [AOI_CLUB_RESULTS[choice.id]] } : choice);
  } });
}

export const JH_CLUB_REGISTRATION: ExperienceRegistration = { events: [JH_CLUB_VISIT] };
