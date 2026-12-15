import { createSchoolEntrance, createSchoolGym } from './world/school-campus';
import { storySeason } from './story/season';
import { partnerChat, partnerPlacements } from './story/partner';
import { schoolOutdoorWelcomeDays, syncSchoolOutdoorWelcome } from './world/school-outdoor-welcome';
import { toRuntime } from './world/runtime';
import { selectAmbientSeed } from './world/ambient-variation';
/** 起動：各部品を組み立てて接続するだけ。個別の処理は app/・ui/・input/ 以下に置く。 */
import { exposeDebug, FrameRecorder } from './app/debug';
import { startLoop } from './app/loop';
import { bagReviewOptions } from './app/bag-review';
import { clerkEvents } from './app/clerk-events';
import { schoolReviewOptions } from './app/school-review';
import { SchoolProcession } from './app/school-procession';
import { IndoorWanderers } from './app/indoor-wanderers';
import { ClassroomPupils } from './app/classroom-pupils';
import { CLASS_SEAT_ROOMS, classroomScene } from './world/school-class-seating';
import { isJuniorHighHomeroom, juniorHighClassroom } from './story/jh-classrooms';
import { CompanionFollower, CompanionTrainAside, companionHomeWarpAside } from './app/companion-follower';
import { CompanionTrainEffects } from './app/companion-train-effects';
import { LATER_PARENTS_GREETING_ID } from './story/experience/later-parents';
import { SchoolRenderPreparation } from './app/school-render-preparation';
import { prepareShopReview } from './app/shop-review';
import { bicycleCommerce, bicycleReviewState, BICYCLE_REVIEW_START } from './app/bicycle-commerce';
import { feetAtTile } from './core/coords';
import type { MapEventSink } from './core/types';
import { LocalSaveStore, saveFailureMessage, type SaveFailure, type SaveResult } from './app/local-save';
import { activeSaveKey } from './app/save-slot';
import { installLocalEventReview } from './app/local-event-review';
import { startRequest } from './app/start-mode';
import { installBgm } from './audio/bgm';
import { LifeEventDirector } from './events/director';
import { LifeState } from './events/life-state';
import { EarlyAllowance, earlyAllowanceEligible } from './story/allowance';
import { CHILDHOOD_SAMPLE_EVENTS } from './events/samples/childhood';
import { applyBagReviewFixture } from './data/bag-review-fixture';
import { PICDAYS_RECOVERY_PAGE } from './data/picdays-recovery';
import { PICDAYS_ACTIVITY_PAGE } from './data/picdays-shared-pc';
import { Controls } from './input/controls';
import { NpcDialogue, schoolConversationName } from './life/npc-dialogue';
import { Minimap } from './minimap/view';
import { AmbientTraffic } from './render/ambient-traffic';
import { Renderer } from './render/renderer';
import { PHONE_INITIAL_OWNED } from './phone/config';
import { PHONE_BUDGET_PROTOTYPE } from './phone/budget-config';
import { Game } from './session/game';
import { recoverInteriorPosition } from './state/save';
import { TRAIN_NETWORK, TRAVEL_STATIONS } from './travel/network';
import { TrainTravelPanel } from './travel/panel';
import { AvatarPanel } from './ui/avatar-panel';
import { HotbarPanel } from './ui/bag-hotbar/panel';
import { UiController } from './ui/controller';
import { $ } from './ui/dom';
import { Hud } from './ui/hud';
import { ElevatorPanel } from './ui/elevator-panel';
import { LifeEventPanel } from './ui/life-event-panel';
import { LifeProfilePanel } from './ui/life-profile';
import { Smartphone } from './ui/smartphone';
import { ShopPanel } from './ui/shop-panel';
import { StoryHud } from './ui/story-hud';
import { StoryGuidePanel } from './ui/story-guide';
import { PlayfieldViewport } from './ui/playfield-viewport';
import { StoryResultPanel } from './ui/story-result-panel';
import { lookStageFor } from './story/look-stage';
import { DialogLogPanel } from './ui/dialog-log-panel';
import { SavePanel } from './ui/save-panel';
import { LocalCloudReviewPanel } from './ui/local-cloud-review-panel';
import { DialogLog } from './events/dialog-log';
import { StoryDirector } from './story/director';
import { picDaysStoreListed } from './story/hs-flow';
import { friendAtInteraction, type StoryInteraction } from './story/friend-introductions';
import { storyMapGoals } from './story/map-goals';
import { STORY_EVENTS, storyExperienceEvents } from './story/events';
import { STORY_EXPERIENCES } from './story/experience/integration';
import { JH_GIFT_BOOK_ITEM, deliverJuniorHighGiftThanks, finishJuniorHighGift } from './story/experience/jh-gift';
import { localEventReviewScene } from './app/local-event-review-catalog';
import { experiencePhoneSignal } from './story/experience/scene';
import { activeExperiencePlacements, experienceWindowOpen, installExperiencePlacements, type ExperiencePlacement } from './story/experience/registry';
import { deliverPicDaysInvite, deliverHighSchoolChat, highSchoolChatScene, renderHighSchoolChoice } from './story/experience/hs-registration';
import { HS_REFERENCE_OFFER } from './story/experience/hs-career-scenes';
import { deliverHighSchoolTripReply, HS_SNS_PROFILE_ID, HS_FESTIVAL_PHOTO_ID, HS_TRIP_PHOTO_ID, HS_PHOTO_FOLLOWUP_ID } from './story/experience/hs-photo';
import { SOFTWARE_UPDATE_EVENT_ID } from './phone/software-update';
import { PUZZLE_PERMISSIONS_EVENT_ID } from './phone/puzzle-permissions';
import { renderUnivChoiceContent } from './story/experience/univ-controls';
import { renderParkChoiceContent } from './story/experience/jh-park-controls';
import { renderAccountChoiceContent } from './story/experience/jh-account-controls';
import { deliverJuniorHighAccountInvite, deliverJuniorHighInviteReply, juniorHighInviteChatScene } from './story/experience/jh-account';
import { renderClubChoiceContent } from './story/experience/jh-club-controls';
import { CutscenePanel } from './scenes/cutscene';
import { storyCutscene } from './scenes/library';
import { recordUnivWebVisit } from './story/experience/univ-registration';
import { recordLaterRefundContactVisit } from './story/experience/later-refund-call';
import { WORK_INVOICE_ID, markWorkInvoiceEvidence } from './story/experience/work-invoice';
import { WORK_PARTNER_CHAT } from './story/experience/work-registration';
import { LATER_REUNION_CHAT, LATER_REUNION_CONFIRMATION } from './story/experience/later-registration';
import { LATER_REUNION } from './story/experience/later-reunion';
import { HS_AOI_CONTACT, HS_TRIP_ALBUM_SEEN_FLAG, HS_TRIP_CONTACT } from './data/hs-phone';
import { parseStorySave } from './story/state';
import { highSchoolRoute } from './story/experience/hs-career';
import { buildWorld } from './world';
import { interactionDisplayName, namedFriendName } from './world/named-friends';
import { setChatReplyStage } from './phone/chat/model';
import { playerCallName, setPostSchoolRoute } from './core/player-name';
import { setPcContext } from './story/experience/pc/context';
import { renderAppChoiceContent } from './story/experience/app-screens';

