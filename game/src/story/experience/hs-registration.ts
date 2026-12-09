import { createHighSchoolClassroom, createSchoolGym } from '../../world/school-campus';
import { HIGH_SCHOOL_LOCATIONS as H } from '../../world/school-layout';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../../core/appearance';
import { HS_AOI_CONTACT, HS_AOI_THREAD, HS_CAREER_MAIL, HS_LEAK_MAIL, HS_LEAK_WEB_PAGE,
  HS_TRIP_ANSWERS, HS_TRIP_MESSAGE, HS_TRIP_THREAD, type HighSchoolTripChoice } from '../../data/hs-phone';
import type { PendingLifeChoice } from '../../events/director';
import type { LifeState } from '../../events/life-state';
import type { PhoneModel } from '../../phone/model';
import type { PlayerAssets } from '../../state/assets';
import { renderEventEvidenceChoice, renderTripPhoto } from '../../ui/event-evidence-view';
import { lifeCheckDetails, LIFE_CHECK_NOTICE, LIFE_CHECK_RETRY_NOTICE } from '../../ui/life-check-preview';
import type { ChatScene } from '../../ui/phone-chat';
import type { StoryPlace, StoryStep } from '../config';
import { SPORTS_CLUB_CHOICES, CULTURE_CLUB_CHOICES } from './jh-club';
import { JH_ACCOUNT_ID, LEGACY_GAME_ACCOUNT_CHOICES } from './jh-account';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import { HS_CAREER, HS_CAREER_CHECK, HS_CAREER_RECOVERY, HS_CAREER_RETRY, HS_PREPARATION } from './hs-career';
import { bindHighSchoolCareerFlow, highSchoolApplicationCheck } from './hs-career-flow';
import { renderHighSchoolCareerChoice } from './hs-career-controls';
import { renderHighSchoolSchoolChoice } from './hs-school-controls';
import { renderHighSchoolTrip, renderHighSchoolTripPlan } from './hs-trip-controls';
import { canChooseHighSchoolStudy, HS_CONSULTATION, HS_CONSULTATION_ID, HS_PRACTICE, HS_PRACTICE_ID, HS_REFERENCE_BOOK, HS_REFERENCE_OFFER, HS_SCHOOL_AREA,
  HS_STUDY, HS_STUDY_ID } from './hs-career-scenes';
import { HS_CHORES_ID, HS_CLUB_CULTURE_ID, HS_CLUB_SPORTS_ID, HS_DAILY_EVENTS, HS_FESTIVAL_ID, HS_FESTIVAL_MATERIALS_ID,
  HS_PART_TIME_ID, HS_PART_TIME_MANAGER_ID, HS_PART_TIME_CUSTOMER_KEY, HS_PART_TIME_WAGE_YEN, HS_TRIP_ID, HS_FESTIVAL_PLAN_CHOICES, festivalBoardPlan } from './hs-daily';
import { deliverHighSchoolTripPhoto, highSchoolLeakNoticeFor, highSchoolTripChoice, HS_FESTIVAL_PHOTO, HS_FESTIVAL_PHOTO_ID,
  HS_LEAK_CHANGE_SHARED, HS_LEAK_NOTICE, HS_LEAK_NOTICE_ID, HS_PHOTO_FOLLOWUP, HS_PHOTO_FOLLOWUP_ID, HS_SNS_PROFILE,
  HS_SNS_PROFILE_ID, HS_TRIP_PHOTO, HS_TRIP_PHOTO_ID } from './hs-photo';
import type { ExperiencePlacement, ExperiencePosition, ExperienceRegistration, RegisteredExperienceScene } from './registry';
import type { ExperienceScene, ExperienceTrigger } from './scene';

