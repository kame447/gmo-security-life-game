import type { LifeState } from '../../events/life-state';
import { STORY_PLACES, STORY_STAGES, type StoryPlace, type StoryStage, type StoryStep } from '../config';
import type { StorySave, StorySaveLayout } from '../state';
import { JH_ADMISSIONS, JH_COURSES, jhEnrollmentFlag } from './jh-admissions';
import { jhAdmissionsRegistration } from './jh-registration';
import { JH_GIFT_ID, juniorHighGiftRegistration } from './jh-gift';
import { highSchoolCareerFlowApplies } from './hs-career-flow';
import { HS_FATHER_REGISTRATION } from './hs-father';
import { HS_ACTIVITY_EVENT_IDS, highSchoolActivityEvent } from './hs-school-life';
import { HS_FLOW_REGISTRATION, HS_FLOW_SAVE_INSERTIONS, highSchoolFlowStage } from '../hs-flow';
import { UNIV_CAREER, nextUnivCareerEvent } from './univ-career';
import { UNIV_SELECTION_STEP_IDS } from './univ-career-flow';
import { UNIV_DAILY } from './univ-daily';
import { UNIV_EMPLOYMENT } from './univ-employment';
import { UNIV_EXPERIENCE, UNIV_LEGACY_STEP_INSERTIONS, univStage } from './univ-registration';
import { UNIV_FATHER_EXPERIENCE } from './univ-father';
import { WORK_REGISTRATION } from './work-registration';
import { WORK_TIMELINE_REGISTRATION, WORK_TIMELINE_INSERTIONS, workStage, workStepApplies } from './work-timeline';
import { workCareerMail } from './work-career-history';
import { LATER_REGISTRATION } from './later-registration';
import { LATER_FATHER_EXPERIENCE, LATER_FATHER_LEGACY_INSERTIONS } from './later-father';
import { LATER_TIMELINE_REGISTRATION, LATER_TIMELINE_INSERTIONS, laterStage, laterStepApplies } from './later-timeline';
import { parkProjectRegistration } from './jh-park-project';
import type { ExperienceRegistration } from './registry';
import { JH_ACCOUNT_ID, JH_ACCOUNT_REGISTRATION } from './jh-account';
import { JH_MEMO_RANKING_ID, JH_MEMO_RANKING_REGISTRATION } from './jh-memo-ranking';
import { JH_PIN_PEEK_ID, JH_PIN_PEEK_REGISTRATION } from './jh-pin-peek';
import { PUZZLE_PERMISSIONS_EVENT_ID } from '../../phone/puzzle-permissions';
import { JH_CLUB_REGISTRATION } from './jh-club';
import { LIFE_CHANGES_REGISTRATION } from './life-changes';
import { juniorHighClassroomActors, juniorHighClassroomStep, withJuniorHighClassroomRoutes } from '../jh-classrooms';

const OLD_CAREER = 'story.jh.career';
const OLD_EXAM = 'story.jh.exam';
const JH_STAGE = 'junior-high';
const HS_STAGE = 'high-school';

function replaceSteps(base: readonly StoryStep[], registration: ExperienceRegistration): StoryStep[] {
  const replacements = new Map(registration.steps?.map(step => [step.eventId, step]));
  return base.map(step => replacements.get(step.eventId) ?? step);
}