const review = bagReviewOptions(window.location.search);
const params = new URLSearchParams(window.location.search);
const schoolReview = review.temporary ? schoolReviewOptions(params.get('schoolReview')) : undefined;
const world = buildWorld(undefined, schoolReview);
// Town review links use the existing temporary session and its authored, walkable entrance fronts.
const townReviewId = review.temporary && params.get('townReview');
const townReviewArea = townReviewId === 'main' ? world.areas.get('town-main')
  : townReviewId === 'neighbor' ? world.areas.get('town-neighbor') : undefined;
const townReviewPortal = townReviewArea?.def.portals.find(portal =>
  portal.facilityId === (townReviewId === 'main' ? 'shop-bookstore' : 'university'));
const townReviewStart = townReviewArea && townReviewPortal ? {
  areaId: townReviewArea.def.id,
  x: townReviewPortal.from.x + Math.floor((townReviewPortal.from.w ?? 1) / 2),
  y: townReviewPortal.from.y + 1, facing: 'down' as const,
} : undefined;
let train: TrainTravelPanel | undefined;
const bicycleReview = review.temporary && new URLSearchParams(window.location.search).get('bicycleReview') === '1';
let shopEvents: MapEventSink | undefined;
let allowance: EarlyAllowance | undefined;
const phoneOptions = { initialPhoneOwned: PHONE_INITIAL_OWNED, phoneDataConfig: PHONE_BUDGET_PROTOTYPE };
const saveStore = new LocalSaveStore(activeSaveKey());
const initialSave = review.temporary ? undefined : saveStore.inspect(world, phoneOptions);
const migratedLife = initialSave?.kind === 'valid' ? saveStore.migrateLife(initialSave) : undefined;
const saved = migratedLife?.data;
let pendingLifeMigration = migratedLife?.failure && initialSave?.kind === 'valid' ? initialSave : undefined;
// Story (docs/features/story.md): resumes from a story save. Otherwise the title screen's 「はじめから」 (which clears the save
// first) or `?story=1` starts a new one in place of a free-play save.
const legacyEventReview = localEventReviewScene(new URLSearchParams(location.search).get('localReview')) !== undefined;
const storySaved = bicycleReview ? bicycleReviewState() : parseStorySave(saved?.story, legacyEventReview ? undefined : STORY_EXPERIENCES.layout);
const requestedStart = startRequest();
const startNewStory = !review.temporary && (requestedStart?.mode === 'new' || new URLSearchParams(window.location.search).get('story') === '1');
const character = startNewStory && !storySaved && requestedStart?.mode === 'new' ? requestedStart.character : undefined;
const lifeState = character ? LifeState.create({ profile: character.profile })
  : saved && (storySaved || !startNewStory) ? LifeState.from(saved.life) : LifeState.fresh();
const useExperiences = !bicycleReview && !legacyEventReview && (storySaved !== null || startNewStory);
let giftBookQuantity = () => 0;
let storyWalletYen = () => 0;
const lifeEvents = new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS,
  ...(useExperiences ? storyExperienceEvents(lifeState, () => giftBookQuantity(), () => storyWalletYen()) : STORY_EVENTS)], lifeState);
const story = storySaved ? StoryDirector.resume(storySaved, lifeEvents)
  : startNewStory ? StoryDirector.newGame(lifeEvents, useExperiences, true, character?.name) : undefined;
const npcDialogue = new NpcDialogue();
const dialogueContext = () => {
  const stage = story && (story.phase === 'stage' || story.phase === 'milestone' || story.phase === 'finished') ? story.stage.id : 'prologue';
  return { stage: stage === 'university' ? highSchoolRoute(lifeState) : stage,
    phase: story?.phase, stepId: story?.currentStep?.eventId, stepsDone: story?.stepsDone ?? [],
    choices: story?.choices, schoolDay: story?.schoolDay, life: lifeState };
};
const knownFriendName = (name: string): boolean => !story ||
  story.knowsFriend(name === 'ハル' ? 'haru' : 'aoi');
