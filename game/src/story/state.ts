/**
 * ストーリーの進み具合と、その保存形式（docs/features/story.md の「保存と再開」）。DOM・保存先に依存しない。
 * スマホ・自転車を持っているかは段階（phase）から決まるので、別の欄には持たない。
 */
import { sanitizePlayerName } from '../core/player-name';
import { STORY_ERRANDS, STORY_STAGES, type StoryStage } from './config';
import { UNIV_CARD_FIRST_DEBIT_YEN } from './experience/univ-security';
import { isSchoolEntrance, isSchoolEntrancePhase, type SchoolEntranceId, type SchoolEntranceSequence } from './experience/school-entrance';

export type StoryPhase =
  /** 序章：目覚めたあと、1階の母親と話すまで（玄関から出られない・スマホなし）。 */
  | 'meet-mother'
  /** 序章：お使いで町を回っている。 */
  | 'errands'
  /** 序章：お使いを終え、家で自転車を買うところ。 */
  | 'return-home'
  /** 本編：ステージの必須イベントを順に経験している。 */
  | 'stage'
  /** 本編：必須イベントをすべて経験し、ベッドで次へ進めるようになった（節目の解放）。 */
  | 'milestone'
  /** 最後のステージを終え、人生を振り返った（自由に歩ける）。 */
  | 'finished';

const PHASES: readonly StoryPhase[] = ['meet-mother', 'errands', 'return-home', 'stage', 'milestone', 'finished'];

export const EXPERIENCE_STEP_LAYOUT = 'experiences-v1';

const HOME_RETURN_EVENTS = ['story.jh.exam', 'story.jh.admissions.exam', 'story.jh.admissions.retry-exam', 'story.hs.trip',
  'story.hs.career-exam', 'story.hs.career-retry-exam', 'story.hs.career-alternate',
  // 大学の就職活動の面接（2026-12-08 のテストプレイの指摘：面接のあとも暗転して家から始める）。
  'story.univ.job-hunt.selection.interview.1', 'story.univ.job-hunt.selection.interview.2'] as const;
export type HomeReturnEvent = typeof HOME_RETURN_EVENTS[number];
/** 「面接の日」の札を出した記録として残す、大学の就職活動の面接。 */
const UNIV_INTERVIEW_CARD_IDS = ['story.univ.job-hunt.selection.interview.1', 'story.univ.job-hunt.selection.interview.2'];
export function isHomeReturnEvent(id: unknown): id is HomeReturnEvent {
  return HOME_RETURN_EVENTS.some(event => event === id);
}

/** Required steps added before an existing checkpoint. The first experience rollout is revision 1. */
export interface LegacyStepInsertion {
  stageId: string;
  beforeEventId: string;
  stepIds: readonly string[];
  sinceRevision?: number;
  /** Independent rollouts can share a numeric revision; this identifies the installed flow. */
  featureId?: string;
  /** In untagged saves, a required first step proves that this flow was already installed. */
  introductionStepId?: string;
  /** A formerly skipped branch can be kept skipped when its prerequisite changed. */
  whenChoice?: { eventId: string; choiceIds: readonly string[] };
}

export interface StorySaveLayout {
  stages: readonly StoryStage[];
  legacyStages: readonly StoryStage[];
  insertions: readonly LegacyStepInsertion[];
  /** Steps that exist only on alternate routes of the same saved stage. */
  alternateStepIds?: Readonly<Partial<Record<string, readonly string[]>>>;
}

