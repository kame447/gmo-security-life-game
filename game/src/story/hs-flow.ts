import { CONTACT_SPAM_EVENT_ID } from '../phone/puzzle-permissions';
import { createHighSchoolClassroom } from '../world/school-campus';
import { HIGH_SCHOOL_LOCATIONS as H } from '../world/school-layout';
import { STORY_BED_KEY, STORY_BEDROOM, type StoryPlace, type StoryStage, type StoryStep } from './config';
import type { StoryEventDef } from './score';
import type { LegacyStepInsertion } from './state';
import { HS_CAREER_CHECK, HS_CAREER_RETRY } from './experience/hs-career';
import { highSchoolClassroomStep, withHighSchoolClassrooms } from './hs-classrooms';
import { HS_CAREER_FLOW, HS_CAREER_FLOW_ORDER, HS_CAREER_FLOW_SCHOOL_STEPS,
  HS_CAREER_SURVEY_ID, HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID } from './experience/hs-career-flow';
import { HS_CONSULTATION_ID, HS_PRACTICE_ID, HS_STUDY_ID } from './experience/hs-career-scenes';
import { HS_CHORES_ID, HS_FESTIVAL_ID, HS_FESTIVAL_MATERIALS_ID, HS_PART_TIME_ID, HS_TRIP_ID } from './experience/hs-daily';
import { HS_FESTIVAL_PHOTO_ID, HS_LEAK_NOTICE_ID, HS_PHOTO_FOLLOWUP_ID, HS_SNS_PROFILE_ID, HS_TRIP_PHOTO_ID } from './experience/hs-photo';
import { HS_REGISTRATION } from './experience/hs-registration';
import { HS_ACTIVITY_EVENT_IDS, HS_SCHOOL_LIFE, HS_SCHOOL_LIFE_REGISTRATION } from './experience/hs-school-life';
import type { ExperiencePlacement, ExperienceRegistration, RegisteredExperienceScene } from './experience/registry';

export const HS_FLOW = {
  firstNight: 'story.hs.first-night',
  snsInvite: 'story.hs.sns-invite',
  farewell: 'story.hs.farewell',
} as const;

const CLASSROOM: StoryPlace = { name: '高校1階の教室', areaIds: [H.classroom.areaId], facilityId: 'high-school' };
const HOME: StoryPlace = { name: '自宅2階のベッド', areaIds: [STORY_BEDROOM.areaId], facilityId: 'home-family' };
const extraEvents: StoryEventDef[] = [
  { id: HS_FLOW.firstNight, title: '入学式の一日を終える', category: 'daily', trigger: { eventKey: HS_FLOW.firstNight },
    speaker: '自分', intro: ['家に帰って、明日の時間割と持ち物を確かめた。', '新しい教室と担任の先生の顔を思い出しながら、今日はゆっくり休もう。'] },
  { id: HS_FLOW.snsInvite, title: 'アオイからSNSに誘われる', category: 'daily', trigger: { eventKey: HS_FLOW.snsInvite },
    speaker: 'アオイ', intro: ['高校生活、少し慣れてきたね。私はPicDaysに、写真や最近のことを載せてるんだ。',
      'スマホのストアから入れられるよ。アカウントとプロフィールを作ったら、「友達」で私を探してフォローしてね。',
      'もう使っているなら、今のアカウントでプロフィールを見直してつながろう。放課後の写真も見せ合いたいな。'] },
  { id: HS_FLOW.farewell, title: '卒業前、最後の教室', category: 'daily', trigger: { eventKey: HS_FLOW.farewell },
    speaker: 'アオイ', intro: ['もうすぐ卒業だね。部活や放課後、修学旅行に文化祭。いろいろあったなあ。',
      '春からは毎日の過ごし方が変わるけど、また近況を話そうね。ハルとも、時間が合ったら集まりたいな。',
      '教室を片付け、担任の先生にもお礼を伝えた。帰ったら支度を整えて、卒業の日を迎えよう。'] },
];
const extraSteps: StoryStep[] = extraEvents.map(event => ({ eventId: event.id,
  trigger: { kind: 'place', place: event.id === HS_FLOW.firstNight ? HOME : CLASSROOM } }));
