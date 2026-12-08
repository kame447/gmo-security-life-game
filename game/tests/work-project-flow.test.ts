import { expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { findExperienceScene } from '../src/story/experience/registry';
import { WORK_PROJECT_PROGRESS_ID, WORK_TIMELINE } from '../src/story/experience/work-timeline';
import { LifeState } from '../src/events/life-state';

const position = { stageId: 'work', stepId: WORK_TIMELINE.project };
const area = 'office-interior';
const senior = { type: 'interact', areaId: area, interactionId: 'office-mentor', eventKey: 'office.mentor' } as const;
const colleague = { type: 'interact', areaId: area, interactionId: 'work-project-colleague', eventKey: 'story.work.project.colleague' } as const;

it('asks for the colleague progress check before the project talk, then opens the project talk', () => {
  const state = new LifeState();
  const life = new LifeEventDirector(storyExperienceEvents(state), state);
  const before = findExperienceScene(STORY_EXPERIENCES.scenes, position, life.state, senior);
  expect(before?.scene.event.id).toBe('story.work.project.prompt');
  expect(findExperienceScene(STORY_EXPERIENCES.scenes, position, life.state, colleague)?.scene.event.id).toBe(WORK_PROJECT_PROGRESS_ID);
  life.begin(WORK_PROJECT_PROGRESS_ID, { areaId: area });
  const after = findExperienceScene(STORY_EXPERIENCES.scenes, position, life.state, senior);
  expect(after?.scene.event.id).toBe(WORK_TIMELINE.project);
  expect(after?.scene.event.choices?.map(choice => choice.id)).toEqual(['schedule', 'records']);
  expect(after?.scene.event.choices?.[0].label).toContain('納期を相談');
});
