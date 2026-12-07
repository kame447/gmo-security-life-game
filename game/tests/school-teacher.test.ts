import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { schoolConversationName } from '../src/life/npc-dialogue';
import { JH_COURSES, jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { highSchoolTeacherName } from '../src/story/experience/school-teacher';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { HS_STUDY_ID } from '../src/story/experience/hs-career-scenes';
import { PlayerAssets } from '../src/state/assets';
import { buildWorld } from '../src/world';

const world = buildWorld();
const byId = (id: string) => [...world.areas.values()].flatMap(area => area.interactions).find(actor => actor.id === id)!;

describe('an enrolled high school teacher has one identity', () => {
  it.each(JH_COURSES)('uses $name teacher in the classroom, staff room, gym and career choices', course => {
    const state = LifeState.fresh();
    state.apply([{ kind: 'flag', flag: jhEnrollmentFlag(course.id) }]);
    const context = { stage: 'high-school', stepsDone: [], life: state };
    for (const id of ['high-school-teacher', 'high-school-staff-room-interior-teacher', 'high-school-gym-interior-teacher-14']) {
      expect(schoolConversationName(byId(id), context), id).toBe(course.firstDay.teacher);
    }
    expect(highSchoolTeacherName(LifeState.from(state.toJSON()))).toBe(course.firstDay.teacher);

    const steps = STORY_EXPERIENCES.layout.stages[1].steps;
    const life = new LifeEventDirector(storyExperienceEvents(state), state);
    const story = StoryDirector.resume({ ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
      phase: 'stage', stageIndex: 1, stepsDone: steps.slice(0, steps.findIndex(step => step.eventId === HS_STUDY_ID)).map(step => step.eventId) }, life);
    story.attach({ say: () => true, areaId: () => 'high-school-career-interior', experienceAssets: new PlayerAssets(),
      warp: () => true, setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true,
      money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    expect(story.currentStep?.eventId).toBe(HS_STUDY_ID);
    const response = story.onMapEvent({ type: 'interact', areaId: 'high-school-career-interior',
      interactionId: 'high-school-teacher', eventKey: 'school.high.teacher' });
    expect(response?.speaker).toBe(course.firstDay.teacher);
    expect(life.pending?.speaker).toBe(course.firstDay.teacher);
    expect(life.pending?.event.id).toBe('story.optional.hs.study');
  });

  it('keeps the exam role and other teachers separate', () => {
    const life = LifeState.fresh();
    life.apply([{ kind: 'flag', flag: jhEnrollmentFlag('academic') }]);
    expect(schoolConversationName(byId('high-school-teacher'), { stage: 'junior-high',
      stepId: 'story.jh.admissions.exam', stepsDone: [], life })).toBe('試験監督');
    for (const id of ['high-school-health-nurse', 'high-school-science-teacher', 'high-school-career-librarian']) {
      expect(schoolConversationName(byId(id), { stage: 'high-school', stepsDone: [], life })).toBeUndefined();
      expect(byId(id).name).not.toBe('森先生');
    }
  });

  it('does not invent a teacher for unknown or conflicting legacy enrollment', () => {
    const life = LifeState.fresh();
    expect(highSchoolTeacherName(life)).toBeUndefined();
    expect(schoolConversationName(byId('high-school-teacher'), { stage: 'high-school', stepsDone: [], life })).toBeUndefined();
    life.apply(JH_COURSES.map(course => ({ kind: 'flag' as const, flag: jhEnrollmentFlag(course.id) })));
    expect(highSchoolTeacherName(life)).toBeUndefined();
  });
});