const extraScenes: RegisteredExperienceScene[] = extraEvents.map((event, index) => ({
  mode: 'required', at: { stageId: 'high-school', stepIds: [event.id] },
  scene: { event, trigger: { type: 'interact', eventKey: event.id === HS_FLOW.firstNight ? STORY_BED_KEY : 'school.high.friend',
    areaIds: extraSteps[index].trigger.kind === 'place' ? extraSteps[index].trigger.place.areaIds : [] } },
}));

/** Keep the historical catalog intact, replacing runtime definitions only by their stable IDs. */
const modules: readonly ExperienceRegistration[] = [HS_REGISTRATION, HS_SCHOOL_LIFE_REGISTRATION, HS_CAREER_FLOW];
const events = [...new Map(modules.flatMap(module => module.events).map(event => [event.id, event])).values(), ...extraEvents];
const careerEvents = new Set(HS_CAREER_FLOW.events.map(event => event.id));
const careerPreparation = [HS_CAREER_SURVEY_ID, HS_STUDY_ID, HS_CAREER_CHECK, HS_CAREER_RETRY];
const baseScenes = HS_REGISTRATION.scenes.filter(entry => !careerEvents.has(entry.scene.event.id)).map((entry): RegisteredExperienceScene => {
  const id = entry.scene.event.id;
  if (id === HS_CONSULTATION_ID) return { ...entry, at: { ...entry.at, stepIds: [HS_STUDY_ID] } };
  if (id === HS_PRACTICE_ID) return { ...entry, at: { ...entry.at, stepIds: [HS_CAREER_CHECK, HS_CAREER_RETRY] } };
  if (id === HS_CHORES_ID) return { ...entry, at: { ...entry.at,
    stepIds: [...new Set([...entry.at.stepIds, ...HS_ACTIVITY_EVENT_IDS, ...careerPreparation])] } };
  return entry;
});

function teacherPlacements(): ExperiencePlacement[] {
  const source = createHighSchoolClassroom();
  const teacher = source.interactions.find(person => person.id === 'high-school-teacher')!;
  const at = { stageId: 'high-school', stepIds: [HS_STUDY_ID, ...HS_CAREER_FLOW_SCHOOL_STEPS] };
  return [
    { at, areaId: source.id, removeInteractionIds: [teacher.id] },
    { at, areaId: H.career.areaId, interaction: { ...teacher, x: H.career.x, y: H.career.y, facing: 'down' } },
  ];
}

export const HS_FLOW_REGISTRATION: ExperienceRegistration = withHighSchoolClassrooms({
  events,
  steps: [...HS_REGISTRATION.steps, ...HS_SCHOOL_LIFE_REGISTRATION.steps, ...HS_CAREER_FLOW.steps, ...extraSteps],
  scenes: [...baseScenes, ...HS_SCHOOL_LIFE_REGISTRATION.scenes, ...HS_CAREER_FLOW.scenes, ...extraScenes],
  placements: [
    ...HS_REGISTRATION.placements.filter(placement => !placement.removeInteractionIds?.includes('high-school-teacher') &&
      placement.interaction?.id !== 'high-school-teacher'),
    ...teacherPlacements(), ...HS_SCHOOL_LIFE_REGISTRATION.placements,
  ],
  webPages: [...HS_REGISTRATION.webPages, ...HS_CAREER_FLOW.webPages],
  mail: [
    ...HS_REGISTRATION.mail.filter(mail => mail.id !== 'story.story.hs.career'),
    { id: 'story.story.hs.career', from: '高校の担任', fromAddress: 'info@school.example', subject: '卒業後の希望と進路面談',
      body: '大学・専門学校・就職の候補を比べる時期になりました。まだ未定でも大丈夫です。\n希望調査は3階の3年1組で、準備は2階特別教室棟の図書室、面談は1階特別教室棟の進路相談室で行います。参考書の購入や追加の練習は任意です。',
      at: { stageId: 'high-school', stepIds: careerPreparation } },
    ...HS_CAREER_FLOW.mail,
  ],
}, highSchoolYear);