export function storyExperiences(places: { juniorHigh: StoryPlace; highSchool: StoryPlace; bookstore: StoryPlace }, legacyStages: readonly StoryStage[]) {
  const junior = jhAdmissionsRegistration(places);
  const gift = juniorHighGiftRegistration();
  const stages = legacyStages.map(stage => {
    switch (stage.id) {
      case JH_STAGE:
        return { ...stage, steps: stage.steps.flatMap(step => {
          if (step.eventId === OLD_CAREER) return [{ eventId: JH_PIN_PEEK_ID, trigger: { kind: 'place' as const, place: places.juniorHigh } }, ...junior.steps];
          if (step.eventId === JH_GIFT_ID) return [];
          if (step.eventId === JH_ACCOUNT_ID) return [step, {
            eventId: JH_MEMO_RANKING_ID, trigger: { kind: 'place' as const, place: places.juniorHigh },
          }];
          return [step];
        }).map(juniorHighClassroomStep), unlocked: ['中学校での用事を終えた。高校の先生か、自室のベッドに向かおう。'] };
      case HS_STAGE:
        return highSchoolFlowStage(stage, junior.firstCommute.steps);
      case 'university': return univStage(stage, 'university');
      case 'work': return workStage(stage);
      case 'later': return laterStage({ ...stage, steps: replaceSteps(stage.steps, LATER_REGISTRATION).flatMap(step => {
        if (step.eventId === 'story.later.parents') return [...LATER_FATHER_EXPERIENCE.steps, step];
        if (step.eventId === 'story.later.training') {
          return [{ ...step, when: { eventId: 'story.work.usb', choiceIds: ['plug', 'plug-report'] } }];
        }
        return [step];
      }) });
      default: return stage;
    }
  });
  const juniorSteps = stages.find(stage => stage.id === JH_STAGE)!.steps;
  const registrations: readonly ExperienceRegistration[] = [
    withJuniorHighClassroomRoutes(junior),
    { events: [], placements: juniorHighClassroomActors(juniorSteps.map(step => step.eventId)) }, gift, JH_CLUB_REGISTRATION, JH_ACCOUNT_REGISTRATION, JH_MEMO_RANKING_REGISTRATION, JH_PIN_PEEK_REGISTRATION, HS_FLOW_REGISTRATION, HS_FATHER_REGISTRATION, UNIV_EXPERIENCE, UNIV_FATHER_EXPERIENCE, WORK_REGISTRATION, WORK_TIMELINE_REGISTRATION,
    LATER_REGISTRATION, LATER_FATHER_EXPERIENCE, LATER_TIMELINE_REGISTRATION, parkProjectRegistration(stages), LIFE_CHANGES_REGISTRATION,
  ];
  const postSchool = legacyStages.find(stage => stage.id === 'university')!;
  const postSchoolRoutes = { university: univStage(postSchool, 'university'), vocational: univStage(postSchool, 'vocational'), employment: univStage(postSchool, 'employment') };
  const layout: StorySaveLayout = { stages, legacyStages,
    alternateStepIds: { university: [...new Set(Object.values(postSchoolRoutes).flatMap(stage => stage.steps.map(step => step.eventId)))] },
    insertions: [
    { stageId: JH_STAGE, beforeEventId: OLD_CAREER, stepIds: junior.steps.map(step => step.eventId) },
    { stageId: HS_STAGE, beforeEventId: junior.firstCommute.legacyStepId, stepIds: junior.firstCommute.steps.map(step => step.eventId) },
    { stageId: HS_STAGE, beforeEventId: 'story.hs.photo', stepIds: ['story.hs.festival-materials'] },
    { stageId: JH_STAGE, beforeEventId: JH_ADMISSIONS.application, stepIds: [JH_ADMISSIONS.schoolLife], sinceRevision: 4 },
    { stageId: JH_STAGE, beforeEventId: PUZZLE_PERMISSIONS_EVENT_ID, stepIds: [JH_MEMO_RANKING_ID], sinceRevision: 5,
      featureId: 'jh-memolink-ranking-v1' },
    // 旧セーブで、すでにこの時期（進学の手順）に入った人には起こさない。
    { stageId: JH_STAGE, beforeEventId: junior.steps[0].eventId, stepIds: [JH_PIN_PEEK_ID], sinceRevision: 7, featureId: 'jh-pin-peek-v1' },
    ...HS_FLOW_SAVE_INSERTIONS,
    ...UNIV_LEGACY_STEP_INSERTIONS,
    ...WORK_TIMELINE_INSERTIONS,
    ...LATER_TIMELINE_INSERTIONS,
    ...LATER_FATHER_LEGACY_INSERTIONS.map(insertion => ({ ...insertion, sinceRevision: 3 })),
  ] };
  return {
    layout, registrations,
    juniorHighMilestonePlacements: juniorHighClassroomActors([OLD_EXAM]),
    postSchool: postSchoolRoutes,
    firstCommute: junior.firstCommute,
    scenes: registrations.flatMap(item => item.scenes ?? []),
    placements: registrations.flatMap(item => item.placements ?? []),
    mail: registrations.flatMap(item => item.mail ?? []).map(workCareerMail),
    webPages: registrations.flatMap(item => item.webPages ?? []),
  };
}

const univRecovery = new Set<string>([UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative]);

/** Branch conditions decide which required step exists. Scene conditions can still require preparation. */
export function experienceStepApplies(id: string, story: StorySave, life: LifeState,
  meetsConditions: (eventId: string) => boolean, hasHighSchoolCeremony = false): boolean {
  // Both timelines can speak about the housing step; a step is skipped when either one has already moved past it.
  const applies = [workStepApplies(id, story, life), laterStepApplies(id, story, life)].filter(result => result !== undefined);
  if (applies.length) return applies.every(Boolean);
  const legacyAdmissions = story.stepsDone.includes(OLD_CAREER) || story.stepsDone.includes(OLD_EXAM) || OLD_CAREER in story.choices;
  if (id === OLD_EXAM) return legacyAdmissions;
  if (id === JH_ADMISSIONS.schoolLife && life.experienced(JH_ADMISSIONS.orientation)) return false;
  if (id.startsWith('story.jh.admissions.')) return !legacyAdmissions && meetsConditions(id);
  if (id.startsWith('story.hs.arrival.')) return meetsConditions(id);
  if (id === 'story.hs.entrance') return hasHighSchoolCeremony || !JH_COURSES.some(course => life.flag(jhEnrollmentFlag(course.id)));
  if (HS_ACTIVITY_EVENT_IDS.some(activity => activity === id)) return highSchoolActivityEvent(story.choices) === id;
  const careerFlow = highSchoolCareerFlowApplies(id, life);
  if (careerFlow !== undefined) return careerFlow;
  if (id === UNIV_DAILY.cafeHiring) return ![UNIV_DAILY.cafeOrder, UNIV_DAILY.partTime]
    .some(completed => story.stepsDone.includes(completed) || life.experienced(completed));
  if (id === UNIV_DAILY.researchStart) return meetsConditions(id);
  if (UNIV_SELECTION_STEP_IDS.has(id)) return meetsConditions(id);
  if (univRecovery.has(id)) return nextUnivCareerEvent(life) === id;
  // Existing employment saves may have completed the former café or job-search steps.
  // Keep those choices and rewards; do not replay their replacements.
  const replaced = id === UNIV_EMPLOYMENT.mentor ? UNIV_DAILY.partTime
    : id === UNIV_EMPLOYMENT.payday ? UNIV_CAREER.apply : undefined;
  if (replaced) return !story.stepsDone.includes(replaced) && !life.experienced(replaced) && !life.experienced(id);
  return true;
}

export const STORY_EXPERIENCES = storyExperiences(STORY_PLACES, STORY_STAGES);
