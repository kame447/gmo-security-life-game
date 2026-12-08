/**
 * 開発者向け：年代の始めから試遊するための保存データ（ローカルのレビュー用の保存枠にだけ作る）。
 * 使い方：開発サーバで `/?localReview=hs-start` を開き、タイトルで「つづきから」を選ぶ。
 * 通常の保存は読みも書きもしない（save-slot.ts の別枠）。中学の選択は代表的な例で、実際に遊んだ記録ではない。
 */
import { DEFAULT_APPEARANCE } from '../core/appearance';
import { TRANSIT_IC_CARD_ID } from '../data/items';
import { LifeState } from '../events/life-state';
import { GAME_MAIL_ADDRESS } from '../phone/account-auth';
import { PHONE_CONTENT } from '../phone/content';
import { PhoneModel } from '../phone/model';
import { storyExperienceEvents } from '../story/events';
import { FRIEND_INTRODUCTIONS } from '../story/friend-introductions';
import { positionAt } from '../map/explorer';
import { createSave, type SaveData } from '../state/save';
import { STORY_BEDROOM, STORY_ERRANDS } from '../story/config';
import { JH_ADMISSIONS, JH_GUIDE_READ_FLAG, jhEnrollmentFlag, type JhCourseId } from '../story/experience/jh-admissions';
import { jhExamSubmitId } from '../story/experience/jh-admissions-scenes';
import { JH_EXAM_QUESTIONS } from '../story/experience/jh-exam-questions';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../story/state';
import { STORY_EXPERIENCES } from '../story/experience/integration';
import type { World } from '../world';

/** 高校の始め（コース別）。名前の後ろがコース。省略時は普通科。 */
export const DEV_START_SCENES = {
  'hs-start': { course: 'academic' },
  // New review slot for players with the earlier incomplete fixture; keep their old save intact.
  'hs-start-v2': { course: 'academic' },
  'hs-start-technical': { course: 'technical' },
  'hs-start-applied': { course: 'applied' },
} as const satisfies Record<string, { course: JhCourseId }>;
export type DevStartId = keyof typeof DEV_START_SCENES;

export const isDevStart = (id: string): id is DevStartId => Object.hasOwn(DEV_START_SCENES, id);

/** Representative completed route, not the user's actual history. Keep choices aligned with current events. */
function juniorHighHistory(course: JhCourseId): { life: LifeState; choices: Record<string, string> } {
  // The fixture explicitly represents a successful first admission; use the real check and
  // its effects rather than storing a conflicting enrollment flag with no result.
  for (let seed = 1; seed <= 256; seed++) {
    const life = new LifeState({ rollSeed: seed });
    const events = storyExperienceEvents(life);
    const choices: Record<string, string> = {};
    const complete = (id: string, choiceId?: string): boolean => {
      const event = events.find(item => item.id === id);
      if (!event) throw new Error('Missing dev-start event: ' + id);
      if (choiceId === undefined) {
        life.apply(event.effects);
        life.record(id, null);
        return true;
      }
      const choice = event.choices?.find(item => item.id === choiceId && !item.defer);
      if (!choice) throw new Error('Missing dev-start choice: ' + id + '/' + choiceId);
      const check = choice.check && life.resolveCheck(choice.check, choiceId);
      const route = check && choice.check && (check.succeeded ? choice.check.success : choice.check.failure);
      life.apply([...(choice.effects ?? []), ...(route?.effects ?? [])]);
      life.record(id, choiceId);
      choices[id] = choiceId;
      return !check || check.succeeded;
    };
    const meet = (friend: typeof FRIEND_INTRODUCTIONS[keyof typeof FRIEND_INTRODUCTIONS]) => {
      life.record(friend.eventId, null);
      life.apply([{ kind: 'relationship', personId: friend.personId, gain: 'small',
        reason: friend.name + 'と連絡先を交換した' }]);
    };
    meet(FRIEND_INTRODUCTIONS.haru);
    complete('story.bike-purchase', 'site-a');
    complete('story.jh.entrance');
    meet(FRIEND_INTRODUCTIONS.aoi);
    complete('story.jh.club', 'drawing');
    complete('story.jh.first-account', 'friend-play');
    complete('story.jh.memo-link-ranking', 'private');
    complete('story.jh.app-permission', 'deny');
    complete('story.jh.os-update', 'immediate');
    complete(JH_ADMISSIONS.schoolLife, 'research');
    complete(JH_ADMISSIONS.orientation);
    life.flags.set(JH_GUIDE_READ_FLAG, true);
    // 出願では判定せず、合否は試験の提出（正答数つき）で決まる。代表の経路は全問正解で提出する。
    complete(JH_ADMISSIONS.application, course);
    complete(JH_ADMISSIONS.ticket);
    complete(JH_ADMISSIONS.reception);
    if (!complete(JH_ADMISSIONS.exam, jhExamSubmitId(course, JH_EXAM_QUESTIONS[1].length))) continue;
    complete(JH_ADMISSIONS.schoolChoice + '.admitted.1.' + course);
    if (!life.flag(jhEnrollmentFlag(course))) throw new Error('Missing dev-start enrollment');
    return { life, choices };
  }
  throw new Error('No passing dev-start admission seed');
}

function completedJuniorHighPhone(saved: SaveData['phone']): SaveData['phone'] {
  // Fixed game-only credential; never a real password or account.
  const phone = new PhoneModel(PHONE_CONTENT, {
    initialOwned: true, saved: {
      ...saved, v: 1, owned: true,
      installedApps: {
        v: 1, installed: ['class-puzzle'], likes: [], following: [], posts: [],
        accounts: { 'class-puzzle': { token: 'a'.repeat(64), email: GAME_MAIL_ADDRESS, signedIn: true } },
        puzzle: { completed: 1, bestMoves: 18 },
        matches: { win: 1, lose: 0, draw: 0 },
        puzzlePermissions: 'deny', memoLinkTutorialSeen: true, memoLinkHaruPlayed: true,
        memoLinkPrivacy: { ranking: false, history: false }, memoLinkHaruExposure: 'private',
      },
      // The player deferred PIN setup in the representative route; do not lock them
      // out of the review session or require a made-up secret.
      screenPin: 'deferred',
    },
  });
  phone.exchangeFriendContact('haru');
  phone.exchangeFriendContact('aoi');
  phone.restoreLegacySoftwareUpdate('immediate');
  return phone.save();
}

export function createDevStartSave(world: World, id: DevStartId): SaveData {
  const { course } = DEV_START_SCENES[id];
  const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === 'high-school');
  if (stageIndex < 0) throw new Error('High school stage unavailable');
  const data = createSave(world, positionAt(STORY_BEDROOM), DEFAULT_APPEARANCE, {
    moneyYen: 30_000, items: [{ itemId: TRANSIT_IC_CARD_ID, quantity: 1 }], icBalanceYen: 2_000,
  });
  const { life, choices } = juniorHighHistory(course);
  data.phone = completedJuniorHighPhone(data.phone);
  const story: StorySave = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex, bikeChoice: 'site-a', bikeOrderReady: true,
    errandsDone: STORY_ERRANDS.map(errand => errand.id),
    stepsDone: [], stepElapsed: 0, choices,
  };
  data.story = story;
  data.life = life.toJSON();
  return data;
}
