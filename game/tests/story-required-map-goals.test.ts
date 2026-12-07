import { describe, expect, it } from 'vitest';
import { createReviewSave } from '../src/app/local-review-fixtures';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { UNIV_CAREER, UNIV_CAREER_VENUE } from '../src/story/experience/univ-career';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { parseStorySave } from '../src/story/state';
import { storyMapGoals } from '../src/story/map-goals';
import { buildWorld } from '../src/world';

describe('required experience map goals', () => {
  it('guides to the actual career senior without changing progress, including after save and resume', () => {
    const saved = parseStorySave(createReviewSave(buildWorld(), 'univ-career').story, STORY_EXPERIENCES.layout)!;
    const life = new LifeState();
    const resume = (state: typeof saved, current: LifeState) =>
      StoryDirector.resume(state, new LifeEventDirector(storyExperienceEvents(current), current));
    const story = resume(saved, life);
    expect(story.currentStep?.eventId).toBe(UNIV_CAREER.briefing);
    const before = story.save();
    const goals = storyMapGoals(story, life);
    expect(goals).toEqual({
      pending: ['university'], done: [],
      targets: [{ id: 'university', eventKey: UNIV_CAREER_VENUE.eventKey }],
    });
    expect(story.save()).toEqual(before);
    expect(storyMapGoals(resume(before, life), life)).toEqual(goals);
    expect(storyMapGoals(story)).toEqual({
      pending: ['university'], done: [],
      targets: [{ id: 'university', areaIds: [UNIV_CAREER_VENUE.areaId] }],
    });
  });
});
