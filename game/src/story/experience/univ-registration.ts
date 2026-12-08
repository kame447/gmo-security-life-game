import { UNIVERSITY_LOCATIONS as U } from '../../world/university-campus';
import { VOCATIONAL_LOCATIONS as V, VOCATIONAL_TUTOR_KEY } from '../../world/vocational-campus';
import { UNIV_CARD_MAIL, UNIV_CARD_WEB_PAGES } from '../../data/univ-card-mail';
import { PICDAYS_ACTIVITY_NOTICE } from '../../data/picdays-shared-pc';
import { UNIV_CAREER_WEB_PAGES } from '../../data/univ-career-web';
import type { LifeCondition } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { StoryPlace, StoryStage, StoryStep } from '../config';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperiencePlacement, ExperiencePosition, ExperienceRegistration, ExperienceWindow, RegisteredExperienceScene } from './registry';
import type { ExperienceScene } from './scene';
import {
  hasComparedEmployers, UNIV_APPLICATION_KEY, UNIV_CAREER, UNIV_CAREER_CONSULTATION, UNIV_CAREER_MAIL, UNIV_CAREER_NOTES,
  UNIV_CAREER_REHEARSAL, UNIV_CAREER_RETRY, UNIV_CAREER_VENUE, UNIV_CAREER_WEB_VISITS, UNIV_COMPARISON_EFFECT,
  UNIV_JOB_NOTES_KEY, univCareerAlternative, univCareerBriefing, univCareerReview, univCareerRetry, univFootprint, univJobApplication, type PostSchoolRoute,
} from './univ-career';
import { UNIV_SELECTION, UNIV_SELECTION_HINTS, UNIV_SELECTION_STEP_IDS, univSelectionSteps } from './univ-career-flow';
import { UNIV_CAFE_WEB_PAGES } from './univ-controls';
import { UNIV_EMPLOYMENT, UNIV_EMPLOYMENT_EVENTS } from './univ-employment';
import {
  UNIV_CAFE_AREA, UNIV_CAFE_CUSTOMER_KEY, UNIV_CAFE_HIRING, UNIV_CAFE_ORDER, UNIV_DAILY, UNIV_LIVING, UNIV_RESEARCH_START, univCafeShift, univEntrance,
  univConfession, univFinalProject, univLivingEvent,
} from './univ-daily';
import {
  UNIV_CARD_FRAUD, UNIV_CARD_OFFICIAL_TRIGGER, UNIV_CARD_PHISHING, UNIV_LEGACY_SHARED_PC_CHOICES,
  UNIV_PC_INFECTED, UNIV_SECURITY, UNIV_SHARED_PC, UNIV_SHARED_PC_AFTERMATH, UNIV_SHARED_PC_SNS_EXPOSURE_CHOICES, UNIV_WIFI,
} from './univ-security';

