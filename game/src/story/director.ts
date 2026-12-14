/**
 * ストーリーの進行（docs/features/story.md）：序章（目覚め → スマホ → お使い → 自転車の購入）と、
 * 必須イベントを順に解放するステージ進行（中学生 → … → 老後）。DOM に依存せず、画面・ゲームとは StoryHost を通じてやり取りする。
 *
 * - ステージ全体の制限時間はない。必須イベントを経験すると次が解放され、すべて終えると節目が解放される。
 *   次のステージへは、プレイヤーが節目の相手または自室のベッドで進むと決めたときだけ移る。
 * - マップの通知（MapEventSink）は人生イベント・買い物より先に受け取り、序章の相手とベッドだけを横取りする。
 * - 会話・選択肢・画面が開いている間は、進行も時間も止める（tick の exploring が false）。
 * - 個別の行き先・ステージ・イベントの中身は config.ts / events.ts のデータに置く。
 * - 最後に、選んだ選択肢と所持金から評価（Issue #62、score.ts）を計算して振り返る。専用画面を使える場合はそこで振り返る。
 */
import type { InteractionDef, MapEvent, MapEventSink, PortalDef, SpawnPoint } from '../core/types';
import { TILE } from '../core/coords';
import { LANDMARKS } from '../world/landmarks';
import { INTERIOR_ENTRIES } from '../world/interiors';
import { dialogReply, systemLine, type DialogLine, type DialogReply, type DialogState } from '../events/dialog';
import { shopCatalog } from '../data/shop-catalogs';
import { BICYCLE_WEB_OFFERS } from '../data/bicycle-web';
import { LATER_REFUND_CALL_MAIL } from '../data/later-refund-call';
import type { LifeEventDirector, LifeEventOutcome } from '../events/director';
import type { PlayerAssets } from '../state/assets';
import type { MinimapTarget } from '../minimap/goals';
import {
  STORY_ADVANCE_EVENT, STORY_ADVANCE_GO, STORY_BED_KEY, STORY_BEDROOM, STORY_BIKE, STORY_ERRAND_ALLOWANCE_YEN, STORY_ERRANDS,
  STORY_HOME_EXIT_PORTAL, STORY_HOME_FACILITY, STORY_MOTHER_KEY, STORY_MOTHER_NAME, STORY_SELF_NAME, STORY_STAGES, STORY_PLACES, STORY_PLACE_ACCESS,
  type StoryCondition, type StoryErrand, type StoryNotice, type StoryStage, type StoryStep,
} from './config';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION } from './events';
import { evaluateLife, resultLines, type LifeEvaluation, type StoryChoiceDef } from './score';
import { bikeOwned, EXPERIENCE_STEP_LAYOUT, isHomeReturnEvent, newStoryState, phoneGiven, type HomeReturnEvent, type StorySave } from './state';
import { availableOptionalEvent, isOptionalEvent } from './optional';
import { juniorHighDailyTasks, type JuniorHighTask } from './jh-optional-tasks';
import { NEIGHBOR_HOME_ID, NEIGHBOR_HOME_BED_KEY, NEIGHBOR_HOME_START, NEIGHBOR_IZAKAYA_START, NEIGHBOR_LIVING_ENTRANCES } from '../world/neighbor-living';
import { experienceStepApplies, STORY_EXPERIENCES } from './experience/integration';
import { JH_ADMISSIONS, JH_COURSES, JH_COURSE_SEARCH, JH_GUIDE_READ_FLAG, jhEnrollmentFlag } from './experience/jh-admissions';
import { highSchoolEventSpeaker, highSchoolTeacherName } from './experience/school-teacher';
import { JH_EXAM_WAITING_LINES } from './experience/jh-admissions-scenes';
import { availableJuniorHighBirthday, JH_GIFT_ID, juniorHighGiftKind } from './experience/jh-gift';
import { friendAtInteraction, friendMayIntroduce, FRIEND_INTRODUCTIONS, previouslyMetFriend, STORY_FRIEND_IDS,
  type StoryFriendId, type StoryInteraction } from './friend-introductions';
import { JH_ACCOUNT_ID } from './experience/jh-account';
import type { PicDaysProgress } from '../phone/picdays-story';
import { HS_SNS_PROFILE_ID, HS_FESTIVAL_PHOTO_ID, HS_PHOTO_FOLLOWUP_ID } from './experience/hs-photo';
import { JH_MEMO_RANKING_ID } from './experience/jh-memo-ranking';
import { JH_PIN_PEEK_ID } from './experience/jh-pin-peek';
import type { ScreenPinStrength } from '../phone/screen-pin';
import type { MemoLinkHaruExposure } from '../phone/installed-apps';
import { highSchoolRoute } from './experience/hs-career';
import { HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID, HS_CAREER_RESULT_IDS, restoreHighSchoolCareerSteps } from './experience/hs-career-flow';
import { HS_SCHOOL_LIFE } from './experience/hs-school-life';
import { HS_PART_TIME_ID, HS_PART_TIME_WAGE_YEN } from './experience/hs-daily';
import { HS_FLOW, highSchoolTimeCard, highSchoolYear } from './hs-flow';
import { highSchoolPreparationTasks } from './hs-optional-tasks';
import { UNIV_DAILY, univLivingUsesNeighborHome } from './experience/univ-daily';
import { univStepHint } from './experience/univ-registration';
import { WORK_FLOOR2, WORK_STEP_HINTS } from './experience/work-timeline';
import { UNIV_CARD_REFUND_YEN, UNIV_SECURITY, univCardRefundLine } from './experience/univ-security';
import { beginExperienceScene, experienceWindowOpen, findExperienceScene, type RegisteredExperienceScene } from './experience/registry';
import type { ExperienceSignal } from './experience/scene';
import { finishWorkUsbHandoff, workUsbHeld, WORK_FIRST_DAY_ID, WORK_USB_ID } from './experience/work-followups';
import { WORK_PARTNER_GREETING, workPartnerGreeting } from './experience/work-partner';
import { LATER_REFUND_CALL_ID } from './experience/later-refund-call';
import { LATER_REUNION_MAP, laterHaruGreeting } from './experience/later-reunion';
import { SOFTWARE_UPDATE_EVENT_ID, type SoftwareUpdateSave } from '../phone/software-update';
import { CONTACT_SPAM_EVENT_ID, CONTACT_SPAM_REVOKED, CONTACT_SPAM_UNANSWERED, PUZZLE_PERMISSIONS_EVENT_ID,
  type PuzzlePermissionChoice } from '../phone/puzzle-permissions';
import { PICDAYS_RECOVERY_EVENT_ID } from '../data/picdays-recovery';
import { PICDAYS_ACTIVITY_ACTIONS, PICDAYS_ACTIVITY_FLAGS, type PicDaysActivityAction } from '../data/picdays-shared-pc';
import { isSchoolEntrance, SCHOOL_ENTRANCES, type SchoolEntranceId, type SchoolEntrancePhase } from './experience/school-entrance';
import type { StoryCutsceneId } from '../scenes/library';
import { SCHOOL_CLASSROOM } from '../world/school-layout';
import { highSchoolClassroom } from './hs-classrooms';
import { isJuniorHighHomeroom, juniorHighClassroom, juniorHighGradeForStep } from './jh-classrooms';
import { PLAYER_NAME_TOKEN, sanitizePlayerName, setPlayerName } from '../core/player-name';
import { securityReport, type SecurityReport } from './security-report';

/** ストーリーが操作するゲーム側の窓口。 */
export type StoryGuidePresentation = { kind: 'guide' | 'phone' | 'bike' | 'ic' } | { kind: 'time'; title: string; detail?: string }
  | { kind: 'security'; report: SecurityReport };
export type StoryPresentation = StoryGuidePresentation | { kind: 'cutscene'; scene: StoryCutsceneId }
  | { kind: 'school'; school: SchoolEntranceId; phase: 'teacher-entry' | 'to-gym' };
export interface StoryHost {
  present?(presentation: StoryPresentation): boolean;
  experienceAssets?: Pick<PlayerAssets, 'addItem' | 'removeItem' | 'quantity'>;
  /** 実際のスマホWebから自転車を注文する接続。旧ホストは従来の選択画面を使える。 */
  useWebShopping?: boolean;
  say(speaker: string, lines: readonly string[], sources?: DialogReply['sources']): boolean;
  warp(spawn: Readonly<SpawnPoint>): boolean;
  areaId(): string;
  hasMapInteraction?(areaId: string, eventKey: string, kind?: InteractionDef['kind']): boolean;
  /** Restore a classroom/gym seat without triggering a second story interaction. */
  seatAt?(areaId: string, eventKey: string): boolean;
  /** Current player feet, for arrival-based objectives (never changes the position). */
  playerPosition?(): { areaId: string; x: number; y: number };
  setPhoneOwned(owned: boolean): void;
  softwareUpdate?(): SoftwareUpdateSave | undefined;
  picDaysProgress?(): PicDaysProgress;
  /** 今のスマホの暗証番号の強さだけ（値は渡さない）。 */
  screenPinStrength?(): ScreenPinStrength;
  memoLinkProgress?(): { installed: boolean; signedIn: boolean; playedWithHaru: boolean; haruExposure?: MemoLinkHaruExposure };
  /** True only on a new, successful in-person exchange. */
  exchangeFriendContact?(id: StoryFriendId): boolean;
  hasFriendContact?(id: StoryFriendId): boolean;
  nearbyFriend?(ids: readonly StoryFriendId[]): StoryInteraction | undefined;
  saveProgress?(): void;
  changeMoney(deltaYen: number): boolean;
  addItem(itemId: string): boolean;
  /** 所持金（円）。 */
  money(): number;
  /** 持ち物にある品の数。 */
  itemCount(itemId: string): number;
  /** 短いお知らせ。 */
  notice(text: string): void;
  /** スマホの受信トレイに知らせを届ける。同じ id は二度届かない（受信トレイ側で弾く）。 */
  deliverMail(id: string, mail: StoryNotice): void;
  /** 最後の節目の会話を閉じた後、専用の振り返り画面を開く。 */
  showResult?(evaluation: LifeEvaluation): void;
}

/** ミニマップの目的地の印（施設 id）。 */
export interface MapGoals {
  readonly pending: readonly string[];
  readonly done: readonly string[];
}

export interface StoryStatus {
  /** 一行目：いまの段階・ステージ名。 */
  title: string;
  /** 二行目：次にすること。 */
  detail: string;
}

type Narration = { speaker: string; lines: readonly DialogLine[]; presentation?: StoryPresentation; after?: () => void };

/**
 * 日をまたぐ行事の前後に挟む場面（試遊の指摘：修学旅行や文化祭が予告なく始まり、何も変わらず終わる）。
 * before は始まる前、after は選んだ後に出す。after.lines は結果の後に続ける一言。
 */
const DAY_CARDS: Readonly<Record<string, {
  before?: { title: string; detail: string };
  after?: { title: string; detail: string; lines?: readonly string[] };
}>> = {
  // 後日の休み時間。ランキングなど直前の出来事の続きで起きないよう、日付が進んだ場面を挟む（#388）。
  [JH_PIN_PEEK_ID]: { before: { title: '数日後', detail: 'ある日の休み時間。教室で過ごしている' } },
  'story.work.welcome': { after: { title: '歓迎会のあと', detail: '駅前でみんなと別れた' } },
  'story.hs.festival': { after: { title: '文化祭まであと2週間', detail: '放課後はクラスで準備をする日が続いた' } },
};

/**
 * 高校のアルバイト先（隣町のコンビニ）の入口。アルバイトを選んだら「初めてのシフト」の札で暗転し、
 * 閉じたらここから始める（2026-12-08 のテストプレイの指摘：選んだあと、自分で隣町まで移動しないと始まらなかった）。
 */
const PART_TIME_SHOP_DOOR = NEIGHBOR_LIVING_ENTRANCES.find(portal => portal.to.areaId === 'neighbor-shop-konbini-interior')?.to;

const HS_TRIP_EVENT_ID = 'story.hs.trip';

/** 修学旅行の日は、家から出発する朝として暗転する（2026-12-08 のテストプレイの指摘）。 */
/** 進級の札（「高校2年生・春」「高校3年生・春」）の学年。 */
function promotionGrade(title: string): 2 | 3 | undefined {
  return title.startsWith('高校2年生・春') ? 2 : title.startsWith('高校3年生・春') ? 3 : undefined;
}

/** 今いる場所が、進級先より前の学年の教室か。 */
function previousGradeClassroom(areaId: string, grade: 2 | 3): boolean {
  const current = areaId === 'high-school-interior' ? 1 : /^high-school-classroom-(\d)-\d$/.exec(areaId)?.[1];
  return current !== undefined && Number(current) < grade;
}

function highSchoolDayCard(id: string): { title: string; detail: string } | undefined {
  if (id === HS_TRIP_EVENT_ID) return { title: '修学旅行の朝', detail: '2泊3日の旅に出発する日。家を出て、隣町の駅で班のみんなと集合しよう' };
}

/** 大学の就職活動の面接の段階（1回目・2回目）。 */
const UNIV_INTERVIEW_PREFIX = 'story.univ.job-hunt.selection.interview.';

const WAKE_LINES = ['……ふぁあ。朝だ。', '入学式まであと2週間。1階でお母さんが呼んでいる。', systemLine('階段は部屋の右上です。')];
const INCIDENT_NOTICES = new Set<string>([CONTACT_SPAM_EVENT_ID, PICDAYS_RECOVERY_EVENT_ID, UNIV_SECURITY.sharedPcAftermath]);
const HS_CLUB_RECAPS: Readonly<Record<string, StoryCutsceneId>> = {
  [HS_SCHOOL_LIFE.badminton]: 'high-school-badminton', [HS_SCHOOL_LIFE.tableTennis]: 'high-school-table-tennis',
  [HS_SCHOOL_LIFE.photography]: 'high-school-photography', [HS_SCHOOL_LIFE.lightMusic]: 'high-school-light-music',
};

/**
 * 年代が変わるときに出す時間の札。ほかの場面の札（「翌日／お母さんと駅前のお店へ」など）に合わせた仮の文。
 * 高校の次は進路（大学・専門学校・就職）で、その次は就職したかどうかで文を変える。
 */
export function stageTimeSkip(from: string, route: ReturnType<typeof highSchoolRoute>): { title: string; detail: string } | undefined {
  if (from === 'junior-high') return { title: '2ヶ月後', detail: '春休みを終え、みなと高校での高校生活が始まる' };
  if (from === 'high-school') return { title: '1ヶ月後', detail: route === 'employment' ? '高校を卒業し、社会人としての毎日が始まる'
    : route === 'vocational' ? '春休みを終え、専門学校での生活が始まる' : '春休みを終え、大学生活が始まる' };
  if (from === 'university') return route === 'employment'
    ? { title: '数年後', detail: '仕事にも慣れ、新しい担当の仕事が始まる' }
    : { title: '1ヶ月後', detail: '卒業を終え、社会人としての生活が始まる' };
  if (from === 'work') return { title: '十数年後', detail: '仕事でも家でも、任される役割が増えてきた' };
  return undefined;
}

