import type { StoryEventDef } from '../score';
import type { ExperienceRegistration } from './registry';

export const JH_CLUB_ID = 'story.jh.club';
const CLASSMATE = 'school.junior-high.classmate';

// Keep the established choice IDs, score and memories for saved routes and later events.
export const JH_CLUB_VISIT: StoryEventDef = {
  id: JH_CLUB_ID, title: '部活を決める', category: 'daily', speaker: '担任の先生',
  trigger: { eventKey: JH_CLUB_ID },
  intro: ['今日は放課後の過ごし方を考えてみよう。運動部と文化部では、少しずつ活動を体験できるよ。',
    '気になった活動を試してから決めても、部活に入らず自分の時間を過ごしてもいいんだ。'],
  prompt: '放課後はどう過ごす？',
  choices: [
    { id: 'sports', label: '運動部', result: ['運動部に入部届を出した。アオイと次の練習で会う約束をした。'],
      score: { growth: 1, ties: 1 }, memory: '中学では運動部で汗を流した。', effects: [
        { kind: 'ability', ability: 'fitness', gain: 'small', reason: '運動部に入って放課後に練習した' },
        { kind: 'relationship', personId: CLASSMATE, gain: 'small', reason: 'アオイと次の練習で会う約束をした' },
      ] },
    { id: 'culture', label: '文化部', result: ['文化部に入部届を出した。アオイと次に作る作品や演奏する曲を話し合った。'],
      score: { ties: 2 }, memory: '中学では文化部で、好きなことを仲間と深めた。', effects: [
        { kind: 'ability', ability: 'creativity', gain: 'small', reason: '文化部に入って作品や演奏に取り組んだ' },
        { kind: 'relationship', personId: CLASSMATE, gain: 'small', reason: '文化部で次にしたい活動をアオイと話し合った' },
      ] },
    { id: 'none', label: '帰宅部', result: ['放課後は部活に入らず、自分の時間を過ごすことにした。'], score: { growth: 1 }, memory: '中学では放課後に町を歩き回った。' },
  ],
};
export const JH_CLUB_REGISTRATION: ExperienceRegistration = { events: [JH_CLUB_VISIT] };
