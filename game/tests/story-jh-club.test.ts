import { describe, expect, it } from 'vitest';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { JH_CLUB_ID, JH_CLUB_VISIT } from '../src/story/experience/jh-club';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';

describe('club visit', () => {
  it('preserves all saved routes and scoring', () => {
    const previous = STORY_EVALUATION_EVENTS.find(e => e.id === JH_CLUB_ID)!;
    const replacement = STORY_EXPERIENCE_EVALUATION.find(e => e.id === JH_CLUB_ID)!;
    const stable = (e: typeof previous) => e.choices?.map(({id, score, memory}) => ({id, score, memory}));
    expect(stable(replacement)).toEqual(stable(previous));
    expect(replacement.intro).toEqual(JH_CLUB_VISIT.intro);
    expect(replacement.choices?.map(c => c.id)).toEqual(['sports','culture','none']);
  });
  it('does not add another mandatory event or change the step sequence', () => {
    const steps = STORY_EXPERIENCES.layout.stages.find(s => s.id === 'junior-high')!.steps;
    expect(steps.filter(s => s.eventId === JH_CLUB_ID)).toHaveLength(1);
    expect(steps[steps.findIndex(s => s.eventId === JH_CLUB_ID) + 1].eventId).toBe('story.jh.first-account');
  });
});
