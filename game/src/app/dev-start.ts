/**
 * 開発者向け：年代の始めから試遊するための保存データ（ローカルのレビュー用の保存枠にだけ作る）。
 * 使い方：開発サーバで `/?localReview=hs-start`（大学は `univ-start`、社会人は `work-start`）を開き、タイトルで「つづきから」を選ぶ。
 * 通常の保存は読みも書きもしない（save-slot.ts の別枠）。それまでの選択は代表的な例で、実際に遊んだ記録ではない。
 */
import { DEFAULT_APPEARANCE } from '../core/appearance';
import { TRANSIT_IC_CARD_ID } from '../data/items';
import { LifeState } from '../events/life-state';
import { positionAt } from '../map/explorer';
import { createSave, type SaveData } from '../state/save';
import { STORY_BEDROOM, STORY_ERRANDS } from '../story/config';
import { jhEnrollmentFlag, type JhCourseId } from '../story/experience/jh-admissions';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../story/state';
import { STORY_EXPERIENCES } from '../story/experience/integration';
import type { World } from '../world';

/** 高校の始め（コース別。名前の後ろがコース、省略時は普通科）と、大学の始め（普通科から大学へ進んだ例）。 */
export const DEV_START_SCENES = {
  'hs-start': { course: 'academic', stage: 'high-school' },
  'hs-start-technical': { course: 'technical', stage: 'high-school' },
  'hs-start-applied': { course: 'applied', stage: 'high-school' },
  'univ-start': { course: 'academic', stage: 'university' },
  'work-start': { course: 'academic', stage: 'work' },
} as const satisfies Record<string, { course: JhCourseId; stage: 'high-school' | 'university' | 'work' }>;
export type DevStartId = keyof typeof DEV_START_SCENES;

export const isDevStart = (id: string): id is DevStartId => Object.hasOwn(DEV_START_SCENES, id);

/** 中学で選んだことにする代表的な選択（高校の分岐の条件に使われる）。 */
const JUNIOR_HIGH_CHOICES: Readonly<Record<string, string>> = {
  'story.bike-purchase': 'site-a',
  'story.jh.club': 'culture',
  'story.jh.first-account': 'unique',
  'story.jh.app-permission': 'deny',
  'story.jh.os-update': 'immediate',
};

/** 高校で選んだことにする代表的な選択（大学の分岐の条件に使われる）。進路は大学・情報。 */
const HIGH_SCHOOL_CHOICES: Readonly<Record<string, string>> = {
  'story.hs.lesson': 'discuss',
  'story.hs.activity': 'photography',
  'story.hs.sns-profile': 'minimal',
  'story.hs.club-photography': 'select',
  'story.hs.trip-plan': 'plan',
  'story.hs.trip': 'plan',
  'story.hs.trip-photo': 'ask',
  'story.hs.leak-notice': 'change-affected',
  'story.hs.festival': 'cafe',
  'story.hs.festival-materials': 'notebook',
  'story.hs.festival-day': 'role',
  'story.hs.photo': 'friends',
  'story.hs.career-survey': 'university',
  'story.hs.study': 'use-book',
  'story.hs.career': 'apply-info',
};

/** 大学で選んだことにする代表的な選択（社会人の分岐の条件に使われる）。就職は地域の合同募集から。 */
const UNIVERSITY_CHOICES: Readonly<Record<string, string>> = {
  'story.univ.living': 'home',
  'story.univ.entrance': 'study',
  'story.univ.shared-pc': 'sign-out-both',
  'story.univ.free-wifi': 'mobile',
  'story.univ.phishing': 'official',
  'story.univ.captcha': 'close',
  'story.univ.thesis': 'deep',
  'story.univ.confession': 'date',
  'story.univ.job-hunt.review': 'regional',
};

export function createDevStartSave(world: World, id: DevStartId): SaveData {
  const { course, stage: stageId } = DEV_START_SCENES[id];
  const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === stageId);
  if (stageIndex < 0) throw new Error(`Stage unavailable: ${stageId}`);
  const choices = { ...JUNIOR_HIGH_CHOICES, ...(stageId !== 'high-school' ? HIGH_SCHOOL_CHOICES : {}),
    ...(stageId === 'work' ? UNIVERSITY_CHOICES : {}) };
  const data = createSave(world, positionAt(STORY_BEDROOM), DEFAULT_APPEARANCE, {
    moneyYen: 30_000, items: [{ itemId: TRANSIT_IC_CARD_ID, quantity: 1 }], icBalanceYen: 2_000,
  });
  if (data.phone) data.phone.owned = true;
  const story: StorySave = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex, bikeChoice: 'site-a', bikeOrderReady: true,
    errandsDone: STORY_ERRANDS.map(errand => errand.id),
    stepsDone: [], stepElapsed: 0, choices,
  };
  data.story = story;
  const life = new LifeState();
  for (const [eventId, choiceId] of Object.entries(choices)) life.record(eventId, choiceId);
  life.flags.set(jhEnrollmentFlag(course), true);
  if (stageId !== 'high-school') life.flags.set('hs.route.university', true);
  data.life = life.toJSON();
  return data;
}
