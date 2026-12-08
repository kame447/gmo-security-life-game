import { DEFAULT_APPEARANCE } from '../core/appearance';
import type { SpawnPoint } from '../core/types';
import { canStand, positionAt } from '../map/explorer';
import { createSave, type SaveData } from '../state/save';
import { STORY_ERRANDS, STORY_STAGES } from '../story/config';
import { STORY_EVENTS } from '../story/events';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../story/state';
import { STORY_EXPERIENCES } from '../story/experience/integration';
import type { World } from '../world';
import { HIGH_SCHOOL_LOCATIONS, SCHOOL_CLASSROOM } from '../world/school-layout';
import { UNIVERSITY_LOCATIONS } from '../world/university-campus';
import { LocalSaveStore, SAVE_KEY, type SaveStorage } from './local-save';
import { localEventReviewScene, type LocalEventReviewId, type LocalEventReviewScene } from './local-event-review-catalog';
import { createJhAdmissionsReviewSave, isJhAdmissionsReview, type JhAdmissionsReviewId } from './jh-admissions-review';
import { createDevStartSave, isDevStart, type DevStartId } from './dev-start';

const classroomArrival = { x: SCHOOL_CLASSROOM.frontDoor.x, y: SCHOOL_CLASSROOM.frontDoor.y - 2 };

export const REVIEW_SCENES = {
  'junior-high': { title: '中学校の昼休み', areaId: 'school-classroom-interior', ...classroomArrival, stageIndex: 0 },
  'high-school': { title: '高校の放課後', areaId: 'high-school-interior', ...classroomArrival, stageIndex: 1 },
  university: { title: '大学の交流室', ...UNIVERSITY_LOCATIONS.circle, x: UNIVERSITY_LOCATIONS.circle.x + 1, y: UNIVERSITY_LOCATIONS.circle.y + 1, stageIndex: 2 },
  office: { title: '会社の休憩時間', areaId: 'office-interior', x: 10, y: 12, stageIndex: 3 },
  cafe: { title: 'カフェで昔の友達と', areaId: 'shop-cafe-interior', x: 8, y: 12, stageIndex: 4 },
  ending: { title: '人生の振り返り', areaId: 'home-family-2f', x: 3, y: 2, stageIndex: 4 },
  mail: { title: 'メールとWebの往復', areaId: 'home-family-2f', x: 3, y: 2, stageIndex: 0 },
  save: { title: '保存と復元', areaId: 'home-family-2f', x: 3, y: 2, stageIndex: 0 },
} as const;
const EXPERIENCE_REVIEW_SCENES = {
  'jh-invite': { title: 'ハルからメモリンクの誘い', areaId: 'home-family-2f', x: 3, y: 2, stageIndex: 0, stepId: 'story.jh.first-account' },
  'hs-career': { title: '高校卒業後の進路', ...HIGH_SCHOOL_LOCATIONS.career, x: HIGH_SCHOOL_LOCATIONS.career.x + 1, stageIndex: 1, stepId: 'story.hs.career' },
  'univ-career': { title: '進路の先輩と企業を比べる', ...UNIVERSITY_LOCATIONS.career, x: UNIVERSITY_LOCATIONS.career.x + 1, stageIndex: 2, stepId: 'story.univ.job-hunt.briefing' },
  'work-invoice': { title: '後輩と請求書を確かめる', areaId: 'office-interior', x: 10, y: 12, stageIndex: 3, stepId: 'story.work.invoice' },
  'later-reunion': { title: 'ハルとの再会', areaId: 'neighbor-shop-cafe-interior', x: 8, y: 12, stageIndex: 4, stepId: 'story.later.reunion' },
} as const;
export type ReviewSceneId = keyof typeof REVIEW_SCENES | keyof typeof EXPERIENCE_REVIEW_SCENES | LocalEventReviewId | JhAdmissionsReviewId | DevStartId;

export const isReviewScene = (id: string): id is ReviewSceneId =>
  Object.hasOwn(REVIEW_SCENES, id) || Object.hasOwn(EXPERIENCE_REVIEW_SCENES, id) || !!localEventReviewScene(id) || isJhAdmissionsReview(id) || isDevStart(id);

export function reviewSaveKey(id: ReviewSceneId | 'intro'): string { return `${SAVE_KEY}.review.${id}`; }

/** Review-only sample choices; no claim that the user has played these events. */
function endingChoices(): Record<string, string> {
  const selected: Record<string, string> = {
    'story.bike-purchase': 'site-a', 'story.jh.club': 'culture',
    'story.hs.festival': 'cafe', 'story.hs.photo': 'public',
    'story.univ.thesis': 'deep', 'story.work.usb': 'report',
    'story.work.partner': 'marry', 'story.later.grandchild': 'safety',
  };
  return Object.fromEntries(Object.entries(selected).filter(([eventId, choiceId]) =>
    STORY_EVENTS.some(event => event.id === eventId && event.choices?.some(choice => choice.id === choiceId))));
}