export interface StorySave {
  v: 2;
  phase: StoryPhase;
  stepLayout?: typeof EXPERIENCE_STEP_LAYOUT;
  /** 最新の必須ステップが保存時に属していた版。未設定の体験版は版1。 */
  stepRevision?: number;
  /** Installed flow IDs, independent of revision numbers used by other stages. Absent means unknown. */
  stepFeatures?: string[];
  /** 済ませたお使いの id。 */
  errandsDone: string[];
  /** 自転車の購入で選んだ選択肢（未購入なら null）。 */
  bikeChoice: string | null;
  /** 母親に報告し、スマホの通販で注文できるようになった。旧セーブでは未設定。 */
  bikeOrderReady?: true;
  /** New introductions require checking the posted class before the first homeroom. */
  schoolOnboarding?: true;
  classConfirmed?: true;
  highSchoolClassConfirmed?: true;
  /** The most recent entrance ceremony whose homeroom has already been held. */
  entranceHomeroom?: SchoolEntranceId;
  /** The gym portion has finished and the player can return to the classroom. */
  entranceCeremony?: SchoolEntranceId;
  /** Replay the current short world sequence after a reload; completed stages never repeat. */
  entranceSequence?: SchoolEntranceSequence;
  clubDayReady?: true;
  /** The morning lesson after the ceremony has been seen; the homeroom teacher may now start the club trial. */
  clubLessonDone?: true;
  /** 高校1年の最初の授業の映像を、教室の自席に着いて見た。着席の前に担任へ話しても進められる。 */
  highSchoolLessonSeated?: true;
  /** A completed event whose time transition has not yet returned the player home. */
  pendingHomeReturn?: HomeReturnEvent;
  /** 大学で一人暮らしを選んだが、引っ越しの日の札を閉じて隣町のアパートへ移る前。再開時に引っ越しをやり直す。 */
  pendingNeighborMove?: true;
  /** 中学2年への切替後、教室内の開始位置を確定した。 */
  juniorHighPromotionResolved?: true;
  /** 中2の発表を終え、中3の進級時の移動をまだ解決していない。 */
  pendingJuniorHighPromotion?: true;
  /** High-school calendar cards already shown; resuming never repeats a school-year jump. */
  highSchoolTimeCards?: string[];
  /** Latest grade whose promotion classroom placement has been resolved. */
  highSchoolClassroomGrade?: 2 | 3;
  stageIndex: number;
  /** 現在のステージで経験した必須イベントの id。 */
  stepsDone: string[];
  /** 現在の必須イベントが解放されてからの探索の時間（秒）。その場で始まる出来事に使う。 */
  stepElapsed: number;
  /** カード不正利用の最初の引き落としで、実際に所持金から減った額。旧セーブは未設定。 */
  univCardDebitYen?: number;
  /** ストーリーの出来事で選んだ選択肢（イベント id → 選択肢 id）。後のステージの分岐と振り返りに使う。 */
  choices: Record<string, string>;
  /** 新しく始めるときに入力した主人公の名前（無害化済み）。旧セーブでは未設定。 */
  playerName?: string;
}

export function newStoryState(stepLayout?: StorySave['stepLayout'], layout?: StorySaveLayout): StorySave {
  return { v: 2, phase: 'meet-mother', ...(stepLayout ? experienceLayoutFields(layout) : {}), errandsDone: [],
    bikeChoice: null, stageIndex: 0, stepsDone: [], stepElapsed: 0, choices: {} };
}

/** The phone is handed over by the mother at the start of the errands. */
export const phoneGiven = (s: Pick<StorySave, 'phase'>): boolean => s.phase !== 'meet-mother';
/** The bicycle arrives when the first stage begins. */
export const bikeOwned = (s: Pick<StorySave, 'phase'>): boolean => s.phase === 'stage' || s.phase === 'milestone' || s.phase === 'finished';

const strings = (value: unknown, allowed: readonly string[]): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && allowed.includes(v)))] : [];

function choices(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

function savedStepRevision(saved: Record<string, unknown>): number {
  if (saved.stepLayout !== EXPERIENCE_STEP_LAYOUT) return 0;
  const revision = saved.stepRevision;
  return typeof revision === 'number' && Number.isSafeInteger(revision) && revision > 1 ? revision : 1;
}

function savedStepFeatures(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || !raw.every((value): value is string => typeof value === 'string' && value.length > 0)) return;
  return [...new Set(raw)];
}

