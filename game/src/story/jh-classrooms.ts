import type { StoryPlace, StoryStep } from './config';
import { JH_ADMISSIONS } from './experience/jh-admissions';
import type { ExperiencePlacement, ExperienceRegistration, ExperienceWindow, RegisteredExperienceScene } from './experience/registry';

export type JuniorHighGrade = 1 | 2 | 3;
const FIRST_CLASSROOM = 'school-classroom-interior';
const STAGE = 'junior-high';

export function juniorHighClassroom(grade: JuniorHighGrade): StoryPlace {
  return { name: `中学校${grade}階・${grade}年1組の教室`, facilityId: 'school',
    areaIds: [grade === 1 ? FIRST_CLASSROOM : `school-classroom-${grade}-1`] };
}

/** Admissions follow the second-year presentation, including legacy admissions saves. */
export function juniorHighGradeForStep(stepId: string | undefined): JuniorHighGrade {
  if (stepId === JH_ADMISSIONS.schoolLife) return 2;
  if (stepId?.startsWith('story.jh.admissions.') || stepId === JH_ADMISSIONS.legacyCareer || stepId === JH_ADMISSIONS.legacyExam) return 3;
  return 1;
}

function destination(grade: JuniorHighGrade): string {
  return juniorHighClassroom(grade).areaIds[0];
}

function moveAreas(areaIds: readonly string[], grade: JuniorHighGrade): string[] {
  return areaIds.map(id => id === FIRST_CLASSROOM ? destination(grade) : id);
}

/** Keep event/condition identity and replace only the original homeroom. */
export function juniorHighClassroomStep(step: StoryStep): StoryStep {
  if (step.trigger.kind !== 'place' || !step.trigger.place.areaIds.includes(FIRST_CLASSROOM)) return step;
  const grade = juniorHighGradeForStep(step.eventId);
  if (grade === 1) return step;
  return { ...step, trigger: { ...step.trigger, place: { ...step.trigger.place,
    name: juniorHighClassroom(grade).name, areaIds: moveAreas(step.trigger.place.areaIds, grade),
  } } };
}

function splitWindow(at: ExperienceWindow): { at: ExperienceWindow; grade: JuniorHighGrade }[] {
  const grouped = new Map<JuniorHighGrade, string[]>();
  for (const id of at.stepIds) {
    const grade = juniorHighGradeForStep(id);
    grouped.set(grade, [...(grouped.get(grade) ?? []), id]);
  }
  return [...grouped].map(([grade, stepIds]) => ({ grade, at: { ...at, stepIds } }));
}

function moveScene(entry: RegisteredExperienceScene): RegisteredExperienceScene[] {
  const trigger = entry.scene.trigger;
  if (entry.at.stageId !== STAGE || entry.at.anyStep || trigger.type !== 'interact') return [entry];
  // Some admissions scenes specify only the actor key. Constrain those as well;
  // they must not be triggered by a teacher in a different homeroom.
  const areas = trigger.areaIds ?? (trigger.eventKey === 'school.teacher' ? [FIRST_CLASSROOM] : undefined);
  if (!areas?.includes(FIRST_CLASSROOM)) return [entry];
  return splitWindow(entry.at).map(({ at, grade }) => ({ ...entry, at,
    scene: { ...entry.scene, trigger: { ...trigger, areaIds: moveAreas(areas, grade) } },
  }));
}

function movePlacement(placement: ExperiencePlacement): ExperiencePlacement[] {
  if (placement.at.stageId !== STAGE || placement.at.anyStep || placement.areaId !== FIRST_CLASSROOM ||
      (!placement.interaction && !placement.object)) return [placement];
  return splitWindow(placement.at).map(({ at, grade }) => ({ ...placement, at, areaId: destination(grade) }));
}

/** Route preparation/required scenes and their temporary props together. Named actors are placed separately. */
export function withJuniorHighClassroomRoutes(registration: ExperienceRegistration): ExperienceRegistration {
  return { ...registration,
    steps: registration.steps?.map(juniorHighClassroomStep),
    scenes: registration.scenes?.flatMap(moveScene),
    placements: registration.placements?.flatMap(movePlacement),
  };
}