export class StoryDirector implements MapEventSink {
  private state: StorySave;
  private host?: StoryHost;
  private readonly queue: Narration[] = [];
  private pendingAfter?: () => void;
  private phoneGuideShown = false;
  private careerOrientationSpeaking = false;
  private errandIntroduction?: { lines: readonly string[]; firstTaskLine: number; shown: number };
  /** A story event whose choices are still open. */
  private inProgress: string | null = null;
  private preparationInProgress = false;
  private schoolCeremonyInProgress = false;
  private schoolSequenceQueued = false;
  private schoolMovementUnavailable = false;
  private phoneScene?: RegisteredExperienceScene;
  /** Notices already handed to the inbox in this session (the inbox itself also drops duplicates after a reload). */
  private readonly delivered = new Set<string>();
  /** 当日の朝の場面を出した出来事（同じ出来事で何度も出さない）。 */
  private readonly announced = new Set<string>();

  private constructor(state: StorySave, private readonly lifeEvents: LifeEventDirector, fresh: boolean) {
    this.state = state;
    if (state.stepLayout === EXPERIENCE_STEP_LAYOUT && state.phase === 'stage' &&
        STORY_EXPERIENCES.layout.stages[state.stageIndex]?.id === 'high-school') {
      state.stepsDone = restoreHighSchoolCareerSteps(state.stepsDone, lifeEvents.state);
    }
    setPlayerName(state.playerName);
    if (fresh) this.queue.push({ speaker: STORY_SELF_NAME, lines: WAKE_LINES }, { speaker: '', lines: [], presentation: { kind: 'guide' } });
    if (state.phase === 'return-home' && state.bikeChoice) this.queueBicycleDelivery(state.bikeChoice);
    if (state.pendingHomeReturn) this.queueHomeReturn(state.pendingHomeReturn);
    if (state.pendingNeighborMove) {
      if (this.livesInNeighbor) this.queueNeighborMove();
      else delete state.pendingNeighborMove;
    }
  }

