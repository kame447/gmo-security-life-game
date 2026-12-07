import type { InteractionDef } from '../../core/types';
import type { LifeState } from '../../events/life-state';
import { JH_COURSES, jhEnrollmentFlag } from './jh-admissions';

/** An unknown or ambiguous old save must not invent a course or a teacher. */
export function highSchoolTeacherName(life: Pick<LifeState, 'flag'>): string | undefined {
  const enrolled = JH_COURSES.filter(course => life.flag(jhEnrollmentFlag(course.id)));
  return enrolled.length === 1 ? enrolled[0].firstDay.teacher : undefined;
}

const HOMEROOM_TEACHERS = new Set([
  'high-school-teacher',
  'high-school-staff-room-interior-teacher',
  'high-school-gym-interior-teacher-14',
]);

/** These map actors share the high-form-teacher identity; subject teachers remain separate. */
export function isHighSchoolHomeroomTeacher(actor: Pick<InteractionDef, 'id' | 'eventKey'>): boolean {
  return actor.eventKey === 'school.high.teacher' || HOMEROOM_TEACHERS.has(actor.id);
}

const TEACHER_SPEAKERS = new Set(['担任の先生', '高校の先生', '高校の担任']);

export function highSchoolEventSpeaker(stage: string, event: { id: string; speaker?: string },
  life: Pick<LifeState, 'flag'>): string | undefined {
  if (stage !== 'high-school' || !/^story\.(?:optional\.)?hs\./.test(event.id) ||
      !TEACHER_SPEAKERS.has(event.speaker ?? '')) return;
  return highSchoolTeacherName(life);
}