function experienceLayoutFields(layout?: StorySaveLayout, savedRevision = 0,
  savedFeatures?: string[]): Pick<StorySave, 'stepLayout' | 'stepRevision' | 'stepFeatures'> {
  const stepRevision = Math.max(1, savedRevision, ...(layout?.insertions.map(item => item.sinceRevision ?? 1) ?? []));
  const featureIds = layout?.insertions.flatMap(item => item.featureId ? [item.featureId] : []) ?? [];
  const stepFeatures = [...new Set([...(savedFeatures ?? []), ...featureIds])];
  return { stepLayout: EXPERIENCE_STEP_LAYOUT, ...(stepRevision > 1 ? { stepRevision } : {}),
    ...(layout || savedFeatures ? { stepFeatures } : {}) };
}

function lastCompletedIndex(ids: readonly string[], completed: ReadonlySet<string>): number {
  return ids.reduce((last, id, index) => completed.has(id) ? index : last, -1);
}

function restoreStepsDone(saved: Record<string, unknown>, stage: StoryStage, layout?: StorySaveLayout): string[] {
  if (saved.v === 1) return [];
  const currentIds = stage.steps.map(step => step.eventId);
  const legacyIds = layout?.legacyStages.find(item => item.id === stage.id)?.steps.map(step => step.eventId) ?? [];
  const done = strings(saved.stepsDone, [...currentIds, ...legacyIds, ...(layout?.alternateStepIds?.[stage.id] ?? [])]);
  if (!layout || saved.phase !== 'stage') return done;

  const revision = savedStepRevision(saved);
  const features = savedStepFeatures(saved.stepFeatures);
  const savedChoices = choices(saved.choices);
  const original = new Set(done);
  const completed = new Set(done);
  for (const insertion of layout.insertions) {
    const since = insertion.sinceRevision ?? 1;
    if (insertion.stageId !== stage.id) continue;
    const missingIntroduction = insertion.introductionStepId && !original.has(insertion.introductionStepId) &&
      !(insertion.introductionStepId in savedChoices);
    const missingFeature = insertion.featureId && features
      ? !features.includes(insertion.featureId)
      : since > revision || Boolean(missingIntroduction);
    if (!missingFeature) continue;
    if (insertion.whenChoice && !insertion.whenChoice.choiceIds.includes(savedChoices[insertion.whenChoice.eventId])) continue;
    // The first rollout replaced parts of the legacy order. Later additions use a retained checkpoint.
    if (since === 1 && done.some(id => !legacyIds.includes(id))) continue;
    const order = since === 1 ? legacyIds : currentIds;
    const index = order.indexOf(insertion.beforeEventId);
    if (index < 0 || index > lastCompletedIndex(order, original)) continue;
    for (const id of insertion.stepIds) if (currentIds.includes(id)) completed.add(id);
  }
  return [...completed];
}

/**
 * Unknown or broken data yields null (the caller then treats the save as free play). Damaged fields are repaired.
 * A v1 save (timed stages) resumes at the start of the same stage.
 */