  /** 「はじめから」：2階の自室で目覚めるところから始める。 */
  static newGame(lifeEvents: LifeEventDirector, experiences = false, onboarding = false, name?: string): StoryDirector {
    const state = experiences ? newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout) : newStoryState();
    if (onboarding) state.schoolOnboarding = true;
    const playerName = sanitizePlayerName(name);
    if (playerName) state.playerName = playerName;
    return new StoryDirector(state, lifeEvents, true);
  }

  /** 「つづきから」：保存した進み具合から再開する。 */
  static resume(saved: StorySave, lifeEvents: LifeEventDirector): StoryDirector {
    return new StoryDirector(structuredClone(saved), lifeEvents, false);
  }

  attach(host: StoryHost): void {
    this.host = host;
    host.setPhoneOwned(phoneGiven(this.state));
  }

  get phase(): StorySave['phase'] { return this.state.phase; }
  private get experiences(): boolean { return this.state.stepLayout === EXPERIENCE_STEP_LAYOUT; }
  get stage(): StoryStage {
    if (!this.experiences) return STORY_STAGES[this.state.stageIndex];
    const stage = STORY_EXPERIENCES.layout.stages[this.state.stageIndex];
    return stage.id === 'university' ? STORY_EXPERIENCES.postSchool[highSchoolRoute(this.lifeEvents.state)] : stage;
  }
  /** 高校卒業後の区間に入ってからの進路。言い換えに使う。 */
  get postSchoolRoute(): string | undefined {
    return this.experiences && this.state.stageIndex >= 2 ? highSchoolRoute(this.lifeEvents.state) : undefined;
  }
  get experiencePosition() { return { stageId: this.stage.id, stepId: this.currentStep?.eventId }; }
  private get picDaysStep(): boolean {
    const id = this.currentStep?.eventId;
    return this.experiences && this.stage.id === 'high-school' && !!this.host?.picDaysProgress &&
      (id === HS_SNS_PROFILE_ID || id === HS_FESTIVAL_PHOTO_ID || id === HS_PHOTO_FOLLOWUP_ID);
  }

  private picDaysTaskHint(): string | undefined {
    if (!this.picDaysStep) return;
    const id = this.currentStep?.eventId;
    const progress = this.host!.picDaysProgress!();
    if (id === HS_SNS_PROFILE_ID && !this.host?.hasFriendContact?.('aoi')) return '教室でアオイと話し、連絡先を交換しよう';
    if (!progress.installed) return 'スマホのストアでPicDaysを入手しよう';
    if (!progress.signedIn) return 'PicDaysでアカウントを登録・ログインしよう';
    if (id === HS_SNS_PROFILE_ID) {
      if (!progress.profileChoice) return 'PicDaysのプロフィールを設定しよう';
      if (!progress.followedAoi) return 'PicDaysの友達タブでアオイを検索し、フォローしよう';
      return 'アオイとPicDaysでつながった。スマホを閉じよう';
    }
    if (id === HS_FESTIVAL_PHOTO_ID) return progress.festivalChoice
      ? '文化祭の写真を投稿した。スマホを閉じよう' : 'PicDaysで文化祭の写真を投稿しよう';
    return 'PicDaysに届いた新しいメッセージを確認しよう';
  }

  /** Use the same required scene registration as the interaction handler.
   *  Optional tasks and legacy area-triggered steps must not steal the goal. */
  get highSchoolInteractionTarget(): { eventKey: string; hint: string } | undefined {
    const step = this.currentStep;
    if (this.picDaysStep && !(step?.eventId === HS_SNS_PROFILE_ID && !this.host?.hasFriendContact?.('aoi'))) return;
    if (!this.experiences || this.stage.id !== 'high-school' ||
        step?.trigger.kind !== 'place' || step.trigger.place.facilityId !== 'high-school') return;
    const position = this.experiencePosition;
    const life = this.lifeEvents.state;
    const entry = STORY_EXPERIENCES.scenes.find(item =>
      item.mode === 'required' && item.scene.event.id === step.eventId &&
      item.scene.trigger.type === 'interact' &&
      experienceWindowOpen(item.at, position, life) &&
      this.lifeEvents.meetsConditions(item.scene.event.id));
    if (!entry || entry.scene.trigger.type !== 'interact') return;
    const eventKey = entry.scene.trigger.eventKey;
    const person = eventKey === 'school.high.club' ? (this.knowsFriend('haru') ? 'ハル' : '部活の友達')
      : eventKey === 'school.high.friend' ? (this.knowsFriend('aoi') ? 'アオイ' : 'クラスメイト')
        : eventKey === 'school.high.teacher' ? this.teacherName() : undefined;
    if (!person) return;
    return { eventKey, hint: `${step.trigger.place.name}で${person}と話そう` };
  }

  /** Optional preparation is based on actual completed events, not on the exam roll. */
  get admissionPreparationTasks(): readonly { id: string; label: string; done: boolean }[] {
    if (!this.experiences || this.currentStep?.eventId !== JH_ADMISSIONS.application) return [];
    const life = this.lifeEvents.state;
    if (this.careerOrientationSpeaking || !life.experienced(JH_ADMISSIONS.orientation)) return [];
    return [
      { id: 'guide', label: `スマホのウェブで「${JH_COURSE_SEARCH}」と検索し、授業・部活を比較`, done: life.flag(JH_GUIDE_READ_FLAG) },
      { id: 'teacher', label: '教卓の対策プリントを調べる', done: life.experienced('story.jh.admissions.ask-teacher') },
      { id: 'classmate', label: this.knowsFriend('aoi') ? '教室のアオイ：学力・会話' : '教室のクラスメイト：学力・会話',
        done: life.experienced('story.jh.admissions.study-together') },
      { id: 'friend', label: this.knowsFriend('haru') ? '公園のハル：体力・会話' : '公園の友達：体力・会話',
        done: life.experienced('story.jh.admissions.ask-friend') },
      { id: 'mother', label: '自宅で母に志望コースを相談する', done: life.experienced('story.jh.admissions.ask-mother') },
    ];
  }

  /** Offer a search example only while the school research task is available and unfinished. */
  get webSearchExample(): string | undefined {
    return this.admissionPreparationTasks.some(task => task.id === 'guide' && !task.done) ? JH_COURSE_SEARCH : undefined;
  }

  get highSchoolPreparationTasks(): readonly { id: string; label: string; done: boolean }[] {
    if (!this.experiences || this.stage.id !== 'high-school') return [];
    return highSchoolPreparationTasks(this.currentStep?.eventId, this.lifeEvents.state,
      id => this.host?.itemCount(id) ?? 0);
  }

  get juniorHighOptionalTasks(): readonly JuniorHighTask[] {
    if (!this.experiences || this.careerOrientationSpeaking || !this.host) return [];
    const host = this.host;
    return juniorHighDailyTasks(this.state, this.experiencePosition, this.lifeEvents.state,
      id => host.itemCount(id), (area, key) => host.hasMapInteraction?.(area, key) ?? true, this.juniorHighGrade);
  }

  /** 新しく始めたとき・「じたくへ」で戻る位置（ストーリーでは homePoint を使う）。 */
  get startPoint(): Readonly<SpawnPoint> { return STORY_BEDROOM; }
  /** 今の住まいの自室。一人暮らしを選んだ後は隣町のアパート。 */
  get homePoint(): Readonly<SpawnPoint> { return this.livesInNeighbor ? NEIGHBOR_HOME_START : STORY_BEDROOM; }
  get canRide(): boolean { return bikeOwned(this.state); }
  get canOrderBicycle(): boolean { return this.state.phase === 'return-home' && this.state.bikeOrderReady === true && !this.state.bikeChoice; }
  get schoolClassListTarget(): (MinimapTarget & { eventKey: string }) | undefined {
    if (!this.state.classConfirmed && this.currentStep?.eventId === 'story.jh.entrance' &&
        (this.state.schoolOnboarding || this.hasClassroomSeat('story.jh.entrance'))) {
      return { id: 'school', eventKey: SCHOOL_ENTRANCES['story.jh.entrance'].classList };
    }
  }

  get needsClassCheck(): boolean { return this.schoolClassListTarget !== undefined; }
  get awaitingClubDay(): boolean { return this.state.schoolOnboarding === true && !this.state.clubDayReady && this.currentStep?.eventId === 'story.jh.club'; }
  /** 入学式の翌朝。登校して教室の席に着き、授業を受けるまで部活の体験は始まらない。 */
  get awaitingClubLesson(): boolean {
    return this.state.schoolOnboarding === true && this.state.clubDayReady === true && !this.state.clubLessonDone &&
      this.currentStep?.eventId === 'story.jh.club';
  }
  /** 高校1年の最初の授業。教室の自席に着いて授業が始まるまで、映像も担任の課題も始めない。 */
  get awaitingHighSchoolLesson(): boolean {
    return this.experiences && this.state.phase === 'stage' && !this.state.highSchoolLessonSeated &&
      this.currentStep?.eventId === HS_SCHOOL_LIFE.lesson && this.hasClassroomSeat('story.hs.entrance');
  }
  get errandsDone(): readonly string[] { return this.state.errandsDone; }
  /** 最初の説明中だけ、すでに台詞に出た用事を返す。通常の再開時は全件を案内する。 */
  get errandsRevealed(): readonly string[] | undefined {
    const introduction = this.errandIntroduction;
    return introduction && STORY_ERRANDS.slice(0, introduction.shown).map(errand => errand.id);
  }

  /** 実際に表示する台詞に合わせて、お使いの案内を一件ずつ増やす。 */
  observeDialog(dialog: Readonly<DialogState> | null): void {
    if (dialog?.speaker === STORY_MOTHER_NAME && dialog.lines[dialog.index]?.startsWith('スマホを手に入れた！') && !this.phoneGuideShown && this.host?.present) {
      this.phoneGuideShown = this.host.present({ kind: 'phone' });
    }
    const introduction = this.errandIntroduction;
    if (!introduction) return;
    if (!dialog || dialog.speaker !== STORY_MOTHER_NAME ||
        dialog.lines.length !== introduction.lines.length ||
        dialog.lines.some((line, index) => line !== introduction.lines[index])) {
      this.errandIntroduction = undefined;
      return;
    }
    introduction.shown = Math.max(introduction.shown,
      Math.min(STORY_ERRANDS.length, Math.max(0, dialog.index - introduction.firstTaskLine + 1)));
  }
  get stepsDone(): readonly string[] { return this.state.stepsDone; }
  get choices(): Readonly<Record<string, string>> { return this.state.choices; }
  get livesInNeighbor(): boolean {
    return this.state.stageIndex >= 2 && univLivingUsesNeighborHome(this.state.choices['story.univ.living']);
  }
  get milestoneTarget(): { id: string; eventKey: string } {
    if (this.stage.id === 'junior-high') return { id: STORY_PLACES.highSchool.facilityId, eventKey: 'school.high.teacher' };
    return this.livesInNeighbor ? { id: NEIGHBOR_HOME_ID, eventKey: NEIGHBOR_HOME_BED_KEY }
      : { id: STORY_HOME_FACILITY, eventKey: STORY_BED_KEY };
  }
  private get milestoneDetail(): string {
    return this.stage.id === 'junior-high' ? '高校の先生に話すか、自室のベッドで休むと次の時期へ進める'
      : '自室のベッドで休むと、次の時期へ進める';
  }

  /** 現在のステージで、次に起きる必須イベント（条件に合わないものは飛ばす）。すべて終えていれば undefined。 */
  get currentStep(): StoryStep | undefined {
    const s = this.state;
    if (s.phase !== 'stage') return undefined;
    const step = this.stage.steps.find(step => !s.stepsDone.includes(step.eventId) && this.applies(step));
    if (this.livesInNeighbor && step?.trigger.kind === 'place' && step.trigger.place === STORY_PLACES.home &&
        step.eventId !== 'story.later.parents' && step.eventId !== 'story.univ.living') {
      return { ...step, trigger: { kind: 'place', place: STORY_PLACES.neighborHome } };
    }
    if ((this.stage.id === 'work' || this.stage.id === 'later') && this.lifeEvents.state.chose('story.work.job-offer', 'move') &&
        step?.trigger.kind === 'place' && step.trigger.place.facilityId === 'office') {
      return { ...step, trigger: { kind: 'place', place: STORY_PLACES.transferredOffice } };
    }
    return step;
  }

  private applies(step: StoryStep): boolean {
    // Old saves without a recorded disclosure do not acquire a new mandatory encounter.
    if (step.eventId === JH_MEMO_RANKING_ID) return this.host?.memoLinkProgress?.().haruExposure !== undefined;
    if (INCIDENT_NOTICES.has(step.eventId) &&
        (this.state.choices[step.eventId] || this.lifeEvents.state.experienced(step.eventId))) return false;
    if (step.eventId === 'story.hs.phone-hijack') {
      const status = this.host?.softwareUpdate?.()?.status;
      if (status === 'installed') return false;
      // The OS update and an app's contact permission are independent decisions.
      if (status) return status === 'available' || status === 'deferred';
    }
    return (!step.when || meetsCondition(step.when, this.state.choices)) && (!this.experiences ||
      experienceStepApplies(step.eventId, this.state, this.lifeEvents.state, id => this.lifeEvents.meetsConditions(id),
        step.eventId === 'story.hs.entrance' && this.hasHighSchoolCeremony()));
  }

  private hasSchoolEntrance(id: SchoolEntranceId): boolean {
    const { gym, seat } = SCHOOL_ENTRANCES[id];
    return this.host?.hasMapInteraction?.(gym, seat) === true;
  }

  private hasClassroomSeat(id: SchoolEntranceId): boolean {
    const { classroom, classroomSeat } = SCHOOL_ENTRANCES[id];
    return this.host?.hasMapInteraction?.(classroom, classroomSeat) === true;
  }

  private get highSchoolFirstClassroomStep(): boolean {
    const step = this.currentStep?.eventId;
    return step?.startsWith('story.hs.arrival.') === true && step.endsWith('.classroom');
  }

  private hasHighSchoolCeremony(): boolean {
    if (!this.hasSchoolEntrance('story.hs.entrance') && !this.hasClassroomSeat('story.hs.entrance')) return false;
    const steps = this.stage.steps;
    const index = steps.findIndex(step => step.eventId === 'story.hs.entrance');
    return !steps.slice(index + 1).some(step => this.state.stepsDone.includes(step.eventId));
  }

  private get schoolEntranceId(): SchoolEntranceId | undefined {
    const id = this.currentStep?.eventId;
    if (isSchoolEntrance(id) && (this.hasSchoolEntrance(id) || (id === 'story.hs.entrance' && this.hasClassroomSeat(id)))) return id;
    if (this.highSchoolFirstClassroomStep && this.hasClassroomSeat('story.hs.entrance')) {
      return 'story.hs.entrance';
    }
  }

  get schoolSequence() { return this.state.entranceSequence; }

  /** 学年は現在の必須イベントと保存済みの進行から求める。旧進路選択も3年生。 */
  get juniorHighGrade(): 1 | 2 | 3 {
    if (!this.experiences || this.stage.id !== 'junior-high') return 1;
    const grade = juniorHighGradeForStep(this.currentStep?.eventId);
    if (grade !== 1) return grade;
    return [JH_ADMISSIONS.schoolLife, JH_ADMISSIONS.legacyCareer, JH_ADMISSIONS.legacyExam]
      .some(id => this.state.stepsDone.includes(id)) ? 3 : 1;
  }

  get schoolDay(): 'before-ceremony' | 'after-ceremony' | undefined {
    const id = this.schoolEntranceId;
    if (id) return this.state.entranceCeremony === id ? 'after-ceremony' : 'before-ceremony';
    if (this.awaitingClubDay) return 'after-ceremony';
    if (this.currentStep?.eventId === HS_FLOW.firstNight) return 'after-ceremony';
  }

  private teacherName(id?: SchoolEntranceId): string {
    const high = id ? id === 'story.hs.entrance' : this.stage.id === 'high-school';
    return (high ? highSchoolTeacherName(this.lifeEvents.state) : undefined) ?? '担任の先生';
  }

  /** The teacher comes through the classroom door only after the player sits down. */
  get schoolTeacherPending(): SchoolEntranceId | undefined {
    const id = this.schoolEntranceId;
    if (id === 'story.jh.entrance' && this.state.entranceHomeroom !== id &&
      (!this.state.entranceSequence || this.state.entranceSequence.phase === 'teacher-entry')) return id;
  }

  get schoolEntranceTarget(): (MinimapTarget & { hint: string }) | undefined {
    const id = this.schoolEntranceId;
    if (!id || this.needsClassCheck) return;
    const { classroom, gym, seat, facilityId, classroomSeat, classmate } = SCHOOL_ENTRANCES[id];
    if (this.state.entranceCeremony === id) {
      // The high-school ceremony is a short movie that continues in the classroom: only ask to go back when away from it.
      // Junior-high day one: the player has not met Aoi yet, so keep the neutral wording until they know them.
      const who = id === 'story.hs.entrance' || this.knowsFriend('aoi') ? 'アオイ' : 'クラスメイト';
      return { id: facilityId, eventKey: classmate,
        hint: this.host?.areaId() === classroom ? `${who}に話しかけよう` : `教室に戻って、${who}と話そう` };
    }
    const sequence = this.state.entranceSequence;
    if (id === 'story.hs.entrance') {
      return { id: facilityId, areaIds: ['high-school-corridor-1f', classroom],
        hint: sequence ? '高校の入学式と最初のホームルーム' : '高校へ登校しよう' };
    }
    if (sequence?.school === id) {
      const hint = sequence.phase === 'to-gym' ? 'クラスのみんなと二列で体育館へ移動中'
        : sequence.phase === 'ceremony' ? '入学式に出席中' : `${this.teacherName(id)}の話を聞こう`;
      return { id: facilityId, eventKey: sequence.phase === 'teacher-entry' || sequence.phase === 'homeroom' ? classroomSeat : seat, hint };
    }
    if (this.state.entranceHomeroom !== id) {
      if (this.hasClassroomSeat(id)) return { id: facilityId, eventKey: classroomSeat, hint: '1年1組の教室で自分の席に座ろう' };
      return { id: facilityId, areaIds: [classroom], hint: '1年1組の教室でホームルームに出よう' };
    }
    const hint = this.schoolCeremonyInProgress ? '入学式に出席中'
      : this.host?.areaId() === gym ? '1年1組の席を調べて、入学式に出よう' : '1階の廊下から体育館へ行こう';
    return { id: facilityId, eventKey: seat, hint };
  }

  /** ミニマップに印を出す施設：お使いの残りと済んだ行き先、次の出来事の場所、節目の後は自宅。 */
  mapGoals(): MapGoals | undefined {
    const s = this.state;
    if (s.phase === 'errands') {
      return {
        pending: STORY_ERRANDS.filter(e => !s.errandsDone.includes(e.id)).map(e => e.facilityId),
        done: STORY_ERRANDS.filter(e => s.errandsDone.includes(e.id)).map(e => e.facilityId),
      };
    }
    if (s.phase === 'return-home') return { pending: [STORY_HOME_FACILITY], done: STORY_ERRANDS.map(e => e.facilityId) };
    if (this.awaitingClubDay) return { pending: [STORY_HOME_FACILITY], done: [] };
    if (s.phase === 'milestone') return { pending: [this.milestoneTarget.id], done: [] };
    const step = this.currentStep;
    if (this.picDaysStep && !(step?.eventId === HS_SNS_PROFILE_ID && !this.host?.hasFriendContact?.('aoi'))) return undefined;
    if (step?.trigger.kind === 'place' && step.trigger.place.facilityId) return { pending: [step.trigger.place.facilityId], done: [] };
    return undefined;
  }

  canUsePortal(portal: Readonly<PortalDef>): boolean {
    if (portal.id === 'neighbor-home-enter') return this.livesInNeighbor;
    return !(this.state.phase === 'meet-mother' && portal.id === STORY_HOME_EXIT_PORTAL) && !this.placeClosedLine(portal.id);
  }

  private placeClosedLine(portalId: string): string | undefined {
    if (portalId === 'school-enter' && ['meet-mother', 'errands', 'return-home'].includes(this.state.phase))
      return '入学式はまだ先だ。今日は外から通学路を確認しておこう。';
    const access = STORY_PLACE_ACCESS.find(item => item.portalId === portalId);
    if (!access) return;
    const s = this.state;
    // The post-school employment route uses the university save stage ID but starts at the office.
    if (portalId === 'office-enter' && this.experiences && this.stage.id === 'university' &&
        (s.phase === 'stage' || s.phase === 'milestone') && highSchoolRoute(this.lifeEvents.state) === 'employment') return;
    if ((s.phase === 'stage' || s.phase === 'milestone') && access.stageIds.includes(this.stage.id)) return;
    const index = s.phase === 'finished' ? STORY_STAGES.length : s.phase === 'stage' || s.phase === 'milestone' ? s.stageIndex : -1;
    const allowed = STORY_STAGES.flatMap((stage, i) => access.stageIds.includes(stage.id) ? [i] : []);
    return index > Math.max(...allowed) ? access.after ?? access.before : access.before;
  }

  save(): StorySave { return structuredClone(this.state); }

  recordPuzzlePermissions(choice: PuzzlePermissionChoice): void {
    const choices = this.state.choices;
    if (choice === 'deny' && choices[PUZZLE_PERMISSIONS_EVENT_ID] === 'allow' &&
        !choices[CONTACT_SPAM_EVENT_ID] && this.lifeEvents.state.experienced(CONTACT_SPAM_EVENT_ID)) {
      choices[CONTACT_SPAM_EVENT_ID] = CONTACT_SPAM_REVOKED;
    }
    choices[PUZZLE_PERMISSIONS_EVENT_ID] = choice;
  }

  get picDaysRecoveryStatus(): 'available' | 'submitted' | undefined {
    const choice = this.state.choices[PICDAYS_RECOVERY_EVENT_ID];
    if (choice === 'recover') return 'submitted';
    if (!choice && this.lifeEvents.state.experienced(PICDAYS_RECOVERY_EVENT_ID)) return 'available';
    return undefined;
  }

  requestPicDaysRecovery(): boolean {
    if (this.picDaysRecoveryStatus !== 'available') return false;
    this.state.choices[PICDAYS_RECOVERY_EVENT_ID] = 'recover';
    return true;
  }

  get picDaysActivityStatus(): Readonly<Record<PicDaysActivityAction, boolean>> | undefined {
    const choice = this.state.choices[UNIV_SECURITY.sharedPcAftermath];
    const life = this.lifeEvents.state;
    if (choice === 'fix') return { 'remove-post': true, 'sign-out': true };
    if (choice || !life.experienced(UNIV_SECURITY.sharedPcAftermath)) return undefined;
    return { 'remove-post': life.flag(PICDAYS_ACTIVITY_FLAGS['remove-post']), 'sign-out': life.flag(PICDAYS_ACTIVITY_FLAGS['sign-out']) };
  }

  resolvePicDaysActivity(action: PicDaysActivityAction): boolean {
    const status = this.picDaysActivityStatus;
    if (!status || status[action]) return false;
    const life = this.lifeEvents.state;
    life.apply([{ kind: 'flag', flag: PICDAYS_ACTIVITY_FLAGS[action] }]);
    if (PICDAYS_ACTIVITY_ACTIONS.every(action => life.flag(PICDAYS_ACTIVITY_FLAGS[action]))) {
      this.state.choices[UNIV_SECURITY.sharedPcAftermath] = 'fix';
    }
    return true;
  }

  /** 見た目に使う段階。中年・老後でも定年の出来事までは働いているので、杖をつかずスーツのまま。 */
  get lookStageId(): string {
    const id = this.stage.id;
    // 就職活動の面接の日は、スーツ（社会人の見た目）で出かける（2026-12-08 のテストプレイの指摘）。
    if (id === 'university' && this.currentStep?.eventId.startsWith(UNIV_INTERVIEW_PREFIX)) return 'work';
    if (id !== 'later' || this.state.phase === 'finished' || this.state.phase === 'milestone' ||
        this.state.stepsDone.includes('story.later.retire')) return id;
    return 'later-working';
  }

  status(): StoryStatus {
    const s = this.state;
    const name = this.experiences && this.stage.id === 'high-school' ? highSchoolYear(this.currentStep?.eventId, s) : this.stage.name;
    const stageTitle = `${name}（${s.stageIndex + 1}/${STORY_STAGES.length}）`;
    switch (s.phase) {
      case 'meet-mother': return { title: '序章', detail: '1階のお母さんに話しかけよう' };
      case 'errands': {
        const left = STORY_ERRANDS.filter(e => !s.errandsDone.includes(e.id));
        return { title: `今日の予定 ${s.errandsDone.length}/${STORY_ERRANDS.length}`, detail: `次：${left.map(e => e.place).join('・')}` };
      }
      case 'return-home': return { title: '今日の予定 完了', detail: s.bikeOrderReady
        ? 'スマホのウェブで「自転車」を検索してみよう' : '家に帰ってお母さんに話しかけよう' };
      case 'stage': {
        const step = this.currentStep;
        if (s.pendingHomeReturn) return { title: stageTitle, detail: '今日の予定を終えた。帰宅して次の知らせを待とう' };
        if (this.needsClassCheck) return { title: stageTitle, detail: '学校の玄関でクラス案内を確認しよう' };
        const entrance = this.schoolEntranceTarget;
        if (entrance) return { title: stageTitle, detail: entrance.hint };
        if (step?.eventId === 'story.jh.entrance') return { title: stageTitle, detail: '1年1組の教室へ行こう' };
        if (this.awaitingClubDay) return { title: stageTitle, detail: '入学式が終わった。自分で帰宅し、自室のベッドで休もう' };
        if (this.awaitingClubLesson) return { title: stageTitle, detail: '登校して、1年1組の自分の席に座ろう' };
        if (this.awaitingHighSchoolLesson) return { title: stageTitle, detail: '高校の1年1組へ行き、自分の席に座って授業を待とう' };
        if (step?.eventId === 'story.jh.club' && s.schoolOnboarding) return { title: stageTitle, detail: '放課後。1年1組の教室で、担任の先生の話を聞こう' };
        if (step?.eventId === JH_ADMISSIONS.application) return { title: stageTitle, detail: this.admissionPreparationTasks.length
          ? '志望先が決まったら担任に相談しよう' : '放課後、教室で担任の先生に話しかけよう' };
        if (this.experiences && step?.eventId === JH_ACCOUNT_ID && this.lifeEvents.state.experienced(JH_ACCOUNT_ID)) {
          const progress = this.host?.memoLinkProgress?.();
          return { title: stageTitle, detail: !progress?.installed ? 'スマホのストアでメモリンクを入手しよう'
            : !progress.signedIn ? 'メモリンクを開き、アカウントの初回設定をしよう'
              : 'メモリンクのフレンドマッチでハルと1回対戦しよう' };
        }
        const picDaysHint = this.picDaysTaskHint();
        if (picDaysHint) return { title: stageTitle, detail: picDaysHint };
        if (step?.eventId === HS_FLOW.firstNight) return { title: stageTitle, detail: '入学式が終わった。帰宅して自室のベッドで休もう' };
        if (step && HS_CAREER_RESULT_IDS.includes(step.eventId)) return { title: stageTitle,
          detail: '結果のメールを開くか、自宅でお母さんに話して結果を確認しよう' };
        if (step?.eventId === 'story.hs.trip') return { title: stageTitle, detail: '修学旅行：隣町の駅に集合しよう' };
        const detail = step?.trigger.kind === 'place' ? step.trigger.place.goal ?? `次の出来事：${step.trigger.place.name}へ行こう`
          : step ? anywhereDetail(step, s.stepElapsed) : '自由に過ごそう';
        const hint = this.experiences && step && (this.branchHint(step.eventId) ?? univStepHint(step) ??
          WORK_STEP_HINTS[step.eventId] ?? experienceHint(step.eventId));
        return { title: stageTitle, detail: hint || this.highSchoolInteractionTarget?.hint || detail };
      }
      case 'milestone': return { title: stageTitle, detail: this.milestoneDetail };
      case 'finished': return { title: 'おしまい', detail: '町を自由に歩ける' };
    }
  }

  /**
   * これまでの選択で、行き先や相手が変わる出来事の目標文。
   * 転職した人の職場は会社ビル3階、一人暮らしを選んだ人の家は隣町のアパート（life-changes.ts の配置）。
   */
  private branchHint(id: string): string | undefined {
    const life = this.lifeEvents.state;
    const chose = (eventId: string, choiceId: string) => this.state.choices[eventId] === choiceId || life.chose(eventId, choiceId);
    const moved = chose('story.work.job-offer', 'move');
    const home = ['alone', 'move-for-school', 'move-for-work'].some(choice => chose('story.univ.living', choice)) ? '隣町のアパート' : '実家';
    switch (id) {
      case 'story.work.usb':
        return life.experienced('story.work.usb.pickup')
          ? '拾ったUSBメモリをどうするか決めよう。会社ビル2階の、エレベーターを出て正面にある自分の席のPCか、右上の情報システムの担当者のところで決められる'
          : undefined;
      case 'story.work.next-team': return moved
        ? '1階ロビー中央のエレベーターで会社ビル3階に上がり、エレベーターを出て正面にいる新しい職場の上司と、3か月の面談をしよう'
        : `${WORK_FLOOR2.mentor}と、3か月の面談をしよう`;
      case 'story.later.promotion': return moved
        ? '会社ビル3階の今の職場で、中央にいる後輩に話しかけ、次の仕事を考えよう'
        : `${WORK_FLOOR2.junior}に話しかけ、次の仕事を考えよう`;
      case 'story.later.retire': return moved
        ? '会社ビル3階の今の職場で、中央にいる後輩に話しかけ、仕事を引き継ごう'
        : `${WORK_FLOOR2.junior}に話しかけ、仕事を引き継ごう`;
      case 'story.later.child-game': return `${home}で、子どもに話しかけよう`;
      case 'story.later.nephew-game': return `${home}で、遊びに来た姉に話しかけよう`;
      case 'story.later.partner-time': return `${home}で、アオイに話しかけよう`;
      case 'story.later.grandchild': return `${home}で、遊びに来た孫に話しかけよう`;
    }
  }

  knowsFriend(id: StoryFriendId): boolean {
    return previouslyMetFriend(id, this.state, this.lifeEvents.state) || this.friendContactKnown(id);
  }

  private friendContactKnown(id: StoryFriendId): boolean {
    return this.lifeEvents.state.experienced(FRIEND_INTRODUCTIONS[id].eventId) || this.host?.hasFriendContact?.(id) === true;
  }

  private introduceFriend(interaction: StoryInteraction, id: StoryFriendId, known: boolean): DialogReply | undefined {
    if (this.stage.id === 'junior-high' && id === 'aoi' &&
        interaction.areaId !== juniorHighClassroom(this.juniorHighGrade).areaIds[0]) return;
    if (this.friendContactKnown(id) || !friendMayIntroduce(interaction, this.state, this.stage.id) ||
        !this.host?.exchangeFriendContact?.(id)) return;
    const friend = FRIEND_INTRODUCTIONS[id];
    const life = this.lifeEvents.state;
    life.record(friend.eventId, null);
    if (!known) life.apply([{ kind: 'relationship', personId: friend.personId, gain: 'small',
      reason: id === 'haru' ? 'ハルと連絡先を交換した' : `${friend.name}と自己紹介した` }]);
    // Haru is a childhood friend; only the prologue follows the phone gift.
    const contact = id === 'haru' && (this.state.phase === 'errands' || this.state.phase === 'return-home')
      ? FRIEND_INTRODUCTIONS.haru.newPhoneContact : friend.contact;
    return dialogReply(friend.name, [
      ...(known ? [] : [friend.greeting]), contact, systemLine(`${friend.name}をトークの連絡先に追加しました。`),
    ]);
  }

  onMapEvent(e: MapEvent): DialogReply | void {
    if (e.type !== 'interact') return this.handleMapEvent(e);
    if (this.state.pendingHomeReturn) return { speaker: STORY_SELF_NAME, lines: ['今日の予定は終わった。帰宅して、次の知らせを待とう。'] };
    if (this.state.entranceSequence) return { speaker: this.teacherName(this.state.entranceSequence.school), lines: ['今はクラスのみんなと一緒に行動しましょう。'] };
    const id = friendAtInteraction(e);
    if (!id || this.friendContactKnown(id)) return this.handleMapEvent(e);
    const known = this.knowsFriend(id);
    const parkErrand = id === 'haru' && this.state.phase === 'errands' && !this.state.errandsDone.includes('park');
    const response = this.handleMapEvent(e);
    const introduction = this.introduceFriend(e, id, known);
    if (!introduction) return response;
    this.host?.saveProgress?.();
    if (!response || parkErrand) return introduction;
    const lines = [...introduction.lines, ...response.lines];
    const sources = [
      ...(introduction.sources ?? introduction.lines.map(() => undefined)),
      ...response.lines.map((_, i) => response.sources?.[i] ??
        (response.speaker && response.speaker !== introduction.speaker ? { voice: 'character' as const, speaker: response.speaker } : undefined)),
    ];
    return { speaker: introduction.speaker, lines, sources };
  }

  private handleMapEvent(e: MapEvent): DialogReply | void {
    const s = this.state;
    if (e.type === 'portal-blocked' && e.portalId === STORY_HOME_EXIT_PORTAL && s.phase === 'meet-mother') {
      return { speaker: STORY_MOTHER_NAME, lines: ['ちょっと待って！ 出かける前に、こっちに来て。'] };
    }
    if (e.type === 'portal-blocked' && e.portalId === 'neighbor-home-enter') {
      return { speaker: STORY_SELF_NAME, lines: ['まだこの部屋には住んでいない。'] };
    }
    if (e.type === 'portal-blocked' && e.portalId === 'school-enter' && s.phase === 'errands') {
      const route = STORY_ERRANDS.find(item => item.id === 'school')!;
      if (!s.errandsDone.includes(route.id)) {
        this.completeErrand(route);
        return { speaker: route.speaker, lines: [...route.lines] };
      }
    }
    if (e.type === 'portal-blocked') {
      const line = this.placeClosedLine(e.portalId);
      if (line) return { speaker: STORY_SELF_NAME, lines: [line] };
    }
    if (e.type !== 'interact') return;
    const graduationAtSchool = this.stage.id === 'junior-high' && e.eventKey === 'school.high.teacher' &&
      STORY_PLACES.highSchool.areaIds.some(id => id === e.areaId);
    if (s.phase === 'milestone' && (e.eventKey === STORY_BED_KEY ||
        (this.livesInNeighbor && e.eventKey === NEIGHBOR_HOME_BED_KEY) || graduationAtSchool)) {
      const begun = this.lifeEvents.begin(STORY_ADVANCE_EVENT, { areaId: e.areaId });
      if (begun) { this.inProgress = STORY_ADVANCE_EVENT; return begun; }
      return;
    }
    const firstDay = this.handleSchoolFirstDay(e);
    if (firstDay) return firstDay;
    if (this.experiences && this.stage.id === 'junior-high' && this.juniorHighGrade > 1 &&
        e.areaId === juniorHighClassroom(this.juniorHighGrade).areaIds[0] && e.eventKey === 'school.classroom.seat') {
      return { speaker: STORY_SELF_NAME, lines: [`${this.juniorHighGrade}年1組の自分の席に座った。`], seat: true };
    }
    if (this.awaitingClubDay) {
      if (e.eventKey === STORY_BED_KEY && e.areaId === STORY_BEDROOM.areaId) {
        s.clubDayReady = true;
        this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', title: '入学式の翌朝' } },
          { speaker: STORY_SELF_NAME, lines: ['今日から授業が始まる。学校へ行って、1年1組の自分の席に座ろう。'] });
        return { speaker: STORY_SELF_NAME, lines: ['入学式の一日が終わった。今日はゆっくり休もう。'] };
      }
      // Dismissal ends the school's events for today, including optional lessons.
      if (e.eventKey === 'school.teacher') {
        return { speaker: this.teacherName('story.jh.entrance'), lines: ['今日はもう解散です。気をつけて帰ってくださいね。'] };
      }
      if (STORY_PLACES.juniorHigh.areaIds.some(area => area === e.areaId)) return;
    }
    if (this.awaitingClubLesson && !this.lifeEvents.pending) {
      const school = SCHOOL_ENTRANCES['story.jh.entrance'];
      if (e.areaId === school.classroom && e.eventKey === school.classroomSeat) {
        // The saved flag is set first so a reload during the film never replays it or blocks the club.
        s.clubLessonDone = true;
        this.host?.saveProgress?.();
        this.queue.push({ speaker: '', lines: [], presentation: { kind: 'cutscene', scene: 'class-lesson' } },
          { speaker: '', lines: [], presentation: { kind: 'time', title: '放課後', detail: '授業が終わり、帰りの前に担任の先生が話し始めた' } });
        return { speaker: STORY_SELF_NAME, lines: ['1年1組の自分の席に座った。まもなく一時間目の授業が始まる。'], seat: true };
      }
      if (e.eventKey === 'school.teacher') {
        return { speaker: this.teacherName('story.jh.entrance'), lines: ['これから授業を始めるよ。自分の席に座って待っていてね。'] };
      }
    }
    if (this.awaitingHighSchoolLesson && !this.lifeEvents.pending) {
      const school = SCHOOL_ENTRANCES['story.hs.entrance'];
      if (e.areaId === school.classroom && e.eventKey === school.classroomSeat) {
        // 保存を先にするので、映像の途中で読み込み直しても繰り返さず、担任の課題も止まらない。
        s.highSchoolLessonSeated = true;
        this.host?.saveProgress?.();
        this.queue.push({ speaker: '', lines: [], presentation: { kind: 'cutscene', scene: 'high-school-lesson' } });
        return { speaker: STORY_SELF_NAME, lines: ['1年1組の自分の席に座った。まもなく授業が始まる。'], seat: true };
      }
      if (e.eventKey === 'school.high.teacher') {
        return { speaker: this.teacherName(), lines: ['授業を始めるよ。自分の席に座って待っていてね。'] };
      }
    }
    if (this.currentStep?.eventId === HS_FLOW.firstNight && e.areaId.startsWith('high-school')) {
      return { speaker: e.eventKey === 'school.high.teacher' ? this.teacherName() : STORY_SELF_NAME,
        lines: ['今日はこれで解散。家に帰って明日の持ち物を確かめ、ゆっくり休もう。'] };
    }
    if (this.experiences && s.phase === 'stage' && !this.lifeEvents.pending) {
      const entry = findExperienceScene(STORY_EXPERIENCES.scenes, this.experiencePosition, this.lifeEvents.state, e);
      if (entry && this.picDaysStep && entry.mode === 'required') {
        const id = entry.scene.event.id;
        if (id === HS_SNS_PROFILE_ID) {
          // A legacy save can remember the friendship but lack the phone's contact.
          // Restore it only at the actual in-person interaction.
          if (this.lifeEvents.state.experienced(FRIEND_INTRODUCTIONS.aoi.eventId) && !this.host?.hasFriendContact?.('aoi')) {
            if (this.host?.exchangeFriendContact?.('aoi')) this.host.saveProgress?.();
          }
          return { speaker: 'アオイ', lines: ['PicDaysの準備、進んでる？ アカウントとプロフィールができたら、「友達」から私を探してフォローしてね。アカウント名も教えてくれるとうれしいな。'] };
        }
        if (id === HS_FESTIVAL_PHOTO_ID) return { speaker: 'アオイ', lines: ['文化祭、楽しかったね！ 来られなかった子にもPicDaysで写真を見せたいな。'] };
        if (id === HS_PHOTO_FOLLOWUP_ID) return { speaker: this.teacherName(), lines: ['気になるメッセージがあったら、PicDaysで内容を確認してから相談してね。'] };
      }
      if (entry) return this.beginRegisteredScene(entry, e.areaId, e.interactionId);
    }
    const stepId = this.currentStep?.eventId;
    if ((stepId === JH_ADMISSIONS.exam || stepId === JH_ADMISSIONS.retryExam) &&
        e.areaId === STORY_PLACES.highSchool.areaIds[0] && this.host?.hasMapInteraction?.(e.areaId, e.eventKey, 'npc')) {
      return { speaker: '試験会場', lines: [...JH_EXAM_WAITING_LINES] };
    }
    const entrance = this.schoolEntranceId;
    if (e.eventKey === 'school.teacher' && this.currentStep?.eventId === 'story.jh.club' && s.schoolOnboarding && s.clubDayReady && s.clubLessonDone && !this.lifeEvents.pending) {
      const begun = this.lifeEvents.begin('story.jh.club', { areaId: e.areaId });
      if (begun) {
        this.inProgress = 'story.jh.club';
        return begun;
      }
    }
    if (e.eventKey === STORY_MOTHER_KEY) return this.talkToMother(e.areaId);
    if ((s.phase === 'stage' || s.phase === 'milestone') && !this.inProgress) {
      const birthday = this.experiences && availableJuniorHighBirthday(s, this.stage.id, this.lifeEvents.state, e.areaId, e.eventKey, this.juniorHighGrade);
      if (birthday) {
        const begun = this.lifeEvents.begin(birthday, e);
        if (begun) { this.inProgress = birthday; this.preparationInProgress = true; return begun; }
      }
      const highSchoolFirstDay = this.experiences && this.stage.id === 'high-school' && !s.stepsDone.includes(HS_FLOW.firstNight);
      const optional = highSchoolFirstDay ? undefined
        : availableOptionalEvent(this.stage.id, e.areaId, e.eventKey, s.choices, highSchoolRoute(this.lifeEvents.state), this.juniorHighGrade);
      if (this.experiences && optional?.event.id === 'story.optional.jh.lunch' &&
          s.phase === 'stage' && !s.stepsDone.includes('story.jh.entrance')) return;
      if (optional && !(entrance && optional.areaId === SCHOOL_ENTRANCES[entrance].classroom) &&
          (!this.experiences || !STORY_EXPERIENCES.scenes.some(entry => entry.scene.event.id === optional.event.id))) {
        const begun = this.lifeEvents.begin(optional.event.id, { areaId: e.areaId, interactionId: e.interactionId,
          speaker: highSchoolEventSpeaker(this.stage.id, optional.event, this.lifeEvents.state) });
        if (begun) {
          this.inProgress = optional.event.id;
          this.presentEventCutscene(this.inProgress);
          return begun;
        }
      }
    }
    // 歓迎会：会社で同期に声をかけると、終業後の場面を挟んで駅前の居酒屋へ移る。
    if (e.eventKey === 'story.work.welcome-guide' && this.currentStep?.eventId === 'story.work.welcome') {
      this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', title: '終業後', detail: '部署のみんなで駅前の居酒屋へ' },
        after: () => { this.host?.warp(NEIGHBOR_IZAKAYA_START); } },
      // 入学式と同じように、店に着いてから座敷へ案内されるまでを順に見せる。
      { speaker: '店員さん', lines: ['いらっしゃいませ！ 歓迎会でご予約の皆さまですね。', 'お連れさまは、もう奥の座敷におそろいです。靴を脱いでお上がりください！'] },
      { speaker: '同期', lines: ['みんなもう座ってるみたい。奥の座敷に行こう！'] });
      return { speaker: '同期', lines: ['お疲れさま！ 今日は新人の歓迎会だよ。', 'みんな先に行ってるから、一緒に駅前の居酒屋に行こう。'] };
    }
    // Ordinary park conversation is selected by NpcDialogue, including repeated interactions.
    if (s.phase !== 'errands') return;
    const errand = STORY_ERRANDS.find(item => item.eventKey === e.eventKey && !s.errandsDone.includes(item.id));
    if (!errand) return;
    // A purchase errand goes through the clerk's shop screen; it is done once the item is in the bag (see tick).
    // Without enough money the clerk hands it over in conversation, so the errand cannot get stuck.
    if (errand.buy && this.host) {
      if (this.host.money() >= (errandPrice(errand) ?? Infinity)) return;
      return { speaker: STORY_SELF_NAME, lines: ['ノート代が足りない。家に帰ってお母さんに相談しよう。'] };
    }
    const item = errand.buy?.itemId ?? errand.item;
    if (item && this.host && this.host.itemCount(item) === 0 && !this.host.addItem(item)) {
      return { speaker: STORY_SELF_NAME, lines: ['受け取れなかった。持ち物を確認しよう。'] };
    }
    if (item === 'transit-ic-card') this.queue.push({ speaker: '', lines: [systemLine('交通系ICカードを手に入れた！')], presentation: { kind: 'ic' } });
    this.completeErrand(errand);
    return { speaker: errand.speaker, lines: [...errand.lines] };
  }

  private handleSchoolFirstDay(e: Extract<MapEvent, { type: 'interact' }>): DialogReply | undefined {
    const s = this.state;
    const guide = this.schoolClassListTarget;
    if (guide && e.eventKey === guide.eventKey) {
      if (guide.id === 'school') s.classConfirmed = true;
      else s.highSchoolClassConfirmed = true;
      return { speaker: STORY_SELF_NAME, lines: ['クラス案内に自分の名前があった！', '1年1組。昇降口の左側の廊下から教室へ向かおう。'] };
    }
    const entrance = this.schoolEntranceId;
    if (!entrance || this.schoolCeremonyInProgress || this.lifeEvents.pending) return;
    const school = SCHOOL_ENTRANCES[entrance];
    const modern = this.hasClassroomSeat(entrance);
    if (entrance === 'story.hs.entrance' && s.entranceCeremony !== entrance) {
      if (this.highSchoolArrivalArea(e.areaId)) {
        this.queueSchoolSequence(entrance, 'high-school-movie');
        return { speaker: STORY_SELF_NAME, lines: ['高校生活の始まりだ。'] };
      }
      return;
    }
    if (entrance === 'story.jh.entrance' && e.areaId === school.classroom && modern && e.eventKey === school.classroomSeat && s.entranceHomeroom !== entrance) {
      if (guide) return { speaker: STORY_SELF_NAME, lines: ['昇降口のクラス案内で、自分のクラスを確認しよう。'] };
      this.queueSchoolSequence(entrance, 'teacher-entry');
      return { speaker: STORY_SELF_NAME, lines: ['自分の席に座った。教室の前の扉が開く音がした。'], seat: true };
    }
    if (entrance === 'story.jh.entrance' && e.areaId === school.gym && e.eventKey === school.seat && s.entranceHomeroom === entrance &&
        s.entranceCeremony !== entrance && this.lifeEvents.meetsConditions(entrance)) {
      if (modern) {
        // Game.action seats the player after this reply; restore the phase on the next tick.
        s.entranceSequence = { school: entrance, phase: 'ceremony' };
        this.schoolSequenceQueued = false;
        return { speaker: STORY_SELF_NAME, lines: ['1年1組の席に座った。まもなく入学式が始まる。'], seat: true };
      }
      this.schoolCeremonyInProgress = true;
      this.queue.push({ speaker: '校長先生', lines: school.address },
      { speaker: this.teacherName(entrance), lines: [school.dismissal],
        after: () => {
          this.schoolCeremonyInProgress = false;
          this.finishSchoolEntrance(entrance, e);
        } });
      return { speaker: STORY_SELF_NAME, lines: ['1年1組の席に座った。まもなく入学式が始まる。'], seat: true };
    }
    if (e.areaId === school.classroom && e.eventKey === school.classmate && s.entranceCeremony === entrance) {
      if (entrance === 'story.jh.entrance') {
        // The modern classroom dismissal uses the same overnight gate as the old gym route.
        s.schoolOnboarding = true;
        delete s.clubDayReady;
        delete s.clubLessonDone;
      }
      this.finishSchoolEntrance(entrance, e);
      return { speaker: 'アオイ', lines: [...school.afterCeremony] };
    }
  }

  private highSchoolArrivalArea(areaId: string): boolean {
    const school = SCHOOL_ENTRANCES['story.hs.entrance'];
    return areaId === 'high-school-corridor-1f' || areaId === school.classroom || areaId === school.gym;
  }

  /** High school uses a short movie instead of repeating junior high's walkable ceremony.
   * Older in-progress high-school checkpoints also enter this path. */
  private queueHighSchoolEntrance(phase: SchoolEntrancePhase): void {
    const id = 'story.hs.entrance';
    const school = SCHOOL_ENTRANCES[id];
    const welcome = phase === 'high-school-welcome';
    this.state.entranceSequence = { school: id, phase: welcome ? 'high-school-welcome' : 'high-school-movie' };
    this.schoolSequenceQueued = true;
    if (!welcome) {
      this.host?.saveProgress?.();
      this.queue.push({ speaker: '', lines: [], presentation: { kind: 'cutscene', scene: 'entrance-ceremony' },
        after: () => this.queueHighSchoolEntrance('high-school-welcome') });
      return;
    }
    if (!this.host?.seatAt?.(school.classroom, school.classroomSeat) && this.host?.areaId() !== school.classroom) {
      this.host?.warp({ areaId: school.classroom, x: SCHOOL_CLASSROOM.frontDoor.x,
        y: SCHOOL_CLASSROOM.frontDoor.y - 2, facing: 'up' });
    }
    this.state.highSchoolClassConfirmed = true;
    let greeting: readonly DialogLine[] = [];
    if (this.highSchoolFirstClassroomStep) {
      const signal = { type: 'interact' as const, areaId: school.classroom, eventKey: school.classroomSeat, interactionId: school.classroomSeat };
      const entry = findExperienceScene(STORY_EXPERIENCES.scenes, this.experiencePosition, this.lifeEvents.state, signal);
      const reply = entry && this.beginRegisteredScene(entry, school.classroom, school.classroomSeat);
      greeting = reply?.lines ?? [];
    }
    this.host?.saveProgress?.();
    this.queue.push({ speaker: this.teacherName(id), lines: [...greeting,
      '入学おめでとうございます。今日からこのクラスの担任です。',
      '明日の時間割と持ち物を確認しておいてください。今日は同じクラスの人とも話してみましょう。'],
      after: () => {
        this.state.entranceHomeroom = id;
        this.state.entranceCeremony = id;
        delete this.state.entranceSequence;
        this.schoolSequenceQueued = false;
        this.host?.saveProgress?.();
      } });
  }

  /** Each checkpoint is saved before playback. Reloading replays only this short portion. */
  private queueSchoolSequence(id: SchoolEntranceId, phase: SchoolEntrancePhase): void {
    if (id === 'story.hs.entrance') { this.queueHighSchoolEntrance(phase); return; }
    const school = SCHOOL_ENTRANCES[id];
    this.state.entranceSequence = { school: id, phase };
    this.schoolSequenceQueued = true;
    if (phase === 'teacher-entry') {
      this.queue.push({ speaker: '', lines: [], presentation: { kind: 'school', school: id, phase },
        after: () => this.queueSchoolSequence(id, 'homeroom') });
    } else if (phase === 'homeroom') {
      this.host?.seatAt?.(school.classroom, school.classroomSeat);
      this.queue.push({ speaker: this.teacherName(id), lines: school.homeroom, after: () => {
        this.state.entranceHomeroom = id;
        this.queueSchoolSequence(id, 'to-gym');
      } });
    } else if (phase === 'to-gym') {
      this.state.entranceHomeroom = id;
      this.queue.push({ speaker: '', lines: [], presentation: { kind: 'school', school: id, phase },
        after: () => this.queueSchoolSequence(id, 'ceremony') });
    } else {
      this.state.entranceHomeroom = id;
      this.schoolCeremonyInProgress = true;
      this.host?.seatAt?.(school.gym, school.seat);
      this.queue.push({ speaker: '校長先生', lines: school.address },
        { speaker: this.teacherName(id), lines: ['式はこれでおしまいです。教室へ戻って、同じクラスの人と話してみましょう。'], after: () => {
          this.schoolCeremonyInProgress = false;
          this.state.entranceCeremony = id;
          delete this.state.entranceSequence;
          this.schoolSequenceQueued = false;
          this.host?.saveProgress?.();
        } });
    }
  }

  private finishSchoolEntrance(entrance: SchoolEntranceId, e: Extract<MapEvent, { type: 'interact' }>): void {
    this.lifeEvents.begin(entrance, { areaId: e.areaId, interactionId: e.interactionId });
    this.finishStep(entrance);
  }

  private completeErrand(errand: StoryErrand): void {
    const s = this.state;
    if (s.errandsDone.includes(errand.id)) return;
    s.errandsDone.push(errand.id);
    if (s.errandsDone.length === STORY_ERRANDS.length) {
      s.phase = 'return-home';
      this.queue.push({ speaker: STORY_SELF_NAME, lines: ['今日の予定は全部終わった！ 家に帰ろう。'] });
    }
  }

  /** The purchase errand whose item has reached the bag (bought on the shop screen). */
  private boughtErrand(): StoryErrand | undefined {
    const s = this.state;
    if (s.phase !== 'errands') return undefined;
    return STORY_ERRANDS.find(e => e.buy && !s.errandsDone.includes(e.id) && this.host!.itemCount(e.buy.itemId) > 0);
  }

  private talkToMother(areaId: string): DialogReply | void {
    const s = this.state;
    if (s.phase === 'meet-mother') {
      s.phase = 'errands';
      this.host?.setPhoneOwned(true);
      this.host?.changeMoney(STORY_ERRAND_ALLOWANCE_YEN);
      const greeting = [
        `おはよう、${PLAYER_NAME_TOKEN}。入学式までもうすぐだね。`,
        'はい、これ。入学のお祝いにスマホを用意したよ。',
        systemLine('スマホを手に入れた！ Pキー、または右上の「スマホ」から開けます。'),
        '今日は入学の準備をしておこうか。',
      ];
      const lines = [
        ...greeting,
        ...STORY_ERRANDS.map(e => e.id === 'school' ? '入学前に通学路を確認するのもいいね。学校の正門まで歩いてみよう。' : e.id === 'park' ? `${e.place}のも楽しそうね。近所の子が遊びに来てるかもしれないよ。` : e.id === 'station' ? `これから電車で出かけることも増えるし、${e.place}のもいいね。` : `${e.place}、お願いできる？`),
        '買い物のお金も渡しておくね。',
        '気をつけていってらっしゃい。終わったら帰ってきてね。',
        systemLine(`おつかいのお金を${STORY_ERRAND_ALLOWANCE_YEN}円受け取りました。`),
      ];
      const dialogue = dialogReply(STORY_MOTHER_NAME, lines);
      this.errandIntroduction = { lines: dialogue.lines, firstTaskLine: greeting.length, shown: 0 };
      return dialogue;
    }
    if (s.phase === 'errands') {
      const left = STORY_ERRANDS.filter(e => !s.errandsDone.includes(e.id));
      const notebook = left.find(e => e.buy);
      const shortage = notebook && this.host ? Math.max(0, (errandPrice(notebook) ?? 0) - this.host.money()) : 0;
      if (shortage > 0) { this.host?.changeMoney(shortage); return { speaker: STORY_MOTHER_NAME, lines: [`ノート代が足りなかったんだね。足りない${shortage}円を渡しておくよ。`] }; }
      return { speaker: STORY_MOTHER_NAME, lines: [`あとは ${left.map(e => e.place).join('、')} だよ。いってらっしゃい！`] };
    }
    if (s.phase === 'return-home' && !s.bikeChoice) {
      if (this.host?.useWebShopping) {
        s.bikeOrderReady = true;
        // お使いで頼んだノートを、母親が受け取って確かめる（「頼まれたのに回収されない」の指摘）。
        const notebook = (this.host.itemCount('notebook') ?? 0) > 0
          ? ['ノート、ちゃんと買ってきてくれたね。ありがとう！ 入学したら授業で使ってね。'] : [];
        return { speaker: STORY_MOTHER_NAME, lines: [
          'おかえり！ 入学の準備はできた？',
          ...notebook,
          '通学用の自転車も、スマホで選んでみよう。',
          `購入予算は${STORY_BIKE.budgetYen.toLocaleString('ja-JP')}円。スマホのウェブで「自転車」と検索して、いくつかのお店を見比べてみたら？`,
          '安いからってすぐに決めずに、お店の名前でも検索して、口コミや評判もよく調べてから買ってね。',
          '「自転車 価格比較」でも調べられるよ。口コミの点数だけじゃなく、会社の情報や商品の説明、支払い条件もしっかり確かめてね。',
        ] };
      }
      const begun = this.lifeEvents.begin(STORY_BIKE.eventId, { areaId });
      if (begun) return begun;
    }
  }

  /** 注文確定から既存の出来事・評価・入手処理へつなぐ。未解放・予算超過・二重注文は受け付けない。 */
  purchaseBicycle(choiceId: string): boolean {
    const offer = BICYCLE_WEB_OFFERS.find(item => item.choiceId === choiceId);
    if (!this.host || !this.canOrderBicycle || !offer || offer.priceYen > STORY_BIKE.budgetYen || this.lifeEvents.pending) return false;
    const change = offer.fulfillment !== 'delivered' ? 0 : STORY_BIKE.budgetYen - offer.priceYen;
    if (!Number.isSafeInteger(this.host.money() + change)) return false;
    if (!this.lifeEvents.begin(STORY_BIKE.eventId, { areaId: this.host.areaId() })) return false;
    const outcome = this.lifeEvents.choose(choiceId);
    if (!outcome) { this.lifeEvents.cancel(); return false; }
    this.onLifeOutcome(outcome);
    return true;
  }

  /** 人生イベントの選択が確定したとき（LifeEventPanel の onResolved から呼ぶ）。 */
  onLifeOutcome(outcome: LifeEventOutcome): void {
    const s = this.state;
    const id = outcome.event.id;
    if (outcome.deferred) { this.inProgress = null; this.preparationInProgress = false; return; }
    if (id === STORY_BIKE.eventId && s.phase === 'return-home' && !s.bikeChoice) {
      s.bikeChoice = outcome.choice.id;
      s.choices[id] = outcome.choice.id;
      const offer = BICYCLE_WEB_OFFERS.find(item => item.choiceId === outcome.choice.id);
      const damaged = offer !== undefined && offer.fulfillment !== 'delivered';
      // Budget in, price out. After non-delivery, the family uses the remaining budget for a replacement.
      // The old non-web fallback for over-budget choices still buys the original fair model.
      const paid = offer && offer.priceYen <= STORY_BIKE.budgetYen ? offer.priceYen : STORY_BIKE.fairPriceYen;
      this.host?.changeMoney(damaged ? 0 : STORY_BIKE.budgetYen - paid);
      this.queueBicycleDelivery(outcome.choice.id,
        outcome.replayed ? undefined : securityReport(outcome.event, outcome.choice as StoryChoiceDef));
      return;
    }
    if (id === STORY_ADVANCE_EVENT) {
      if (this.inProgress === id) this.inProgress = null;
      if (s.phase === 'milestone' && outcome.choice.id === STORY_ADVANCE_GO) this.advance();
      return;
    }
    if (id !== this.inProgress) return;
    if (this.experiences && id === WORK_USB_ID && this.host?.experienceAssets) finishWorkUsbHandoff(this.host.experienceAssets, outcome);
    s.choices[id] = outcome.choice.id;
    const report = outcome.replayed ? undefined : securityReport(outcome.event, outcome.choice as StoryChoiceDef);
    if (report) this.queue.push({ speaker: '', lines: [], presentation: { kind: 'security', report } });
    const cardResponse = this.experiences && id === UNIV_SECURITY.cardFraud;
    const refund = cardResponse && outcome.choice.id === 'call'
      ? Math.min(s.univCardDebitYen ?? UNIV_CARD_REFUND_YEN, UNIV_CARD_REFUND_YEN) : undefined;
    const money = refund ?? (outcome.choice as StoryChoiceDef).score?.moneyYen;
    if (!outcome.replayed) {
      const applied = money ? this.addMoney(money) : 0;
      if (this.experiences && id === UNIV_SECURITY.phishing && outcome.choice.id === 'link') {
        s.univCardDebitYen = Math.abs(applied);
      }
      // 手元より多い額は失えない。結果の文に書いた額との違いを、その場で説明する。
      if (money !== undefined && money < 0 && applied > money) {
        this.queue.push({ speaker: STORY_SELF_NAME, lines: [applied === 0
          ? '（手元にお金が残っていなかったので、実際に出ていくお金は無かった。それでも、起きた出来事の記録は人生に残る。）'
          : `（手元にあった${(-applied).toLocaleString('ja-JP')}円を失った。それ以上のお金は手元に無かった。）`] });
      }
      if (refund !== undefined) this.queue.push({ speaker: STORY_SELF_NAME, lines: [univCardRefundLine(applied)] });
    }
    if (cardResponse) delete s.univCardDebitYen;
    const preparation = this.preparationInProgress;
    this.preparationInProgress = false;
    if (preparation || isOptionalEvent(id)) { this.inProgress = null; return; }
    this.finishStep(id);
    if (id === JH_ADMISSIONS.schoolLife && !outcome.replayed) {
      s.pendingJuniorHighPromotion = true;
      this.host?.saveProgress?.();
    }
    const recap = HS_CLUB_RECAPS[id];
    if (recap && !outcome.replayed) {
      this.queue.push({ speaker: STORY_SELF_NAME, lines: ['練習から本番まで、部の仲間と過ごした時間を振り返った。'] },
        { speaker: '', lines: [], presentation: { kind: 'cutscene', scene: recap } });
    }
    const afterCard = DAY_CARDS[id]?.after;
    if (afterCard && !outcome.replayed) {
      this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', title: afterCard.title, detail: afterCard.detail } });
      if (afterCard.lines?.length) this.queue.push({ speaker: STORY_SELF_NAME, lines: afterCard.lines });
    }
    if (isHomeReturnEvent(id) && !outcome.replayed) {
      if (id !== 'story.hs.career-alternate' || outcome.choice.id.startsWith('apply-')) {
        s.pendingHomeReturn = id;
        this.queueHomeReturn(id);
      }
    }
    // 一人暮らしを選んだら、引っ越しの日の札で暗転してから隣町のアパートへ移る（いきなり移らない）。
    if (id === 'story.univ.living' && this.livesInNeighbor) {
      s.pendingNeighborMove = true;
      this.queueNeighborMove();
    }
  }

  /** 引っ越しの日の札を閉じてから隣町のアパートへ移る。保存を挟んでも未完了の引っ越しを再開する。 */
  private queueNeighborMove(): void {
    this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', title: '引っ越しの日', detail: '荷物をまとめ、隣町のアパートでの一人暮らしが始まる' },
      after: () => {
        if (this.host?.warp(NEIGHBOR_HOME_START)) {
          delete this.state.pendingNeighborMove;
          this.host.saveProgress?.();
        }
      } });
  }


  /** 日付の演出を閉じてから玄関へ帰る。保存を挟んでも未完了の帰宅を再開する。 */
  private queueHomeReturn(id: HomeReturnEvent): void {
    const trip = id === 'story.hs.trip';
    this.queue.push({
      speaker: '', lines: [],
      presentation: trip
        ? { kind: 'time', title: '旅行3日目・帰宅', detail: '2泊3日の修学旅行を終え、自宅に帰ってきた' }
        : { kind: 'time', title: '数日後', detail: id === 'story.hs.career-alternate'
          ? '申込書の確認が終わり、自宅に受け入れの通知が届いた'
          : id.startsWith(UNIV_INTERVIEW_PREFIX)
          ? '面接を終えて帰宅し、数日が経った。応募先から選考結果のメールが届く日を迎えた'
          : id === HS_CAREER_EXAM_ID || id === HS_CAREER_RETRY_EXAM_ID
          ? '帰宅して数日が経ち、応募先から選考結果が届く日を迎えた'
          : '帰宅して数日が経ち、合格発表の日を迎えた。結果はスマホに届く' },
      after: () => {
        // 大学の面接のあとは、一人暮らしなら隣町の部屋へ帰る。
        if (this.host?.warp(id.startsWith(UNIV_INTERVIEW_PREFIX) ? this.homePoint : INTERIOR_ENTRIES.home)) {
          delete this.state.pendingHomeReturn;
          this.host.saveProgress?.();
        }
      },
    });
    if (trip) this.queue.push({ speaker: STORY_SELF_NAME,
      lines: ['（家族にお土産を配った。スマホには班のみんなとの写真がたくさん増えた。）'] });
  }

  /** Money can be lost only down to zero. Returns the change actually applied. */
  private addMoney(deltaYen: number): number {
    const host = this.host;
    if (!host) return 0;
    const delta = Math.max(deltaYen, -host.money());
    return delta && host.changeMoney(delta) ? delta : 0;
  }

  /** 人生の評価（Issue #62）。保存せず、選択の履歴と所持金から都度計算する。 */
  evaluate(): LifeEvaluation {
    const choices = { ...this.state.choices };
    if (this.lifeEvents.state.experienced(CONTACT_SPAM_EVENT_ID)) choices[CONTACT_SPAM_EVENT_ID] ??= CONTACT_SPAM_UNANSWERED;
    if (this.lifeEvents.state.experienced(PICDAYS_RECOVERY_EVENT_ID)) choices[PICDAYS_RECOVERY_EVENT_ID] ??= 'abandon';
    if (this.lifeEvents.state.experienced(UNIV_SECURITY.sharedPcAftermath)) choices[UNIV_SECURITY.sharedPcAftermath] ??= 'leave';
    // Revocation counts as a response; the permission that led to the incident was still granted.
    if (choices[CONTACT_SPAM_EVENT_ID] === CONTACT_SPAM_REVOKED) choices[PUZZLE_PERMISSIONS_EVENT_ID] = 'allow';
    const status = this.host?.softwareUpdate?.()?.status;
    if (!choices[SOFTWARE_UPDATE_EVENT_ID]) {
      if (status === 'installed') choices[SOFTWARE_UPDATE_EVENT_ID] = 'settings-updated';
      if (status === 'deferred') choices[SOFTWARE_UPDATE_EVENT_ID] = 'settings-deferred';
    }
    return evaluateLife(choices, this.host?.money() ?? 0,
      this.experiences ? STORY_EXPERIENCE_EVALUATION : STORY_EVALUATION_EVENTS);
  }

  /** report は、届いた結果が分かった後・入学式の場面の前に出す判定カード（結果を先に明かさない）。 */
  private queueBicycleDelivery(choiceId: string, report?: SecurityReport): void {
    const offer = BICYCLE_WEB_OFFERS.find(item => item.choiceId === choiceId);
    const failure = offer && offer.fulfillment !== 'delivered';
    const elapsed = failure && offer?.fulfillment !== 'misdescribed' ? '10日後' : '4日後';
    this.queue.push({ speaker: STORY_SELF_NAME, lines: ['注文を済ませた。届くのが楽しみだ。'] },
      { speaker: '', lines: [], presentation: { kind: 'time', title: elapsed, detail: '入学式が近づいてきた' },
        after: () => { this.host?.warp(INTERIOR_ENTRIES.home); } });
    if (failure) {
      const missing = offer.fulfillment === 'missing';
      const wrong = offer.fulfillment === 'misdescribed';
      this.queue.push({ speaker: STORY_SELF_NAME, lines: missing
        ? ['まだ自転車が届かない。発送の連絡もない。', '問い合わせたのに返事が来ない。どうしよう……。お母さんに相談しよう。']
        : wrong ? ['自転車が届いた！ ……あれ？ 傷があるし、ライトも説明と違う。', '返品をお願いしたけれど、断られてしまった。お母さんに相談しよう。']
          : ['予定を過ぎても届かない。駅前のお店に問い合わせてみた。', 'この注文は店では受け付けていない、と言われた。どういうことだろう。お母さんに相談しよう。'] });
      this.queue.push({ speaker: STORY_MOTHER_NAME, lines: [
        'どうしたの？ 自転車のことで困っているんだね。注文した画面を一緒に見てみよう。',
        ...(missing ? ['会社案内の所在地や連絡先、支払い方法を確かめよう。未配送や連絡不能の口コミもあったね。']
          : wrong ? ['商品説明と実物、返品の条件を読み比べてみよう。高評価の中にはまだ商品が届いていない人の投稿もあったね。']
          : ['お店の公式サイトと注文したページのURLを比べてみよう。名前が同じでも、違う会社が運営していることがあるよ。']),
        '偽の通販サイトによる被害かもしれない。注文や支払いの記録を保存して、銀行や消費生活相談窓口に相談しよう。',
        '入学式に間に合うように、明日、駅前のお店で一緒に自転車を選ぼうか。',
      ] }, { speaker: STORY_SELF_NAME, lines: ['うん。次は会社の情報や口コミ、支払い方法をよく確認してから注文しよう。'] },
      { speaker: '', lines: [], presentation: { kind: 'time', title: '翌日', detail: 'お母さんと駅前のお店へ' } },
      { speaker: STORY_MOTHER_NAME, lines: ['お店の人にサイズやブレーキを確認してもらったよ。これなら安心して通学できるね。'] });
    } else {
      this.queue.push({ speaker: STORY_SELF_NAME, lines: ['玄関に自転車が届いた！', '注文した商品と同じか、車体やライトを確かめた。'] });
    }
    if (report) this.queue.push({ speaker: '', lines: [], presentation: { kind: 'security', report } });
    this.queue.push(this.bikeArrival(),
      { speaker: '', lines: [], presentation: { kind: 'time', title: '入学式の朝', detail: '新しい学校生活の始まり' }, after: () => this.startStage(0) });
  }

  private bikeArrival(): Narration {
    return { speaker: '', lines: [systemLine('自転車を手に入れた！'),
      systemLine('外でBキー、またはタッチ操作の「じてんしゃ」で乗り降りできます。')], presentation: { kind: 'bike' } };
  }

  private startStage(index: number, keepLocation = false): void {
    const s = this.state;
    s.phase = 'stage';
    s.stageIndex = index;
    s.stepsDone = [];
    s.stepElapsed = 0;
    if (this.experiences && this.stage.id === 'high-school' &&
        JH_COURSES.some(course => this.lifeEvents.state.flag(jhEnrollmentFlag(course.id)))) {
      this.host?.warp(STORY_EXPERIENCES.firstCommute.start);
    } else if ((index > 0 || this.state.schoolOnboarding) && !keepLocation) this.host?.warp(this.livesInNeighbor ? NEIGHBOR_HOME_START : STORY_BEDROOM);
    if (this.stage.incomeYen) this.addMoney(this.stage.incomeYen);
    const continuingWork = this.experiences && this.stage.id === 'work' && highSchoolRoute(this.lifeEvents.state) === 'employment';
    this.queue.push({ speaker: STORY_SELF_NAME, lines: continuingWork
      ? ['配属先が変わり、新しい担当の仕事が始まった。（支度金として 300,000円 を受け取った）'] : this.stage.intro });
    this.host?.notice(`「${this.stage.name}」が始まった`);
  }

  /** The player chose to move on at the bed: milestone scene, then the next stage or the look-back at the end. */
  private advance(): void {
    const s = this.state;
    const next = s.stageIndex + 1;
    if (next < STORY_STAGES.length) {
      const keepLocation = this.stage.id === 'junior-high' && STORY_PLACES.highSchool.areaIds.some(id => id === this.host?.areaId());
      const route = this.experiences ? highSchoolRoute(this.lifeEvents.state) : 'university';
      const scene: StoryCutsceneId | undefined = this.stage.id === 'junior-high' ? 'junior-high-graduation'
        : this.stage.id === 'high-school' ? 'high-school-graduation'
        : this.stage.id === 'university' && route !== 'employment'
          ? (route === 'vocational' ? 'vocational-graduation' : 'university-graduation') : undefined;
      // 年代が変わるときは、卒業などのあと暗転して時間が進んだことを見せてから始める（2026-12-08 のテストプレイの指摘）。
      const timeSkip = stageTimeSkip(this.stage.id, route);
      this.queue.push({ speaker: STORY_SELF_NAME, lines: this.stage.milestone,
        ...(scene ? { presentation: { kind: 'cutscene' as const, scene } } : {}),
        after: timeSkip ? undefined : () => this.startStage(next, keepLocation) });
      if (timeSkip) this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', ...timeSkip },
        after: () => this.startStage(next, keepLocation) });
      return;
    }
    if (this.host?.showResult) {
      this.queue.push({ speaker: STORY_SELF_NAME, lines: this.stage.milestone, after: () => {
        s.phase = 'finished';
        this.host?.showResult?.(this.evaluate());
      } });
      return;
    }
    this.queue.push({ speaker: STORY_SELF_NAME, lines: this.stage.milestone });
    const pages = resultLines(this.evaluate());
    pages.forEach((lines, i) => this.queue.push({ speaker: '人生の振り返り', lines: i === pages.length - 1
      ? [...lines, 'おしまい。遊んでくれてありがとう！（このあとも町を自由に歩けます）'] : lines,
      after: i === pages.length - 1 ? () => { s.phase = 'finished'; } : undefined }));
  }

  private finishStep(eventId: string): void {
    const s = this.state;
    if (!s.stepsDone.includes(eventId)) s.stepsDone.push(eventId);
    s.stepElapsed = 0;
    if (this.inProgress === eventId) this.inProgress = null;
  }

  private stepReady(step: StoryStep, dt: number): boolean {
    if (step.trigger.kind === 'place') return step.trigger.place.areaIds.includes(this.host!.areaId());
    if (Number.isFinite(dt) && dt > 0) this.state.stepElapsed += dt;
    return this.state.stepElapsed >= step.trigger.afterSeconds;
  }

  private presentEventCutscene(eventId: string): void {
    let scene: StoryCutsceneId;
    // 授業の映像は、教室で自席に着く操作から流す（着席の前や発表の直後には自動再生しない）。
    // 中2の発表準備は授業ではなく中1と同じ映像の繰り返しになるため流さない。
    if (eventId === JH_ADMISSIONS.schoolLife || eventId === HS_SCHOOL_LIFE.lesson) return;
    else if (HS_CLUB_RECAPS[eventId]) return;
    else if (eventId === 'story.hs.club-sports') scene =
      (this.choices[HS_SCHOOL_LIFE.activity] ?? this.choices['story.jh.club']) === 'basketball' ? 'high-school-basketball' : 'high-school-soccer';
    else if (eventId === HS_SCHOOL_LIFE.art) scene = 'high-school-art';
    else if (eventId === HS_SCHOOL_LIFE.music) scene = 'high-school-music';
    else if (eventId === WORK_FIRST_DAY_ID) scene = 'first-workday';
    else if (eventId === 'story.work.welcome') scene = 'welcome-party';
    else if (eventId === UNIV_DAILY.entrance) {
      const route = this.experiences ? highSchoolRoute(this.lifeEvents.state) : 'university';
      // 講義室・実習室には自席が無いので、入室の直後に授業映像を流さない。初出勤の映像だけ残す。
      if (route !== 'employment') return;
      scene = 'first-workday';
    } else return;
    this.host?.present?.({ kind: 'cutscene', scene });
  }

  private beginStep(step: StoryStep): void {
    const host = this.host!;
    if (this.experiences && !this.lifeEvents.meetsConditions(step.eventId)) return;
    const before = DAY_CARDS[step.eventId]?.before;
    if (before && !this.announced.has(step.eventId)) {
      // 当日の朝の場面を見せてから始める。閉じた後、まだ同じ出来事が次なら始める。
      this.announced.add(step.eventId);
      this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', ...before },
        after: () => { if (this.currentStep?.eventId === step.eventId && !this.inProgress) this.beginStep(step); } });
      return;
    }
    if (step.eventId === JH_PIN_PEEK_ID && this.beginPinPeek()) return;
    const event = this.lifeEvents.available(step.eventId);
    const begun = this.lifeEvents.begin(step.eventId, { areaId: host.areaId(),
      speaker: event && highSchoolEventSpeaker(this.stage.id, event, this.lifeEvents.state) });
    if (!begun) return;
    if (this.lifeEvents.pending?.event.id === step.eventId) this.inProgress = step.eventId;
    else this.finishStep(step.eventId);
    this.presentEventCutscene(step.eventId);
    host.say(begun.speaker ?? '', begun.lines, begun.sources);
  }

  observeExperiencePhone(signal: ExperienceSignal): void {
    if (!this.experiences || this.state.pendingHomeReturn || signal.type === 'interact' ||
        (signal.type === 'chat' && this.currentStep?.eventId !== 'story.jh.first-account')) return;
    const entry = findExperienceScene(STORY_EXPERIENCES.scenes, this.experiencePosition, this.lifeEvents.state, signal);
    if (entry && (entry.mode === 'required' || this.phoneScene?.mode !== 'required')) this.phoneScene = entry;
  }

  private beginRegisteredScene(entry: RegisteredExperienceScene, areaId: string, interactionId?: string) {
    const assets = this.host?.experienceAssets;
    if (!assets) return;
    if (entry.scene.event.id === JH_MEMO_RANKING_ID) {
      const exposure = this.host?.memoLinkProgress?.().haruExposure;
      if (!exposure || this.currentStep?.eventId !== JH_MEMO_RANKING_ID || this.lifeEvents.pending) return;
      // The branch is the actual saved publication, not a second hypothetical choice.
      const begun = this.lifeEvents.begin(JH_MEMO_RANKING_ID, { areaId, interactionId, choiceIds: [exposure] });
      if (!begun) return;
      const outcome = this.lifeEvents.choose(exposure);
      if (!outcome) { this.lifeEvents.cancel(); return; }
      this.state.choices[JH_MEMO_RANKING_ID] = outcome.choice.id;
      // 会話が終わったあと、次の出来事より前に、ほかのセキュリティの出来事と同じ判定カードを一度だけ出す。
      const report = outcome.replayed ? undefined : securityReport(outcome.event, outcome.choice as StoryChoiceDef);
      if (report) this.queue.push({ speaker: '', lines: [], presentation: { kind: 'security', report } });
      this.finishStep(JH_MEMO_RANKING_ID);
      this.host?.saveProgress?.();
      return { speaker: begun.speaker, lines: [...begun.lines, ...outcome.lines],
        sources: [...(begun.sources ?? begun.lines.map(() => undefined)), ...(outcome.sources ?? outcome.lines.map(() => undefined))] };
    }
    if (entry.scene.event.id === WORK_USB_ID && !workUsbHeld(assets)) {
      return { speaker: '自分', lines: ['会議室で見つけた USB メモリを手元に持ってきてから、どう扱うか考えよう。'] };
    }
    const origin = { areaId, interactionId,
      speaker: highSchoolEventSpeaker(this.stage.id, entry.scene.event, this.lifeEvents.state) };
    const result = beginExperienceScene(entry, this.experiencePosition, this.lifeEvents, assets, origin);
    if (result.kind === 'unavailable') return;
    if (result.kind === 'started') {
      if (result.awaitsChoice) {
        this.inProgress = entry.scene.event.id;
        this.preparationInProgress = entry.mode === 'preparation';
      } else if (entry.mode === 'required') {
        // 選択肢のない初シフトの給与（ひと月後の給料日の語りと同じ30,000円）。
        if (entry.scene.event.id === HS_PART_TIME_ID) this.addMoney(HS_PART_TIME_WAGE_YEN);
        this.finishStep(entry.scene.event.id);
      }
      const life = this.lifeEvents.state;
      const id = entry.scene.event.id;
      if (id === JH_ADMISSIONS.exam || id === JH_ADMISSIONS.retryExam) result.dialogue.seat = true;
      if (id === JH_ADMISSIONS.orientation) this.careerOrientationSpeaking = true;
      this.presentEventCutscene(id);
      if (id === WORK_PARTNER_GREETING.event.id) {
        const choice = this.choices[JH_GIFT_ID] ?? life.history.find(entry => entry.eventId === JH_GIFT_ID)?.choiceId ?? undefined;
        const gift = juniorHighGiftKind(choice);
        const choices = gift ? { ...this.choices, [JH_GIFT_ID]: gift } : this.choices;
        result.dialogue.lines.unshift(workPartnerGreeting(life, choices));
        result.dialogue.sources?.unshift(undefined);
      }
      if (id === LATER_REUNION_MAP.event.id) {
        result.dialogue.lines.unshift(laterHaruGreeting(life, this.choices));
        result.dialogue.sources?.unshift(undefined);
      }
    }
    return result.dialogue;
  }

  /** ハルのメモリンクの誘いに、スマホのトークの返事ボタンで答える（会話の選択肢は出さない）。 */
  completeJuniorHighInvite(choiceId: string): LifeEventOutcome | null {
    if (!this.experiences || this.currentStep?.eventId !== JH_ACCOUNT_ID || !this.host || this.lifeEvents.pending ||
        choiceId !== 'friend-play' || this.lifeEvents.state.experienced(JH_ACCOUNT_ID)) return null;
    if (!this.lifeEvents.meetsConditions(JH_ACCOUNT_ID) || !this.lifeEvents.begin(JH_ACCOUNT_ID, { areaId: this.host.areaId() })) return null;
    const outcome = this.lifeEvents.choose(choiceId);
    if (outcome) this.state.choices[JH_ACCOUNT_ID] = outcome.choice.id;
    else this.lifeEvents.cancel();
    // Replying is not completion: the required task remains until a match with Haru finishes.
    return outcome;
  }

  /** Called by the app only for the current DM. Profile and festival choices come from saved app state. */
  completePicDaysMessage(choiceId: 'ignore' | 'consult'): LifeEventOutcome | null {
    if (!this.picDaysStep || this.currentStep?.eventId !== HS_PHOTO_FOLLOWUP_ID ||
        !this.host?.picDaysProgress?.().signedIn) return null;
    return this.finishPicDaysChoice(HS_PHOTO_FOLLOWUP_ID, choiceId);
  }

  private finishPicDaysChoice(id: string, choiceId: string): LifeEventOutcome | null {
    if (!this.picDaysStep || this.currentStep?.eventId !== id || !this.host || this.lifeEvents.pending ||
        !this.lifeEvents.meetsConditions(id)) return null;
    if (!this.lifeEvents.begin(id, { areaId: this.host.areaId() })) return null;
    this.inProgress = id;
    const outcome = this.lifeEvents.choose(choiceId);
    if (outcome) {
      this.onLifeOutcome(outcome);
      this.host.saveProgress?.();
    } else {
      this.lifeEvents.cancel();
      this.inProgress = null;
    }
    return outcome;
  }

  /** 休み時間の暗証番号の出来事。選択肢は出さず、この時点のスマホの暗証番号の強さで結果を決める（値は記録しない）。 */
  private beginPinPeek(): boolean {
    const host = this.host;
    if (!host || this.lifeEvents.pending) return false;
    const strength = host.screenPinStrength?.() ?? 'none';
    const begun = this.lifeEvents.begin(JH_PIN_PEEK_ID, { areaId: host.areaId(), choiceIds: [strength] });
    if (!begun) return false;
    this.inProgress = JH_PIN_PEEK_ID;
    const outcome = this.lifeEvents.choose(strength);
    if (!outcome) { this.lifeEvents.cancel(); this.inProgress = null; return false; }
    this.onLifeOutcome(outcome);
    host.saveProgress?.();
    // 判定カード（onLifeOutcome が待ち行列の後ろに積んだ）より前に、会話を先に出す。日付の場面の直後でも順序が入れ替わらない。
    this.queue.unshift({ speaker: begun.speaker ?? '', lines: [...begun.lines, ...outcome.lines] });
    return true;
  }

  completeTripPhoto(choiceId: string): LifeEventOutcome | null {
    if (!this.experiences || this.currentStep?.eventId !== 'story.hs.trip-photo' || !this.host || this.lifeEvents.pending) return null;
    const id = this.currentStep.eventId;
    if (!this.lifeEvents.meetsConditions(id) || !this.lifeEvents.begin(id, { areaId: this.host.areaId() })) return null;
    this.inProgress = id;
    const outcome = this.lifeEvents.choose(choiceId);
    if (outcome) this.onLifeOutcome(outcome);
    return outcome;
  }

  /**
   * 毎フレーム呼ぶ。exploring は「探索中（会話・選択肢・画面がどれも開いていない）」。
   * 探索中だけ、お知らせ・必須イベント・節目の演出を一つずつ始める。
   * queueOnly は単独試遊用：すでにキューにある結果会話・判定カードだけを消化し、後続の進行は始めない。
   */
  tick(dt: number, exploring: boolean, queueOnly = false): void {
    const host = this.host;
    if (!host || !exploring) return;
    this.careerOrientationSpeaking = false;
    // An event cancelled before choosing (e.g. "じたくへ") will start again.
    if (this.inProgress && !this.lifeEvents.pending) { this.inProgress = null; this.preparationInProgress = false; }
    // 単独試遊（queueOnly）では、結果会話の後処理（次のステップの準備など）は実行せず捨てる。
    if (this.pendingAfter) { const after = this.pendingAfter; this.pendingAfter = undefined; if (!queueOnly) after(); }
    if (this.inProgress) return;
    if (!queueOnly && this.state.entranceSequence && !this.schoolSequenceQueued) {
      this.queueSchoolSequence(this.state.entranceSequence.school, this.state.entranceSequence.phase);
    }
    const next = this.queue.shift();
    if (next) {
      if (queueOnly) next.after = undefined;
      if (next.presentation) {
        if (next.lines.length) this.queue.unshift({ speaker: next.speaker, lines: next.lines, after: next.after });
        else if (next.after) this.pendingAfter = next.after;
        if (host.present?.(next.presentation)) return;
        if (next.presentation.kind === 'school' && next.presentation.phase === 'to-gym') {
          // Older hosts without world choreography retain their walkable gym route.
          this.pendingAfter = undefined;
          this.schoolMovementUnavailable = true;
          delete this.state.entranceSequence;
          this.schoolSequenceQueued = false;
          host.say(this.teacherName(next.presentation.school), ['体育館へ向かい、1年1組の席に座ってください。']);
          return;
        }
        if (next.lines.length) {
          const text = this.queue.shift()!;
          const dialogue = dialogReply(text.speaker, text.lines);
          if (host.say(text.speaker, dialogue.lines, dialogue.sources)) this.pendingAfter = text.after;
          else text.after?.();
        }
        return;
      }
      const dialogue = dialogReply(next.speaker, next.lines);
      if (host.say(next.speaker, dialogue.lines, dialogue.sources)) this.pendingAfter = next.after;
      else next.after?.();
      return;
    }
    if (queueOnly) return;
    // The gate is the gap in the perimeter fence, not the classroom portal.
    // Reaching it on foot fulfils the route check without entering the grounds.
    const position = host.playerPosition?.();
    const s = this.state;
    if (this.experiences && host.nearbyFriend && s.phase !== 'meet-mother' && s.phase !== 'finished') {
      const missing = STORY_FRIEND_IDS.filter(id => !this.friendContactKnown(id));
      const nearby = missing.length ? host.nearbyFriend(missing) : undefined;
      const id = nearby && friendAtInteraction(nearby);
      if (nearby && id) {
        const introduction = this.introduceFriend(nearby, id, this.knowsFriend(id));
        if (introduction) {
          if (id === 'haru' && s.phase === 'errands') this.completeErrand(STORY_ERRANDS.find(item => item.id === 'park')!);
          host.saveProgress?.();
          host.say(introduction.speaker ?? '', introduction.lines, introduction.sources);
          return;
        }
      }
    }
    if (this.state.phase === 'errands' && !this.state.errandsDone.includes('school') &&
        position?.areaId === 'town-main' &&
        Math.abs(Math.floor(position.x / TILE) - LANDMARKS.schoolGate.x) <= 1 &&
        Math.floor((position.y - 4) / TILE) === LANDMARKS.schoolGate.y) {
      const route = STORY_ERRANDS.find(item => item.id === 'school')!;
      this.queue.push({ speaker: route.speaker, lines: [...route.lines] });
      this.completeErrand(route);
      return;
    }
    const bought = this.boughtErrand();
    if (bought?.buy) {
      this.queue.push({ speaker: STORY_SELF_NAME, lines: bought.buy.done });
      this.completeErrand(bought);
      return;
    }
    if (s.phase !== 'stage') return;
    const step = this.currentStep;
    if (!step) {
      s.phase = 'milestone';
      host.notice('節目を迎えた。' + this.milestoneDetail);
      this.queue.push({ speaker: STORY_SELF_NAME, lines: this.stage.unlocked });
      return;
    }
    if (this.schoolEntranceId === 'story.hs.entrance') {
      if (s.entranceCeremony !== 'story.hs.entrance' && this.highSchoolArrivalArea(host.areaId())) {
        this.queueSchoolSequence('story.hs.entrance', 'high-school-movie');
      }
      return;
    }
    if (this.experiences) {
      if (this.stage.id === 'high-school') {
        const card = highSchoolTimeCard(step.eventId, s) ?? highSchoolDayCard(step.eventId);
        const grade = card && promotionGrade(card.title);
        if (card && !s.highSchoolTimeCards?.includes(step.eventId)) {
          (s.highSchoolTimeCards ??= []).push(step.eventId);
          // 修学旅行の日は家から出発する。学校の中から来たときだけ家へ移す（駅から始める確認では移さない）。
          if (step.eventId === HS_TRIP_EVENT_ID && host.areaId().startsWith('high-school')) host.warp(this.homePoint);
          host.saveProgress?.();
          if (host.present?.({ kind: 'time', ...card })) {
            // 札を閉じて探索に戻ったら、アルバイト先のコンビニの入口から始める。
            // すでにコンビニの中にいるときは移さない。
            if (step.eventId === HS_PART_TIME_ID && PART_TIME_SHOP_DOOR && host.areaId() !== PART_TIME_SHOP_DOOR.areaId) this.pendingAfter = () => {
              if (this.host?.warp(PART_TIME_SHOP_DOOR)) this.queue.push({ speaker: STORY_SELF_NAME,
                lines: ['今日ははじめてのアルバイトの日だ。まずはレジの店長さんにあいさつしよう。'] });
            };
            return;
          }
        }
        // 札を閉じた後（または札の途中で保存して再開した時）だけ移動を確認する。
        // 確認済みの学年を保存し、後から自分で旧教室へ戻った位置を上書きしない。
        if (grade && (s.highSchoolClassroomGrade ?? 1) < grade && s.highSchoolTimeCards?.includes(step.eventId)) {
          if (previousGradeClassroom(host.areaId(), grade) && !host.warp({
            areaId: highSchoolClassroom(grade).areaIds[0], x: SCHOOL_CLASSROOM.frontDoor.x,
            y: SCHOOL_CLASSROOM.frontDoor.y - 2, facing: 'up',
          })) return;
          s.highSchoolClassroomGrade = grade;
          host.saveProgress?.();
        }
      }
      // 面接の日は「面接の日」の札で暗転し、家から出発する。読み込み直しても繰り返さない（highSchoolTimeCards に記録）。
      if (this.stage.id === 'university' && step.eventId.startsWith(UNIV_INTERVIEW_PREFIX) &&
          !s.highSchoolTimeCards?.includes(step.eventId)) {
        (s.highSchoolTimeCards ??= []).push(step.eventId);
        host.warp(this.homePoint);
        host.saveProgress?.();
        if (host.present?.({ kind: 'time', title: '面接の日', detail: 'スーツに着替えて家を出る。キャリア支援室の面談席で、採用担当者に話しかけよう' })) return;
      }
      if (step.eventId === JH_ADMISSIONS.schoolLife && !s.juniorHighPromotionResolved) {
        if (!this.announced.has(step.eventId)) {
          this.announced.add(step.eventId);
          if (host.present?.({ kind: 'time', title: '中学2年生', detail: '学校にも慣れ、友達と授業や放課後を過ごす日々が続いた' })) return;
        }
        // 進級前の自分の教室にいた場合だけ、実際の2階の教室へ移す。
        if (host.areaId() === juniorHighClassroom(1).areaIds[0] && !host.warp({
          areaId: juniorHighClassroom(2).areaIds[0], x: SCHOOL_CLASSROOM.frontDoor.x,
          y: SCHOOL_CLASSROOM.frontDoor.y - 2, facing: 'up',
        })) return;
        // 移動できた後だけ保存する。再読込や自主的な再訪で位置を上書きしない。
        s.juniorHighPromotionResolved = true;
        host.saveProgress?.();
      }
      // 中3への進級も保存された保留状態から再開する。旧セーブの任意の位置は動かさない。
      if (s.pendingJuniorHighPromotion && this.stage.id === 'junior-high') {
        const key = 'jh-promotion-3';
        if (!this.announced.has(key)) {
          this.announced.add(key);
          if (host.present?.({ kind: 'time', title: '中学3年生の秋', detail: '授業や学校行事を重ね、進路について考える時期になった' })) return;
        }
        const destination = juniorHighClassroom(3).areaIds[0];
        if (isJuniorHighHomeroom(host.areaId()) && host.areaId() !== destination && !host.warp({
          areaId: destination, x: SCHOOL_CLASSROOM.frontDoor.x, y: SCHOOL_CLASSROOM.frontDoor.y - 2, facing: 'up',
        })) return;
        delete s.pendingJuniorHighPromotion;
        host.saveProgress?.();
      }
      // 受験票を受け取ったあと、受験の日は家から始める（2026-12-08 のテストプレイの指摘）。
      // 中学校の中にいるときだけ家へ移すので、読み込み直しても何度も家へ戻されない。
      if (step.eventId === JH_ADMISSIONS.reception && !this.announced.has(step.eventId)) {
        this.announced.add(step.eventId);
        if (host.areaId().startsWith('school-') && host.warp(this.homePoint) &&
          host.present?.({ kind: 'time', title: '数週間後', detail: '高校受験の日を迎えた。家からみなと高校へ向かおう' })) return;
      }
      for (const mail of STORY_EXPERIENCES.mail) {
        if (this.delivered.has(mail.id) || !experienceWindowOpen(mail.at, this.experiencePosition, this.lifeEvents.state)) continue;
        this.delivered.add(mail.id);
        host.deliverMail(mail.id, { ...mail, fromAddress: mail.fromAddress ?? '' });
      }
      const queued = this.phoneScene;
      this.phoneScene = undefined;
      if (queued) {
        const dialogue = this.beginRegisteredScene(queued, host.areaId());
        if (dialogue) { host.say(dialogue.speaker ?? '', dialogue.lines, dialogue.sources); return; }
      }
      // The invitation belongs to the phone, never the automatic map-dialogue path.
      if (step.eventId === JH_ACCOUNT_ID) {
        if (this.lifeEvents.state.experienced(JH_ACCOUNT_ID) && host.memoLinkProgress?.().playedWithHaru) {
          this.finishStep(JH_ACCOUNT_ID);
          if (this.currentStep?.eventId === JH_MEMO_RANKING_ID)
            this.queue.push({ speaker: '', lines: [], presentation: { kind: 'time', title: '翌日', detail: '学校でアオイと話してみよう' } });
          host.saveProgress?.();
        }
        return;
      }
      if (this.picDaysStep) {
        const progress = host.picDaysProgress!();
        if (step.eventId === HS_SNS_PROFILE_ID && progress.signedIn && progress.followedAoi && progress.profileChoice) {
          this.finishPicDaysChoice(HS_SNS_PROFILE_ID, progress.profileChoice);
        } else if (step.eventId === HS_FESTIVAL_PHOTO_ID && progress.signedIn && progress.festivalChoice) {
          this.finishPicDaysChoice(HS_FESTIVAL_PHOTO_ID, progress.festivalChoice);
        }
        return;
      }
      const scene = STORY_EXPERIENCES.scenes.some(entry => entry.mode === 'required' && entry.scene.event.id === step.eventId);
      if (scene) return;
    }
    if (this.needsClassCheck) return;
    const entrance = this.schoolEntranceId;
    if (entrance) {
      if (this.hasClassroomSeat(entrance)) {
        if (!this.schoolMovementUnavailable && s.entranceHomeroom === entrance && s.entranceCeremony !== entrance &&
            host.areaId() === SCHOOL_ENTRANCES[entrance].classroom) this.queueSchoolSequence(entrance, 'to-gym');
        return;
      }
      const { classroom, homeroom } = SCHOOL_ENTRANCES[entrance];
      if (s.entranceHomeroom !== entrance && host.areaId() === classroom && host.say(this.teacherName(entrance), homeroom)) {
        s.entranceHomeroom = entrance;
      }
      return;
    }
    // The first school day ends only when the player returns home and rests.
    if (s.schoolOnboarding && step.eventId === 'story.jh.club') {
      // After the lesson film the homeroom teacher addresses the whole class; no walk to the desk or talk is needed.
      if (s.clubDayReady && s.clubLessonDone && !this.inProgress && !this.lifeEvents.pending &&
          host.areaId() === SCHOOL_ENTRANCES['story.jh.entrance'].classroom) this.beginStep(step);
      return;
    }
    if (step.noticeOnly) {
      if (!this.stepReady(step, dt)) return;
      if (INCIDENT_NOTICES.has(step.eventId)) this.lifeEvents.state.record(step.eventId, null);
      this.finishStep(step.eventId);
    }
    if (step.notice && !this.delivered.has(step.eventId)) {
      this.delivered.add(step.eventId);
      host.deliverMail(`story.${step.eventId}`, step.notice);
    }
    if (!step.noticeOnly && this.stepReady(step, dt)) this.beginStep(step);
  }
}

