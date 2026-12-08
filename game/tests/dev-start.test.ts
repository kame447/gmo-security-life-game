import { describe, expect, it } from 'vitest';
import { createDevStartSave, DEV_START_SCENES } from '../src/app/dev-start';
import { activeSaveKey } from '../src/app/save-slot';
import { SAVE_KEY } from '../src/app/local-save';
import { LifeState } from '../src/events/life-state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { parseStorySave } from '../src/story/state';
import { storyExperienceEvents } from '../src/story/events';
import { highSchoolRoute } from '../src/story/experience/hs-career';
import { buildWorld } from '../src/world';

describe('developer start at high school and university', () => {
  it('builds a valid save at the start of the high-school stage for each course', () => {
    const world = buildWorld();
    for (const [id, { course, stage }] of Object.entries(DEV_START_SCENES)) {
      const data = createDevStartSave(world, id as keyof typeof DEV_START_SCENES);
      const story = parseStorySave(data.story, STORY_EXPERIENCES.layout)!;
      expect(STORY_EXPERIENCES.layout.stages[story.stageIndex].id, id).toBe(stage);
      expect(story).toMatchObject({ phase: 'stage', stepsDone: [] });
      expect(LifeState.from(data.life).flag(jhEnrollmentFlag(course)), id).toBe(true);
      expect(data.phone?.owned).toBe(true);
      expect(data.assets?.items.some(item => item.itemId === 'transit-ic-card')).toBe(true);
    }
  });

  it('starts the university stage on the university route with valid high-school choices', () => {
    const data = createDevStartSave(buildWorld(), 'univ-start');
    const life = LifeState.from(data.life);
    expect(highSchoolRoute(life)).toBe('university');
    expect(life.flag('hs.route.university')).toBe(true);
    const events = storyExperienceEvents(life);
    const story = parseStorySave(data.story, STORY_EXPERIENCES.layout)!;
    const hsChoices = Object.entries(story.choices).filter(([eventId]) => eventId.startsWith('story.hs.'));
    expect(hsChoices.length).toBeGreaterThan(0);
    for (const [eventId, choiceId] of hsChoices) {
      expect(events.find(event => event.id === eventId)?.choices?.some(choice => choice.id === choiceId), eventId).toBe(true);
    }
  });

  it('starts the work stage after university with valid university choices', () => {
    const data = createDevStartSave(buildWorld(), 'work-start');
    const life = LifeState.from(data.life);
    const story = parseStorySave(data.story, STORY_EXPERIENCES.layout)!;
    expect(STORY_EXPERIENCES.layout.stages[story.stageIndex].id).toBe('work');
    const events = storyExperienceEvents(life);
    for (const [eventId, choiceId] of Object.entries(story.choices).filter(([id]) => id.startsWith('story.univ.'))) {
      expect(events.find(event => event.id === eventId)?.choices?.some(choice => choice.id === choiceId), eventId).toBe(true);
    }
  });

  it('uses its own save slot so the ordinary save is never touched', () => {
    expect(activeSaveKey('?localReview=hs-start')).toBe(`${SAVE_KEY}.review.hs-start`);
    expect(activeSaveKey('')).toBe(SAVE_KEY);
  });
});