export function parseStorySave(raw: unknown, layout?: StorySaveLayout): StorySave | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = raw as Record<string, unknown>;
  const phase = s.v === 1 && s.phase === 'stage-ending' ? 'stage' : s.phase;
  if ((s.v !== 1 && s.v !== 2) || !PHASES.includes(phase as StoryPhase)) return null;
  const stages = layout?.stages ?? STORY_STAGES;
  const stageIndex = typeof s.stageIndex === 'number' && Number.isInteger(s.stageIndex)
    ? Math.min(Math.max(s.stageIndex, 0), stages.length - 1) : 0;
  const stage = stages[stageIndex];
  const stepsDone = restoreStepsDone(s, stage, layout);
  const stepElapsed = typeof s.stepElapsed === 'number' && Number.isFinite(s.stepElapsed) ? Math.max(s.stepElapsed, 0) : 0;
  const cardDebit = s.univCardDebitYen;
  const sequence = s.entranceSequence as Partial<SchoolEntranceSequence> | undefined;
  const entranceSequence = phase === 'stage' && sequence && typeof sequence === 'object' &&
    isSchoolEntrance(sequence.school) && isSchoolEntrancePhase(sequence.phase) &&
    (sequence.school === 'story.jh.entrance' ? stageIndex === 0 : stageIndex === 1) &&
    s.entranceCeremony !== sequence.school && !stepsDone.includes(sequence.school)
    ? { school: sequence.school, phase: sequence.phase } : undefined;
  return {
    v: 2,
    phase: phase as StoryPhase,
    ...(layout || s.stepLayout === EXPERIENCE_STEP_LAYOUT
      ? experienceLayoutFields(layout, savedStepRevision(s), savedStepFeatures(s.stepFeatures)) : {}),
    errandsDone: strings(s.errandsDone, STORY_ERRANDS.map(e => e.id)),
    bikeChoice: typeof s.bikeChoice === 'string' ? s.bikeChoice : null,
    ...(s.bikeOrderReady === true ? { bikeOrderReady: true as const } : {}),
    ...(s.schoolOnboarding === true ? { schoolOnboarding: true as const } : {}),
    ...(s.classConfirmed === true ? { classConfirmed: true as const } : {}),
    ...(s.highSchoolClassConfirmed === true ? { highSchoolClassConfirmed: true as const } : {}),
    ...(isSchoolEntrance(s.entranceHomeroom) ? { entranceHomeroom: s.entranceHomeroom } : {}),
    ...(isSchoolEntrance(s.entranceCeremony) ? { entranceCeremony: s.entranceCeremony } : {}),
    ...(entranceSequence ? { entranceSequence } : {}),
    ...(s.clubDayReady === true ? { clubDayReady: true as const } : {}),
    ...(s.clubLessonDone === true ? { clubLessonDone: true as const } : {}),
    ...(s.highSchoolLessonSeated === true ? { highSchoolLessonSeated: true as const } : {}),
    stageIndex,
    stepsDone,
    ...(s.juniorHighPromotionResolved === true ? { juniorHighPromotionResolved: true as const } : {}),
    ...(phase === 'stage' && stageIndex === 0 && s.pendingJuniorHighPromotion === true && stepsDone.includes('story.jh.admissions.school-life')
      ? { pendingJuniorHighPromotion: true as const } : {}),
    ...(Array.isArray(s.highSchoolTimeCards) ? { highSchoolTimeCards: strings(s.highSchoolTimeCards,
      [...stages.find(item => item.id === 'high-school')?.steps.map(step => step.eventId) ?? [], ...UNIV_INTERVIEW_CARD_IDS]) } : {}),
    ...(s.highSchoolClassroomGrade === 2 || s.highSchoolClassroomGrade === 3
      ? { highSchoolClassroomGrade: s.highSchoolClassroomGrade } : {}),
    ...(phase === 'stage' && isHomeReturnEvent(s.pendingHomeReturn) && stepsDone.includes(s.pendingHomeReturn)
      ? { pendingHomeReturn: s.pendingHomeReturn } : {}),
    ...(phase === 'stage' && s.pendingNeighborMove === true && stepsDone.includes('story.univ.living')
      ? { pendingNeighborMove: true as const } : {}),
    stepElapsed: s.v === 1 ? 0 : stepElapsed,
    ...(typeof cardDebit === 'number' && Number.isSafeInteger(cardDebit) && cardDebit >= 0 &&
        cardDebit <= UNIV_CARD_FIRST_DEBIT_YEN ? { univCardDebitYen: cardDebit } : {}),
    choices: choices(s.choices),
    ...(sanitizePlayerName(s.playerName) ? { playerName: sanitizePlayerName(s.playerName) } : {}),
  };
}
