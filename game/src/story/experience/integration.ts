import type { LifeState } from '../../events/life-state';
import { STORY_PLACES, STORY_STAGES, type StoryPlace, type StoryStage, type StoryStep } from '../config';
import type { StorySave, StorySaveLayout } from '../state';
import { JH_COURSES, jhEnrollmentFlag } from './jh-admissions';
import { jhAdmissionsRegistration } from './jh-registration';
import { JH_GIFT_ID, JH_GIFT_PREPARE_ID, juniorHighGiftRegistration } from './jh-gift';
import { HS_CAREER_RECOVERY, nextHighSchoolCareerEvent } from './hs-career';
import { HS_FATHER_REGISTRATION } from './hs-father';
import { HS_REGISTRATION, HS_STEP_INSERTIONS } from './hs-registration';
import { UNIV_CAREER, nextUnivCareerEvent } from './univ-career';
import { UNIV_EXPERIENCE, UNIV_LEGACY_STEP_INSERTIONS, univStage } from './univ-registration';
import { UNIV_FATHER_EXPERIENCE } from './univ-father';
import { WORK_REGISTRATION } from './work-registration';
import { LATER_REGISTRATION } from './later-registration';
import { LATER_FATHER_EXPERIENCE, LATER_FATHER_LEGACY_INSERTIONS } from './later-father';
import { parkProjectRegistration } from './jh-park-project';
import type { ExperienceRegistration } from './registry';
import { JH_ACCOUNT_REGISTRATION } from './jh-account';
import { JH_CLUB_REGISTRATION } from './jh-club';
import { LIFE_CHANGES_REGISTRATION } from './life-changes';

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
  const gift = juniorHighGiftRegistration(places.juniorHigh);
  const seniorSteps = new Map(HS_REGISTRATION.steps.map(step => [step.eventId, step]));
  const stages = legacyStages.map(stage => {
    switch (stage.id) {
      case JH_STAGE:
        return { ...stage, steps: stage.steps.flatMap(step => {
          if (step.eventId === OLD_CAREER) return junior.steps;
          if (step.eventId === JH_GIFT_ID) return gift.steps;
          return [step];
        }), unlocked: ['中学校での用事を終えた。高校の先生か、自室のベッドに向かおう。'] };
      case HS_STAGE:
        return { ...stage, steps: replaceSteps(stage.steps, HS_REGISTRATION).flatMap(step => [
          ...(step.eventId === junior.firstCommute.legacyStepId ? junior.firstCommute.steps : []),
          step,
          ...(HS_STEP_INSERTIONS.find(entry => entry.after === step.eventId)?.eventIds.flatMap(id => {
            const addition = seniorSteps.get(id);
            return addition ? [addition] : [];
          }) ?? []),
        ]), unlocked: ['高校での用事を終えた。自室のベッドで次の時期へ進める。'],
        milestone: ['高校を卒業した。春から新しい生活が始まる。'] };
      case 'university': return univStage(stage, 'university');
      case 'work': return { ...stage, steps: replaceSteps(stage.steps, WORK_REGISTRATION) };
      case 'later': return { ...stage, steps: replaceSteps(stage.steps, LATER_REGISTRATION).flatMap(step =>
        step.eventId === 'story.later.parents' ? [...LATER_FATHER_EXPERIENCE.steps, step] : [step]) };
      default: return stage;
    }
  });
  const registrations: readonly ExperienceRegistration[] = [
    junior, gift, JH_CLUB_REGISTRATION, JH_ACCOUNT_REGISTRATION, HS_REGISTRATION, HS_FATHER_REGISTRATION, UNIV_EXPERIENCE, UNIV_FATHER_EXPERIENCE, WORK_REGISTRATION,
    LATER_REGISTRATION, LATER_FATHER_EXPERIENCE, parkProjectRegistration(stages), LIFE_CHANGES_REGISTRATION,
  ];
  const layout: StorySaveLayout = { stages, legacyStages, insertions: [
    { stageId: JH_STAGE, beforeEventId: OLD_CAREER, stepIds: junior.steps.map(step => step.eventId) },
    { stageId: HS_STAGE, beforeEventId: junior.firstCommute.legacyStepId, stepIds: junior.firstCommute.steps.map(step => step.eventId) },
    { stageId: HS_STAGE, beforeEventId: 'story.hs.photo', stepIds: ['story.hs.festival-materials'] },
    ...UNIV_LEGACY_STEP_INSERTIONS,
    ...LATER_FATHER_LEGACY_INSERTIONS.map(insertion => ({ ...insertion, sinceRevision: 3 })),
    { stageId: JH_STAGE, beforeEventId: JH_GIFT_ID, stepIds: [JH_GIFT_PREPARE_ID], sinceRevision: 2 },
  ] };
  const postSchool = legacyStages.find(stage => stage.id === 'university')!;
  return {
    layout, registrations,
    postSchool: { university: univStage(postSchool, 'university'), vocational: univStage(postSchool, 'vocational'), employment: univStage(postSchool, 'employment') },
    firstCommute: junior.firstCommute,
    scenes: registrations.flatMap(item => item.scenes ?? []),
    placements: registrations.flatMap(item => item.placements ?? []),
    mail: registrations.flatMap(item => item.mail ?? []),
    webPages: registrations.flatMap(item => item.webPages ?? []),
  };
}

const highSchoolRecovery = new Set(HS_CAREER_RECOVERY.map(event => event.id));
const univRecovery = new Set<string>([UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative]);

/** Branch conditions decide which required step exists. Scene conditions can still require preparation. */
export function experienceStepApplies(id: string, story: StorySave, life: LifeState,
  meetsConditions: (eventId: string) => boolean, hasHighSchoolCeremony = false): boolean {
  const legacyAdmissions = story.stepsDone.includes(OLD_CAREER) || story.stepsDone.includes(OLD_EXAM) || OLD_CAREER in story.choices;
  if (id === JH_GIFT_ID && ['chat', 'skip'].includes(story.choices[JH_GIFT_PREPARE_ID])) return false;
  if (id === OLD_EXAM) return legacyAdmissions;
  if (id.startsWith('story.jh.admissions.')) return !legacyAdmissions && meetsConditions(id);
  if (id.startsWith('story.hs.arrival.')) return meetsConditions(id);
  if (id === 'story.hs.entrance') return hasHighSchoolCeremony || !JH_COURSES.some(course => life.flag(jhEnrollmentFlag(course.id)));
  if (highSchoolRecovery.has(id)) return nextHighSchoolCareerEvent(life) === id;
  if (univRecovery.has(id)) return nextUnivCareerEvent(life) === id;
  return true;
}

export const STORY_EXPERIENCES = storyExperiences(STORY_PLACES, STORY_STAGES);
