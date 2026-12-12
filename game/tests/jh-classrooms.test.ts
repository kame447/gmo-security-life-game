import { describe, expect, it } from 'vitest';
import { STORY_PLACES } from '../src/story/config';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { juniorHighClassroom, juniorHighClassroomStep, juniorHighGradeForStep, withJuniorHighClassroomRoutes } from '../src/story/jh-classrooms';
import { buildWorld } from '../src/world';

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
