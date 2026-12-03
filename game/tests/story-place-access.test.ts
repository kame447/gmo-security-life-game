import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { STORY_PLACE_ACCESS, STORY_SELF_NAME, STORY_STAGES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { newStoryState, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

const world = buildWorld();
const town = world.areas.get('town-neighbor')!;
const portal = (id: string) => {
  const found = [...world.areas.values()].flatMap(area => area.def.portals).find(item => item.id === id);
  if (!found) throw new Error(`no portal ${id}`);
  return found;
};
const director = (state: Partial<StorySave>) =>
  StoryDirector.resume({ ...newStoryState(), ...state }, new LifeEventDirector(STORY_EVENTS));
const stageIndex = (id: string) => STORY_STAGES.findIndex(stage => stage.id === id);

describe('story places open only in their own stages (Issue #86)', () => {
  it.each(STORY_PLACE_ACCESS)('$portalId is an entrance in the neighboring town and its stages exist', access => {
    expect(town.def.portals.some(item => item.id === access.portalId)).toBe(true);
    for (const id of access.stageIds) expect(stageIndex(id), id).toBeGreaterThanOrEqual(0);
  });

  it('opens every place in each stage whose events start inside it', () => {
    for (const access of STORY_PLACE_ACCESS) {
      const inside = portal(access.portalId).to.areaId;
      for (const stage of STORY_STAGES) {
        const startsInside = stage.steps.some(step => step.trigger.kind === 'place' && step.trigger.place.areaIds.includes(inside));
        if (startsInside) expect(access.stageIds, `${stage.id} → ${inside}`).toContain(stage.id);
      }
    }
  });

  it('keeps a high school student out of the office and the university, but not the high school', () => {
    const story = director({ phase: 'stage', stageIndex: stageIndex('high-school') });
    expect(story.canUsePortal(portal('high-school-enter'))).toBe(true);
    expect(story.canUsePortal(portal('university-enter'))).toBe(false);
    expect(story.canUsePortal(portal('office-enter'))).toBe(false);
    expect(story.onMapEvent({ type: 'portal-blocked', areaId: 'town-neighbor', portalId: 'office-enter' }))
      .toEqual({ speaker: STORY_SELF_NAME, lines: ['会社の入口だ。社員証がないと入れない。'] });
  });

  it('lets a junior high student take the entrance exam at the high school', () => {
    const story = director({ phase: 'stage', stageIndex: stageIndex('junior-high') });
    expect(story.canUsePortal(portal('high-school-enter'))).toBe(true);
    expect(story.canUsePortal(portal('office-enter'))).toBe(false);
  });

  it('closes the schools once graduated, with a different line, and opens the office to workers', () => {
    const story = director({ phase: 'milestone', stageIndex: stageIndex('work') });
    expect(story.canUsePortal(portal('office-enter'))).toBe(true);
    expect(story.canUsePortal(portal('high-school-enter'))).toBe(false);
    expect(story.onMapEvent({ type: 'portal-blocked', areaId: 'town-neighbor', portalId: 'university-enter' }))
      .toEqual({ speaker: STORY_SELF_NAME, lines: ['卒業した大学だ。今は入る用事がない。'] });
  });

  it('closes every place during the prologue and every school after the story ends', () => {
    const prologue = director({ phase: 'errands' });
    const finished = director({ phase: 'finished', stageIndex: STORY_STAGES.length - 1 });
    for (const access of STORY_PLACE_ACCESS) expect(prologue.canUsePortal(portal(access.portalId)), access.portalId).toBe(false);
    expect(finished.canUsePortal(portal('high-school-enter'))).toBe(false);
    expect(finished.canUsePortal(portal('office-enter'))).toBe(false);
    expect(finished.onMapEvent({ type: 'portal-blocked', areaId: 'town-neighbor', portalId: 'office-enter' }))
      .toEqual({ speaker: STORY_SELF_NAME, lines: ['長く勤めた会社だ。今は入る用事がない。'] });
  });

  it('never blocks the way back out of a room', () => {
    const story = director({ phase: 'errands' });
    for (const id of ['high-school-exit', 'university-exit', 'office-exit']) expect(story.canUsePortal(portal(id)), id).toBe(true);
  });
});