const STAGE = 'high-school';
const HIGH_SCHOOL = { name: '隣町の高校', areaIds: [HS_SCHOOL_AREA], facilityId: 'high-school' } satisfies StoryPlace;
const SPORTS: StoryPlace = { name: '高校1階 体育館', areaIds: [H.sports.areaId], facilityId: 'high-school' };
const CULTURE: StoryPlace = { name: '高校3階 特別教室棟・文化部室', areaIds: [H.culture.areaId], facilityId: 'high-school' };
const STUDY: StoryPlace = { name: '高校2階 特別教室棟・図書室', areaIds: [H.study.areaId], facilityId: 'high-school' };
const CAREER: StoryPlace = { name: '高校1階 特別教室棟・進路相談室', areaIds: [H.career.areaId], facilityId: 'high-school' };
const KONBINI = { name: '隣町のコンビニ', areaIds: ['neighbor-shop-konbini-interior'], facilityId: 'neighbor-shop-konbini' } satisfies StoryPlace;
const NEIGHBOR_STATION = { name: '隣町の駅', areaIds: ['station-neighbor-interior'], facilityId: 'station-neighbor' } satisfies StoryPlace;
const map = (eventKey: string, place: StoryPlace = HIGH_SCHOOL): ExperienceTrigger =>
  ({ type: 'interact', eventKey, areaIds: place.areaIds });
const step = (eventId: string, place: StoryPlace = HIGH_SCHOOL, when?: StoryStep['when']): StoryStep =>
  ({ eventId, trigger: { kind: 'place', place }, ...(when ? { when } : {}) });
const required = (event: StoryEventDef, trigger: ExperienceTrigger): RegisteredExperienceScene =>
  ({ scene: { event, trigger }, mode: 'required', at: { stageId: STAGE, stepIds: [event.id] } });
const preparation = (scene: ExperienceScene, stepIds: readonly string[]): RegisteredExperienceScene =>
  ({ scene, mode: 'preparation', at: { stageId: STAGE, stepIds } });
const dailyEvent = (id: string): StoryEventDef => {
  const event = HS_DAILY_EVENTS.find(def => def.id === id);
  if (!event) throw new Error(`Unknown high school event: ${id}`);
  return event;
};
const club = (...choiceIds: string[]): StoryStep['when'] => ({ eventId: 'story.jh.club', choiceIds });

export const HS_STEP_INSERTIONS = [
  { after: HS_FESTIVAL_ID, eventIds: [HS_FESTIVAL_MATERIALS_ID] },
  { after: HS_CAREER_CHECK, eventIds: HS_CAREER_RECOVERY.map(event => event.id) },
] as const;

/** Move the same person, preserving their identity and conversation history. */
function moveSchoolActor(id: string, destination: { areaId: string; x: number; y: number }, stepIds: readonly string[], fromGym = false): ExperiencePlacement[] {
  const source = fromGym ? createSchoolGym('high-school', false) : createHighSchoolClassroom();
  const actor = source.interactions.find(person => person.id === id);
  if (!actor) throw new Error(`Missing high-school actor: ${id}`);
  const at = { stageId: STAGE, stepIds };
  return [
    { at, areaId: source.id, removeInteractionIds: [id] },
    { at, areaId: destination.areaId, interaction: { ...actor, sprite: actor.sprite?.replace('-seated', ''),
      x: destination.x, y: destination.y, facing: 'down' } },
  ];
}