const stageId = 'university';
function at(...stepIds: string[]): ExperienceWindow { return { stageId, stepIds }; }
function required(scene: ExperienceScene): RegisteredExperienceScene {
  return { mode: 'required', scene, at: at(scene.event.id) };
}
function preparation(scene: ExperienceScene, at: ExperienceWindow): RegisteredExperienceScene {
  return { mode: 'preparation', scene, at };
}
const routes: readonly PostSchoolRoute[] = ['university', 'vocational', 'employment'];
/** Match highSchoolRoute's priority, including university for saves without a route flag. */
function windowsForRoute(route: PostSchoolRoute, ...stepIds: string[]): ExperienceWindow[] {
  const earlier: LifeCondition[] = routes.slice(0, routes.indexOf(route)).map(other => ({ kind: 'flag', flag: `hs.route.${other}`, value: false }));
  const windows: LifeCondition[][] = [[...earlier, { kind: 'flag', flag: `hs.route.${route}` }]];
  if (route === 'university') windows.push(routes.map(other => ({ kind: 'flag', flag: `hs.route.${other}`, value: false })));
  return windows.map(when => ({ ...at(...stepIds), when }));
}
function requiredForRoute(route: PostSchoolRoute, scene: ExperienceScene): RegisteredExperienceScene[] {
  return windowsForRoute(route, scene.event.id).map(window => ({ ...required(scene), at: window }));
}
const campus: StoryPlace = { name: '大学1階 101講義室', facilityId: 'university', areaIds: ['university-interior'] };
const pcRoom: StoryPlace = { name: '大学2階 202共用PC室', facilityId: 'university', areaIds: [U.sharedPc.areaId] };
const careerRoom: StoryPlace = { name: '大学1階 103キャリア支援室', facilityId: 'university', areaIds: [U.career.areaId] };
const workshop: StoryPlace = { name: '隣町専門学校の制作実習室', facilityId: 'vocational-school', areaIds: [V.workshop.areaId] };
const vocationalPc: StoryPlace = { name: '隣町専門学校の共用PC室', facilityId: 'vocational-school', areaIds: [V.sharedPc.areaId] };
const vocationalCareer: StoryPlace = { name: '隣町専門学校のキャリア支援室', facilityId: 'vocational-school', areaIds: [V.career.areaId] };
const office: StoryPlace = { name: '隣町の職場', facilityId: 'office', areaIds: ['office-interior'] };
const cafe: StoryPlace = { name: '隣町のカフェ', facilityId: 'neighbor-shop-cafe', areaIds: [UNIV_CAFE_AREA] };
const home: StoryPlace = { name: '実家', facilityId: 'home-family', areaIds: ['home-family-interior'] };
const sharedComputerKey = 'univ.shared-pc.terminal';
/** 就職した人の職場（会社ビル2階）。先輩は右側の打ち合わせ机のそば（office-tower.ts の office-mentor）。 */
const officeMentor = '会社ビル2階の職場で、右側の打ち合わせ机のそばにいる先輩';
const finalProjectPlaces: Record<PostSchoolRoute, StoryPlace> = {
  university: { ...campus, goal: `${campus.name}へ行き、指導の先生に卒業論文の仕上げを相談しよう` },
  vocational: { ...workshop, goal: `${workshop.name}へ行き、実習の先生と卒業制作の展示を確かめよう` },
  employment: { ...office, goal: `${officeMentor}と、次の担当への引継ぎを確かめよう` },
};
/** 進路ごとに場所の違う出来事の目標文（UNIV_STEP_HINTS は進路を区別しないため、場所に持たせる）。 */
const entrancePlaces: Record<PostSchoolRoute, StoryPlace> = {
  university: { ...campus, goal: '隣町の大学に入り、1階の101講義室へ行こう（入学ガイダンス）' },
  vocational: { ...workshop, goal: '隣町駅の南にある隣町専門学校に入り、制作実習室へ行こう（専門学校の最初の実習）' },
  employment: { ...office, goal: '隣町の会社ビルに入り、1階ロビー中央のエレベーターで2階の職場へ上がろう（働き始める初日）' },
};
const sharedPcPlaces = {
  school: { ...pcRoom, goal: `${pcRoom.name}で共用のパソコンを使おう。使い終わったら次の人に席を譲る` },
  vocational: { ...vocationalPc, goal: `${vocationalPc.name}で共用のパソコンを使おう。使い終わったら次の人に席を譲る` },
  employment: { ...office, goal: '会社ビル2階の職場の下側、本棚の右にある共用のパソコンを使おう。使い終わったら次の人に席を譲る' },
} satisfies Record<string, StoryPlace>;
const finalProjectKeys: Record<PostSchoolRoute, string> = {
  university: 'school.university.teacher', vocational: VOCATIONAL_TUTOR_KEY, employment: 'office.mentor',
};
const careerPlace = (route: PostSchoolRoute): StoryPlace => route === 'vocational' ? vocationalCareer : careerRoom;
const footprintNotice = (route: PostSchoolRoute) => route === 'employment'
  ? { from: '職場の先輩', fromAddress: 'mentor@office.example', subject: '少し話せるかな',
    body: '公開中のSNSで気になった写真があったので、休憩のときに一緒に確認しよう。職場で声をかけてね。' }
  : { from: 'キャリア支援室', fromAddress: 'career@school.example', subject: '就職準備の相談のご案内',
    body: `合同説明会に先立ち、就職に向けた相談を受け付けています。${careerPlace(route).name}の先輩に声をかけてください。` };
