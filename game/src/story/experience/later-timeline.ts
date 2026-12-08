import { narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import { STORY_PLACES, type StoryStage } from '../config';
import type { StoryEventDef } from '../score';
import type { StorySave } from '../state';
import type { ExperienceRegistration } from './registry';

export const LATER_TIMELINE = { week: 'story.later.week' } as const;

const week = {
  id: LATER_TIMELINE.week, title: '定年後の一週間', category: 'daily', speaker: '自分',
  trigger: { eventKey: LATER_TIMELINE.week },
  intro: [
    narrationLine('定年を迎え、仕事中心だった一週間の過ごし方が変わった。'),
    narrationLine('家で予定表と届いた書類を整理した。役場から届いた医療費の通知は、問い合わせ先が分かるように取っておく。'),
    narrationLine('空いた時間に、前からやってみたかったことを少しずつ始めよう。'),
  ],
  prompt: '仕事や家の用事のない日、何から始める？',
  choices: [
    { id: 'photo', label: '町の写真を撮り、ハルにも見せる', result: [
      'いつも通っていた道の花や店先を撮ってみた。ハルにも写真を送り、今度ゆっくり会おうと話した。',
      '近くの景色を撮ることが、外へ出かける楽しみになった。',
    ], score: { growth: 1 }, memory: '定年後、町の写真を撮る楽しみを見つけ、ハルにも見せた。' },
    { id: 'walk', label: '川沿いを歩き、ハルを次の散歩に誘う', result: [
      '買い物の帰りに川沿いを少し歩き、休めるベンチを見つけた。ハルにも連絡し、今度一緒に歩こうと話した。',
      '用事のためだけでなく、自分のペースで町を歩く日が増えた。',
    ], score: { ties: 1 }, memory: '定年後、川沿いを歩く時間をつくり、ハルを散歩に誘った。' },
  ],
} satisfies StoryEventDef;

export const LATER_TIMELINE_REGISTRATION = {
  events: [week],
  steps: [{ eventId: week.id, trigger: { kind: 'place', place: STORY_PLACES.home } }],
} satisfies ExperienceRegistration;

// A save that already passed retirement keeps its next action. It need not replay a new life setup.
export const LATER_TIMELINE_INSERTIONS = [{
  stageId: 'later', beforeEventId: 'story.later.retire', stepIds: [week.id], sinceRevision: 6,
  featureId: 'later-week-v1',
}] as const;

export function laterStage(stage: StoryStage): StoryStage {
  return {
    ...stage,
    intro: [
      'それから年月を重ね、職場では次の世代を支え、家ではこれからの暮らしを考える時期になった。',
      'これまでの給料から、貯金が 2,000,000円 増えた。',
    ],
    steps: stage.steps.flatMap(step => {
      if (step.eventId === 'story.later.retire') return [step, ...LATER_TIMELINE_REGISTRATION.steps];
      if (step.eventId === 'story.later.home' || step.eventId === 'story.later.home-loan-denied') {
        const { when: _legacyCondition, ...current } = step;
        return [current];
      }
      return [step];
    }),
    unlocked: ['これからの楽しみや、人との約束ができた。', '自室のベッドで休み、ここまでの歩みを振り返ろう。'],
    milestone: ['いろいろな選択をしながら、ここまで歩いてきた。', '明日からも、この町で暮らしは続いていく。'],
  };
}

const beyondWeek = ['story.later.refund-call', 'story.later.refund-aftermath', 'story.later.reunion',
  'story.later.partner-time', 'story.later.grandchild'];
const beyondHousing = ['story.later.father-tools', 'story.later.parents', 'story.later.retire', ...beyondWeek];

/** Do not replay an earlier life phase when an older/alternate-layout save resumes later on. */
export function laterStepApplies(id: string, story: StorySave, life: LifeState): boolean | undefined {
  const completed = (eventId: string) => story.stepsDone.includes(eventId) || eventId in story.choices || life.experienced(eventId);
  const chose = (eventId: string, choiceId: string) => story.choices[eventId] === choiceId || life.chose(eventId, choiceId);
  if (id === week.id) return !completed(id) && !beyondWeek.some(completed);
  if (id !== 'story.later.home' && id !== 'story.later.home-loan-denied') return undefined;
  if (completed('story.later.home') || completed('story.later.home-loan-denied')) return false;
  if (beyondHousing.some(completed)) return false;
  const unresolved = chose('story.work.account-sale', 'send') && !chose('story.work.account-frozen', 'explain');
  return id === 'story.later.home-loan-denied' ? unresolved : !unresolved;
}
