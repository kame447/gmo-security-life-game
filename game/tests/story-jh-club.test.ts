import { describe, expect, it } from 'vitest';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { JH_CLUB_ID, JH_CLUB_VISIT, SELECTABLE_CLUB_IDS, SPORTS_CLUB_CHOICES, CULTURE_CLUB_CHOICES } from '../src/story/experience/jh-club';
import { STORY_STAGES } from '../src/story/config';
import { laterHaruGreeting } from '../src/story/experience/later-reunion';
import { evaluateLife } from '../src/story/score';
import { LifeState } from '../src/events/life-state';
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
  it('preserves the concrete club choice and follows the appropriate high-school route', () => {
    for (const stages of [STORY_STAGES, STORY_EXPERIENCES.layout.stages]) {
      const steps = stages.find(s => s.id === 'high-school')!.steps;
      expect(steps.find(s => s.eventId === 'story.hs.club-sports')!.when)
        .toEqual({ eventId: JH_CLUB_ID, choiceIds: SPORTS_CLUB_CHOICES });
      expect(steps.find(s => s.eventId === 'story.hs.club-culture')!.when)
        .toEqual({ eventId: JH_CLUB_ID, choiceIds: CULTURE_CLUB_CHOICES });
    }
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
  it('does not add another mandatory event or change the step sequence', () => {
    const steps = STORY_EXPERIENCES.layout.stages.find(s => s.id === 'junior-high')!.steps;
    expect(steps.filter(s => s.eventId === JH_CLUB_ID)).toHaveLength(1);
    expect(steps[steps.findIndex(s => s.eventId === JH_CLUB_ID) + 1].eventId).toBe('story.jh.first-account');
  });
});