export const HS_REGISTRATION = {
  events: [HS_STUDY.event, HS_PRACTICE.event, HS_CONSULTATION.event, HS_CAREER, ...HS_CAREER_RECOVERY,
    ...HS_DAILY_EVENTS, HS_FESTIVAL_PHOTO, HS_PHOTO_FOLLOWUP, HS_TRIP_PHOTO, HS_SNS_PROFILE, HS_LEAK_NOTICE],
  steps: [
    step(HS_CLUB_SPORTS_ID, SPORTS, club(...SPORTS_CLUB_CHOICES)), step(HS_CLUB_CULTURE_ID, CULTURE, club(...CULTURE_CLUB_CHOICES)),
    step(HS_PART_TIME_ID, KONBINI, club('none')), step(HS_SNS_PROFILE_ID),
    step(HS_TRIP_ID, NEIGHBOR_STATION), step(HS_TRIP_PHOTO_ID),
    step(HS_LEAK_NOTICE_ID, HIGH_SCHOOL, { eventId: JH_ACCOUNT_ID, choiceIds: LEGACY_GAME_ACCOUNT_CHOICES }),
    step(HS_FESTIVAL_ID), step(HS_FESTIVAL_MATERIALS_ID),
    // 写真の出来事が続きすぎないよう、修学旅行の写真を放置した人（大学で結果が返る）には文化祭の写真を出さない。
    step(HS_FESTIVAL_PHOTO_ID, undefined, { eventId: HS_TRIP_PHOTO_ID, choiceIds: ['ask'] }),
    step(HS_STUDY_ID, STUDY),
    step(HS_PHOTO_FOLLOWUP_ID, HIGH_SCHOOL, { eventId: HS_FESTIVAL_PHOTO_ID, choiceIds: ['public', 'public-partial'] }),
    step(HS_CAREER_CHECK, CAREER), ...HS_CAREER_RECOVERY.map(event => step(event.id, CAREER)),
  ],
  scenes: [
    required(dailyEvent(HS_CLUB_SPORTS_ID), map('school.high.club', SPORTS)),
    required(dailyEvent(HS_CLUB_CULTURE_ID), map('school.high.friend', CULTURE)),
    preparation({ event: dailyEvent(HS_PART_TIME_MANAGER_ID), trigger: map('shopping.konbini.clerk', KONBINI) }, [HS_PART_TIME_ID]),
    required(dailyEvent(HS_PART_TIME_ID), map(HS_PART_TIME_CUSTOMER_KEY, KONBINI)),
    required(HS_SNS_PROFILE, map('school.high.friend')),
    required(HS_TRIP_PHOTO, map('school.high.club')),
    required(HS_LEAK_NOTICE, { type: 'web', target: HS_LEAK_WEB_PAGE.address }),
    required(HS_LEAK_NOTICE, map('school.high.teacher')),
    { ...required(dailyEvent(HS_FESTIVAL_ID), map('school.high.friend')),
      scene: { event: dailyEvent(HS_FESTIVAL_ID), trigger: map('school.high.friend'), choiceIds: HS_FESTIVAL_PLAN_CHOICES } },
    required(dailyEvent(HS_FESTIVAL_MATERIALS_ID), map('school.high.friend')),
    required(HS_FESTIVAL_PHOTO, map('school.high.friend')),
    required(HS_PHOTO_FOLLOWUP, map('school.high.teacher')),
    required(HS_STUDY.event, HS_STUDY.trigger),
    required(HS_CAREER, map('school.high.teacher', CAREER)),
    ...HS_CAREER_RECOVERY.map(event => required(event, map('school.high.teacher', CAREER))),
    preparation(HS_CONSULTATION, [HS_FESTIVAL_MATERIALS_ID, HS_FESTIVAL_PHOTO_ID, HS_STUDY_ID]),
    preparation(HS_PRACTICE, [HS_CAREER_CHECK, HS_CAREER_RETRY]),
    preparation({ event: dailyEvent(HS_CHORES_ID),
      trigger: { type: 'interact', eventKey: 'home.mother', areaIds: ['home-family-interior'] } },
    [HS_CLUB_SPORTS_ID, HS_CLUB_CULTURE_ID, HS_PART_TIME_ID, HS_SNS_PROFILE_ID, HS_FESTIVAL_ID, HS_STUDY_ID, HS_CAREER_CHECK, HS_CAREER_RETRY]),
  ],
  webPages: [HS_LEAK_WEB_PAGE],
  placements: [
    ...moveSchoolActor('high-school-classmate', H.culture, [HS_CLUB_CULTURE_ID]),
    ...moveSchoolActor('high-school-classmate', H.study, [HS_STUDY_ID, HS_CAREER_CHECK, HS_CAREER_RETRY]),
    ...moveSchoolActor('high-school-teacher', H.career, [HS_FESTIVAL_MATERIALS_ID, HS_FESTIVAL_PHOTO_ID, HS_STUDY_ID, HS_CAREER_CHECK, ...HS_CAREER_RECOVERY.map(event => event.id)]),
    ...moveSchoolActor('high-school-clubmate', { areaId: HS_SCHOOL_AREA, x: 18, y: 14 }, [HS_TRIP_PHOTO_ID], true),
    // 初シフトの間だけ、レジの前にお客さんが立つ。
    { at: { stageId: STAGE, stepIds: [HS_PART_TIME_ID] }, areaId: KONBINI.areaIds[0], interaction: {
      id: 'story-hs-part-time-customer', kind: 'npc', name: 'お客さん', x: 10, y: 6, sprite: 'mother', facing: 'up', solid: true,
      eventKey: HS_PART_TIME_CUSTOMER_KEY, lines: ['レジをお願いしますね。'] } },
    ...tripGathering(),
  ],
  mail: [
    { id: 'story.hs.photo-followup.notice', from: 'PicDays', fromAddress: 'notice@picdays.example',
      subject: '新しいメッセージが届きました',
      body: 'PicDaysに新しいメッセージが届きました。内容はPicDaysのアプリから確認できます。',
      at: { stageId: STAGE, stepIds: [HS_PHOTO_FOLLOWUP_ID] } },
    { ...HS_CAREER_MAIL, body: `${HS_CAREER_MAIL.body}\n準備は2階特別教室棟の図書室、担任との面談は1階特別教室棟の進路相談室です。`, id: 'story.story.hs.career', at: { stageId: STAGE, stepIds: [HS_STUDY_ID, HS_CAREER_CHECK] } },
    { ...HS_LEAK_MAIL, id: 'story.story.hs.leak-notice', at: { stageId: STAGE, stepIds: [HS_LEAK_NOTICE_ID] } },
    { from: '高校の担任', fromAddress: 'info@school.example', subject: '修学旅行のお知らせ',
      body: '当日の朝、隣町の駅に集合してください。ハルたちも改札前で待っています。',
      id: 'story.story.hs.trip', at: { stageId: STAGE, stepIds: [HS_TRIP_ID] } },
  ],
} satisfies ExperienceRegistration;