const footprintGoal = (route: PostSchoolRoute, where: string) => {
  const { from, subject } = footprintNotice(route);
  return `スマホの「メール」に${from}から「${subject}」が届いた。${where}に話しかけよう`;
};
const footprintPlaces = {
  school: { ...careerRoom, goal: footprintGoal('university', `${careerRoom.name}の進路の先輩`) },
  vocational: { ...vocationalCareer, goal: footprintGoal('vocational', `${vocationalCareer.name}の進路の先輩`) },
  employment: { ...office, goal: footprintGoal('employment', officeMentor) },
} satisfies Record<string, StoryPlace>;

const here = (eventId: string, place: StoryPlace): StoryStep => ({ eventId, trigger: { kind: 'place', place } });
const next = (eventId: string, when?: StoryStep['when']): StoryStep =>
  ({ eventId, trigger: { kind: 'anywhere', afterSeconds: 0 }, ...(when ? { when } : {}) });
const afterChoice = (eventId: string, ...choiceIds: string[]): NonNullable<StoryStep['when']> => ({ eventId, choiceIds });

const univRequired = {
  living: here(UNIV_DAILY.living, home),
  firstMeeting: here(UNIV_DAILY.entrance, campus),
  sharedPc: here(UNIV_SECURITY.sharedPc, pcRoom),
  sharedPcAftermath: {
    ...next(UNIV_SECURITY.sharedPcAftermath, afterChoice(UNIV_SECURITY.sharedPc, ...UNIV_SHARED_PC_SNS_EXPOSURE_CHOICES)),
    notice: PICDAYS_ACTIVITY_NOTICE, noticeOnly: true as const,
  },
  hiring: here(UNIV_DAILY.cafeHiring, cafe),
  order: here(UNIV_DAILY.cafeOrder, cafe),
  partTime: here(UNIV_DAILY.partTime, cafe),
  research: here(UNIV_DAILY.researchStart, campus),
  phishing: next(UNIV_SECURITY.phishing),
  cardFraud: next(UNIV_SECURITY.cardFraud, afterChoice(UNIV_SECURITY.phishing, 'link')),
  briefing: here(UNIV_CAREER.briefing, careerRoom),
  apply: here(UNIV_CAREER.apply, careerRoom),
  review: here(UNIV_CAREER.review, careerRoom),
  retry: here(UNIV_CAREER.retry, careerRoom),
  alternative: here(UNIV_CAREER.alternative, careerRoom),
};

const campusCareer = at(UNIV_CAREER.footprint, UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative);
const wifiWindow: ExperienceWindow = {
  ...at(UNIV_SECURITY.captcha, UNIV_SECURITY.pcInfected, UNIV_SECURITY.phishing, UNIV_SECURITY.cardFraud,
    'story.univ.footprint', UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_DAILY.thesis, UNIV_EMPLOYMENT.payday),
  when: [{ kind: 'experienced', eventId: UNIV_DAILY.partTime }],
};
const wifiScene: ExperienceScene = {
  event: UNIV_WIFI, trigger: { type: 'interact', areaIds: [UNIV_CAFE_AREA], eventKey: 'shopping.cafe.menu-board' },
};
const pcPlaces: Record<PostSchoolRoute, StoryPlace> = { university: pcRoom, vocational: vocationalPc, employment: office };
const pcScenes = routes.flatMap(route => requiredForRoute(route, {
  event: UNIV_SHARED_PC, trigger: { type: 'interact', areaIds: pcPlaces[route].areaIds, eventKey: sharedComputerKey },
}));