export function highSchoolFlowStage(base: StoryStage, firstCommute: readonly StoryStep[]): StoryStage {
  const steps = new Map([...base.steps, ...(HS_FLOW_REGISTRATION.steps ?? [])].map(step => [step.eventId, step]));
  const order = [
    ...firstCommute.map(step => step.eventId), 'story.hs.entrance', HS_FLOW.firstNight,
    HS_SCHOOL_LIFE.lesson, HS_SCHOOL_LIFE.activity, HS_PART_TIME_ID, HS_FLOW.snsInvite, HS_SNS_PROFILE_ID, CONTACT_SPAM_EVENT_ID,
    ...HS_ACTIVITY_EVENT_IDS.filter(id => id !== HS_PART_TIME_ID), 'story.hs.phone-hijack', HS_SCHOOL_LIFE.tripPlan, HS_TRIP_ID, HS_TRIP_PHOTO_ID,
    HS_LEAK_NOTICE_ID, HS_FESTIVAL_ID, HS_FESTIVAL_MATERIALS_ID, HS_SCHOOL_LIFE.festivalDay,
    HS_FESTIVAL_PHOTO_ID, HS_PHOTO_FOLLOWUP_ID, HS_CAREER_SURVEY_ID, HS_STUDY_ID,
    ...HS_CAREER_FLOW_ORDER, HS_FLOW.farewell,
  ];
  firstCommute.forEach(step => steps.set(step.eventId, step));
  return { ...base, steps: order.map(id => {
    const step = steps.get(id);
    if (!step) throw new Error(`Missing high-school step: ${id}`);
    // The high-school selection and photo itself determine these branches.
    if (HS_ACTIVITY_EVENT_IDS.some(activity => activity === id) || id === HS_FESTIVAL_PHOTO_ID) {
      const { when, ...unconditional } = step;
      void when;
      return highSchoolClassroomStep(unconditional, highSchoolYear);
    }
    return highSchoolClassroomStep(step, highSchoolYear);
  }), unlocked: ['最後の教室で友達と別れた。自室のベッドで休み、卒業の日を迎えよう。'],
  milestone: ['高校を卒業した。仲間との思い出を持って、春から新しい生活が始まる。'] };
}

export const HS_FLOW_SAVE_INSERTIONS: readonly LegacyStepInsertion[] = [
  { beforeEventId: HS_SNS_PROFILE_ID, stepIds: [HS_FLOW.firstNight, HS_SCHOOL_LIFE.lesson, HS_SCHOOL_LIFE.activity, HS_FLOW.snsInvite] },
  { beforeEventId: 'story.hs.club-sports', stepIds: [HS_FLOW.firstNight, HS_SCHOOL_LIFE.lesson, HS_SCHOOL_LIFE.activity, HS_FLOW.snsInvite] },
  { beforeEventId: HS_TRIP_ID, stepIds: [HS_SCHOOL_LIFE.tripPlan, HS_SCHOOL_LIFE.freeTime, HS_SCHOOL_LIFE.art, HS_SCHOOL_LIFE.music] },
  { beforeEventId: HS_FESTIVAL_MATERIALS_ID, stepIds: [HS_SCHOOL_LIFE.festivalDay] },
  { beforeEventId: HS_FESTIVAL_MATERIALS_ID, stepIds: [HS_FESTIVAL_PHOTO_ID],
    whenChoice: { eventId: HS_TRIP_PHOTO_ID, choiceIds: ['leave'] } },
  { beforeEventId: HS_FESTIVAL_PHOTO_ID, stepIds: [HS_SCHOOL_LIFE.festivalDay] },
  { beforeEventId: HS_STUDY_ID, stepIds: [HS_SCHOOL_LIFE.festivalDay, HS_FESTIVAL_PHOTO_ID, HS_CAREER_SURVEY_ID] },
].map(insertion => ({ ...insertion, stageId: 'high-school', sinceRevision: 6,
  featureId: 'high-school-flow-v1', introductionStepId: HS_FLOW.firstNight }));