/**
 * 時間がたつと起きる出来事で、何が届くか（どのアプリに、誰から）。
 * 試遊の指摘：「スマホに連絡が来そう」では何を待てばよいか分からない。どれを選ぶべきかは書かない。
 */
const ANYWHERE_ARRIVALS: Readonly<Partial<Record<string, string>>> = {
  'story.univ.captcha': '自分のノートPCで、ライブのチケットを探す場面になる',
  'story.univ.pc-infected': '自分のノートPCで、作業資料を開く場面になる',
  'story.univ.card-fraud': 'スマホに「こもれびカード」からご利用明細の通知が届く',
  'story.work.account-sale': 'スマホの「SNSメッセージ」に、人事部 佐藤（社員サポート）から給与口座の連絡が届く',
  'story.work.account-takeover': '会社の自席のPCに、セキュリティの通知が届く',
  'story.work.bank-fraud': 'スマホに「みなと銀行」アプリから振込の通知が届く',
};

/** その場で起きる出来事の案内。何が届くか（どのアプリに、誰から）と、残りの秒数を出す。 */
function anywhereDetail(step: StoryStep, elapsed: number): string {
  if (step.trigger.kind !== 'anywhere') return '';
  const left = Math.ceil(Math.max(0, step.trigger.afterSeconds - elapsed));
  const mail = step.notice && `スマホの「メール」に、${step.notice.from}から「${step.notice.subject}」`;
  if (mail && !step.noticeOnly) {
    return `次の出来事：${mail}が届いた。読みながら待とう${left > 0 ? `（あと${left}秒・町を歩いている間に進む）` : ''}`;
  }
  const what = mail ? `${mail}が届く` : ANYWHERE_ARRIVALS[step.eventId] ?? 'スマホに連絡が届く';
  return left > 0 ? `次の出来事：このまま町を歩いていると、${what}（あと${left}秒）` : `次の出来事：${what}`;
}

