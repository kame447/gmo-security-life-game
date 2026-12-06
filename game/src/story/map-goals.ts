import type { MinimapGoals, MinimapTarget } from '../minimap/goals';
import { STORY_BED_KEY, STORY_ERRANDS, STORY_HOME_FACILITY, STORY_MOTHER_KEY } from './config';
import type { StoryDirector } from './director';
import { JH_ADMISSIONS } from './experience/jh-admissions';

/** 進行側の施設IDを保ち、地図に表示する相手・場所の情報だけを補う。 */
export function storyMapGoals(story: StoryDirector | undefined): MinimapGoals | undefined {
  if (!story) return undefined;
  const goals = story.mapGoals();
  const errands: MinimapTarget[] = STORY_ERRANDS.map(errand => ({ id: errand.facilityId, eventKey: errand.eventKey }));
  if (story.phase === 'meet-mother') {
    return { pending: [STORY_HOME_FACILITY], done: [], targets: [{ id: STORY_HOME_FACILITY, eventKey: STORY_MOTHER_KEY }] };
  }
  if (!goals) return undefined;
  if (story.phase === 'errands') {
    const revealed = story.errandsRevealed;
    const visible = new Set(STORY_ERRANDS.filter(errand => !revealed || revealed.includes(errand.id)).map(errand => errand.facilityId));
    return { pending: goals.pending.filter(id => visible.has(id)), done: goals.done.filter(id => visible.has(id)),
      targets: errands.filter(target => visible.has(target.id)) };
  }
  if (story.phase === 'return-home') {
    return { ...goals, targets: [{ id: STORY_HOME_FACILITY, eventKey: STORY_MOTHER_KEY }, ...errands] };
  }
  if (story.phase === 'milestone') return { ...goals, targets: [story.milestoneTarget] };
  if (story.awaitingClubDay) return { ...goals, targets: [{ id: STORY_HOME_FACILITY, eventKey: STORY_BED_KEY }] };
  const classList = story.schoolClassListTarget;
  if (classList) return { ...goals, targets: [classList] };
  const entrance = story.schoolEntranceTarget;
  if (entrance) return { ...goals, targets: [entrance] };
  const step = story.currentStep;
  // During admissions the building alone is insufficient: point to the actual
  // person or seat, including the route from another floor or town.
  if (step?.trigger.kind === 'place' && step.trigger.place.facilityId && step.eventId.startsWith('story.jh.admissions.')) {
    const eventKey = step.eventId === JH_ADMISSIONS.schoolLife || step.eventId === JH_ADMISSIONS.application || step.eventId === JH_ADMISSIONS.ticket
      ? 'school.teacher'
      : step.eventId === JH_ADMISSIONS.exam || step.eventId === JH_ADMISSIONS.retryExam
        ? 'school.high.exam-seat' : 'school.high.teacher';
    return { ...goals, targets: [{ id: step.trigger.place.facilityId, eventKey }] };
  }

  if (step?.trigger.kind === 'place' && step.trigger.place.facilityId && step.eventId.startsWith('story.hs.arrival.')) {
    // The first-day classmate is a temporary actor, not the station itself.
    const eventKey = step.eventId.endsWith('.meet') ? step.eventId : 'school.high.teacher';
    return { ...goals, targets: [{ id: step.trigger.place.facilityId, eventKey }] };
  }

  const interaction = story.highSchoolInteractionTarget;
  if (interaction && step?.trigger.kind === 'place' && step.trigger.place.facilityId) {
    return { ...goals, targets: [{ id: step.trigger.place.facilityId, eventKey: interaction.eventKey }] };
  }
  if (step?.trigger.kind === 'place' && step.trigger.place.facilityId) {
    return { ...goals, targets: [{ id: step.trigger.place.facilityId, areaIds: step.trigger.place.areaIds }] };
  }
  return goals;
}