export function createReviewSave(world: World, id: ReviewSceneId): SaveData {
  if (isJhAdmissionsReview(id)) return createJhAdmissionsReviewSave(world, id);
  if (isDevStart(id)) return createDevStartSave(world, id);
  const eventScene = localEventReviewScene(id);
  if (eventScene) return createEventReviewSave(world, eventScene);
  const experience = EXPERIENCE_REVIEW_SCENES[id as keyof typeof EXPERIENCE_REVIEW_SCENES];
  const scene = experience ?? REVIEW_SCENES[id as keyof typeof REVIEW_SCENES];
  if (!scene) throw new Error(`Unknown review scene: ${id}`);
  const point: SpawnPoint = { areaId: scene.areaId, x: scene.x, y: scene.y, facing: 'up' };
  if (!world.areas.has(point.areaId)) throw new Error(`Review area unavailable: ${point.areaId}`);
  const stepId = experience?.stepId;
  const steps = stepId ? STORY_EXPERIENCES.layout.stages[scene.stageIndex].steps : STORY_STAGES[scene.stageIndex].steps;
  const index = stepId ? steps.findIndex(step => step.eventId === stepId) : steps.length;
  if (index < 0) throw new Error(`Review step unavailable: ${stepId}`);
  const state: StorySave = {
    ...newStoryState(stepId ? EXPERIENCE_STEP_LAYOUT : undefined), phase: stepId ? 'stage' : id === 'ending' ? 'finished' : 'milestone',
    stageIndex: scene.stageIndex, bikeChoice: 'site-a',
    errandsDone: STORY_ERRANDS.map(errand => errand.id),
    stepsDone: steps.slice(0, index).map(step => step.eventId),
    choices: id === 'ending' ? endingChoices() : {},
  };
  const data = createSave(world, positionAt(point), DEFAULT_APPEARANCE,
    { moneyYen: id === 'ending' ? 2_340_000 : 12_000, items: [] });
  data.story = state;
  if (stepId && data.phone) data.phone.owned = true;
  if (id === 'mail' && data.phone) {
    data.phone.mail = { v: 1, pending: [], messages: [{
      id: 'local-review-library', from: 'まちの図書館', fromAddress: 'info@town-library.example', to: '',
      subject: 'おはなし会のご案内', body: '土曜日のおはなし会について、詳しい案内をお送りします。',
      links: [{ label: '図書館のおはなし会を見る', href: 'https://town-library.example/events' }],
      atMs: 0, read: false,
    }] };
  }
  return data;
}

function eventReviewPoint(world: World, scene: LocalEventReviewScene): SpawnPoint {
  const area = world.areas.get(scene.areaId);
  if (!area) throw new Error(`Review area unavailable: ${scene.areaId}`);
  const actor = scene.eventKey && area.interactions.find(item => item.eventKey === scene.eventKey);
  const center = actor || { x: Math.floor(area.width / 2), y: Math.floor(area.height * .65) };
  const candidates: SpawnPoint[] = [];
  for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
    const point: SpawnPoint = { areaId: scene.areaId, x, y,
      facing: Math.abs(center.x - x) > Math.abs(center.y - y) ? (center.x > x ? 'right' : 'left') : (center.y > y ? 'down' : 'up') };
    const position = positionAt(point);
    if (canStand(area, position.x, position.y) && !area.portalAt.has(y * area.width + x)) candidates.push(point);
  }
  candidates.sort((a, b) => (Math.abs(a.x - center.x) + Math.abs(a.y - center.y)) - (Math.abs(b.x - center.x) + Math.abs(b.y - center.y)));
  if (!candidates[0]) throw new Error(`No review position: ${scene.areaId}`);
  return candidates[0];
}

function createEventReviewSave(world: World, scene: LocalEventReviewScene): SaveData {
  const data = createSave(world, positionAt(eventReviewPoint(world, scene)), DEFAULT_APPEARANCE, { moneyYen: 120_000, items: [] });
  data.story = {
    ...newStoryState(), phase: scene.group === 'optional' ? 'milestone' : 'stage',
    stageIndex: scene.stageIndex, bikeChoice: 'site-a', errandsDone: STORY_ERRANDS.map(errand => errand.id),
    stepsDone: STORY_STAGES[scene.stageIndex].steps.filter(step => step.eventId !== scene.eventId).map(step => step.eventId),
    stepElapsed: scene.afterSeconds, choices: { ...scene.requiredChoices },
  } satisfies StorySave;
  return data;
}

export type ReviewSeedResult = 'not-requested' | 'existing' | 'created' | 'blocked';

/** Seed only an empty, named review slot on a loopback host; ordinary saves are never read or written. */
export function seedLocalReview(world: World, search = location.search,
  options: { hostname?: string; storage?: () => SaveStorage } = {}): ReviewSeedResult {
  const hostname = options.hostname ?? location.hostname;
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) return 'not-requested';
  const requested = new URLSearchParams(search).get('localReview');
  if (!requested || !isReviewScene(requested)) return 'not-requested';
  const id = requested as ReviewSceneId;
  const store = new LocalSaveStore(reviewSaveKey(id), options.storage);
  // `&fresh=1` で、この確認用の保存枠を空にしてから作り直す（前の試遊の続きではなく、最初から遊ぶため）。
  // 再読み込みで毎回消えないよう、作り直したら URL から外す。
  if (new URLSearchParams(search).get('fresh') === '1') {
    const storage = options.storage?.() ?? localStorage;
    if (!store.clearForNew(storage.getItem(reviewSaveKey(id))).ok) return 'blocked';
    if (typeof history !== 'undefined' && typeof location !== 'undefined' && search === location.search) {
      const url = new URL(location.href);
      url.searchParams.delete('fresh');
      history.replaceState(history.state, '', url);
    }
  }
  const current = store.inspect(world);
  if (current.kind !== 'empty') return current.kind === 'valid' ? 'existing' : 'blocked';
  try { return store.save(createReviewSave(world, id)).ok ? 'created' : 'blocked'; }
  catch { return 'blocked'; }
}