function experienceHint(id: string): string | undefined {
  const firstDayCourse = id.startsWith('story.hs.arrival.') && JH_COURSES.find(course => id === `story.hs.arrival.${course.id}.meet`);
  if (firstDayCourse) return `${firstDayCourse.firstDay.meeting.label}で${firstDayCourse.firstDay.classmate}に話しかけよう`;
  if (id.startsWith('story.hs.arrival.') && id.endsWith('.classroom')) return '高校の1年1組で担任の先生に話しかけよう';
  if (id === 'story.hs.part-time') return 'アルバイト：隣町のコンビニで店長に声をかけ、レジのお客さんに応対しよう';
  if (id === 'story.jh.first-account') return 'スマホのトークで、ハルからの誘いに返事をしよう。';
  if (id === JH_MEMO_RANKING_ID) return '中学校の教室でアオイに話しかけよう。';
  if (id === JH_ADMISSIONS.schoolLife) return '学校で担任に話し、班の発表を準備しよう。';
  if (id === 'story.jh.admissions.ticket') return '中学校の担任から受験票を受け取ろう。';
  if (id === 'story.jh.admissions.reception') return '地図の印をたどり、みなと高校の受付で受験票を見せよう。';
  if (id === 'story.jh.admissions.exam' || id === 'story.jh.admissions.retry-exam') return '1階の1年1組で、黒板に近い列の窓側から3番目の席を調べよう。';
  if (id === 'story.hs.trip-photo') return 'ハルのトークで写真の話に返信しよう。高校で直接話すこともできる。';
  if (id === 'story.hs.leak-notice') return '受信トレイのお知らせを読み、公式ページか担任に確認しよう。';
  // 社会人の目標文は work-timeline.ts の WORK_STEP_HINTS、選択で行き先が変わるものは branchHint にある。
  if (id === 'story.later.training') return '1階ロビー中央のエレベーターで会社ビル2階（業務部）に上がろう。定期セキュリティ研修の案内がある';
  if (id === 'story.later.home' || id === 'story.later.home-loan-denied') return '実家へ帰り、これからの住まいを考えよう';
  if (id === 'story.later.father-tools') return '実家で、お父さんに話しかけよう';
  if (id === 'story.later.parents') return '実家で、お母さんに話しかけよう';
  if (id === 'story.later.week') return '実家へ帰り、定年後の一週間の過ごし方を考えよう';
  if (id === LATER_REFUND_CALL_ID) return `スマホの「メール」で、${LATER_REFUND_CALL_MAIL.from}「${LATER_REFUND_CALL_MAIL.subject}」を開こう`;
  if (id === 'story.later.refund-aftermath') return 'スマホの「メール」で、取引メモ「振込の記録を確認する」を開こう';
  if (id === 'story.later.reunion') return '隣町のカフェで、ハルに話しかけよう';
}

/** 分岐の条件を、これまでの選択（イベント id → 選択肢 id）で判定する。 */
export function meetsCondition(c: StoryCondition, choices: Readonly<Record<string, string>>): boolean {
  if ('all' in c) return c.all.every(item => meetsCondition(item, choices));
  if ('any' in c) return c.any.some(item => meetsCondition(item, choices));
  return c.choiceIds.includes(choices[c.eventId]);
}

/** 買う用事の品の値段（店の品ぞろえから引く）。品ぞろえに無ければ undefined。 */
export function errandPrice(errand: StoryErrand): number | undefined {
  if (!errand.buy) return undefined;
  const { itemId, catalogId } = errand.buy;
  return shopCatalog(catalogId)?.offers.find(offer => offer.itemId === itemId)?.priceYen;
}
