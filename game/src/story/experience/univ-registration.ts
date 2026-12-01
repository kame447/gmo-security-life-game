import { UNIV_CARD_MAIL, UNIV_CARD_WEB_PAGES } from '../../data/univ-card-mail';
import { UNIV_CAREER_WEB_PAGES } from '../../data/univ-career-web';
import type { LifeState } from '../../events/life-state';
import type { StoryPlace, StoryStage, StoryStep } from '../config';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import type { ExperiencePosition, ExperienceRegistration, ExperienceWindow, RegisteredExperienceScene } from './registry';
import type { ExperienceScene } from './scene';
import {
  hasComparedEmployers, UNIV_APPLICATION_KEY, UNIV_CAREER, UNIV_CAREER_CONSULTATION, UNIV_CAREER_MAIL, UNIV_CAREER_NOTES,
  UNIV_CAREER_REHEARSAL, UNIV_CAREER_RETRY, UNIV_CAREER_VENUE, UNIV_CAREER_WEB_VISITS, UNIV_COMPARISON_EFFECT,
  UNIV_JOB_NOTES_KEY, univCareerAlternative, univCareerBriefing, univCareerReview, univJobApplication, type PostSchoolRoute,
} from './univ-career';
import { UNIV_CAFE_WEB_PAGES } from './univ-controls';
import {
  UNIV_CAFE_AREA, UNIV_CAFE_CUSTOMER_KEY, UNIV_CAFE_ORDER, UNIV_DAILY, UNIV_LIVING, univCafeShift, univEntrance,
  univFinalProject, univSeniorGreeting,
} from './univ-daily';
import {
  UNIV_CARD_FRAUD, UNIV_CARD_OFFICIAL_TRIGGER, UNIV_CARD_PHISHING, UNIV_SECURITY, UNIV_SHARED_PC,
  UNIV_SHARED_PC_AFTERMATH, UNIV_WIFI,
} from './univ-security';

const stageId = 'university';
function at(...stepIds: string[]): ExperienceWindow { return { stageId, stepIds }; }
function required(scene: ExperienceScene): RegisteredExperienceScene {
  return { mode: 'required', scene, at: at(scene.event.id) };
}
function preparation(scene: ExperienceScene, at: ExperienceWindow): RegisteredExperienceScene {
  return { mode: 'preparation', scene, at };
}
const campus: StoryPlace = { name: '隣町の大学・交流室', facilityId: 'university', areaIds: ['university-interior'] };
const office: StoryPlace = { name: '隣町の職場', facilityId: 'office', areaIds: ['office-interior'] };
const cafe: StoryPlace = { name: '隣町の喫茶店', facilityId: 'neighbor-shop-cafe', areaIds: [UNIV_CAFE_AREA] };
const home: StoryPlace = { name: '実家', facilityId: 'home-family', areaIds: ['home-family-interior'] };
const cameraReady = 'univ.shared-pc.terminal';

const here = (eventId: string, place: StoryPlace): StoryStep => ({ eventId, trigger: { kind: 'place', place } });
const next = (eventId: string, when?: StoryStep['when']): StoryStep =>
  ({ eventId, trigger: { kind: 'anywhere', afterSeconds: 0 }, ...(when ? { when } : {}) });
const afterChoice = (eventId: string, choiceId: string): NonNullable<StoryStep['when']> => ({ eventId, choiceIds: [choiceId] });

const univRequired = {
  living: here(UNIV_DAILY.living, home),
  firstMeeting: here(UNIV_DAILY.entrance, campus),
  sharedPc: here(UNIV_SECURITY.sharedPc, campus),
  sharedPcAftermath: next(UNIV_SECURITY.sharedPcAftermath, afterChoice(UNIV_SECURITY.sharedPc, 'leave')),
  order: here(UNIV_DAILY.cafeOrder, cafe),
  partTime: here(UNIV_DAILY.partTime, cafe),
  phishing: next(UNIV_SECURITY.phishing),
  cardFraud: next(UNIV_SECURITY.cardFraud, afterChoice(UNIV_SECURITY.phishing, 'link')),
  briefing: here(UNIV_CAREER.briefing, campus),
  apply: here(UNIV_CAREER.apply, campus),
  review: here(UNIV_CAREER.review, campus),
  retry: here(UNIV_CAREER.retry, campus),
  alternative: here(UNIV_CAREER.alternative, campus),
};