const ambientSeed = selectAmbientSeed({
  development: import.meta.env.DEV,
  automated: navigator.webdriver === true,
  requested: params.get('ambientSeed'),
});
const game = new Game(world, { ...phoneOptions, ambientSeed, save: story && !storySaved ? undefined : saved,
  start: schoolReview?.start ?? townReviewStart,
  storyWebPages: story ? [...(useExperiences ? STORY_EXPERIENCES.webPages : []), PICDAYS_RECOVERY_PAGE, PICDAYS_ACTIVITY_PAGE] : undefined,
  actorName: actor => {
    const role = story && schoolConversationName(actor, dialogueContext());
    if (role) return role;
    const name = namedFriendName(actor);
    return name && !knownFriendName(name) ? actor.name : interactionDisplayName(actor);
  },
  ordinaryDialogue: (actor, areaId) => story && npcDialogue.next(actor, areaId, dialogueContext()),
  ...(story ? { initialPhoneOwned: false, start: bicycleReview ? BICYCLE_REVIEW_START : story.startPoint,
    portalGuard: portal => story.canUsePortal(portal), canRide: () => story.canRide } : {}), sink: {
  // clerk-event-routing.test.ts evaluates this expression with only shopEvents and lifeEvents bound.
  onMapEvent: event => (typeof allowance !== 'undefined' ? allowance?.onMapEvent(event) : undefined)
    ?? (typeof story !== 'undefined' ? story?.onMapEvent(event) : undefined) ?? lifeEvents.onMapEvent(event) ?? shopEvents?.onMapEvent(event)
    ?? (typeof train !== 'undefined' && train.tryOpen(event) ? { lines: [] } : undefined),
} });
giftBookQuantity = () => game.assets.quantity(JH_GIFT_BOOK_ITEM);
setPcContext({ passwordTokens: () => game.phone.savedPasswordTokens, playerName: playerCallName });
storyWalletYen = () => game.assets.moneyYen;
game.phone.restoreLegacySoftwareUpdate(story?.choices[SOFTWARE_UPDATE_EVENT_ID]);
game.phone.restoreLegacyPuzzlePermissions(story?.choices[PUZZLE_PERMISSIONS_EVENT_ID]);
if (character) game.setAppearance(character.appearance);
// 体の形（タイプA／B）は性別で決まる。みためでは変えられないので、以前に変えた保存も性別に合わせる。
const genderSilhouette = lifeState.profile.gender === 'female' ? 'type-b' : lifeState.profile.gender === 'male' ? 'type-a' : undefined;
if (story && genderSilhouette && game.appearance.silhouette !== genderSilhouette) game.setAppearance({ ...game.appearance, silhouette: genderSilhouette });
if (review.temporary && !schoolReview) applyBagReviewFixture(game.assets);
const shopReview = review.temporary && !schoolReview && prepareShopReview(game, new URLSearchParams(window.location.search).get('shopReview'));
game.phone.setVisible(!document.hidden);
const canvas = $<HTMLCanvasElement>('#view');
const renderer = new Renderer(canvas);
const ambientTraffic = new AmbientTraffic(canvas);
const controls = new Controls();
const frames = new FrameRecorder();
const schoolProcession = new SchoolProcession(game);
const schoolRenderPreparation = new SchoolRenderPreparation(game, renderer);

let savingSuspended = false;
let lastSaveFailure: SaveFailure | undefined;
function currentSave() {
  const data = game.serialize();
  if (story) data.story = story.save();
  data.life = lifeState.toJSON();
  // A draft is visible immediately, but autosave must preserve the last confirmed appearance.
  const confirmed = avatar.confirmedAppearance;
  if (confirmed) data.appearance = confirmed;
  return data;
}

function save(checkpoint = false): SaveResult {
  if (review.temporary || savingSuspended || train?.isDeparting) return { ok: true };
  const migration = pendingLifeMigration && saveStore.migrateLife(pendingLifeMigration);
  if (migration && !migration.failure) pendingLifeMigration = undefined;
  const result = migration?.failure
    ? { ok: false, reason: migration.failure } as const
    : saveStore.save(currentSave(), checkpoint);
  if (!result.ok && result.reason !== lastSaveFailure) hud.showToast(saveFailureMessage(result.reason));
  lastSaveFailure = result.ok ? undefined : result.reason;
  return result;
}

const avatar = new AvatarPanel(game, commit => {
  controls.clear();
  if (commit) save();
  ui.focusMap();
}, () => lookStageFor(story, game.area.def.id));
const minimap: Minimap = new Minimap(game, (): boolean => ui.mode === 'explore' && !game.inputLocked,
  () => { controls.clear(); ui.update(); },
  () => { controls.clear(); ui.update(); ui.focusMap(); }, () => storyMapGoals(story, lifeState), knownFriendName);
const ui: UiController = new UiController(game, controls, canvas, minimap, () => train);
ui.installElevator(new ElevatorPanel(game, $<HTMLElement>('#stage'), () => { controls.clear(); ui.update(); ui.focusMap(); }));
ui.registerPanel({ id: 'avatar', panel: avatar, open: () => avatar.open(), button: $<HTMLButtonElement>('#btn-avatar') });
const closeBag = () => { controls.clear(); ui.update(); ui.focusMap(); };
const bag = new HotbarPanel(game, closeBag, () => { controls.clear(); ui.focusMap(); }, save);
ui.registerPanel({ id: 'inventory', panel: bag, open: () => bag.open(), button: bag.button, shortcut: 'KeyI' });
const phone = new Smartphone(game.phone, $<HTMLElement>('#stage'), () => { controls.clear(); ui.focusMap(); },
  () => ({ remainingMb: game.phone.remainingDataMb, capacityMb: game.phone.dataCapacityMb }));
