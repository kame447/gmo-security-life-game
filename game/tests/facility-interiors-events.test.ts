import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements, findExperienceScene } from '../src/story/experience/registry';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { buildWorld, validateWorld } from '../src/world';
import { TRAIN_NETWORK } from '../src/travel/network';
import { worldDocument } from '../src/world-editor/document';
import { trustedContext, worldRailLinks } from '../src/world-editor/trusted-context';
import { validateDocument } from '../src/editor/schema';

const locations = [
  ['high-school', 'story.hs.club-sports', 'school.high.club', 'high-school-gym-interior'],
  ['high-school', 'story.hs.club-culture', 'school.high.friend', 'high-school-activities-interior'],
  ['high-school', 'story.hs.study', 'school.high.friend', 'high-school-library-interior'],
  ['high-school', 'story.hs.career', 'school.high.teacher', 'high-school-career-interior'],
  ['high-school', 'story.hs.trip-photo', 'school.high.club', 'high-school-classroom-2-1'],
  ['university', 'story.univ.shared-pc', 'univ.shared-pc.terminal', 'university-computer-interior'],
  ['university', 'story.univ.job-hunt.briefing', 'univ.career.senior', 'university-career-interior'],
  ['university', 'story.univ.job-hunt', 'univ.career.application', 'university-career-interior'],
] as const;

describe('existing events in renovated facilities', () => {
  it.each(locations)('%s / %s is reachable in its actual room', (stageId, stepId, eventKey, areaId) => {
    const world = buildWorld(), life = new LifeState({ rollSeed: 15 }), position = { stageId, stepId };
    if (stepId === 'story.univ.job-hunt') life.record('story.univ.job-hunt.briefing', null);
    const restore = installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, position, life));
    const area = world.areas.get(areaId)!;
    const actor = area.interactions.find(item => item.eventKey === eventKey)!;
    expect(actor).toBeDefined();
    expect(findExperienceScene(STORY_EXPERIENCES.scenes, position, life,
      { type: 'interact', areaId, eventKey, interactionId: actor.id })).toBeDefined();
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
    if (eventKey.startsWith('school.high.')) {
      expect([...world.areas.values()].flatMap(room => room.interactions).filter(item => item.id === actor.id)).toHaveLength(1);
    }
    restore();
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
  });

  it('moves the new workplace and promotion conversation to 3F after a transfer', () => {
    const world = buildWorld(), life = new LifeState({ rollSeed: 15 });
    life.record('story.work.job-offer', 'move'); life.record('story.work.usb', 'report');
    const position = { stageId: 'later', stepId: 'story.later.promotion' };
    installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, position, life));
    const former = world.areas.get('office-interior')!, current = world.areas.get('office-floor-3')!;
    expect(former.interactions.some(actor => actor.eventKey === 'office.mentor')).toBe(false);
    expect(former.interactions.find(actor => actor.id === 'office-mentor')?.eventKey).toBe('office.former.mentor');
    expect(current.interactions.some(actor => actor.id === 'office-transfer-supervisor')).toBe(true);
    expect(current.interactions.some(actor => actor.id === 'work-office-junior')).toBe(true);
    expect(former.interactions.some(actor => actor.id === 'work-office-junior')).toBe(false);
    const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const, stageIndex: 4,
      choices: { 'story.work.job-offer': 'move', 'story.work.usb': 'report' } };
    const story = StoryDirector.resume(saved, new LifeEventDirector(storyExperienceEvents(life), life));
    expect(story.currentStep?.trigger).toMatchObject({ kind: 'place', place: { areaIds: ['office-floor-3'] } });
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
  });

  it('keeps editor lift travel dependent on the actual operation panel', () => {
    const world = buildWorld(), context = trustedContext(world, worldRailLinks(world));
    const document = worldDocument(world);
    expect(validateDocument(document, context)).toEqual([]);
    const panel = document.interactions.find(item => item.areaId === 'office-elevator-1' && item.eventKey === 'office.elevator.panel')!;
    panel.eventKey = 'office.colleague'; // A declared key still cannot replace the lift action.
    expect(validateDocument(document, context).some(issue => issue.code === 'rail-link')).toBe(true);
  });
});
