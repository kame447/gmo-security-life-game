import { createClassroom } from '../world/school-campus';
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

/** Only the player's three homerooms, not every classroom in the school. */
export function isJuniorHighHomeroom(areaId: string): boolean {
  return ([1, 2, 3] as const).some(grade => destination(grade) === areaId);
}

/** Ordinary optional events keep their canonical definitions and follow the active homeroom. */
export function juniorHighEventArea(areaId: string, grade: JuniorHighGrade): string {
  return areaId === FIRST_CLASSROOM ? destination(grade) : areaId;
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


/** Move the named homeroom actors, not their identities or the surrounding classroom.
 * The upper-year rooms already contain a generic teacher and occupied pupil seats.
 * Replace the generic teacher; place Aoi standing in the rear aisle instead of
 * overlapping a seated pupil. Restoring placements restores each original room.
 */
export function juniorHighClassroomActors(stepIds: readonly string[]): ExperiencePlacement[] {
  const source = createClassroom();
  const teacher = source.interactions.find(actor => actor.id === 'school-teacher')!;
  const classmate = source.interactions.find(actor => actor.id === 'school-classmate')!;
  return ([2, 3] as const).flatMap(grade => {
    const at = { stageId: STAGE, stepIds: stepIds.filter(id => juniorHighGradeForStep(id) === grade) };
    if (!at.stepIds.length) return [];
    const areaId = destination(grade);
    return [
      { at, areaId: source.id, removeInteractionIds: [teacher.id, classmate.id] },
      { at, areaId, removeInteractionIds: [`${areaId}-speaker`], interaction: { ...teacher } },
      { at, areaId, interaction: { ...classmate, x: 14, y: 14, facing: 'down' as const,
        sprite: classmate.sprite?.replace('-seated', '') } },
    ];
  });
}
