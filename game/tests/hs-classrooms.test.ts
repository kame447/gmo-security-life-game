import { describe, expect, it } from 'vitest';
import { DIR } from '../src/core/coords';
import { LifeState } from '../src/events/life-state';
import { HS_FLOW, HS_FLOW_REGISTRATION, highSchoolYear } from '../src/story/hs-flow';
import { highSchoolClassroom, highSchoolClassroomStep, withHighSchoolClassrooms } from '../src/story/hs-classrooms';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { activeExperiencePlacements, findExperienceScene, installExperiencePlacements } from '../src/story/experience/registry';
import { TRAIN_NETWORK } from '../src/travel/network';
import { buildWorld, findPath, validateWorld } from '../src/world';
import { HIGH_SCHOOL_LOCATIONS as H, SCHOOL_CLASSROOM } from '../src/world/school-layout';

const registration = withHighSchoolClassrooms(HS_FLOW_REGISTRATION, highSchoolYear);
const world = buildWorld();
const actors = ['high-school-teacher', 'high-school-classmate', 'high-school-clubmate'];

function uniquePeople() {
  for (const id of actors) {
    expect([...world.areas.values()].flatMap(area => area.interactions).filter(person => person.id === id), id).toHaveLength(1);
  }
}

describe('high-school homerooms follow the current year', () => {
  it.each([
    [HS_SCHOOL_LIFE.lesson, 1, 'school.high.teacher'],
    [HS_SCHOOL_LIFE.tripPlan, 2, 'school.high.club'],
    ['story.hs.trip-photo', 2, 'school.high.club'],
    ['story.hs.festival', 2, 'school.high.friend'],
    ['story.hs.photo-followup', 2, 'school.high.teacher'],
    ['story.hs.career-survey', 3, 'school.high.teacher'],
    [HS_FLOW.farewell, 3, 'school.high.friend'],
  ] as const)('places the %s conversation in the actual year-%s classroom', (stepId, year, eventKey) => {
    const life = new LifeState();
    life.record('story.hs.photo', 'public');
    const at = { stageId: 'high-school', stepId };
    const destination = highSchoolClassroom(year);
    const step = registration.steps!.find(item => item.eventId === stepId)!;
    expect(step.trigger).toMatchObject({ kind: 'place', place: destination });
    const original = world.areas.get(destination.areaIds[0]);
    const restore = installExperiencePlacements(world, activeExperiencePlacements(registration.placements!, at, life));
    try {
      const area = world.areas.get(destination.areaIds[0])!;
      expect(area.def.name).toContain(`${year}年1組`);
      const actor = area.interactions.find(person => person.eventKey === eventKey)!;
      expect(actor, `${stepId} needs ${eventKey} at ${area.def.id}`).toBeDefined();
      const scene = findExperienceScene(registration.scenes!, at, life,
        { type: 'interact', areaId: area.def.id, interactionId: actor.id, eventKey });
      expect(scene?.scene.event.id).toBe(stepId);
      const start = { x: SCHOOL_CLASSROOM.frontDoor.x, y: SCHOOL_CLASSROOM.frontDoor.y - 2 };
      expect(Object.values(DIR).some(({ dx, dy }) => findPath(area, start, { x: actor.x + dx, y: actor.y + dy })), actor.id).toBe(true);
      for (const portal of area.def.portals) expect(findPath(area, start, portal.from), portal.id).not.toBeNull();
      if (year > 1) {
        expect(findExperienceScene(registration.scenes!, at, life,
          { type: 'interact', areaId: H.classroom.areaId, interactionId: actor.id, eventKey })).toBeUndefined();
      }
      uniquePeople();
    } finally { restore(); }
    expect(world.areas.get(destination.areaIds[0])).toBe(original);
  });

  it.each([
    [HS_SCHOOL_LIFE.photography, 'high-school-classmate', H.culture.areaId],
    [HS_SCHOOL_LIFE.lightMusic, 'high-school-classmate', H.music.areaId],
    ['story.hs.study', 'high-school-classmate', H.study.areaId],
    ['story.hs.career', 'high-school-teacher', H.career.areaId],
  ] as const)('keeps the existing %s special-room destination without duplicating its actor', (stepId, actorId, areaId) => {
    const life = new LifeState();
    const at = { stageId: 'high-school', stepId };
    const restore = installExperiencePlacements(world, activeExperiencePlacements(registration.placements!, at, life));
    try {
      expect(world.areas.get(areaId)!.interactions.some(person => person.id === actorId)).toBe(true);
      uniquePeople();
    } finally { restore(); }
  });

  it('keeps the moved classroom people, equipment, and exits reachable', () => {
    for (const stepId of [HS_SCHOOL_LIFE.tripPlan, HS_FLOW.farewell]) {
      const at = { stageId: 'high-school', stepId };
      const restore = installExperiencePlacements(world, activeExperiencePlacements(registration.placements!, at, new LifeState()));
      try { expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]); }
      finally { restore(); }
    }
  });

  it('normalizes a legacy classroom destination without changing the saved event identity or condition', () => {
    const original = { eventId: 'story.hs.photo-followup',
      trigger: { kind: 'place' as const, place: { name: '高校1階の教室', facilityId: 'high-school', areaIds: [H.classroom.areaId] } },
      when: { eventId: 'story.hs.photo', choiceIds: ['public', 'public-partial'] } };
    const moved = highSchoolClassroomStep(original, highSchoolYear);
    expect(moved).toMatchObject({ eventId: original.eventId, when: original.when,
      trigger: { kind: 'place', place: highSchoolClassroom(2) } });
    expect(original.trigger.place.areaIds).toEqual([H.classroom.areaId]);
    expect(withHighSchoolClassrooms(registration, highSchoolYear)).toEqual(registration);
  });
});