/**
 * 修学旅行の朝、隣町の駅に集まっている2年1組の同級生（見た目は教室の同級生と同じ決まりで作る）（2026-12-08 のテストプレイの指摘：集合なのに駅にだれもいない）。
 * 改札と出口を結ぶ通り道（6〜8列目）は空け、その両側の待合と通路に立たせる。
 */
function tripGathering(): ExperiencePlacement[] {
  const areaId = NEIGHBOR_STATION.areaIds[0];
  const lines = [
    ['おはよう！ 班のみんな、そろった？', '集合時間まで、もう少しだね。'],
    ['新幹線の席、窓側だといいな。'],
    ['しおり、ちゃんと持ってきた？ 忘れ物はないかな。'],
    ['先生が点呼を始めるみたい。改札の前に集まろう。'],
  ];
  const spots = [{ x: 9, y: 11, facing: 'left' }, { x: 10, y: 12, facing: 'left' }, { x: 3, y: 12, facing: 'right' }, { x: 14, y: 12, facing: 'left' }] as const;
  return spots.map(({ x, y, facing }, index) => ({
    at: { stageId: STAGE, stepIds: [HS_TRIP_ID] }, areaId,
    interaction: { id: `high-school-classroom-2-1-trip-pupil-${index}`, kind: 'npc', name: '2年1組の生徒', x, y, facing, solid: true,
      sprite: index % 2 ? 'hs-student-girl' : 'hs-student', eventKey: `story.hs.trip.gathering.${index}`, lines: lines[index] },
  }));
}

/** Apply to the definitions passed to LifeEventDirector after the run's LifeState is available. */
export function bindHighSchoolHistory(events: readonly StoryEventDef[], life: Pick<LifeState, 'chose'>): StoryEventDef[] {
  return bindHighSchoolCareerFlow(events.map(event => event.id === HS_LEAK_NOTICE_ID ? highSchoolLeakNoticeFor(life) : event), life);
}

