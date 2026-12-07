import { createHighSchoolClassroom } from '../world/school-campus';
import { HIGH_SCHOOL_LOCATIONS as H } from '../world/school-layout';
import type { StoryPlace, StoryStep } from './config';
import type { ExperiencePlacement, ExperienceRegistration, ExperienceWindow, RegisteredExperienceScene } from './experience/registry';

type SchoolYear = 1 | 2 | 3;
type YearForStep = (stepId: string | undefined) => string;

function yearOf(stepId: string, yearForStep: YearForStep): SchoolYear {
  const label = yearForStep(stepId);
  return label === '高校3年生' ? 3 : label === '高校2年生' ? 2 : 1;
}

export function highSchoolClassroom(year: SchoolYear): StoryPlace {
  return { name: `高校${year}階・${year}年1組の教室`, facilityId: 'high-school',
    areaIds: [year === 1 ? H.classroom.areaId : `high-school-classroom-${year}-1`] };
}

/** Older saves may still be standing in the previous classroom; the destination changes, not their position. */
export function highSchoolClassroomStep(step: StoryStep, yearForStep: YearForStep): StoryStep {
  if (step.trigger.kind !== 'place' || !step.trigger.place.areaIds.includes(H.classroom.areaId)) return step;
  const destination = highSchoolClassroom(yearOf(step.eventId, yearForStep));
  return { ...step, trigger: { ...step.trigger, place: { ...step.trigger.place,
    name: destination.name,
    areaIds: step.trigger.place.areaIds.map(id => id === H.classroom.areaId ? destination.areaIds[0] : id),
  } } };
}

function splitWindow(at: ExperienceWindow, yearForStep: YearForStep): { at: ExperienceWindow; year: SchoolYear }[] {
  const groups = new Map<SchoolYear, string[]>();
  for (const stepId of at.stepIds) {
    const year = yearOf(stepId, yearForStep);
    groups.set(year, [...(groups.get(year) ?? []), stepId]);
  }
  return [...groups].map(([year, stepIds]) => ({ year, at: { ...at, stepIds } }));
}

function moveScene(entry: RegisteredExperienceScene, yearForStep: YearForStep): RegisteredExperienceScene[] {
  const trigger = entry.scene.trigger;
  if (entry.at.stageId !== 'high-school' || trigger.type !== 'interact' || !trigger.areaIds?.includes(H.classroom.areaId)) return [entry];
  return splitWindow(entry.at, yearForStep).map(({ at, year }) => ({ ...entry, at,
    scene: { ...entry.scene, trigger: { ...trigger,
      areaIds: trigger.areaIds!.map(id => id === H.classroom.areaId ? highSchoolClassroom(year).areaIds[0] : id),
    } },
  }));
}

function moveDestination(placement: ExperiencePlacement, yearForStep: YearForStep): ExperiencePlacement[] {
  // Removal entries still refer to the actor's original room. Only the destination is relocated.
  if (placement.at.stageId !== 'high-school' || placement.areaId !== H.classroom.areaId || !placement.interaction) return [placement];
  return splitWindow(placement.at, yearForStep).map(({ at, year }) => ({ ...placement, at,
    areaId: highSchoolClassroom(year).areaIds[0],
  }));
}

/** Reuse the existing second/third-year rooms while keeping each named actor in one place. */
export function withHighSchoolClassrooms(registration: ExperienceRegistration, yearForStep: YearForStep): ExperienceRegistration {
  const placements = (registration.placements ?? []).flatMap(placement => moveDestination(placement, yearForStep));
  const stepIds = [...new Set([
    ...(registration.steps ?? []).map(step => step.eventId),
    ...(registration.scenes ?? []).filter(entry => entry.at.stageId === 'high-school').flatMap(entry => entry.at.stepIds),
  ])];
  const source = createHighSchoolClassroom();
  for (const year of [2, 3] as const) {
    for (const actorId of ['high-school-teacher', 'high-school-classmate']) {
      const actor = source.interactions.find(person => person.id === actorId)!;
      const at = { stageId: 'high-school', stepIds: stepIds.filter(id => yearOf(id, yearForStep) === year &&
        !placements.some(placement => placement.interaction?.id === actorId && placement.at.stageId === 'high-school' &&
          (placement.at.anyStep || placement.at.stepIds.includes(id)))) };
      if (!at.stepIds.length) continue;
      const destination = highSchoolClassroom(year).areaIds[0];
      placements.push({ at, areaId: source.id, removeInteractionIds: [actorId] },
        { at, areaId: destination,
          ...(actorId === 'high-school-teacher' ? { removeInteractionIds: [`${destination}-speaker`] } : {}),
          interaction: actorId === 'high-school-teacher' ? { ...actor }
            : { ...actor, x: 14, y: 14, facing: 'down', sprite: actor.sprite?.replace('-seated', '') },
        });
    }
  }
  return { ...registration,
    steps: registration.steps?.map(step => highSchoolClassroomStep(step, yearForStep)),
    scenes: registration.scenes?.flatMap(entry => moveScene(entry, yearForStep)),
    placements,
  };
}