ui.registerPanel({ id: 'phone', panel: phone, open: () => phone.open(), button: phone.button,
  shortcut: 'KeyP', canOpen: () => phone.isAvailable });
game.phone.onChange(() => {
  game.phone.restoreLegacyPuzzlePermissions(story?.choices[PUZZLE_PERMISSIONS_EVENT_ID]);
  const permissions = game.phone.puzzlePermissions;
  if (permissions) story?.recordPuzzlePermissions(permissions);
  const signal = story && useExperiences ? experiencePhoneSignal(game.phone) : undefined;
  if (signal && story) {
    if (signal.type === 'web') recordUnivWebVisit(signal.target, story.experiencePosition, lifeState);
    if (story.currentStep?.eventId === WORK_INVOICE_ID) markWorkInvoiceEvidence(lifeState, signal);
    recordLaterRefundContactVisit(story.experiencePosition, lifeState, signal);
    story.observeExperiencePhone(signal);
  }
  save(); ui.update();
});
if (story && useExperiences) phone.setWebSearchExample(() => story.webSearchExample);
if (story && useExperiences) phone.setPicDaysStory(() => {
  const current = story.experiencePosition;
  const inHighSchool = current.stageId === 'high-school';
  return {
    profile: inHighSchool && current.stepId === HS_SNS_PROFILE_ID,
    festival: inHighSchool && current.stepId === HS_FESTIVAL_PHOTO_ID,
    trip: inHighSchool && current.stepId === HS_TRIP_PHOTO_ID ? 'current'
      : lifeState.experienced(HS_TRIP_PHOTO_ID) ? 'visible' : undefined,
    tripAlbum: lifeState.chose(HS_TRIP_PHOTO_ID, 'ask') ? 'removed' : lifeState.chose(HS_TRIP_PHOTO_ID, 'limit') ? 'friends' : 'public',
    seeTrip: () => {
      if (lifeState.flag(HS_TRIP_ALBUM_SEEN_FLAG)) return;
      lifeState.apply([{ kind: 'flag', flag: HS_TRIP_ALBUM_SEEN_FLAG, value: true }]);
      save();
    },
    dm: inHighSchool && current.stepId === HS_PHOTO_FOLLOWUP_ID ? 'pending'
      : lifeState.chose(HS_PHOTO_FOLLOWUP_ID, 'consult') ? 'consult'
      : lifeState.chose(HS_PHOTO_FOLLOWUP_ID, 'ignore') ? 'ignore' : undefined,
    safety: game.phone.picDaysSafety,
    takeSafetyAction: action => {
      if (!inHighSchool || current.stepId !== HS_PHOTO_FOLLOWUP_ID || !game.phone.takePicDaysSafetyAction(action)) return false;
      save(); return true;
    },
    respond: choice => {
      if (choice === 'consult' && !game.phone.picDaysSafety?.completed.includes('report')) return false;
      if (!story.completePicDaysMessage(choice)) return false;
      save(); return true;
    },
  };
});
if (story) phone.setPicDaysRecovery(() => {
  const status = story.picDaysRecoveryStatus;
  return status && { status, submit: () => {
    if (!story.requestPicDaysRecovery()) return false;
    save();
    return true;
  } };
});
if (story) phone.setPicDaysActivity(() => {
  const status = story.picDaysActivityStatus;
  return status && { status, submit: action => {
    if (!story.resolvePicDaysActivity(action)) return false;
    save();
    return true;
  } };
});
if (story && useExperiences) phone.setChatScenes(threadId => highSchoolChatScene(threadId, story.experiencePosition, lifeState, choice => {
  const outcome = story.completeTripPhoto(choice);
  if (!outcome) return;
  deliverHighSchoolTripReply(game.phone, choice, Date.now());
  save();
}) ?? juniorHighInviteChatScene(threadId, story.experiencePosition, lifeState, choice => {
  if (!story.completeJuniorHighInvite(choice)) return;
  deliverJuniorHighInviteReply(game.phone, choice, Date.now());
  save();
}));
allowance = new EarlyAllowance(lifeState, game.assets,
  () => !!story && earlyAllowanceEligible(story.phase, story.stage.id), save);
const companionTrainAside = new CompanionTrainAside();
const companion = new CompanionFollower();
const companionTrainEffects = new CompanionTrainEffects($<HTMLElement>('#stage'), canvas);
function showCompanionWarp(aside: { speaker: string; lines: string[] }): void {
  companion.warpBeside(game.area, game.player, story?.currentStep?.eventId);
  companionTrainEffects.warp(companion.location ?? game.player);
  if (!game.say(aside.speaker, aside.lines)) hud.showToast(aside.speaker + '「' + aside.lines[0] + '」');
}
train = new TrainTravelPanel(game, TRAIN_NETWORK, $<HTMLElement>('#stage'), {
  canOpen: () => ui.mode === 'explore',
  onOpen: () => { controls.clear(); save(); ui.update(); },
  onPurchase: save,
  onBoarded: () => {
    const line = companionTrainAside.boarded(story?.currentStep?.eventId);
    if (line) companionTrainEffects.shout(line, companion.location ?? game.player);
  },
  canSpend: amount => story?.phase !== 'errands' || story.errandsDone.includes('konbini') || game.assets.quantity('notebook') > 0 || game.assets.moneyYen - amount >= 160,
  // Preserve free return travel if the player is already stranded in the neighboring town.
  allowFareSupport: origin => allowance?.eligible() ? origin === 'station-neighbor'
    : story?.phase === 'stage' || story?.phase === 'milestone',
  onInsufficientFunds: price => allowance?.request(price),
  onClose: result => {
    const aside = companionTrainAside.finish(result);
    companionTrainEffects.clear();
    if (aside) showCompanionWarp(aside);
    controls.clear(); save(); ui.update(); ui.focusMap();
  },
  arrive: destination => game.arriveByTrain(destination),
});
const shop = new ShopPanel(game.assets, () => { controls.clear(); ui.focusMap(); }, save,
  () => ({ stats: renderer.stats, area: game.area, playerX: game.player.x, playerY: game.player.y }),
  (catalog, item, quantity, remaining) => {
    if (story?.phase !== 'errands' || story.errandsDone.includes('konbini') || game.assets.quantity('notebook') > 0) return;
    if (catalog === 'konbini' && item !== 'notebook') return 'あっ、お母さんに頼まれたのはノートだった。先にノートを買おう。';
    if (catalog === 'konbini' && quantity !== 1) return '今日はノートを1冊買えばいいんだった。';
    if (catalog !== 'konbini' && remaining < 160) return 'ノートを買うためのお金は残しておこう。';
  }, price => allowance?.request(price));