/** Use beside the precedent for retired bicycle offers in STORY_EVALUATION_EVENTS. */
export function highSchoolEvaluationEvents(events: readonly StoryEventDef[]): StoryEventDef[] {
  const historicalChoices: Readonly<Record<string, readonly StoryChoiceDef[]>> = {
    [HS_STUDY_ID]: [
      { id: 'book', label: '参考書を買って一人で進める（2,000円）',
        result: ['毎日少しずつ進めた。分からないところは先生に聞いた。'], score: { growth: 2, moneyYen: -2_000 } },
    ],
    [HS_CAREER_CHECK]: [
      { id: 'info', label: '情報学部', result: ['パソコンやネットの仕組みを学びたい。'], score: { growth: 1 }, memory: '大学では情報を学んだ。' },
      { id: 'econ', label: '経済学部', result: ['お金や社会の仕組みを学びたい。'], score: { growth: 1 }, memory: '大学では経済を学んだ。' },
      { id: 'edu', label: '教育学部', result: ['人に教える仕事に興味がある。'], score: { ties: 1 }, memory: '大学では教育を学んだ。' },
    ],
    [HS_CONSULTATION_ID]: [
      { id: 'plan', label: '苦手な単元を小分けにして復習する',
        result: ['無理のない計画にすると、昨日できなかった問題も解けるようになった。'],
        score: { growth: 1 }, memory: '高校で、苦手なことを小さく分けて取り組んだ。' },
      { id: 'group', label: '友達と問題を出し合う',
        result: ['人に説明すると、自分の理解が曖昧だったところにも気づけた。'],
        score: { growth: 1, ties: 1 }, memory: '高校の試験前、友達と教え合って勉強した。' },
    ],
    [HS_LEAK_NOTICE_ID]: [HS_LEAK_CHANGE_SHARED],
    // 初シフトは選択肢のない接客に変えた。以前の選択を保存したセーブの評価（給与・記憶）は変えない。
    [HS_PART_TIME_ID]: [
      { id: 'ask', label: 'ハルと品物を確かめて、店長に聞く', result: ['店長と一緒に直してから会計した。'],
        score: { ties: 1, moneyYen: HS_PART_TIME_WAGE_YEN }, memory: '初めてのアルバイト代で、家族にケーキを買った。' },
      { id: 'alone', label: '品物を見直して、気づいたことを記録する', result: ['店長にメモを渡してから会計した。'], score: { moneyYen: HS_PART_TIME_WAGE_YEN } },
      { id: 'confirm-price', label: '値札とレジを照合して、店長と確認する', result: ['店長と照合してから会計した。'],
        score: { moneyYen: HS_PART_TIME_WAGE_YEN, ties: 1 }, memory: '高校のアルバイトで会計を確認する習慣をつけ、ひと月の給料を受け取った。' },
      { id: 'record-check', label: '商品番号を調べ、確認メモを店長に渡す', result: ['確認を受けてから会計した。'],
        score: { moneyYen: HS_PART_TIME_WAGE_YEN }, memory: '高校のアルバイトで売場とレジを照合し、ひと月の給料を受け取った。' },
    ],
  };
  return events.map(event => historicalChoices[event.id]
    ? { ...event, choices: [...(event.choices ?? []), ...historicalChoices[event.id].filter(choice => !event.choices?.some(existing => existing.id === choice.id))] }
    : event);
}

export function deliverHighSchoolChat(position: ExperiencePosition, phone: Pick<PhoneModel, 'ensureChatThread' | 'deliverChatMessage'>, atMs: number): void {
  if (position.stageId !== STAGE) return;
  if (position.stepId === HS_TRIP_PHOTO_ID) deliverHighSchoolTripPhoto(phone, atMs);
  if (position.stepId === HS_FESTIVAL_MATERIALS_ID && phone.ensureChatThread(HS_AOI_THREAD, HS_AOI_CONTACT)) {
    phone.deliverChatMessage(HS_AOI_THREAD, {
      id: 'hs-festival-materials', from: HS_AOI_CONTACT.id,
      text: '放課後、教室で案内板の下書きしよう。持ってきたノートでも、教室の紙でも大丈夫だよ。',
      atMs,
    });
  }
}