/**
 * ストアに PicDays を載せるか。中学までは載せず、高校でアオイが入手を案内する（snsInvite）時点から載せ、
 * 以後は卒業後も載せ続ける。高校の途中から再開しても、案内を過ぎていれば stepsDone から同じ結論になる。
 */
export function picDaysStoreListed(story: { stage: { id: string }; stepsDone: readonly string[]; currentStep?: { eventId: string } }): boolean {
  if (story.stage.id === 'junior-high') return false;
  if (story.stage.id !== 'high-school') return true;
  return story.stepsDone.includes(HS_FLOW.snsInvite) || story.currentStep?.eventId === HS_FLOW.snsInvite;
}

export interface HighSchoolTimeCard { title: string; detail: string }
interface HighSchoolProgress {
  stepsDone: readonly string[];
  highSchoolTimeCards?: readonly string[];
}

function secondYearPartTime(progress?: HighSchoolProgress): boolean {
  // Earlier saves reached this shift after SNS. The new route reaches it before SNS,
  // so its own saved card cannot establish which school year the player saw.
  return !!(progress?.stepsDone.includes(HS_SNS_PROFILE_ID) || progress?.highSchoolTimeCards?.some(id =>
    id !== HS_PART_TIME_ID && highSchoolYear(id) === '高校2年生'));
}

export function highSchoolTimeCard(id: string, progress?: HighSchoolProgress): HighSchoolTimeCard | undefined {
  if (id === HS_SCHOOL_LIFE.lesson) return { title: '高校1年生・4月', detail: '入学から一週間。新しい授業が始まった' };
  if (id === HS_PART_TIME_ID) return { title: `${highSchoolYear(id, progress)}・初めてのシフト`, detail: '学校と家族に予定を確認し、選んだアルバイトを始める' };
  if (HS_ACTIVITY_EVENT_IDS.some(activity => activity === id)) return { title: '高校2年生・春', detail: '授業と放課後の日々を重ね、選んだ活動にも慣れてきた' };
  if (id === HS_SCHOOL_LIFE.tripPlan) return { title: '高校2年生・初夏', detail: '修学旅行まであと一週間。2階の2年1組で班の予定を相談する' };
  if (id === HS_FESTIVAL_ID) return { title: '高校2年生・秋', detail: '修学旅行を終え、今度はクラスで文化祭の準備が始まる' };
  if (id === HS_SCHOOL_LIFE.festivalDay) return { title: '文化祭の当日', detail: '準備してきた案内板を立て、クラスの出し物が始まる' };
  if (id === HS_CAREER_SURVEY_ID) return { title: '高校3年生・春', detail: '教室は3階の3年1組へ。卒業後の希望を考える時期になった' };
  if (id === HS_CAREER_EXAM_ID || id === HS_CAREER_RETRY_EXAM_ID) return { title: id === HS_CAREER_EXAM_ID ? '試験・面接の当日' : '二次募集の試験・面接当日',
    detail: '応募書類を提出してから、準備を重ねて当日を迎えた。進路相談室で出発前の確認をする' };
  if (id === HS_FLOW.farewell) return { title: '高校3年生・卒業前', detail: '春からの予定が決まり、最後の教室で友達と話す' };
}

export function highSchoolYear(id: string | undefined, progress?: HighSchoolProgress): string {
  if (id === HS_PART_TIME_ID) return secondYearPartTime(progress) ? '高校2年生' : '高校1年生';
  if (!id || id === HS_FLOW.farewell || HS_CAREER_FLOW_ORDER.includes(id) || id === HS_CAREER_SURVEY_ID || id === HS_STUDY_ID) return '高校3年生';
  if ([HS_FLOW.firstNight, HS_SCHOOL_LIFE.lesson, HS_SCHOOL_LIFE.activity, HS_FLOW.snsInvite, HS_SNS_PROFILE_ID,
    CONTACT_SPAM_EVENT_ID, 'story.hs.entrance'].some(firstYear => firstYear === id) || id.startsWith('story.hs.arrival.')) return '高校1年生';
  return '高校2年生';
}
