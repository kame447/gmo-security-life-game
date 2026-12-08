/**
 * 開発者向け：年代の始めから試遊するための保存データ（ローカルのレビュー用の保存枠にだけ作る）。
 * 使い方：開発サーバで `/?localReview=hs-start`（大学は `univ-start`、社会人は `work-start`）を開き、タイトルで「つづきから」を選ぶ。
 * 通常の保存は読みも書きもしない（save-slot.ts の別枠）。それまでの選択は代表的な例で、実際に遊んだ記録ではない。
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

/** 高校の始め（コース別。名前の後ろがコース、省略時は普通科）と、大学の始め（普通科から大学へ進んだ例）。 */
export const DEV_START_SCENES = {
  'hs-start': { course: 'academic', stage: 'high-school' },
  // Keep earlier review saves intact while providing the complete school history.
  'hs-start-v2': { course: 'academic', stage: 'high-school' },
  'hs-start-technical': { course: 'technical', stage: 'high-school' },
  'hs-start-applied': { course: 'applied', stage: 'high-school' },
  'univ-start': { course: 'academic', stage: 'university' },
  'work-start': { course: 'academic', stage: 'work' },
} as const satisfies Record<string, { course: JhCourseId; stage: 'high-school' | 'university' | 'work' }>;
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
  const laterChoices = { ...(stageId !== 'high-school' ? HIGH_SCHOOL_CHOICES : {}),
    ...(stageId === 'work' ? UNIVERSITY_CHOICES : {}) };
  const data = createSave(world, positionAt(STORY_BEDROOM), DEFAULT_APPEARANCE, {
    moneyYen: 30_000, items: [{ itemId: TRANSIT_IC_CARD_ID, quantity: 1 }], icBalanceYen: 2_000,
  });
  const { life, choices: juniorChoices } = juniorHighHistory(course);
  const choices = { ...juniorChoices, ...laterChoices };
  for (const [eventId, choiceId] of Object.entries(laterChoices)) life.record(eventId, choiceId);
  if (stageId !== 'high-school') life.flags.set('hs.route.university', true);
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
