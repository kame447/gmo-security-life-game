/**
 * 開発者向け：年代の始めから試遊するための保存データ（ローカルのレビュー用の保存枠にだけ作る）。
 * 使い方：開発サーバで `/?localReview=hs-start` を開き、タイトルで「つづきから」を選ぶ。
 * 通常の保存は読みも書きもしない（save-slot.ts の別枠）。中学の選択は代表的な例で、実際に遊んだ記録ではない。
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

/** 高校の始め（コース別）。名前の後ろがコース。省略時は普通科。 */
export const DEV_START_SCENES = {
  'hs-start': { course: 'academic' },
  'hs-start-technical': { course: 'technical' },
  'hs-start-applied': { course: 'applied' },
} as const satisfies Record<string, { course: JhCourseId }>;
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

export function createDevStartSave(world: World, id: DevStartId): SaveData {
  const { course } = DEV_START_SCENES[id];
  const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === 'high-school');
  if (stageIndex < 0) throw new Error('High school stage unavailable');
  const data = createSave(world, positionAt(STORY_BEDROOM), DEFAULT_APPEARANCE, {
    moneyYen: 30_000, items: [{ itemId: TRANSIT_IC_CARD_ID, quantity: 1 }], icBalanceYen: 2_000,
  });
  if (data.phone) data.phone.owned = true;
  const story: StorySave = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex, bikeChoice: 'site-a', bikeOrderReady: true,
    errandsDone: STORY_ERRANDS.map(errand => errand.id),
    stepsDone: [], stepElapsed: 0, choices: { ...JUNIOR_HIGH_CHOICES },
  };
  data.story = story;
  const life = new LifeState();
  for (const [eventId, choiceId] of Object.entries(JUNIOR_HIGH_CHOICES)) life.record(eventId, choiceId);
  life.flags.set(jhEnrollmentFlag(course), true);
  data.life = life.toJSON();
  return data;
}
