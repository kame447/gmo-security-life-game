import type { InteractionDef } from '../../core/types';
import { JH_ADMISSIONS_WEB_PAGES } from '../../data/jh-admissions-web';
import type { LifeCondition } from '../../events/life-events';
import type { MailTextInput } from '../../phone/mail/types';
import type { StoryPlace, StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import {
  JH_ADMISSIONS, JH_ADMISSIONS_NOTICE, JH_COURSE_GUIDE_ADDRESS, JH_GUIDE_READ_FLAG, jhAdmissionResultNotice,
} from './jh-admissions';
import {
  JH_ADMISSIONS_EVENTS, JH_ADMISSIONS_OPERATIONS, JH_ADMITTED_ENROLLMENTS, JH_ALTERNATIVE_ENROLLMENTS,
  JH_EXAM, JH_NEXT_OPPORTUNITY, JH_PREPARATION, JH_RECEPTION_ACTOR, JH_RETRY_APPLICATION, JH_RETRY_EXAM, JH_RETRY_PRACTICE,
} from './jh-admissions-scenes';
import type { ExperienceScene } from './scene';

const STAGE_ID = 'junior-high';
const FIRST_APPLICATION = [JH_ADMISSIONS.application] as const;
const EXAM_SEAT_KEY = 'school.high.exam-seat';

const windowAt = (stepIds: readonly string[], when?: readonly LifeCondition[]) =>
  ({ stageId: STAGE_ID, stepIds, ...(when && { when }) });

const reviewGuide: StoryEventDef = {
  id: 'story.jh.admissions.guide-read', title: '高校の案内を確かめる', category: 'daily',
  trigger: { eventKey: 'story.jh.admissions.guide-read' }, speaker: '自分',
  intro: ['同じ校舎でも、授業や放課後の過ごし方はずいぶん違うんだ。もっと知りたいことがあれば、相談してみよう。'],
  effects: [{ kind: 'flag', flag: JH_GUIDE_READ_FLAG }],
};

const withActor = (event: StoryEventDef, eventKey: string, areaIds: readonly string[]): ExperienceScene =>
  ({ event, trigger: { type: 'interact', eventKey, areaIds } });

function step(eventId: string, place?: StoryPlace): StoryStep {
  return { eventId, trigger: place ? { kind: 'place', place } : { kind: 'anywhere', afterSeconds: 0 } };
}

function noticeAt(notice: MailTextInput & { id: string }, stepIds: readonly string[]) {
  return { ...notice, at: windowAt(stepIds) };
}

/** Register these steps in place of the old career and exam at the end of junior high. */
export function jhAdmissionsRegistration(places: { juniorHigh: StoryPlace; highSchool: StoryPlace }) {
  const [orientation, application, ticket, reception] = JH_ADMISSIONS_OPERATIONS;
  const { juniorHigh, highSchool } = places;
  const examRoom = highSchool.areaIds[0];
  const firstRoundEnrollments = [...JH_ADMITTED_ENROLLMENTS, ...JH_ALTERNATIVE_ENROLLMENTS].filter(entry => entry.attempt === 1);
  const secondRoundEnrollments = [...JH_ADMITTED_ENROLLMENTS, ...JH_ALTERNATIVE_ENROLLMENTS].filter(entry => entry.attempt === 2);
  const required = [
    application, ticket, reception,
    withActor(JH_EXAM, EXAM_SEAT_KEY, highSchool.areaIds),
    withActor(JH_NEXT_OPPORTUNITY, JH_RECEPTION_ACTOR, highSchool.areaIds),
    ...firstRoundEnrollments.map(({ event }) => withActor(event, JH_RECEPTION_ACTOR, highSchool.areaIds)),
    withActor(JH_RETRY_PRACTICE, JH_RECEPTION_ACTOR, highSchool.areaIds),
    withActor(JH_RETRY_APPLICATION, JH_RECEPTION_ACTOR, highSchool.areaIds),
    withActor(JH_RETRY_EXAM, EXAM_SEAT_KEY, highSchool.areaIds),
    ...secondRoundEnrollments.map(({ event }) => withActor(event, JH_RECEPTION_ACTOR, highSchool.areaIds)),
  ];
  const prepare: ExperienceScene[] = [
    orientation, ...JH_PREPARATION,
    { event: reviewGuide, trigger: { type: 'web', target: JH_COURSE_GUIDE_ADDRESS } },
  ];
  const examSeat: InteractionDef = {
    id: 'jh-admissions-seat', eventKey: EXAM_SEAT_KEY, kind: 'object', solid: false, x: 10, y: 8,
    name: '受験番号の席', lines: ['受験番号の席だ。ここに座ると試験が始まる。'],
  };

  return {
    events: [...JH_ADMISSIONS_EVENTS, reviewGuide],
    steps: required.map(({ event }) => step(event.id, event.id === JH_ADMISSIONS.application ? undefined
      : event.id === JH_ADMISSIONS.ticket ? juniorHigh : highSchool)),
    scenes: [
      ...required.map(scene => ({ scene, mode: 'required' as const, at: windowAt([scene.event.id]) })),
      ...prepare.map(scene => ({ scene, mode: 'preparation' as const, at: windowAt(FIRST_APPLICATION) })),
    ],
    webPages: JH_ADMISSIONS_WEB_PAGES,
    mail: [
      noticeAt({ id: 'story.jh.admissions.guide', ...JH_ADMISSIONS_NOTICE, links: [...JH_ADMISSIONS_NOTICE.links] }, FIRST_APPLICATION),
      noticeAt(jhAdmissionResultNotice({ attempt: 1, succeeded: false }), [JH_ADMISSIONS.nextOpportunity]),
      noticeAt(jhAdmissionResultNotice({ attempt: 2, succeeded: false }),
        JH_ALTERNATIVE_ENROLLMENTS.filter(entry => entry.attempt === 2).map(entry => entry.event.id)),
      ...JH_ADMITTED_ENROLLMENTS.map(({ attempt, course, event }) =>
        noticeAt(jhAdmissionResultNotice({ attempt, succeeded: true, choiceId: course.id }), [event.id])),
    ],
    placements: examRoom ? [{
      at: windowAt([JH_ADMISSIONS.exam, JH_ADMISSIONS.retryExam]), areaId: examRoom, interaction: examSeat,
    }] : [],
  };
}
