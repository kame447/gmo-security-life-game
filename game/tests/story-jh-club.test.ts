import { describe, expect, it } from 'vitest';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { JH_CLUB_ID, JH_CLUB_VISIT, SELECTABLE_CLUB_IDS, SPORTS_CLUB_CHOICES, CULTURE_CLUB_CHOICES } from '../src/story/experience/jh-club';
import { STORY_STAGES } from '../src/story/config';
import { laterHaruGreeting } from '../src/story/experience/later-reunion';
import { evaluateLife } from '../src/story/score';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { StoryDirector } from '../src/story/director';
import { highSchoolActivityEvent, HS_ACTIVITY_EVENT_IDS, HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';

describe('club visit', () => {
  it('preserves all saved routes and scoring', () => {
    const previous = STORY_EVALUATION_EVENTS.find(e => e.id === JH_CLUB_ID)!;
    const replacement = STORY_EXPERIENCE_EVALUATION.find(e => e.id === JH_CLUB_ID)!;
    const stable = (e: typeof previous) => e.choices?.map(({id, score, memory}) => ({id, score, memory}));
    expect(stable(replacement)).toEqual(stable(previous));
    expect(replacement.intro).toEqual(JH_CLUB_VISIT.intro);
    expect(replacement.choices?.filter(c => SELECTABLE_CLUB_IDS.includes(c.id)).map(c => c.id))
      .toEqual(['soccer','basketball','drawing','music','none']);
  });
  it('preserves concrete middle-school memories and the legacy stage routes', () => {
    const steps = STORY_STAGES.find(stage => stage.id === 'high-school')!.steps;
    expect(steps.find(step => step.eventId === 'story.hs.club-sports')!.when)
      .toEqual({ eventId: JH_CLUB_ID, choiceIds: SPORTS_CLUB_CHOICES });
    expect(steps.find(step => step.eventId === 'story.hs.club-culture')!.when)
      .toEqual({ eventId: JH_CLUB_ID, choiceIds: CULTURE_CLUB_CHOICES });
    for (const [id, category] of [['soccer','sports'], ['basketball','sports'], ['drawing','culture'], ['music','culture']] as const) {
      const old = evaluateLife({[JH_CLUB_ID]: category}, 12000, STORY_EXPERIENCE_EVALUATION);
      const next = evaluateLife({[JH_CLUB_ID]: id}, 12000, STORY_EXPERIENCE_EVALUATION);
      expect(next.growth).toBe(old.growth);
      expect(next.ties).toBe(old.ties);
      expect(next.dailyMemories[0]).toContain(JH_CLUB_VISIT.choices!.find(choice => choice.id === id)!.label);
      expect(laterHaruGreeting(new LifeState(), {[JH_CLUB_ID]: id}))
        .toBe(laterHaruGreeting(new LifeState(), {[JH_CLUB_ID]: category}));
    }
  });
  function nextHighSchoolActivity(choices: Record<string, string>, completedActivity?: string): string | undefined {
    const steps = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'high-school')!.steps;
    const index = steps.findIndex(step => step.eventId === highSchoolActivityEvent(choices));
    const save = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const, stageIndex: 1,
      stepsDone: [...steps.slice(0, index).map(step => step.eventId), ...(completedActivity ? [completedActivity] : [])], choices };
    const life = new LifeState();
    return StoryDirector.resume(save, new LifeEventDirector(storyExperienceEvents(life), life)).currentStep?.eventId;
  }

  it.each([
    ['music', 'badminton', HS_SCHOOL_LIFE.badminton], ['culture', 'table-tennis', HS_SCHOOL_LIFE.tableTennis],
    ['none', 'photography', HS_SCHOOL_LIFE.photography], ['soccer', 'light-music', HS_SCHOOL_LIFE.lightMusic],
    ['drawing', 'part-time', 'story.hs.part-time'], ['soccer', 'free', HS_SCHOOL_LIFE.freeTime],
  ] as const)('uses the high-school decision after middle-school %s → high-school %s', (middleSchool, highSchool, eventId) => {
    expect(nextHighSchoolActivity({ [JH_CLUB_ID]: middleSchool, [HS_SCHOOL_LIFE.activity]: highSchool })).toBe(eventId);
  });

  it.each([
    ['soccer', 'story.hs.club-sports'], ['basketball', 'story.hs.club-sports'],
    ['drawing', HS_SCHOOL_LIFE.art], ['music', HS_SCHOOL_LIFE.music],
  ] as const)('continues a saved high-school %s choice without replacing it with a new club', (choiceId, eventId) => {
    const choices = { [JH_CLUB_ID]: 'none', [HS_SCHOOL_LIFE.activity]: choiceId };
    expect(nextHighSchoolActivity(choices)).toBe(eventId);
    const afterCompletion = nextHighSchoolActivity(choices, eventId);
    expect(HS_ACTIVITY_EVENT_IDS.some(id => id === afterCompletion)).toBe(false);
  });

  it.each([
    ['sports', 'story.hs.club-sports'], ['soccer', 'story.hs.club-sports'], ['basketball', 'story.hs.club-sports'],
    ['culture', 'story.hs.club-culture'], ['drawing', 'story.hs.club-culture'], ['music', 'story.hs.club-culture'],
    ['none', 'story.hs.part-time'],
  ] as const)('keeps the saved %s route when no high-school choice exists', (middleSchool, eventId) => {
    expect(nextHighSchoolActivity({ [JH_CLUB_ID]: middleSchool })).toBe(eventId);
  });

  it('does not add another mandatory event or change the step sequence', () => {
    const steps = STORY_EXPERIENCES.layout.stages.find(s => s.id === 'junior-high')!.steps;
    expect(steps.filter(s => s.eventId === JH_CLUB_ID)).toHaveLength(1);
    expect(steps[steps.findIndex(s => s.eventId === JH_CLUB_ID) + 1].eventId).toBe('story.jh.first-account');
  });
});