/** Existing contact only: no implicit exchange or duplicate messages after reopening. */
export function deliverPicDaysInvite(position: ExperiencePosition,
  phone: Pick<PhoneModel, 'friendAccounts' | 'chatMessages' | 'deliverChatMessage'>, atMs: number): boolean {
  if (position.stageId !== STAGE || !phone.friendAccounts.some(friend => friend.id === 'aoi')) return false;
  const message = position.stepId === HS_SNS_PROFILE_ID
    ? { id: 'hs-picdays-invite', text: 'さっき話したPicDaysの案内を送るね。「友達」から私を探してフォローできるよ。プロフィールができたら教えてね！' }
    : position.stepId === HS_FESTIVAL_PHOTO_ID
      ? { id: 'hs-picdays-festival', text: '文化祭楽しかったね！ 写真に写ってる子にも聞いてきたよ。PicDaysで来られなかった子にも見せようよ！' }
      : undefined;
  if (!message) return false;
  if (phone.chatMessages(HS_AOI_THREAD).some(item => item.id === message.id)) return true;
  return phone.deliverChatMessage(HS_AOI_THREAD, { ...message, from: HS_AOI_CONTACT.id, atMs }).ok;
}

/** Set on Smartphone; commitTrip must recheck the required step before choosing and saving. */
export function highSchoolChatScene(threadId: string, position: ExperiencePosition,
  life: Pick<LifeState, 'experienced' | 'chose'>, commitTrip: (id: HighSchoolTripChoice) => void): ChatScene | undefined {
  if (threadId !== HS_TRIP_THREAD) return;
  const completed = life.experienced(HS_TRIP_PHOTO_ID);
  const current = position.stageId === STAGE && position.stepId === HS_TRIP_PHOTO_ID && !completed;
  if (!current && !completed) return;
  const removed = life.chose(HS_TRIP_PHOTO_ID, 'ask');
  return {
    attachments: { [HS_TRIP_MESSAGE.id]: {
      label: removed ? 'アルバムの写真' : '写真を見る',
      render: removed ? () => {
        const notice = document.createElement('p');
        notice.textContent = 'この写真は投稿者が削除しました。';
        return notice;
      } : renderTripPhoto,
    } },
    ...(current ? {
      replies: [
        { label: '写真の削除を頼む', text: HS_TRIP_ANSWERS.ask.outgoing },
        { label: '旅行の話を続ける', text: HS_TRIP_ANSWERS.leave.outgoing },
      ],
      offlineHint: '通信残量がありません。高校の教室でもハルに話せます。',
      onSent: message => {
        const choice = highSchoolTripChoice(message.text);
        if (choice) commitTrip(choice);
      },
    } : {}),
  };
}

/** Explain the existing optional income source only while it can still be used. */
export function highSchoolBookFundingHint(assets: Pick<PlayerAssets, 'quantity' | 'moneyYen'>,
  life: Pick<LifeState, 'flag' | 'experienced'>): string | undefined {
  if (assets.quantity(HS_REFERENCE_BOOK.id) > 0 || life.flag(HS_PREPARATION.book) ||
      assets.moneyYen >= HS_REFERENCE_OFFER.priceYen || life.experienced(HS_CHORES_ID)) return undefined;
  const reward = dailyEvent(HS_CHORES_ID).choices?.find(choice => choice.id === 'help')?.score?.moneyYen;
  return reward ? `本町の自宅でお母さんの手伝いをすると、お小遣い${reward.toLocaleString('ja-JP')}円をもらえるよ。買わずに進路相談することもできる。` : undefined;
}