describe('the festival day opens in the decorated year-2 room next door (#290)', () => {
  it.each([['cafe-plan', 'campus-refreshment-counter'], ['play-plan', 'school-stage']] as const)('%s', (plan, feature) => {
    const life = new LifeState();
    life.record('story.hs.festival', plan);
    const at = { stageId: 'high-school', stepId: HS_SCHOOL_LIFE.festivalDay };
    const step = registration.steps!.find(item => item.eventId === HS_SCHOOL_LIFE.festivalDay)!;
    expect(step.trigger).toMatchObject({ kind: 'place', place: { areaIds: ['high-school-classroom-2-2'] } });
    const restore = installExperiencePlacements(world, activeExperiencePlacements(registration.placements!, at, life));
    try {
      const area = world.areas.get('high-school-classroom-2-2')!;
      expect(area.objects.some(o => o.kind === 'sdesk')).toBe(false);
      expect(area.objects.some(o => o.kind === feature)).toBe(true);
      expect(area.objects.some(o => o.kind === 'school-celebration-ribbon')).toBe(true);
      const aoi = area.interactions.find(person => person.eventKey === 'school.high.festival')!;
      expect(aoi.name).toBe('アオイ');
      const scene = findExperienceScene(registration.scenes!, at, life,
        { type: 'interact', areaId: area.def.id, interactionId: aoi.id, eventKey: aoi.eventKey });
      expect(scene?.scene.event.id).toBe(HS_SCHOOL_LIFE.festivalDay);
      const start = { x: SCHOOL_CLASSROOM.frontDoor.x, y: SCHOOL_CLASSROOM.frontDoor.y - 2 };
      expect(Object.values(DIR).some(({ dx, dy }) => findPath(area, start, { x: aoi.x + dx, y: aoi.y + dy }))).toBe(true);
    } finally { restore(); }
    expect(world.areas.get('high-school-classroom-2-2')!.objects.some(o => o.kind === 'sdesk')).toBe(true);
  });
});
