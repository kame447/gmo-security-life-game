import type { InteractionDef } from '../../core/types';
import { JH_ADMISSIONS_WEB_PAGES } from '../../data/jh-admissions-web';
import type { LifeCondition } from '../../events/life-events';
import type { MailTextInput } from '../../phone/mail/types';
import { SCHOOL_CLASSROOM, SCHOOL_HALL } from '../../world/school-layout';
import { NEIGHBOR_STATION_ACCESS } from '../../world/towns/neighbor';
import type { StoryPlace, StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import {
  JH_ADMISSIONS, JH_COURSES, JH_COURSE_GUIDE_ADDRESS, JH_FIRST_DAY_FRIENDS, JH_GUIDE_READ_FLAG,
  jhAdmissionResultNotice, jhCourseAddress, jhEnrollmentFlag,
} from './jh-admissions';
import {
  JH_ADMISSIONS_EVENTS, JH_ADMISSIONS_OPERATIONS, JH_ADMITTED_ENROLLMENTS, JH_ALTERNATIVE_ENROLLMENTS,
  JH_EXAM, JH_NEXT_OPPORTUNITY, JH_ORIENTATION_ACTOR, JH_PREPARATION, JH_RECEPTION_ACTOR, JH_TEACHER_PRACTICE_ACTOR, JH_RETRY_APPLICATION, JH_RETRY_EXAM, JH_RETRY_PRACTICE, JH_SCHOOL_LIFE,
} from './jh-admissions-scenes';
import type { ExperienceScene } from './scene';

const STAGE_ID = 'junior-high';
const HIGH_SCHOOL_STAGE = 'high-school';
const FIRST_APPLICATION = [JH_ADMISSIONS.application] as const;
const EXAM_SEAT_KEY = 'school.high.exam-seat';
/** 高校の建物の入口（隣町の外から入ると着く 1 階の廊下）。受験の受付係を置く。 */
const HS_ENTRANCE_AREA = 'high-school-corridor-1f';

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

function firstCommute(highSchool: StoryPlace) {
  const start = NEIGHBOR_STATION_ACCESS.townFront;
  const courses = JH_COURSES.map(course => {
    const { meeting, classmate, classmateSprite, classmateLine, teacher, teacherLine } = course.firstDay;
    const meetId = `story.hs.arrival.${course.id}.meet`;
    const arriveId = `story.hs.arrival.${course.id}.classroom`;
    const condition = { kind: 'flag', flag: jhEnrollmentFlag(course.id) } as const;
    const introductions: StoryEventDef[] = [
      {
        id: meetId, title: `${meeting.label}で同級生に会う`, category: 'daily', trigger: { eventKey: meetId },
        when: [condition], speaker: classmate, intro: [`同じ高校の新入生？ 私は${classmate}。よろしくね。`, classmateLine, '高校まで一緒に行こう。'],
      },
      {
        id: arriveId, title: '高校の教室に着く', category: 'daily', trigger: { eventKey: arriveId },
        when: [condition], speaker: teacher, intro: [teacherLine],
      },
    ];
    const [meet, arrive] = introductions;
    const at = { stageId: HIGH_SCHOOL_STAGE, stepIds: [meetId], when: [condition] };
    const approach: StoryPlace = { name: `${meeting.label}（登校中の生徒）`, facilityId: NEIGHBOR_STATION_ACCESS.stationId, areaIds: [start.areaId] };
    const interaction: InteractionDef = {
      id: meetId, eventKey: meetId, kind: 'npc', name: classmate, sprite: classmateSprite, facing: 'down',
      // ぶつかる設定にして、正面から話しかけられるようにする（すり抜けると話しかけにくい。2026-12-08 のテストプレイの指摘）。
      // 待ち合わせの場所はどれも隣に歩道が残るので、踏切や歩道の通り道はふさがない。
      x: meeting.x, y: meeting.y, solid: true, lines: [classmateLine],
    };
    // 話しかけたあとは、教室に着くまで同級生が主人公の後ろをついて歩く（app/companion-follower.ts）。
    // 待ち合わせの場所には残さない。教室では、机・椅子・出入口に重ならない席の近くで待つ。
    const inClassroom: InteractionDef = { ...interaction, id: `${arriveId}.classmate`, eventKey: `${arriveId}.classmate`,
      x: 7, y: 14, facing: 'left', solid: true, lines: ['同じクラスだね。これからもよろしくね。'] };
    return {
      introductions, arrivals: [step(meetId, approach), step(arriveId, highSchool)], arriveId,
      scenes: [
        { scene: withActor(meet, meetId, [start.areaId]), mode: 'required' as const, at },
        { scene: withActor(arrive, JH_RECEPTION_ACTOR, highSchool.areaIds), mode: 'required' as const,
          at: { ...at, stepIds: [arriveId] } },
        { scene: withActor(arrive, 'school.high.classroom.seat', highSchool.areaIds), mode: 'required' as const,
          at: { ...at, stepIds: [arriveId] } },
      ],
      placements: [
        { at, areaId: start.areaId, interaction },
        ...(highSchool.areaIds[0] ? [{ at: { ...at, stepIds: [arriveId] }, areaId: highSchool.areaIds[0], interaction: inClassroom }] : []),
      ],
    };
  });
  const at = { stageId: HIGH_SCHOOL_STAGE, stepIds: courses.map(course => course.arriveId) };
  const greetings = JH_FIRST_DAY_FRIENDS.flatMap(friend => [true, false].map(recall => {
    const id = `story.hs.arrival.${friend.personId}.${recall ? 'memory' : 'hello'}`;
    const event: StoryEventDef = {
      id, title: `${friend.name}に会う`, category: 'daily', trigger: { eventKey: id }, speaker: friend.name,
      intro: [...(recall ? friend.sharedMemory.lines : friend.lines)],
      ...(recall && { when: [{ kind: 'shared-memory', personId: friend.personId, memoryId: friend.sharedMemory.id }] }),
    };
    return { scene: withActor(event, friend.eventKey, highSchool.areaIds), mode: 'preparation' as const, at };
  }));
  return {
    events: [...courses.flatMap(course => course.introductions), ...greetings.map(({ scene }) => scene.event)],
    scenes: [...courses.flatMap(course => course.scenes), ...greetings],
    placements: courses.flatMap(course => course.placements),
    start,
    steps: courses.flatMap(course => course.arrivals),
    legacyStepId: 'story.hs.entrance',
    legacyWhen: JH_COURSES.map(course => ({ kind: 'flag', flag: jhEnrollmentFlag(course.id), value: false } as const)),
  };
}

/** Register these steps in place of the old career and exam at the end of junior high. */
export function jhAdmissionsRegistration(places: { juniorHigh: StoryPlace; highSchool: StoryPlace }) {
  const [orientation, application, ticket, reception] = JH_ADMISSIONS_OPERATIONS;
  const { juniorHigh, highSchool } = places;
  const commute = firstCommute(highSchool);
  const examRoom = highSchool.areaIds[0];
  // 受付係が担当する場面は、入口の受付係と、教室の前の先生のどちらに話しかけても始まる。
  const receptionAreas = [HS_ENTRANCE_AREA, ...highSchool.areaIds];
  const entrance: StoryPlace = { ...highSchool, name: '隣町高校の入口', areaIds: [HS_ENTRANCE_AREA] };
  const firstRoundEnrollments = [...JH_ADMITTED_ENROLLMENTS, ...JH_ALTERNATIVE_ENROLLMENTS].filter(entry => entry.attempt === 1);
  const secondRoundEnrollments = [...JH_ADMITTED_ENROLLMENTS, ...JH_ALTERNATIVE_ENROLLMENTS].filter(entry => entry.attempt === 2);
  const required = [
    withActor(JH_SCHOOL_LIFE, JH_ORIENTATION_ACTOR, juniorHigh.areaIds),
    withActor(application.event, JH_ORIENTATION_ACTOR, juniorHigh.areaIds), ticket, reception,
    withActor(JH_EXAM, EXAM_SEAT_KEY, highSchool.areaIds),
    withActor(JH_NEXT_OPPORTUNITY, JH_RECEPTION_ACTOR, receptionAreas),
    ...firstRoundEnrollments.map(({ event }) => withActor(event, JH_RECEPTION_ACTOR, receptionAreas)),
    withActor(JH_RETRY_PRACTICE, JH_RECEPTION_ACTOR, receptionAreas),
    withActor(JH_RETRY_APPLICATION, JH_RECEPTION_ACTOR, receptionAreas),
    withActor(JH_RETRY_EXAM, EXAM_SEAT_KEY, highSchool.areaIds),
    ...secondRoundEnrollments.map(({ event }) => withActor(event, JH_RECEPTION_ACTOR, receptionAreas)),
  ];
  const prepare: ExperienceScene[] = [
    ...JH_PREPARATION.map(entry => entry.trigger.type === 'interact' && entry.trigger.eventKey === JH_ORIENTATION_ACTOR
      ? { ...entry, trigger: { type: 'interact' as const, eventKey: JH_TEACHER_PRACTICE_ACTOR, areaIds: juniorHigh.areaIds } } : entry),
    ...[JH_COURSE_GUIDE_ADDRESS, ...JH_COURSES.map(course => jhCourseAddress(course.id))].map(target =>
      ({ event: reviewGuide, trigger: { type: 'web' as const, target } })),
  ];
  // 横向きの机と椅子を一つの調べる範囲にし、席と通路のどちらからも受験を始められるようにする。
  const examSeat: InteractionDef = {
    id: 'jh-admissions-seat', eventKey: EXAM_SEAT_KEY, kind: 'object', solid: false,
    ...SCHOOL_CLASSROOM.examDesk, w: SCHOOL_CLASSROOM.examSeat.x - SCHOOL_CLASSROOM.examDesk.x + 1,
    name: '受験番号の席', lines: ['受験番号の席だ。ここに座ると試験が始まる。'],
  };

  // 受験の間は昇降口のすぐ右に受付係が立つ。マップと共通の位置を使う。
  const receptionist: InteractionDef = {
    id: 'jh-admissions-receptionist', eventKey: JH_RECEPTION_ACTOR, kind: 'npc', name: '受付係',
    ...SCHOOL_HALL.reception, sprite: 'hs-teacher', solid: true, lines: ['受験や入学の手続きは、こちらで受け付けています。'],
  };
  const receptionWindow = [JH_ADMISSIONS.reception, JH_ADMISSIONS.exam, JH_ADMISSIONS.nextOpportunity, JH_ADMISSIONS.retryPractice,
    JH_ADMISSIONS.retryApplication, JH_ADMISSIONS.retryExam, ...firstRoundEnrollments.map(({ event }) => event.id),
    ...secondRoundEnrollments.map(({ event }) => event.id)];

  const practice: InteractionDef = {
    id: 'jh-admissions-practice', eventKey: JH_TEACHER_PRACTICE_ACTOR, kind: 'object', solid: false,
    ...SCHOOL_CLASSROOM.teacherDesk, name: '高校入試対策プリント', lines: ['教卓に高校入試対策のプリントが置いてある。'],
  };

  return {
    events: [...JH_ADMISSIONS_EVENTS, reviewGuide, ...commute.events],
    steps: required.map(({ event }) => step(event.id,
      event.id === JH_ADMISSIONS.schoolLife || event.id === JH_ADMISSIONS.application || event.id === JH_ADMISSIONS.ticket ? juniorHigh
        : event.id === JH_ADMISSIONS.reception ? entrance : highSchool)),
    scenes: [
      ...required.map(scene => ({ scene, mode: 'required' as const, at: windowAt([scene.event.id], scene.event.id === JH_ADMISSIONS.application
        ? [{ kind: 'experienced', eventId: orientation.event.id }] : undefined) })),
      { scene: orientation, mode: 'preparation' as const, at: windowAt(FIRST_APPLICATION) },
      ...prepare.map(scene => ({ scene, mode: 'preparation' as const, at: windowAt(FIRST_APPLICATION, [{ kind: 'experienced', eventId: orientation.event.id }]) })),
      ...commute.scenes,
    ],
    webPages: JH_ADMISSIONS_WEB_PAGES,
    mail: [
      noticeAt(jhAdmissionResultNotice({ attempt: 1, succeeded: false }), [JH_ADMISSIONS.nextOpportunity]),
      noticeAt(jhAdmissionResultNotice({ attempt: 2, succeeded: false }),
        JH_ALTERNATIVE_ENROLLMENTS.filter(entry => entry.attempt === 2).map(entry => entry.event.id)),
      ...JH_ADMITTED_ENROLLMENTS.map(({ attempt, course, event }) =>
        noticeAt(jhAdmissionResultNotice({ attempt, succeeded: true, choiceId: course.id }), [event.id])),
    ],
    placements: [
      ...(juniorHigh.areaIds[0] ? [{ at: windowAt(FIRST_APPLICATION, [{ kind: 'experienced', eventId: orientation.event.id }]), areaId: juniorHigh.areaIds[0], interaction: practice }] : []),
      ...(examRoom ? [{ at: windowAt([JH_ADMISSIONS.exam, JH_ADMISSIONS.retryExam]), areaId: examRoom, interaction: examSeat }] : []),
      // 受付係は、受験票を受け取ってから中学のステージが終わるまで玄関に残る。最後の入学手続きを終えた直後に消えない。
      // 受験票の記録がなくても、受付〜手続きの step の間は従来どおり立つ（進行不能を避ける。上と排他なので二重にならない）。
      // 全配置を一度に入れる検査と衝突しないよう、id は別にする（見た目は profiles.ts で同じ）。
      { at: windowAt(receptionWindow, [{ kind: 'experienced', eventId: JH_ADMISSIONS.ticket, value: false }]),
        areaId: HS_ENTRANCE_AREA, interaction: { ...receptionist, id: `${receptionist.id}-no-ticket` } },
      { at: { stageId: STAGE_ID, stepIds: receptionWindow, anyStep: true, when: [{ kind: 'experienced', eventId: JH_ADMISSIONS.ticket } as LifeCondition] },
        areaId: HS_ENTRANCE_AREA, interaction: receptionist },
      ...commute.placements,
    ],
    firstCommute: { start: commute.start, steps: commute.steps, legacyStepId: commute.legacyStepId, legacyWhen: commute.legacyWhen },
  };
}