function campusWindows(window: ExperienceWindow, route: 'university' | 'vocational'): ExperienceWindow[] {
  return windowsForRoute(route, ...window.stepIds).map(({ when }) => ({ ...window, when: [...(window.when ?? []), ...(when ?? [])] }));
}

function schoolCareerScene(registration: RegisteredExperienceScene): RegisteredExperienceScene[] {
  const { trigger } = registration.scene;
  if (trigger.type !== 'interact') return [registration];
  const consultation = registration.scene.event.id === UNIV_CAREER.consult;
  if (!consultation && !trigger.areaIds?.includes(U.career.areaId)) return [registration];
  const vocationalTrigger = consultation
    ? { ...trigger, eventKey: VOCATIONAL_TUTOR_KEY, areaIds: workshop.areaIds }
    : { ...trigger, areaIds: vocationalCareer.areaIds };
  return [
    ...campusWindows(registration.at, 'university').map(window => ({ ...registration, at: window })),
    ...campusWindows(registration.at, 'vocational').map(window => ({
      ...registration, at: window, scene: { ...registration.scene, trigger: vocationalTrigger },
    })),
  ];
}

function schoolCareerPlacement(placement: ExperiencePlacement): ExperiencePlacement[] {
  if (placement.areaId !== U.career.areaId) return [placement];
  const key = placement.interaction?.eventKey;
  const point = key === UNIV_APPLICATION_KEY ? V.application : key === UNIV_JOB_NOTES_KEY ? V.notes : V.career;
  return [
    ...campusWindows(placement.at, 'university').map(window => ({ ...placement, at: window })),
    ...campusWindows(placement.at, 'vocational').map(window => ({
      ...placement, at: window, areaId: point.areaId,
      ...(placement.interaction ? { interaction: { ...placement.interaction, x: point.x, y: point.y } } : {}),
    })),
  ];
}

const routeEvents = (route: PostSchoolRoute): StoryEventDef[] => [
  univLivingEvent(route),
  univEntrance(route),
  UNIV_SHARED_PC,
  univCafeShift(route).event,
  univFinalProject(route),
  univConfession(route),
  univFootprint(route),
  univCareerBriefing(route).event,
  univJobApplication(route).event,
  univCareerReview(route).event,
  univCareerRetry(route).event,
  univCareerAlternative(route).event,
];

const variants = {
  university: new Map(routeEvents('university').map(event => [event.id, event])),
  vocational: new Map(routeEvents('vocational').map(event => [event.id, event])),
  employment: new Map(routeEvents('employment').map(event => [event.id, event])),
};
const legacyApplicationChoices: readonly StoryChoiceDef[] = [
  {
    id: 'it', label: 'IT企業', result: ['いくつも面接を受けて、隣町のIT企業に内定をもらった。'],
    score: { growth: 1 }, memory: '隣町のIT企業に就職した。',
  },
  {
    id: 'local', label: '地元の会社', result: ['生まれ育った町の役に立ちたい。地元の会社に内定をもらった。'],
    score: { ties: 1 }, memory: '地元の会社に就職した。',
  },
];
const legacyChoicesByEvent: Readonly<Partial<Record<string, readonly StoryChoiceDef[]>>> = {
  [UNIV_CAREER.apply]: legacyApplicationChoices,
  [UNIV_SECURITY.sharedPc]: UNIV_LEGACY_SHARED_PC_CHOICES,
};

function registeredRouteEvents(): StoryEventDef[] {
  return [...variants.university.values()].map(event => {
    const choices = new Map<string, StoryChoiceDef>();
    for (const choice of legacyChoicesByEvent[event.id] ?? []) choices.set(choice.id, choice);
    for (const variant of Object.values(variants)) {
      for (const choice of variant.get(event.id)?.choices ?? []) {
        if (!choices.has(choice.id)) choices.set(choice.id, choice);
      }
    }
    return choices.size ? { ...event, choices: [...choices.values()] } : event;
  });
}

