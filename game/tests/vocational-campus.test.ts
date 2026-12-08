import { describe, expect, it } from 'vitest';
import { DIR } from '../src/core/coords';
import { LifeState } from '../src/events/life-state';
import { STORY_STAGES } from '../src/story/config';
import { UNIV_CAREER, UNIV_APPLICATION_KEY, UNIV_CAREER_VENUE, univSelectionStartedFlag } from '../src/story/experience/univ-career';
import { UNIV_INTERVIEW_KEY, univInterviewId } from '../src/story/experience/univ-career-flow';
import { UNIV_DAILY } from '../src/story/experience/univ-daily';
import { activeExperiencePlacements, findExperienceScene, installExperiencePlacements } from '../src/story/experience/registry';
import { UNIV_EXPERIENCE, univStage, univStepHint } from '../src/story/experience/univ-registration';
import { UNIV_SECURITY } from '../src/story/experience/univ-security';
import { buildWorld, findPath } from '../src/world';
import { VOCATIONAL_ENTRY, VOCATIONAL_LOCATIONS as V, VOCATIONAL_TUTOR_KEY } from '../src/world/vocational-campus';

describe('vocational school', () => {
  const life = () => {
    const state = new LifeState();
    state.apply([{ kind: 'flag', flag: 'hs.route.vocational' }]);
    return state;
  };
  const position = (stepId: string) => ({ stageId: 'university', stepId });

  it('uses its own rooms and arrival guidance throughout the vocational route', () => {
    const base = STORY_STAGES.find(stage => stage.id === 'university')!;
    const stage = univStage(base, 'vocational');
    for (const [eventId, areaId] of [
      [UNIV_DAILY.entrance, V.workshop.areaId], [UNIV_DAILY.thesis, V.workshop.areaId],
      [UNIV_SECURITY.sharedPc, V.sharedPc.areaId], [UNIV_CAREER.footprint, V.career.areaId],
      [UNIV_CAREER.briefing, V.career.areaId], [UNIV_CAREER.apply, V.career.areaId],
      [UNIV_CAREER.review, V.career.areaId], [UNIV_CAREER.retry, V.career.areaId],
      [univInterviewId(1), V.career.areaId], [univInterviewId(2), V.career.areaId],
    ]) {
      const step = stage.steps.find(step => step.eventId === eventId)!;
      expect(step.trigger).toMatchObject({ kind: 'place', place: { facilityId: 'vocational-school', areaIds: [areaId] } });
      expect(univStepHint(step) ?? '').not.toContain('大学');
    }
    expect(univStage(base, 'university').steps.find(step => step.eventId === UNIV_DAILY.entrance)?.trigger)
      .toMatchObject({ place: { facilityId: 'university' } });
  });

  it('moves interaction triggers and temporary actors to reachable places in the new campus', () => {
    const state = life();
    state.record(UNIV_CAREER.briefing, null);
    state.record(UNIV_CAREER.apply, 'apply-systems');
    state.apply([{ kind: 'flag', flag: univSelectionStartedFlag(1) }]);
    const world = buildWorld();
    const lobby = world.areas.get(VOCATIONAL_ENTRY.areaId)!;
    expect(lobby.def.portals.find(portal => portal.id === 'vocational-school-exit')?.to.areaId).toBe('town-neighbor');
    for (const [stepId, eventKey, areaId, oldArea] of [
      [UNIV_DAILY.thesis, VOCATIONAL_TUTOR_KEY, V.workshop.areaId, 'university-workshop-interior'],
      [UNIV_SECURITY.sharedPc, 'univ.shared-pc.terminal', V.sharedPc.areaId, 'university-computer-interior'],
      [UNIV_CAREER.footprint, UNIV_CAREER_VENUE.eventKey, V.career.areaId, 'university-career-interior'],
      [UNIV_CAREER.apply, UNIV_APPLICATION_KEY, V.career.areaId, 'university-career-interior'],
      [univInterviewId(1), UNIV_INTERVIEW_KEY, V.career.areaId, 'university-career-interior'],
    ]) {
      // A fresh applicant can open the application PC. For the interview, use the completed application.
      const progress = stepId === UNIV_CAREER.apply ? life() : state;
      if (stepId === UNIV_CAREER.apply) progress.record(UNIV_CAREER.briefing, null);
      const entry = (areaId: string) => findExperienceScene(UNIV_EXPERIENCE.scenes!, position(stepId), progress,
        { type: 'interact', areaId, eventKey, interactionId: eventKey });
      expect(entry(areaId)?.scene.event.id).toBe(stepId);
      expect(entry(oldArea)).toBeUndefined();
      const cleanup = installExperiencePlacements(world, activeExperiencePlacements(UNIV_EXPERIENCE.placements!, position(stepId), progress));
      const room = world.areas.get(areaId)!;
      const door = lobby.def.portals.find(portal => portal.to.areaId === areaId)!;
      const target = room.interactions.find(item => item.eventKey === eventKey)!;
      expect(findPath(lobby, VOCATIONAL_ENTRY, door.from)).toBeTruthy();
      expect(Object.values(DIR).some(delta => findPath(room, door.to, { x: target.x + delta.dx, y: target.y + delta.dy }))).toBe(true);
      cleanup();
    }
  });
});
