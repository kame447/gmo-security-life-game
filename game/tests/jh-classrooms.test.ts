import { describe, expect, it } from 'vitest';
import { STORY_PLACES } from '../src/story/config';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { juniorHighClassroom, juniorHighClassroomActors, juniorHighClassroomStep, juniorHighGradeForStep, withJuniorHighClassroomRoutes } from '../src/story/jh-classrooms';
import { LifeState } from '../src/events/life-state';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld } from '../src/world';
import { availableOptionalEvent } from '../src/story/optional';
import { availableJuniorHighBirthday, JH_GIFT_PREPARE_ID, JH_GIFT_ID } from '../src/story/experience/jh-gift';
import { friendAtInteraction } from '../src/story/friend-introductions';
import { juniorHighDailyTasks } from '../src/story/jh-optional-tasks';
import { newStoryState, EXPERIENCE_STEP_LAYOUT } from '../src/story/state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';

const original = jhAdmissionsRegistration(STORY_PLACES);
const routed = withJuniorHighClassroomRoutes(original);
const world = buildWorld();

describe('junior-high classroom routing foundation', () => {
  it.each([1, 2, 3] as const)('uses the physical year-%s classroom, retaining both exits', grade => {
    const area = world.areas.get(juniorHighClassroom(grade).areaIds[0])!;
    expect(area.def.name).toContain(`${grade}年1組`);
    expect(area.def.portals).toHaveLength(2);
    expect(area.def.portals.every(portal => portal.to.areaId === `school-corridor-${grade}f`)).toBe(true);
  });
  it.each([
    ['story.jh.entrance', 1], ['story.jh.club', 1], [JH_ADMISSIONS.schoolLife, 2],
    [JH_ADMISSIONS.application, 3], [JH_ADMISSIONS.ticket, 3], [JH_ADMISSIONS.legacyCareer, 3],
  ] as const)('routes %s to year %s without changing the event identity', (eventId, grade) => {
    expect(juniorHighGradeForStep(eventId)).toBe(grade);
    const source = { eventId, trigger: { kind: 'place' as const, place: STORY_PLACES.juniorHigh } };
    const result = juniorHighClassroomStep(source);
    expect(result.eventId).toBe(eventId);
    expect(result.trigger).toMatchObject({ kind: 'place', place: { areaIds: juniorHighClassroom(grade).areaIds } });
    expect(source.trigger.place).toBe(STORY_PLACES.juniorHigh);
  });
  it.each([
    [JH_ADMISSIONS.schoolLife, 2], [JH_ADMISSIONS.application, 3], [JH_ADMISSIONS.ticket, 3],
  ] as const)('aligns the required step and its teacher interaction: %s', (id, grade) => {
    const step = routed.steps!.find(item => item.eventId === id)!;
    const entry = routed.scenes!.find(item => item.mode === 'required' && item.scene.event.id === id)!;
    expect(step.trigger).toMatchObject({ kind: 'place', place: juniorHighClassroom(grade) });
    expect(entry.scene.trigger).toMatchObject({ type: 'interact', eventKey: 'school.teacher', areaIds: juniorHighClassroom(grade).areaIds });
    expect(entry.scene.event).toBe(original.scenes.find(item => item.scene.event.id === id)!.scene.event);
  });
  it('moves preparation and practice props, retaining conditions and unrelated high-school scenes', () => {
    const orientation = routed.scenes!.find(item => item.scene.event.id === JH_ADMISSIONS.orientation)!;
    expect(orientation.scene.trigger).toMatchObject({ areaIds: juniorHighClassroom(3).areaIds });
    const practice = routed.placements!.find(item => item.interaction?.id === 'jh-admissions-practice')!;
    expect(practice.areaId).toBe(juniorHighClassroom(3).areaIds[0]);
    expect(practice.at).toEqual(original.placements.find(item => item.interaction?.id === 'jh-admissions-practice')!.at);
    expect(routed.scenes!.filter(item => item.at.stageId === 'high-school')).toEqual(original.scenes.filter(item => item.at.stageId === 'high-school'));
    expect(routed.placements!.filter(item => item.areaId.startsWith('high-school'))).toEqual(original.placements.filter(item => item.areaId.startsWith('high-school')));
  });
});