/** Integration passes highSchoolRoute(life), including the university fallback for old saves. */
export function activeUnivExperienceEvent(id: string, route: PostSchoolRoute): StoryEventDef | undefined {
  return variants[route].get(id);
}

const insertedSteps = new Set<string>([UNIV_DAILY.cafeHiring, UNIV_DAILY.cafeOrder, UNIV_DAILY.researchStart,
  UNIV_CAREER.briefing, UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative, ...UNIV_SELECTION_STEP_IDS]);

/** New prerequisites use the existing completion marker on resume. */
export const UNIV_LEGACY_STEP_INSERTIONS = [
  { stageId, beforeEventId: UNIV_DAILY.partTime, stepIds: [UNIV_DAILY.cafeOrder] },
  { stageId, beforeEventId: UNIV_CAREER.apply, stepIds: [UNIV_CAREER.briefing] },
] as const;

/** Preserve the legacy stage position while selecting the places and visible name for the active route. */
export function univStage(base: StoryStage, route: PostSchoolRoute): StoryStage {
  if (base.id !== stageId) return base;
  const descriptions = {
    university: { name: '大学生', intro: '大学での生活が始まった。', ending: '大学を卒業した。次は働く場所で毎日を過ごす。' },
    vocational: { name: '専門学校生', intro: '専門学校で、手を動かして学ぶ毎日が始まった。', ending: '専門学校を卒業した。実習で覚えたことを次の仕事で使ってみよう。' },
    employment: { name: '新社会人', intro: '働き始めた。先輩に教わりながら、一つずつ仕事を覚えよう。', ending: 'いくつか仕事を任されるようになった。次の担当先でもこれまでの経験を使えそうだ。' },
  }[route];
  const replacement = new Map(Object.values(univRequired).map(step => [step.eventId, step]));
  const steps = base.steps.filter(step => step.eventId !== UNIV_SECURITY.wifi && !insertedSteps.has(step.eventId)).flatMap(step => {
    switch (step.eventId) {
      case UNIV_DAILY.entrance:
        if (route === 'employment') return [here(step.eventId, entrancePlaces.employment)];
        if (route === 'vocational') return [{
          ...here(step.eventId, entrancePlaces.vocational),
          notice: { from: '実習の先生', fromAddress: 'class@tonarimachi-practice.example',
            subject: '最初の実習のお知らせ', body: '隣町駅の南にある隣町専門学校の制作実習室に来てください。駅に置く「町の案内マップ」を作ります。' },
        }];
        return [{ ...step, trigger: { kind: 'place', place: entrancePlaces.university } } satisfies StoryStep];
      case UNIV_CAREER.footprint:
        return [{ ...step, trigger: { kind: 'place', place: footprintPlaces[route === 'university' ? 'school' : route] },
          notice: footprintNotice(route),
        } satisfies StoryStep];
      case UNIV_SECURITY.sharedPc:
        return [here(step.eventId, sharedPcPlaces[route === 'university' ? 'school' : route])];
      // 就職した人は、カフェの手伝いの代わりに職場で先輩に教わり、就職活動の代わりに初めての給料を受け取る。
      case UNIV_DAILY.partTime:
        return route === 'employment' ? [here(UNIV_EMPLOYMENT.mentor, office)]
          : [univRequired.hiring, univRequired.order, univRequired.partTime, ...(route === 'university' ? [univRequired.research] : [])];
      case UNIV_CAREER.apply:
        return route === 'employment' ? [here(UNIV_EMPLOYMENT.payday, home)]
          : [univRequired.briefing, univRequired.apply, ...univSelectionSteps(1), univRequired.review,
            univRequired.retry, ...univSelectionSteps(2), univRequired.alternative];
      case UNIV_DAILY.thesis:
        return [here(step.eventId, finalProjectPlaces[route])];
      case UNIV_SECURITY.pcInfected:
      case UNIV_SECURITY.captcha:
      case 'story.univ.secret-question':
        return [{ ...step, trigger: { kind: 'anywhere', afterSeconds: 0 } } satisfies StoryStep];
      default:
        return [replacement.get(step.eventId) ?? step];
    }
  }).map(step => route === 'vocational' && step.trigger.kind === 'place' && step.trigger.place.areaIds.includes(U.career.areaId)
    ? { ...step, trigger: { kind: 'place', place: vocationalCareer } } satisfies StoryStep
    : step);
  return {
    ...base, name: descriptions.name, intro: [descriptions.intro], steps,
    unlocked: ['この時期の用事を終えた。自宅のベッドで次に進める。'],
    milestone: [descriptions.ending],
  };
}

