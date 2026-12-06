import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { buildWorld } from '../src/world';

const world = buildWorld();
const office = world.areas.get('town-neighbor')!.def.portals.find(p => p.id === 'office-enter')!;
const university = world.areas.get('town-neighbor')!.def.portals.find(p => p.id === 'university-enter')!;
const create = (route: 'employment' | 'university' | 'vocational', stageIndex: number, phase: 'stage' | 'milestone' | 'finished' = 'stage') => {
  const life = new LifeState({ rollSeed: 1 });
  life.apply([{ kind: 'flag', flag: 'hs.route.' + route, value: true }]);
  const story = StoryDirector.resume({ ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase, stageIndex,
    stepsDone: ['story.univ.living'], choices: { 'story.univ.living': 'home' } },
    new LifeEventDirector(storyExperienceEvents(life), life));
  return story;
};

describe('post-school route respects campus access', () => {
  it.each(['stage', 'milestone'] as const)('opens the office to an employed graduate during %s', phase => {
    const story = create('employment', 2, phase);
    expect(story.canUsePortal(office)).toBe(true);
    expect(story.canUsePortal(university)).toBe(true); // later career consultation uses the exchange room
    if (phase === 'stage') expect(story.currentStep?.trigger).toMatchObject({ place: { facilityId: 'office' } });
  });

  it.each(['university', 'vocational'] as const)('does not open the office early for %s students', route => {
    const story = create(route, 2);
    expect(story.canUsePortal(office)).toBe(false);
    expect(story.canUsePortal(university)).toBe(true);
    expect(story.canUsePortal(office)).toBe(false);
  });

  it('keeps the office closed in high school and after the ending, even for an employment route', () => {
    expect(create('employment', 1).canUsePortal(office)).toBe(false);
    expect(create('employment', 2, 'finished').canUsePortal(office)).toBe(false);
    expect(create('employment', 3).canUsePortal(office)).toBe(true);
  });
});