describe('junior-high named actor placement', () => {
  const placements = juniorHighClassroomActors(original.steps.map(step => step.eventId));
  it.each([[JH_ADMISSIONS.schoolLife, 2], [JH_ADMISSIONS.application, 3], [JH_ADMISSIONS.ticket, 3]] as const)(
    'moves both named actors uniquely and restores the map: %s', (stepId, grade) => {
      const localWorld = buildWorld();
      const source = localWorld.areas.get(juniorHighClassroom(1).areaIds[0])!;
      const targetId = juniorHighClassroom(grade).areaIds[0];
      const base = localWorld.areas.get(targetId)!;
      const active = activeExperiencePlacements(placements, { stageId: 'junior-high', stepId }, new LifeState());
      const restore = installExperiencePlacements(localWorld, active);
      const target = localWorld.areas.get(targetId)!;
      for (const key of ['school.teacher', 'school.classmate', 'school.classroom.seat']) {
        const matches = [...localWorld.areas.values()].flatMap(area => area.def.interactions
          .filter(actor => actor.eventKey === key).map(actor => ({ actor, areaId: area.def.id })));
        expect(matches.map(match => match.areaId)).toEqual([targetId]);
        const { actor } = matches[0];
        expect(target.def.interactions.filter(other => other.x === actor.x && other.y === actor.y)).toEqual([actor]);
        expect(target.def.objects.some(obj => obj.solid && actor.x >= obj.x && actor.x < obj.x + obj.w &&
          actor.y >= obj.y && actor.y < obj.y + obj.h)).toBe(false);
      }
      const classmate = target.def.interactions.find(actor => actor.eventKey === 'school.classmate')!;
      expect(classmate.sprite).toMatch(/-seated$/);
      const ownSeat = target.def.interactions.find(actor => actor.eventKey === 'school.classroom.seat')!;
      expect(ownSeat.solid).toBe(true);
      expect(target.def.objects).toEqual(base.def.objects);
      expect(target.def.portals).toEqual(base.def.portals);
      expect(target.def.interactions.some(actor => actor.id === `${targetId}-speaker`)).toBe(false);
      restore();
      expect(localWorld.areas.get(source.def.id)).toBe(source);
      expect(localWorld.areas.get(targetId)).toBe(base);
    });
  it('does not change first-year or high-school placements', () => {
    for (const position of [{ stageId: 'junior-high', stepId: 'story.jh.club' },
      { stageId: 'high-school', stepId: JH_ADMISSIONS.application }]) {
      expect(activeExperiencePlacements(placements, position, new LifeState())).toEqual([]);
    }
  });
});


describe('junior-high optional events follow the selected homeroom', () => {
  it.each([1, 2, 3] as const)('resolves year %s without replaying saved choices or moving other events', grade => {
    const room = juniorHighClassroom(grade).areaIds[0];
    const choice = availableOptionalEvent('junior-high', room, 'school.teacher', {}, 'university', grade);
    expect(choice?.event.id).toBe('story.optional.jh.study');
    expect(choice?.areaId).toBe(room);
    expect(availableOptionalEvent('junior-high', room, 'school.teacher', { 'story.optional.jh.study': 'ask' }, 'university', grade)).toBeUndefined();
    for (const other of ([1, 2, 3] as const).filter(year => year !== grade)) {
      expect(availableOptionalEvent('junior-high', juniorHighClassroom(other).areaIds[0], 'school.teacher', {}, 'university', grade)).toBeUndefined();
    }
    expect(availableOptionalEvent('junior-high', 'school-classroom-3-2', 'school.teacher', {}, 'university', grade)).toBeUndefined();
    expect(availableOptionalEvent('junior-high', 'town-main', 'neighborhood.grandma', {}, 'university', grade)?.event.id).toBe('story.optional.jh.grandma');
  });

  it.each([1, 2, 3] as const)('preserves the birthday and friend identity in year %s', grade => {
    const room = juniorHighClassroom(grade).areaIds[0];
    const life = new LifeState();
    life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: 'test' }]);
    const story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const,
      stepsDone: ['story.jh.entrance', 'story.jh.club'] };
    expect(friendAtInteraction({ areaId: room, eventKey: 'school.classmate' })).toBe('aoi');
    expect(friendAtInteraction({ areaId: 'school-classroom-3-2', eventKey: 'school.classmate' })).toBeUndefined();
    expect(availableJuniorHighBirthday(story, 'junior-high', life, room, 'school.classmate', grade)).toBe(JH_GIFT_PREPARE_ID);
    for (const other of ([1, 2, 3] as const).filter(year => year !== grade)) {
      expect(availableJuniorHighBirthday(story, 'junior-high', life, juniorHighClassroom(other).areaIds[0], 'school.classmate', grade)).toBeUndefined();
    }
    story.choices[JH_GIFT_PREPARE_ID] = 'plan-gift';
    expect(availableJuniorHighBirthday(story, 'junior-high', life, room, 'school.classmate', grade)).toBe(JH_GIFT_ID);
    story.choices[JH_GIFT_ID] = 'congratulate';
    expect(availableJuniorHighBirthday(story, 'junior-high', life, room, 'school.classmate', grade)).toBeUndefined();
  });

  it('finds the optional task from the real relocated actors rather than the old room', () => {
    const localWorld = buildWorld();
    const position = { stageId: 'junior-high', stepId: JH_ADMISSIONS.reception };
    const life = new LifeState();
    life.record(JH_ADMISSIONS.orientation, null);
    life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: 'test' }]);
    const story = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const,
      stepsDone: ['story.jh.entrance', 'story.jh.club', JH_ADMISSIONS.schoolLife] };
    const placements = juniorHighClassroomActors([position.stepId]);
    const restore = installExperiencePlacements(localWorld, activeExperiencePlacements(placements, position, life));
    const hasActor = (areaId: string, key: string) => localWorld.areas.get(areaId)?.interactions.some(actor => actor.eventKey === key) ?? false;
    try {
      expect(hasActor(juniorHighClassroom(1).areaIds[0], 'school.teacher')).toBe(false);
      expect(hasActor(juniorHighClassroom(3).areaIds[0], 'school.teacher')).toBe(true);
      const ids = juniorHighDailyTasks(story, position, life, () => 0, hasActor, 3).map(task => task.id);
      expect(ids).toContain('story.optional.jh.study');
      expect(ids).toContain(JH_GIFT_PREPARE_ID);
      expect(ids).not.toContain('story.optional.jh.lunch');
      story.choices[JH_GIFT_PREPARE_ID] = 'skip';
      expect(juniorHighDailyTasks(story, position, life, () => 0, hasActor, 3).map(task => task.id)).toContain('story.optional.jh.lunch');
    } finally { restore(); }
  });
});