const comparedAt: readonly string[] = [UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_CAREER.review, UNIV_CAREER.retry];

export function recordUnivWebVisit(address: string, position: ExperiencePosition, life: Pick<LifeState, 'flag' | 'apply'>): boolean {
  if (position.stageId !== stageId || !position.stepId || !comparedAt.includes(position.stepId)) return false;
  const visit = UNIV_CAREER_WEB_VISITS.find(page => page.address === address);
  if (!visit || life.flag(visit.flag)) return false;
  life.apply([{ kind: 'flag', flag: visit.flag }]);
  if (hasComparedEmployers(life) && !life.flag(UNIV_COMPARISON_EFFECT.flag)) life.apply([UNIV_COMPARISON_EFFECT]);
  return true;
}

/** Use the same adjacent follow-up IDs in story history and evaluation, without delaying play. */
export const UNIV_RESPONSE_EPISODES = [
  [UNIV_SECURITY.sharedPc, UNIV_SECURITY.sharedPcAftermath],
  [UNIV_SECURITY.captcha, UNIV_SECURITY.pcInfected],
  [UNIV_SECURITY.phishing, UNIV_SECURITY.cardFraud],
] as const;

const cardUseMail = UNIV_CARD_MAIL.find(mail => mail.id === 'story.univ.card-use-notice')!;
export const UNIV_STEP_HINTS: Readonly<Partial<Record<string, string>>> = {
  ...UNIV_SELECTION_HINTS,
  [UNIV_DAILY.living]: '実家で、お母さんに話しかけ、住む場所や費用を相談しよう',
  [UNIV_DAILY.cafeHiring]: '隣町のカフェで、カウンターのマスターに話しかけ、働く条件を相談しよう',
  [UNIV_DAILY.cafeOrder]: '隣町のカフェで、席にいるアオイに話しかけて注文を聞こう',
  [UNIV_DAILY.partTime]: '隣町のカフェのカウンターにいるマスターに、アオイの注文を伝えよう',
  [UNIV_DAILY.researchStart]: '大学1階 101講義室の先生に話しかけ、研究で調べたい問いを考えよう',
  [UNIV_DAILY.confession]: '隣町のカフェで、席で待っているアオイに話しかけよう',
  [UNIV_SECURITY.phishing]: `スマホの「メール」で、${cardUseMail.from}からの「${cardUseMail.subject}」を開こう`,
  [UNIV_EMPLOYMENT.mentor]: `${officeMentor}に話しかけ、仕事を教わろう（1階ロビー中央のエレベーターで2階へ）`,
  [UNIV_EMPLOYMENT.payday]: '実家で、お母さんに話しかけ、初めての給料の使い道を相談しよう',
  [UNIV_CAREER.briefing]: `${UNIV_CAREER_MAIL.from}から「${UNIV_CAREER_MAIL.subject}」が届いた。大学1階 103キャリア支援室の進路の先輩に話しかけよう`,
  [UNIV_CAREER.apply]: 'スマホの「ウェブ」で「隣町 就職」を検索して求人を比べ、準備ができたら大学1階 103キャリア支援室の応募用PCで応募しよう',
  [UNIV_CAREER.review]: '大学1階 103キャリア支援室で、進路の先輩に次の募集のことを聞こう',
  [UNIV_CAREER.retry]: '大学1階 103キャリア支援室で、進路の先輩から次回の募集案内を受け取ろう',
  [UNIV_CAREER.alternative]: '大学1階 103キャリア支援室で、進路の先輩と次に働く場所を決めよう',
};

