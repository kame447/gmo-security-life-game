import { expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { JH_ADMISSIONS as A } from '../src/story/experience/jh-admissions';
import { JH_GIFT_ID, JH_GIFT_PREPARE_ID } from '../src/story/experience/jh-gift';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { juniorHighGradeForStep } from '../src/story/jh-classrooms';
import { JH_PARK_NOTEBOOK_ID, JH_PARK_PROJECT_ID } from '../src/story/experience/jh-park-project';
import { juniorHighDailyTasks } from '../src/story/jh-optional-tasks';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { buildWorld } from '../src/world';

const layout = STORY_EXPERIENCES.layout;
const world = buildWorld();
const hasActor = (area: string, key: string) => world.areas.get(area)?.interactions.some(actor => actor.eventKey === key) ?? false;
it('announces available daily events in actor order without changing progress', () => {
  const life = new LifeState();
  const save = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, layout), phase: 'stage' as const,
    stepsDone: ['story.jh.entrance', 'story.jh.club'] };
  const position = { stageId: 'junior-high', stepId: A.application as string };
  let notebooks = 0;
  // Use the same dynamic actor placement and grade as the live story director.
  const tasks = () => {
    const restore = installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, position, life));
    try {
      return juniorHighDailyTasks(save, position, life, () => notebooks, hasActor, juniorHighGradeForStep(position.stepId));
    } finally { restore(); }
  };
  const pending = () => tasks().filter(t => !t.done).map(t => t.id);
  expect(tasks()).toEqual([]);
  life.record(A.orientation, null);
  const before = JSON.stringify([life.toJSON(), save]);
  expect(pending()).toEqual(['story.optional.jh.father-bike', 'story.optional.bookshare', 'story.optional.jh.grandma', 'story.optional.jh.snack']);
  expect(JSON.stringify([life.toJSON(), save])).toBe(before);
  life.record('story.jh.admissions.ask-friend', 'walk');
  // ノートの有無に関係なく、公園のキャッチボールだけを案内する。ノートの旧タスクは出さない。
  expect(pending()).toContain(JH_PARK_PROJECT_ID);
  expect(tasks().find(t => t.id === JH_PARK_PROJECT_ID)?.label).toBe('公園：ハルとキャッチボールをする');
  expect(pending()).not.toContain(JH_PARK_NOTEBOOK_ID);
  notebooks = 1;
  expect(pending()).not.toContain(JH_PARK_NOTEBOOK_ID);
  life.record(JH_PARK_NOTEBOOK_ID, null);
  expect(pending()).toContain(JH_PARK_PROJECT_ID);
  life.record('story.jh.admissions.study-together', 'divide');
  life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: 'テスト' }]);
  expect(pending()).toContain(JH_GIFT_PREPARE_ID);
  save.choices[JH_GIFT_PREPARE_ID] = 'plan-gift';
  expect(pending()).toContain(JH_GIFT_ID);
  save.choices[JH_GIFT_ID] = 'congratulate';
  expect(tasks().find(t => t.id === JH_GIFT_ID)?.done).toBe(true);
  expect(pending()).toContain('story.optional.jh.lunch');
  save.choices['story.optional.jh.lunch'] = 'skip';
  expect(tasks().some(t => t.id === 'story.optional.jh.lunch')).toBe(false);
  position.stepId = A.ticket;
  expect(pending()).not.toContain('story.optional.jh.study');
  position.stepId = A.reception;
  expect(pending()).toContain('story.optional.jh.study');
});
