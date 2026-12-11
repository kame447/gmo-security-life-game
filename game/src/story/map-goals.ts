import type { MinimapGoals, MinimapTarget } from '../minimap/goals';
import { STORY_BED_KEY, STORY_ERRANDS, STORY_HOME_FACILITY, STORY_MOTHER_KEY } from './config';
import type { StoryDirector } from './director';
import { JH_ADMISSIONS } from './experience/jh-admissions';
import { JH_CLUB_ID } from './experience/jh-club';
import { STORY_EXPERIENCES } from './experience/integration';
import { experienceWindowOpen } from './experience/registry';
import type { LifeState } from '../events/life-state';

/**
 * 今の段階で必須の相手（人・物）の eventKey。大学・職場・店などの建物は中が広く、建物だけを指すと
 * 中に入ったあと行き先の矢印が出ないため、話しかける相手まで指す。
 */
function requiredActorKey(story: StoryDirector, life: Pick<LifeState, 'meets'>): string | undefined {
  const position = story.experiencePosition;
  const entry = STORY_EXPERIENCES.scenes.find(item => item.mode === 'required' && item.scene.event.id === position.stepId &&
    item.scene.trigger.type === 'interact' && experienceWindowOpen(item.at, position, life));
  return entry?.scene.trigger.type === 'interact' ? entry.scene.trigger.eventKey : undefined;
}

/** 進行側の施設IDを保ち、地図に表示する相手・場所の情報だけを補う。 */
export function storyMapGoals(story: StoryDirector | undefined, life?: Pick<LifeState, 'meets'>): MinimapGoals | undefined {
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
  if (story.awaitingHighSchoolLesson) return { ...goals, targets: [{ id: 'high-school', eventKey: 'school.high.classroom.seat' }] };
  if (story.awaitingClubLesson) return { ...goals, targets: [{ id: 'school', eventKey: 'school.classroom.seat' }] };
  const classList = story.schoolClassListTarget;
  if (classList) return { ...goals, targets: [classList] };
  const entrance = story.schoolEntranceTarget;
  if (entrance) return { ...goals, targets: [entrance] };
  const step = story.currentStep;
  // After the first lesson the classroom alone cannot place a goal inside it.
  // Earlier bed/seat guidance is handled above; the club still starts automatically.
  if (step?.eventId === JH_CLUB_ID) return { ...goals, targets: [{ id: 'school', eventKey: 'school.teacher' }] };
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
    const eventKey = life && requiredActorKey(story, life);
    if (eventKey) return { ...goals, targets: [{ id: step.trigger.place.facilityId, eventKey }] };
    return { ...goals, targets: [{ id: step.trigger.place.facilityId, areaIds: step.trigger.place.areaIds }] };
  }
  return goals;
}