export function renderHighSchoolChoice(container: HTMLElement, pending: PendingLifeChoice, choose: (id: string) => void,
  assets: Pick<PlayerAssets, 'quantity' | 'moneyYen'>, life: Pick<LifeState, 'flag' | 'previewCheck' | 'ability' | 'chose' | 'experienced'>,
  appearance: PlayerAppearance = DEFAULT_APPEARANCE): boolean {
  const career = renderHighSchoolCareerChoice(pending, choose, life, appearance);
  if (career) { container.replaceChildren(career); return true; }
  if (renderHighSchoolSchoolChoice(container, pending, choose, life)) return true;
  if (pending.event.id === 'story.hs.trip-plan') {
    container.replaceChildren(renderHighSchoolTripPlan(pending, choose)); return true;
  }
  if (pending.event.id === HS_TRIP_ID) {
    container.replaceChildren(renderHighSchoolTrip(pending, choose, appearance, life)); return true;
  }
  if (renderEventEvidenceChoice(container, pending, choose, appearance)) return true;
  const { id, choices } = pending.event;
  if (id === HS_CAREER_CHECK || id === HS_CAREER_RETRY) {
    renderHighSchoolCareerOptions(container, choices as readonly StoryChoiceDef[], choose, life, id === HS_CAREER_RETRY ? 2 : 1);
    return true;
  }
  if (id !== HS_STUDY_ID && id !== HS_PRACTICE_ID && id !== HS_FESTIVAL_MATERIALS_ID) return false;
  if (id === HS_FESTIVAL_MATERIALS_ID) container.append(renderFestivalBoard(life));
  const funding = id === HS_STUDY_ID || id === HS_PRACTICE_ID ? highSchoolBookFundingHint(assets, life) : undefined;
  if (funding) {
    const guidance = document.createElement('p');
    guidance.className = 'life-check-notice';
    guidance.dataset.bookFundingHint = '';
    guidance.textContent = funding;
    container.append(guidance);
  }
  for (const choice of choices ?? []) {
    let note = '';
    if (id === HS_FESTIVAL_MATERIALS_ID && choice.id === 'notebook' && assets.quantity('notebook') < 1) note = 'ノートが必要';
    if ((id === HS_STUDY_ID || id === HS_PRACTICE_ID) && !canChooseHighSchoolStudy(assets, choice.id)) note = '隣町の本屋で購入したら選べるよ';
    if ((id === HS_STUDY_ID || id === HS_PRACTICE_ID) && choice.id === 'prepare-book') {
      if (life.flag(HS_PREPARATION.book)) note = '準備済み';
      else if (assets.quantity(HS_REFERENCE_BOOK.id) > 0) note = '参考書を持っている';
    }
    if (id === HS_PRACTICE_ID && ((choice.id === 'group' && life.flag(HS_PREPARATION.group)) ||
      (choice.id === 'use-book' && life.flag(HS_PREPARATION.book)))) note = '準備済み';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'life-choice-option';
    button.dataset.choiceId = choice.id;
    const shortfall = HS_REFERENCE_OFFER.priceYen - assets.moneyYen;
    const hint = !note && choice.id === 'prepare-book' && shortfall > 0
      ? `あと${shortfall.toLocaleString('ja-JP')}円必要・購入は任意` : note;
    button.textContent = hint ? `${choice.label}（${hint}）` : choice.label;
    button.disabled = !!note;
    button.addEventListener('click', () => choose(choice.id));
    container.append(button);
  }
  return true;
}

function renderFestivalBoard(life: Pick<LifeState, 'ability' | 'chose'>): HTMLElement {
  const plan = festivalBoardPlan(life);
  const section = document.createElement('section');
  section.className = 'evidence-composer evidence-festival-board';
  const heading = document.createElement('h2');
  heading.textContent = '案内板の下書き';
  const note = document.createElement('p');
  note.textContent = plan.prepared ? '創造力を活かして、最初から大きな文字で描けた。'
    : 'アオイと文字の大きさを考えよう。';
  const preview = document.createElement('div');
  preview.className = 'festival-board-preview';
  const sign = document.createElement('div');
  sign.className = 'festival-board-sign';
  const title = document.createElement('span');
  title.textContent = plan.title;
  const arrow = document.createElement('span');
  arrow.textContent = '→';
  sign.append(title, arrow);
  preview.append(sign);
  let large = plan.prepared;
  let far = false;
  const controls = document.createElement('div');
  controls.className = 'festival-board-controls';
  const toggle = (label: string, change: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'evidence-settings';
    button.textContent = label;
    button.addEventListener('click', change);
    controls.append(button);
    return button;
  };
  const size = toggle('文字を大きくする', () => { large = !large; update(); });
  const distance = toggle('入口から見る', () => { far = !far; update(); });
  const update = () => {
    preview.dataset.large = String(large);
    preview.dataset.far = String(far);
    size.setAttribute('aria-pressed', String(large));
    distance.setAttribute('aria-pressed', String(far));
    distance.textContent = far ? '手元で見る' : '入口から見る';
  };
  update();
  section.append(heading, note, preview, controls);
  return section;
}