const campusCareer = at(UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative);
const wifiWindow: ExperienceWindow = {
  ...at(UNIV_SECURITY.captcha, UNIV_SECURITY.pcInfected, UNIV_SECURITY.phishing, UNIV_SECURITY.cardFraud,
    'story.univ.footprint', UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_DAILY.thesis),
  when: [{ kind: 'experienced', eventId: UNIV_DAILY.partTime }],
};
const wifiScene: ExperienceScene = {
  event: UNIV_WIFI, trigger: { type: 'interact', areaIds: [UNIV_CAFE_AREA], eventKey: 'shopping.cafe.menu-board' },
};
const pcScene: ExperienceScene = {
  event: UNIV_SHARED_PC, trigger: { type: 'interact', areaIds: [...campus.areaIds, ...office.areaIds], eventKey: cameraReady },
};

const routeEvents = (route: PostSchoolRoute): StoryEventDef[] => [
  univEntrance(route),
  univCafeShift(route).event,
  univFinalProject(route),
  univCareerBriefing(route).event,
  univJobApplication(route).event,
  univCareerReview(route).event,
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

function registeredRouteEvents(): StoryEventDef[] {
  return [...variants.university.values()].map(event => {
    const choices = new Map<string, StoryChoiceDef>();
    if (event.id === UNIV_CAREER.apply) {
      for (const choice of legacyApplicationChoices) choices.set(choice.id, choice);
    }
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

/** Preserve the legacy stage position while selecting the places and visible name for the active route. */
export function univStage(base: StoryStage, route: PostSchoolRoute, stepsDone: readonly string[] = []): StoryStage {
  if (base.id !== stageId) return base;
  const descriptions = {
    university: { name: '大学生', intro: '大学での生活が始まった。', ending: '大学を卒業した。次は働く場所で毎日を過ごす。' },
    vocational: { name: '専門学校生', intro: '専門学校で、手を動かして学ぶ毎日が始まった。', ending: '専門学校を卒業した。実習で覚えたことを次の仕事で使ってみよう。' },
    employment: { name: '新社会人', intro: '働き始めた。先輩に教わりながら、一つずつ仕事を覚えよう。', ending: 'いくつか仕事を任されるようになった。次の担当先でもこれまでの経験を使えそうだ。' },
  }[route];
  const replacement = new Map(Object.values(univRequired).map(step => [step.eventId, step]));
  const completed = new Set(stepsDone);
  const steps = base.steps.filter(step => step.eventId !== UNIV_SECURITY.wifi).flatMap(step => {
    switch (step.eventId) {
      case UNIV_DAILY.entrance:
        return [route === 'employment' ? here(step.eventId, office) : univRequired.firstMeeting];
      case UNIV_SECURITY.sharedPc:
        return [route === 'employment' ? here(step.eventId, office) : univRequired.sharedPc];
      case UNIV_DAILY.partTime:
        return completed.has(step.eventId) ? [univRequired.partTime] : [univRequired.order, univRequired.partTime];
      case UNIV_CAREER.apply:
        return completed.has(step.eventId) && !completed.has(UNIV_CAREER.briefing) ? [univRequired.apply] :
          [univRequired.briefing, univRequired.apply, univRequired.review, univRequired.retry, univRequired.alternative];
      case UNIV_DAILY.thesis:
        return [route === 'employment' ? here(step.eventId, office) : step];
      case UNIV_SECURITY.pcInfected:
      case UNIV_SECURITY.captcha:
      case 'story.univ.secret-question':
        return [{ ...step, trigger: { kind: 'anywhere', afterSeconds: 0 } } satisfies StoryStep];
      default:
        return [replacement.get(step.eventId) ?? step];
    }
  });
  return {
    ...base, ...descriptions, intro: [descriptions.intro], steps,
    unlocked: ['この時期の用事を終えた。自宅のベッドで次に進める。'],
    milestone: [descriptions.ending],
  };
}

const comparedAt = [UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_CAREER.review, UNIV_CAREER.retry];

export function recordUnivWebVisit(address: string, position: ExperiencePosition, life: Pick<LifeState, 'flag' | 'apply'>): boolean {
  if (position.stageId !== stageId || !position.stepId || !comparedAt.includes(position.stepId as typeof comparedAt[number])) return false;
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

export const UNIV_EXPERIENCE: ExperienceRegistration = {
  events: [
    ...registeredRouteEvents(), UNIV_LIVING.event, UNIV_CAFE_ORDER.event,
    UNIV_CAREER_NOTES.event, UNIV_CAREER_CONSULTATION.event, UNIV_CAREER_REHEARSAL.event, UNIV_CAREER_RETRY.event,
    UNIV_CARD_PHISHING.event, UNIV_CARD_FRAUD, UNIV_SHARED_PC, UNIV_SHARED_PC_AFTERMATH, UNIV_WIFI,
  ],
  steps: Object.values(univRequired),
  scenes: [
    required(UNIV_LIVING), required(pcScene), required(UNIV_CAFE_ORDER), required(univCafeShift('university')),
    required(univCareerBriefing('university')), required(univJobApplication('university')),
    required(univCareerReview('university')), required(UNIV_CAREER_RETRY), required(univCareerAlternative('university')),
    required(UNIV_CARD_PHISHING), required({ ...UNIV_CARD_PHISHING, trigger: UNIV_CARD_OFFICIAL_TRIGGER }),
    preparation(UNIV_CAREER_NOTES, at(UNIV_CAREER.apply)),
    preparation(UNIV_CAREER_CONSULTATION, at(UNIV_CAREER.apply)),
    preparation(UNIV_CAREER_REHEARSAL, at(UNIV_CAREER.apply)),
    preparation(wifiScene, wifiWindow),
  ],
  webPages: [...UNIV_CAREER_WEB_PAGES, ...UNIV_CARD_WEB_PAGES, ...UNIV_CAFE_WEB_PAGES],
  mail: [
    { ...UNIV_CAREER_MAIL, at: at(UNIV_CAREER.briefing) },
    ...UNIV_CARD_MAIL.map(mail => ({ ...mail, at: at(UNIV_SECURITY.phishing) })),
  ],
  placements: [
    {
      at: campusCareer, areaId: UNIV_CAREER_VENUE.areaId,
      interaction: {
        id: UNIV_CAREER_VENUE.eventKey, kind: 'npc', sprite: 'friend', name: UNIV_CAREER_VENUE.name,
        x: 15, y: 12, facing: 'down', solid: true, eventKey: UNIV_CAREER_VENUE.eventKey,
        lines: [univSeniorGreeting('university')],
      },
    },
    {
      at: at(UNIV_CAREER.apply), areaId: campus.areaIds[0],
      interaction: {
        id: UNIV_APPLICATION_KEY, kind: 'object', name: '応募受付',
        x: 18, y: 14, solid: true, eventKey: UNIV_APPLICATION_KEY,
        lines: ['合同説明会の応募受付。'],
      },
      object: { id: UNIV_APPLICATION_KEY, kind: 'tdesk', x: 18, y: 14, w: 1, h: 1, solid: true },
    },
    {
      at: at(UNIV_CAREER.apply), areaId: campus.areaIds[0],
      interaction: {
        id: UNIV_JOB_NOTES_KEY, kind: 'object', name: '説明会のノート',
        x: 15, y: 10, solid: true, eventKey: UNIV_JOB_NOTES_KEY,
        lines: ['説明会で使うノート。'],
      },
      object: { id: UNIV_JOB_NOTES_KEY, kind: 'desk', x: 15, y: 10, w: 1, h: 1, solid: true },
    },
    {
      at: at(UNIV_DAILY.cafeOrder, UNIV_DAILY.partTime), areaId: UNIV_CAFE_AREA,
      interaction: {
        id: UNIV_CAFE_CUSTOMER_KEY, kind: 'npc', sprite: 'classmate', name: 'アオイ', x: 6, y: 7, facing: 'down',
        solid: true, eventKey: UNIV_CAFE_CUSTOMER_KEY, lines: ['こんにちは。紅茶を頼んでいい？'],
      },
    },
    ...[campus.areaIds[0], office.areaIds[0]].map(areaId => ({
      at: at(UNIV_SECURITY.sharedPc), areaId,
      interaction: {
        id: cameraReady, kind: 'object' as const, name: '共用のパソコン', x: 8, y: 12, solid: true,
        eventKey: cameraReady, lines: ['共用のパソコン。'],
      },
      object: { id: cameraReady, kind: 'desk', x: 8, y: 12, w: 1, h: 1, solid: true },
    })),
  ],
};