ui.registerPanel({ id: 'shop', panel: shop });
shopEvents = clerkEvents(game, ui, context => {
  const clerk = game.facingInteraction();
  const clerkFeet = clerk && feetAtTile(clerk.x, clerk.y);
  if (useExperiences && story?.stage.id === 'high-school' && game.area.def.id === 'neighbor-shop-bookstore-interior') {
    const catalog = { ...context.catalog, offers: [...context.catalog.offers, HS_REFERENCE_OFFER] };
    shop.open({ ...context, catalog }, clerkFeet);
  } else shop.open(context, clerkFeet);
});
const hud = new Hud(game, () => ui.primaryAction());
const bgm = installBgm(muted => hud.showToast(muted ? 'おんがく：オフ（M）' : 'おんがく：オン（M）'));
const dialogLog = new DialogLog();
const dialogLogPanel = new DialogLogPanel(dialogLog, $<HTMLElement>('#stage'), () => { controls.clear(); ui.update(); ui.focusMap(); });
ui.registerPanel({ id: 'log', panel: dialogLogPanel, open: () => { dialogLog.observe(game.dialog); dialogLogPanel.open(); }, button: dialogLogPanel.button, shortcut: 'KeyL', allowDuringDialog: true });
const savePanel = new SavePanel(saveStore, world, {
  save,
  leave: () => {
    savingSuspended = true;
    const url = new URL(location.href);
    for (const key of ['skipOpening', 'story', 'review', 'shopReview', 'bicycleReview']) url.searchParams.delete(key);
    location.assign(url.href);
  },
  restored: () => { savingSuspended = true; location.reload(); },
}, () => { controls.clear(); ui.update(); ui.focusMap(); });
const cloudReview = new URLSearchParams(location.search).get('localReview') === 'save'
  ? new LocalCloudReviewPanel({ getCurrentSave: currentSave, onRestore: async data => {
    const result = saveStore.replace(data, world, phoneOptions);
    if (!result.ok) { hud.showToast(saveFailureMessage(result.reason)); return false; }
    savingSuspended = true; location.reload(); return true;
  } }) : undefined;
if (cloudReview) savePanel.cloudHost.append(cloudReview.root);
ui.registerPanel({ id: 'save', panel: savePanel, open: () => { savePanel.open(); cloudReview?.refresh(); }, button: savePanel.button,
  shortcut: 'KeyO', canOpen: () => !review.temporary });
const lifeEventPanel = new LifeEventPanel(game, lifeEvents, outcome => {
  controls.clear();
  if (outcome.deferred) { story?.onLifeOutcome(outcome); return; }
  dialogLog.choice(outcome.choice.label);
  const gift = useExperiences ? finishJuniorHighGift(game.assets, outcome) : undefined;
  story?.onLifeOutcome(outcome);
  if (gift) deliverJuniorHighGiftThanks(game.phone, gift, Date.now());
  if (useExperiences && outcome.event.id === LATER_REUNION.id && outcome.choice.id === 'phone') {
    deliverStoryChat(LATER_REUNION_CONFIRMATION);
  }
  save();
}, () => dialogLogPanel.isOpen, useExperiences ? (container, pending, choose) =>
  renderHighSchoolChoice(container, pending, choose, game.assets, lifeState, game.appearance) || renderUnivChoiceContent(container, pending, choose) || renderParkChoiceContent(container, pending, choose) || renderClubChoiceContent(container, pending, choose, game.appearance) || renderAccountChoiceContent(container, pending, choose) || renderAppChoiceContent(container, pending, choose) : undefined);