function renderHighSchoolCareerOptions(container: HTMLElement, choices: readonly StoryChoiceDef[], choose: (id: string) => void,
  life: Pick<LifeState, 'previewCheck'>, attempt: 1 | 2): void {
  const view = document.createElement('div');
  view.className = 'evidence-career';
  const groups = document.createElement('div');
  groups.className = 'evidence-career-groups';
  groups.setAttribute('role', 'group');
  groups.setAttribute('aria-label', '進路の候補');
  const details = document.createElement('div');
  details.className = 'evidence-career-details';
  const note = document.createElement('p');
  note.className = 'life-check-notice';
  note.textContent = `候補を選んでも、応募はまだ確定しません。 ${LIFE_CHECK_NOTICE} ${LIFE_CHECK_RETRY_NOTICE}`;
  const routes = [['university', '大学'], ['vocational', '専門学校'], ['employment', '就職']] as const;
  const groupButtons = routes.map(([route, label]) => {
    const probabilityLabel = route === 'employment' ? '成功率' : '合格見込み';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.careerRoute = route;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      for (const other of groupButtons) other.setAttribute('aria-pressed', String(other === button));
      details.replaceChildren();
      for (const choice of choices) {
        const check = choice.check ?? highSchoolApplicationCheck(choice.id, attempt);
        if (!check || check.success.id !== route) continue;
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'life-choice-option';
        option.dataset.choiceId = choice.id;
        const [name, experience] = choice.label.split('｜');
        const title = document.createElement('strong');
        title.textContent = name;
        option.append(title);
        if (experience) {
          const description = document.createElement('span');
          description.textContent = experience;
          option.append(description);
        }
        option.append(lifeCheckDetails(life.previewCheck(check), probabilityLabel));
        option.addEventListener('click', () => {
          // Choosing a candidate only previews it. Submission and examination are separate events.
          const summary = document.createElement('section');
          summary.className = 'evidence-career-confirmation';
          const heading = document.createElement('h3');
          heading.textContent = '応募先の確認';
          const selected = document.createElement('p');
          selected.textContent = name;
          const warning = document.createElement('p');
          warning.textContent = 'まだ応募していません。確定すると書類を提出し、後日の試験・面接へ進みます。結果は受験後に届きます。';
          const back = document.createElement('button');
          back.type = 'button';
          back.className = 'life-choice-option';
          back.dataset.careerCancel = 'true';
          back.textContent = '候補一覧に戻る';
          back.addEventListener('click', () => {
            button.click();
            details.querySelector<HTMLButtonElement>(`[data-choice-id="${choice.id}"]`)?.focus({ preventScroll: true });
          });
          const confirm = document.createElement('button');
          confirm.type = 'button';
          confirm.className = 'life-choice-option';
          confirm.dataset.careerConfirm = choice.id;
          confirm.textContent = 'この進路に応募する';
          confirm.addEventListener('click', () => { confirm.disabled = true; choose(choice.id); });
          summary.append(heading, selected, lifeCheckDetails(life.previewCheck(check), probabilityLabel), warning, back, confirm);
          details.replaceChildren(summary);
          back.focus({ preventScroll: true });
        });
        details.append(option);
      }
    });
    return button;
  });
  const defer = document.createElement('button');
  defer.type = 'button';
  defer.className = 'life-choice-option';
  defer.dataset.choiceId = 'prepare-later';
  defer.textContent = '準備に戻る';
  defer.addEventListener('click', () => choose('prepare-later'));
  groups.append(...groupButtons);
  view.append(groups, details, note, defer);
  container.append(view);
}