export function univStepHint(step: StoryStep): string | undefined {
  if (step.trigger.kind !== 'place' || step.trigger.place.facilityId !== 'vocational-school') {
    return UNIV_STEP_HINTS[step.eventId];
  }
  const place = step.trigger.place.name;
  if (step.eventId === UNIV_CAREER.apply) return `スマホのウェブで「隣町 就職」を検索。準備ができたら${place}の応募用PCへ`;
  if (step.eventId === UNIV_SECURITY.sharedPc) return `${place}で共用のパソコンを操作しよう`;
  if (step.eventId.startsWith('story.univ.job-hunt.selection.interview.')) return `${place}で採用担当者に話しかけよう`;
  return undefined;
}

export const UNIV_EXPERIENCE: ExperienceRegistration = {
  events: [
    ...registeredRouteEvents(), ...UNIV_EMPLOYMENT_EVENTS, UNIV_CAFE_HIRING.event, UNIV_CAFE_ORDER.event, UNIV_RESEARCH_START.event,
    ...UNIV_SELECTION.events,
    UNIV_CAREER_NOTES.event, UNIV_CAREER_CONSULTATION.event, UNIV_CAREER_REHEARSAL.event,
    UNIV_CARD_PHISHING.event, UNIV_CARD_FRAUD, UNIV_SHARED_PC_AFTERMATH, UNIV_PC_INFECTED, UNIV_WIFI,
  ],
  steps: [...Object.values(univRequired), ...UNIV_SELECTION.steps],
  scenes: ([
    required(UNIV_LIVING), ...pcScenes, required(UNIV_CAFE_HIRING), required(UNIV_CAFE_ORDER), required(univCafeShift('university')),
    required(UNIV_RESEARCH_START), ...UNIV_SELECTION.scenes,
    ...routes.flatMap(route => [
      ...requiredForRoute(route, { event: univFinalProject(route), trigger: {
        type: 'interact', areaIds: finalProjectPlaces[route].areaIds, eventKey: finalProjectKeys[route],
      } }),
      ...requiredForRoute(route, { event: univFootprint(route), trigger: {
        type: 'interact', areaIds: (route === 'employment' ? office : careerPlace(route)).areaIds,
        eventKey: route === 'employment' ? 'office.mentor' : UNIV_CAREER_VENUE.eventKey,
      } }),
    ]),
    required({ event: univConfession('university'), trigger: { type: 'interact', areaIds: cafe.areaIds, eventKey: 'univ.confession.aoi' } }),
    required(univCareerBriefing('university')), required(univJobApplication('university')),
    required(univCareerReview('university')), required(UNIV_CAREER_RETRY), required(univCareerAlternative('university')),
    required(UNIV_CARD_PHISHING), required({ ...UNIV_CARD_PHISHING, trigger: UNIV_CARD_OFFICIAL_TRIGGER }),
    preparation(UNIV_CAREER_NOTES, at(UNIV_CAREER.apply)),
    preparation(UNIV_CAREER_CONSULTATION, at(UNIV_CAREER.apply)),
    preparation(UNIV_CAREER_REHEARSAL, at(UNIV_CAREER.apply)),
    ...UNIV_EMPLOYMENT_EVENTS.map(event => required({ event, trigger: event.id === UNIV_EMPLOYMENT.mentor
      ? { type: 'interact', areaIds: office.areaIds, eventKey: 'office.mentor' }
      : { type: 'interact', areaIds: home.areaIds, eventKey: 'home.mother' } })),
    preparation(wifiScene, wifiWindow),
    preparation(wifiScene, { ...wifiWindow, when: [{ kind: 'experienced', eventId: UNIV_EMPLOYMENT.mentor }] }),
  ] satisfies RegisteredExperienceScene[]).flatMap(registration => registration.scene.event.id === UNIV_CAREER.footprint
    ? [registration] : schoolCareerScene(registration)),
  webPages: [...UNIV_CAREER_WEB_PAGES, ...UNIV_CARD_WEB_PAGES, ...UNIV_CAFE_WEB_PAGES],
  mail: [
    ...UNIV_SELECTION.mail,
    ...routes.flatMap(route => windowsForRoute(route, UNIV_CAREER.footprint).map(window => ({
      ...footprintNotice(route), id: 'story.univ.footprint.invitation', at: window,
    }))),
    ...(['university', 'vocational'] as const).flatMap(route => windowsForRoute(route, UNIV_CAREER.briefing).map(window => ({
      ...UNIV_CAREER_MAIL, at: window,
      body: route === 'vocational'
        ? '隣町専門学校のキャリア支援室で合同説明会を開きます。求人票をご覧のうえ、進路の先輩へ声をかけてください。'
        : UNIV_CAREER_MAIL.body,
    }))),
    ...UNIV_CARD_MAIL.map(mail => ({ ...mail, at: at(UNIV_SECURITY.phishing) })),
  ],
  placements: ([
    ...UNIV_SELECTION.placements,
    {
      at: campusCareer, areaId: UNIV_CAREER_VENUE.areaId,
      interaction: {
        id: UNIV_CAREER_VENUE.eventKey, kind: 'npc', sprite: 'office-worker-2', name: UNIV_CAREER_VENUE.name,
        x: U.career.x, y: U.career.y, facing: 'down', solid: true, eventKey: UNIV_CAREER_VENUE.eventKey,
        lines: ['専攻や仕事が違っても、同じ会場で仕事の話を聞けるよ。'],
      },
    },
    {
      at: at(UNIV_CAREER.apply), areaId: careerRoom.areaIds[0],
      interaction: {
        id: UNIV_APPLICATION_KEY, kind: 'object', name: '応募用PC',
        x: U.application.x, y: U.application.y, solid: true, eventKey: UNIV_APPLICATION_KEY,
        lines: ['合同説明会の応募受付。'],
      },
    },
    {
      at: at(UNIV_CAREER.apply), areaId: careerRoom.areaIds[0],
      interaction: {
        id: UNIV_JOB_NOTES_KEY, kind: 'object', name: '説明会のノート',
        x: U.notes.x, y: U.notes.y, solid: true, eventKey: UNIV_JOB_NOTES_KEY,
        lines: ['説明会で使うノート。'],
      },
    },
    {
      at: at(UNIV_DAILY.cafeOrder, UNIV_DAILY.partTime), areaId: UNIV_CAFE_AREA,
      interaction: {
        id: UNIV_CAFE_CUSTOMER_KEY, kind: 'npc', sprite: 'aoi-seated', name: 'アオイ', x: 5, y: 8, facing: 'left',
        solid: true, eventKey: UNIV_CAFE_CUSTOMER_KEY, lines: ['注文票をカウンターのマスターに渡してね。'],
      },
    },
    ...([[U.sharedPc, 'university'], [V.sharedPc, 'vocational'],
      [{ areaId: office.areaIds[0], x: 8, y: 12 }, 'employment']] as const).flatMap(([point, route]) =>
      windowsForRoute(route, UNIV_SECURITY.sharedPc).map(window => ({
      at: window, areaId: point.areaId,
      interaction: {
        id: point.areaId === office.areaIds[0] ? `${sharedComputerKey}.office` : sharedComputerKey, kind: 'object' as const, name: '共用のパソコン', x: point.x, y: point.y, solid: true,
        eventKey: sharedComputerKey, lines: ['共用のパソコン。'],
      },
      ...(point.areaId === office.areaIds[0] ? { object: { id: `${sharedComputerKey}.office-fixture`, kind: 'office-workstation', x: point.x, y: point.y, w: 1, h: 1, solid: true } } : {}),
    }))),
  ] satisfies ExperiencePlacement[]).flatMap(schoolCareerPlacement),
};