const storyResult = story ? new StoryResultPanel($<HTMLElement>('#stage'), () => {
  bgm.setEnding(false);
  controls.clear(); ui.update(); ui.focusMap();
}, () => {
  // 人生を終えたあと、保存してからタイトル画面（オープニング）を開き直す。
  save();
  const url = new URL(location.href);
  for (const key of ['skipOpening', 'story']) url.searchParams.delete(key);
  location.assign(url.href);
}) : undefined;
if (storyResult && story) {
  // 振り返り画面（エンディング）を開いている間はエンディングの曲を流す。
  ui.registerPanel({ id: 'result', panel: storyResult, open: () => { bgm.setEnding(true); storyResult.open(story.evaluate(), lifeState.changeHistory()); },
    shortcut: 'KeyR', canOpen: () => story.phase === 'finished' });
}
const guide = new StoryGuidePanel($<HTMLElement>('#stage'), () => { controls.clear(); ui.update(); ui.focusMap(); }, () => ui.touchEnabled);
ui.registerPanel({ id: 'story-guide', panel: guide, open: () => guide.open({ kind: 'guide' }), shortcut: 'KeyF', allowDuringDialog: true });
const cutscene = new CutscenePanel($<HTMLElement>('#stage'), () => { controls.clear(); ui.update(); ui.focusMap(); });
ui.registerPanel({ id: 'story-cutscene', panel: cutscene, allowDuringDialog: true });
const helpButton = document.createElement('button');
helpButton.type = 'button'; helpButton.className = 'panel story-guide-help'; helpButton.textContent = '操作方法'; helpButton.setAttribute('aria-label', '操作方法をもう一度見る');
helpButton.addEventListener('click', () => ui.openPanel('story-guide'));
$<HTMLElement>('#stage').append(helpButton);
// ストーリーの間は、PicDays を高校の SNS 導入からストアに載せる。自由プレイ・レビュー環境は従来どおり全件載せる。
if (story && useExperiences) game.phone.setStoreListing(id => id !== 'picdays' || picDaysStoreListed(story));
story?.attach({
  present: presentation => {
    if (presentation.kind === 'school') {
      controls.clear();
      return schoolProcession.start(presentation.school, presentation.phase);
    }
    return presentation.kind === 'cutscene'
      ? ui.openPanel('story-cutscene', () => cutscene.open(presentation.scene, storyCutscene(presentation.scene, game.appearance, story.stage.id)))
      : ui.openPanel('story-guide', () => guide.open(presentation));
  },
  experienceAssets: useExperiences ? game.assets : undefined,
  useWebShopping: true,
  say: (speaker, lines, sources) => game.say(speaker, lines, sources),
  warp: spawn => game.warp(spawn),
  areaId: () => game.player.areaId,
  hasMapInteraction: (areaId, eventKey, kind) => game.world.areas.get(areaId)?.interactions.some(actor =>
    actor.eventKey === eventKey && (!kind || actor.kind === kind)) ?? false,
  seatAt: (areaId, eventKey) => game.seatAt(eventKey, areaId),
  playerPosition: () => game.player,
  setPhoneOwned: owned => game.phone.setOwned(owned, useExperiences && story?.phase === 'errands' && owned),
  softwareUpdate: () => game.phone.softwareUpdate,
  picDaysProgress: () => game.phone.picDaysProgress,
  screenPinStrength: () => game.phone.screenPinStrength,
  memoLinkProgress: () => game.phone.memoLinkProgress,
  exchangeFriendContact: id => game.phone.exchangeFriendContact(id),
  hasFriendContact: id => game.phone.friendAccounts.some(friend => friend.id === id),
  nearbyFriend: ids => {
    if (renderer.stats.fading || game.riding || train?.isOpen) return;
    const areaId = game.player.areaId;
    const actor = game.adjacentNpc(target => {
      if (!namedFriendName(target)) return false;
      const id = friendAtInteraction({ areaId, eventKey: target.eventKey });
      return id !== undefined && ids.includes(id);
    });
    if (actor) return { type: 'interact', areaId, eventKey: actor.eventKey, interactionId: actor.id } satisfies StoryInteraction;
  },
  saveProgress: () => {
    const target = story?.schoolEntranceTarget;
    schoolProcession.returnAfterCeremony(target && 'eventKey' in target ? target.eventKey : undefined);
    save();
  },
  changeMoney: delta => game.assets.changeMoney(delta).ok,
  addItem: id => game.assets.addItem(id, 1).ok,
  money: () => game.assets.moneyYen,
  itemCount: id => game.assets.quantity(id),
  notice: text => hud.showToast(text),
  deliverMail: (id, mail) => { game.phone.deliverMail({ ...mail, links: mail.links?.map(link => ({ ...link })), id, atMs: Date.now() }); },
  showResult: evaluation => {
    save();
    if (storyResult) ui.openPanel('result', () => { bgm.setEnding(true); storyResult.open(evaluation, lifeState.changeHistory()); });
  },
});
let currentPlacements: ExperiencePlacement[] = [];
let currentGymMode: string | undefined;
let currentOutdoorWelcomeMode: string | undefined;
let restorePlacements: (() => void) | undefined;
let chatStep: string | undefined;
let picDaysInviteStep: string | undefined;
function deliverStoryChat(source: { threadId: string; id: string; text: string }): void {
  // 主人公が女性なら、結婚の約束はハルから、再会の誘いはアオイから届く。
  const chat = partnerChat(source, lifeState, WORK_PARTNER_CHAT.threadId, LATER_REUNION_CONFIRMATION.threadId);
  const contact = chat.threadId === WORK_PARTNER_CHAT.threadId ? HS_AOI_CONTACT : HS_TRIP_CONTACT;
  if (game.phone.ensureChatThread(chat.threadId, contact)) {
    game.phone.deliverChatMessage(chat.threadId, { id: chat.id, from: contact.id, text: chat.text, atMs: Date.now() });
  }
}
function syncStoryExperiences(): void {
  if (!story || !useExperiences) return;
  const position = story.experiencePosition;
  // 主人公が女性なら、結婚相手として置く人をハルにする。
  const active = activeExperiencePlacements(STORY_EXPERIENCES.placements, position, lifeState);
  if (position.stageId === 'junior-high' && story.phase === 'milestone' && story.juniorHighGrade === 3) {
    active.push(...STORY_EXPERIENCES.juniorHighMilestonePlacements);
  }
  const placements = partnerPlacements(active, lifeState, position.stageId);
  const juniorCeremony = position.stageId === 'junior-high' && position.stepId === 'story.jh.entrance';
  const highCeremony = position.stageId === 'high-school' && (position.stepId === 'story.hs.entrance' ||
    (!!position.stepId?.startsWith('story.hs.arrival.') && position.stepId.endsWith('.classroom')));
  const gymMode = `${juniorCeremony}:${highCeremony}`;
  const outdoorDays = schoolOutdoorWelcomeDays({ ...position, awaitingClubDay: story?.awaitingClubDay });
  const outdoorMode = `${outdoorDays.school}:${outdoorDays['high-school']}`;
  if (gymMode !== currentGymMode || outdoorMode !== currentOutdoorWelcomeMode || placements.length !== currentPlacements.length || placements.some((item, index) => item !== currentPlacements[index])) {
    restorePlacements?.();
    if (outdoorMode !== currentOutdoorWelcomeMode) {
      syncSchoolOutdoorWelcome(world, outdoorDays);
      currentOutdoorWelcomeMode = outdoorMode;
    }
    if (gymMode !== currentGymMode) {
      for (const [prefix, ceremony] of [['school', juniorCeremony], ['high-school', highCeremony]] as const) {
        const gym = createSchoolGym(prefix, ceremony);
        world.areas.set(gym.id, toRuntime(gym));
        const entrance = createSchoolEntrance(prefix, ceremony);
        world.areas.set(entrance.id, toRuntime(entrance));
        if (game.player.areaId === gym.id && game.seated) game.player = { ...game.player };
      }
      currentGymMode = gymMode;
    }
    restorePlacements = installExperiencePlacements(world, placements);
    currentPlacements = placements;
    const recovered = !schoolProcession.active && recoverInteriorPosition(game.area, game.player, game.seated);
    if (recovered) game.player = recovered;
  }
  if ((position.stepId === HS_SNS_PROFILE_ID || position.stepId === HS_FESTIVAL_PHOTO_ID) &&
      picDaysInviteStep !== position.stepId && deliverPicDaysInvite(position, game.phone, Date.now())) {
    picDaysInviteStep = position.stepId;
  }
  if (chatStep !== position.stepId) {
    chatStep = position.stepId;
    deliverHighSchoolChat(position, game.phone, Date.now());
    deliverJuniorHighAccountInvite(position, game.phone, Date.now());
    for (const chat of [WORK_PARTNER_CHAT, LATER_REUNION_CHAT]) {
      if (experienceWindowOpen(chat.at, position, lifeState)) deliverStoryChat(chat);
    }
  }
}
const localEventReview = installLocalEventReview(game, story);
game.phone.setWebCommerce(bicycleCommerce(story, label => { dialogLog.choice(label); save(); }, offer => {
  const domain = new URL(offer.address).hostname;
  game.phone.deliverMail({
    id: 'bicycle-order-' + offer.choiceId, from: offer.seller, fromAddress: 'order@' + domain,
    to: game.phone.gameMailAddress, subject: 'ご注文受付のお知らせ',
    body: 'ご注文ありがとうございます。以下の内容で注文を受け付けました。\n\n商品：通学用シティサイクル\n商品価格：' +
      offer.priceYen.toLocaleString('ja-JP') + '円\n\nご注文内容は購入先の案内をご確認ください。\n\n' + offer.seller + '　注文受付窓口',
    atMs: Date.now(),
  });
}));
const storyHud = story && new StoryHud(story, !storySaved, () => allowance?.hint());
const lifeProfile = new LifeProfilePanel($<HTMLElement>('#stage'), $<HTMLElement>('#hud'), lifeState, () => {
  controls.clear(); ui.update(); ui.focusMap();
});
ui.registerPanel({ id: 'life-profile', panel: lifeProfile, open: () => lifeProfile.open(), shortcut: 'KeyG' });
lifeProfile.button.addEventListener('click', () => { ui.openPanel('life-profile'); });

if (storyResult) {
  $<HTMLElement>('#story-hud').append(storyResult.button);
  storyResult.button.addEventListener('click', () => { ui.openPanel('result'); });
}
// 「じたくへ」：ストーリー中は今の住まい（一人暮らしなら隣町のアパート）へ戻る。
// reset で会話・選択を閉じてから、必要なら今の住まいへ移す。
ui.bind({ onReset: () => {
  if (game.inputLocked) return;
  const before = { ...game.player };
  const stepId = story?.currentStep?.eventId;
  companionTrainEffects.clear();
  game.reset();
  const arrived = story && game.warp(story.homePoint);
  if (arrived && stepId === story?.currentStep?.eventId) {
    const aside = companionHomeWarpAside(stepId, before, game.player);
    if (aside) showCompanionWarp(aside);
  }
  save();
} });
window.addEventListener('keydown', event => bag.handleHudKey(event, ui.mode === 'explore' && !game.inputLocked));
exposeDebug(game, renderer, frames);
// Verification hook for scripts/e2e-story.mjs (read-only use; does not change the game).
if (story) (window as unknown as { __slgStory?: StoryDirector }).__slgStory = story;
(window as unknown as { __slgSchoolProcession?: SchoolProcession }).__slgSchoolProcession = schoolProcession;
if (shopReview && new URLSearchParams(location.search).get('shopScene') !== '1') game.action();
if (new URLSearchParams(location.search).get('localReview') === 'mail') {
  game.phone.open(); game.phone.launch('mail'); game.phone.openMail('local-review-library');
}

game.on(event => {
  if (event.type === 'edge' && world.variant.edgeMessage) hud.showToast(world.variant.edgeMessage);
  if (event.type === 'area-enter') save();
});
// Mail can arrive while exploring; an open inbox already shows it.
game.phone.onMailArrive(mail => {
  if (!mail.folder && game.phone.mailNotifications && game.phone.isOwned && !(game.phone.isOpen && game.phone.currentApp?.id === 'mail')) hud.showToast('メールが とどきました（P）');
});
window.addEventListener('pagehide', () => { controls.clear(); save(); });
if (!review.temporary) {
  // The life seed is persisted before a fresh story can reach its first decision.
  if ((startNewStory && !storySaved) || migratedLife?.failure) save();
  setInterval(save, 3000);
}

const playfield = new PlayfieldViewport($<HTMLElement>('#stage'), $<HTMLElement>('.bag-quick-hud'),
  (width, height, density, tilesAcross, top) => {
    canvas.style.top = `${top}px`;
    renderer.resize(width, height, density, tilesAcross);
  });
// Train choreography calculates its entry/exit positions for the 26-tile camera.
const railwayAreas = new Set(TRAVEL_STATIONS.flatMap(station => [station.boarding.areaId, station.arrival.areaId]));
const updatePlayfield = () => playfield.update(game.area.def.kind === 'indoor', railwayAreas.has(game.area.def.id));
updatePlayfield();

// 店のお客さん・廊下の生徒の一部を歩き回らせる（2026-12-08 のテストプレイの指摘）。
const wanderers = new IndoorWanderers();
// 教室の生徒は、場面（登校・授業・休み時間・放課後）に合わせて席に座る・立つ・帰る（#394 §1）。
const classroomPupils = new ClassroomPupils();

const loop = startLoop({
  beforeFrame: updatePlayfield,
  input: onAutoRunReady => ui.movementInput(onAutoRunReady),
  update: (dt, input) => {
    syncStoryExperiences();
    schoolProcession.setTeacherPending(story?.schoolTeacherPending);
    schoolProcession.setCeremonyView(story?.schoolSequence?.phase === 'ceremony');
    const locked = !!story?.schoolSequence || schoolProcession.active;
    if (game.inputLocked !== locked) { controls.clear(); game.setInputLocked(locked); }
    game.advanceAmbient(dt);
    if (schoolProcession.active) {
      if (ui.mode === 'explore' && !document.hidden) schoolProcession.update(dt);
    } else if (!minimap.isOpen) game.update(dt, input);
    story?.tick(dt, !schoolProcession.active && ui.mode === 'explore' && !game.dialog && !lifeEventPanel.isOpen && !lifeEvents.pending && !document.hidden, !!localEventReview?.freezeProgress);
    if (!story?.schoolSequence && !schoolProcession.active && game.inputLocked) { controls.clear(); game.setInputLocked(false); }
    const activeClassroom = CLASS_SEAT_ROOMS.includes(game.area.def.id) &&
      (!isJuniorHighHomeroom(game.area.def.id) || game.area.def.id === juniorHighClassroom(story?.juniorHighGrade ?? 1).areaIds[0]);
    if (!activeClassroom) classroomPupils.leave();
    wanderers.update(dt, game.area, game.player, ui.mode !== 'explore' || !!game.dialog || schoolProcession.active || game.inputLocked || document.hidden, game.moving);
    if (activeClassroom) classroomPupils.update(dt, game.area, game.player, ui.mode !== 'explore' || !!game.dialog || schoolProcession.active || game.inputLocked || document.hidden, classroomScene(story?.currentStep?.eventId, game.seated, !!(story?.awaitingClubLesson || story?.awaitingHighSchoolLesson)));
    companion.update(dt, game.area, game.player, story?.currentStep?.eventId, lifeEvents.state.experienced(LATER_PARENTS_GREETING_ID));
  },
  draw: now => {
    const seconds = now / 1000;
    // 制服は学校の建物の中だけ。序章と学校の外は私服。
    renderer.lifeStage = lookStageFor(story, game.area.def.id);
    renderer.season = storySeason(story);
    setChatReplyStage(story?.stage.id);
    setPostSchoolRoute(story?.postSchoolRoute);
    const view = wanderers.decorate(classroomPupils.decorate(schoolProcession.view(game, { width: canvas.width, height: canvas.height })));
    // The classmate stays behind until the destination choreography releases control.
    renderer.draw(companionTrainAside.pending && train?.isOpen && !train.isDeparting ? view : companion.decorate(view), seconds);
    ambientTraffic.draw(game, game.ambientLife, renderer.stats);
    companionTrainEffects.update(now, game.area.def.id, renderer);
    if (!document.hidden) schoolRenderPreparation.tick(story?.schoolTeacherPending ?? story?.schoolSequence?.school);
  },
  measuring: () => frames.recording,
  afterFrame: (now, frame, input) => {
    game.updatePhoneLocation();
    phone.update();
    frames.record(now, frame, input, game, renderer);
    avatar.drawPreview(now);
    lifeEventPanel.update();
    dialogLog.observe(game.dialog);
    story?.observeDialog(game.dialog);
    storyHud?.update();
    if (storyResult) {
      storyResult.button.hidden = story?.phase !== 'finished';
      storyResult.button.disabled = ui.mode !== 'explore';
    }
    hud.update(now);
    lifeProfile.button.disabled = ui.mode !== 'explore' || game.inputLocked;
    ui.update();
    bag.update(ui.mode === 'explore' && !game.inputLocked);
    minimap.update();
  },
});
document.addEventListener('visibilitychange', () => {
  game.phone.setVisible(!document.hidden);
  controls.clear(); loop.resetClock(); save();
});
ui.focusMap();
