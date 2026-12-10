import { registerGameAccount } from './helpers/game-account';
import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { UNIV_CARD_REVIEW_MAIL_ID } from '../src/data/univ-card-mail';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import { validateLifeEvents } from '../src/events/life-events';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { STORY_ADVANCE_EVENT, STORY_BED_KEY, STORY_HOME_FACILITY, STORY_BEDROOM, STORY_BIKE, STORY_ERRAND_ALLOWANCE_YEN, STORY_ERRANDS, STORY_STAGES, type StoryErrand } from '../src/story/config';
import { errandPrice, meetsCondition, StoryDirector } from '../src/story/director';
import { STORY_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { HS_FATHER_CAREER_ID, HS_FATHER_FESTIVAL_ID } from '../src/story/experience/hs-father';
import { JH_ACCOUNT_ID, deliverJuniorHighAccountInvite } from '../src/story/experience/jh-account';
import { JH_MEMO_RANKING_ID } from '../src/story/experience/jh-memo-ranking';
import { JH_GIFT_ID, JH_GIFT_PREPARE_ID } from '../src/story/experience/jh-gift';
import { JH_FATHER_BIKE, JH_FATHER_BIKE_ID } from '../src/story/experience/jh-father';
import { activeExperiencePlacements, experienceWindowOpen, installExperiencePlacements } from '../src/story/experience/registry';
import { INCIDENT_PARENT } from '../src/story/experience/later-registration';
import { LATER_FATHER_EXPERIENCE } from '../src/story/experience/later-father';
import { LATER_REFUND_CONTACT_CHECK_ID } from '../src/story/experience/later-refund-call';
import { UNIV_RESPONSE_EPISODES } from '../src/story/experience/univ-registration';
import { UNIV_FATHER } from '../src/story/experience/univ-father';
import { UNIV_SECURITY } from '../src/story/experience/univ-security';
import { OPTIONAL_STORY_EVENTS } from '../src/story/optional';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave } from '../src/story/state';
import { evaluateLife, moneyPoints } from '../src/story/score';
import { buildWorld } from '../src/world';
import { LANDMARKS } from '../src/world/landmarks';
import { INTERIOR_ENTRIES } from '../src/world/interiors';
import { SOFTWARE_UPDATE_EVENT_ID, SOFTWARE_UPDATE_MAIL_ID, SOFTWARE_UPDATE_SCREEN } from '../src/phone/software-update';
import { CONTACT_SPAM_EVENT_ID, CONTACT_SPAM_REVOKED, PUZZLE_PERMISSIONS_EVENT_ID } from '../src/phone/puzzle-permissions';
import { PICDAYS_RECOVERY_EVENT_ID } from '../src/data/picdays-recovery';

function setup(saved?: ReturnType<StoryDirector['save']>, gameSave?: unknown, useWebShopping = false, rollSeed?: number) {
  const progress = rollSeed === undefined ? undefined : new LifeState({ rollSeed });
  const life = new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...(progress ? storyExperienceEvents(progress) : STORY_EVENTS)], progress);
  const story = saved ? StoryDirector.resume(saved, life) : StoryDirector.newGame(life, progress !== undefined);
  const notices: string[] = [];
  const mails: string[] = [];
  const game = new Game(buildWorld(), { save: gameSave, initialPhoneOwned: false, start: story.startPoint,
    portalGuard: p => story.canUsePortal(p), canRide: () => story.canRide,
    sink: { onMapEvent: e => story.onMapEvent(e) ?? life.onMapEvent(e) } });
  game.phone.restoreLegacySoftwareUpdate(story.choices[SOFTWARE_UPDATE_EVENT_ID]);
  game.phone.restoreLegacyPuzzlePermissions(story.choices[PUZZLE_PERMISSIONS_EVENT_ID]);
  game.phone.onChange(() => {
    if (game.phone.puzzlePermissions) story.recordPuzzlePermissions(game.phone.puzzlePermissions);
  });
  story.attach({
    experienceAssets: progress ? game.assets : undefined,
    useWebShopping,
    say: (s, l, sources) => game.say(s, l, sources), warp: sp => game.warp(sp), areaId: () => game.player.areaId,
    playerPosition: () => game.player,
    setPhoneOwned: o => game.phone.setOwned(o), changeMoney: d => game.assets.changeMoney(d).ok,
    ...(progress ? {
      exchangeFriendContact: (id: 'haru' | 'aoi') => game.phone.exchangeFriendContact(id),
      hasFriendContact: (id: 'haru' | 'aoi') => game.phone.friendAccounts.some(friend => friend.id === id),
    } : {}),
    softwareUpdate: () => game.phone.softwareUpdate,
    memoLinkProgress: () => game.phone.memoLinkProgress,
    addItem: id => game.assets.addItem(id, 1).ok, money: () => game.assets.moneyYen,
    itemCount: id => game.assets.quantity(id), notice: t => { notices.push(t); },
    deliverMail: (id, mail) => {
      mails.push(id);
      game.phone.deliverMail({ ...mail, links: mail.links?.map(link => ({ ...link })), id, atMs: 1_000 });
    },
  });
  /** One frame of the real loop: the story only advances while nothing is on screen. */
  const tick = (dt = 0.1) => story.tick(dt, !game.dialog && !life.pending);
  const closeDialogs = () => { for (let i = 0; i < 50 && game.dialog; i++) game.action(); };
  /** Read everything the story wants to say, without letting stage time pass. */
  const settle = () => { for (let i = 0; i < 30; i++) { closeDialogs(); tick(0); } closeDialogs(); };
  const choose = (choiceId: string) => {
    closeDialogs();
    const outcome = life.choose(choiceId);
    expect(outcome).not.toBeNull();
    story.onLifeOutcome(outcome!);
    game.say('', outcome!.lines); closeDialogs();
  };
  const talk = (eventKey: string, areaIds?: readonly string[]) => {
    for (const area of game.world.areas.values()) {
      if (areaIds && !areaIds.includes(area.def.id)) continue;
      const target = area.interactions.find(i => i.eventKey === eventKey);
      if (!target) continue;
      for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
        const p = feetAtTile(x, y);
        if (!canStand(area, p.x, p.y)) continue;
        for (const facing of ['up', 'right', 'down', 'left'] as const) {
          game.player = { areaId: area.def.id, ...p, facing };
          if (game.facingInteraction()?.id === target.id) { game.action(); return; }
        }
      }
    }
    throw new Error(`no reachable interaction for ${eventKey}`);
  };
  /** Warp onto the first tile the player can stand on in the area. */
  const goTo = (areaId: string) => {
    const area = game.world.areas.get(areaId)!;
    for (let y = 1; y < area.height; y++) for (let x = 1; x < area.width; x++) {
      if (canStand(area, feetAtTile(x, y).x, feetAtTile(x, y).y) && game.warp({ areaId, x, y, facing: 'up' })) return;
    }
    throw new Error(`cannot stand in ${areaId}`);
  };
  /** Do one errand: talk to its person, or for a purchase errand buy the item as the shop screen would. */
  const errand = (item: StoryErrand) => {
    if (item.buy) {
      // The story leaves the clerk to the shop screen (not wired here, so the clerk's usual line shows).
      talk(item.eventKey);
      expect(story.errandsDone).not.toContain(item.id);
      closeDialogs();
      expect(game.assets.apply({ moneyDeltaYen: -errandPrice(item)!, itemDeltas: [{ itemId: item.buy.itemId, quantityDelta: 1 }] }).ok).toBe(true);
      settle();
      return;
    }
    talk(item.eventKey); closeDialogs();
  };
  return { life, story, game, notices, mails, goTo, tick, settle, closeDialogs, choose, talk, errand };
}

function installAvailableUpdate(t: ReturnType<typeof setup>): void {
  const phone = t.game.phone;
  if (phone.softwareUpdate?.status !== 'available') return;
  phone.open(); phone.launch('settings'); phone.navigate(SOFTWARE_UPDATE_SCREEN);
  expect(phone.installSoftwareUpdate()).toBe(true);
  phone.close();
}

const notebookPrice = errandPrice(STORY_ERRANDS.find(e => e.buy)!)!;

/** Walk the prologue until the first stage starts (choosing the given bicycle site). */
function finishPrologue(t: ReturnType<typeof setup>, site = 'site-a') {
  t.settle();
  t.talk('home.mother'); t.closeDialogs();
  for (const errand of STORY_ERRANDS) t.errand(errand);
  t.settle();
  t.talk('home.mother');
  if (t.story.canOrderBicycle) {
    t.closeDialogs();
    expect(t.story.purchaseBicycle(site)).toBe(true);
  } else {
    t.choose(site);
  }
  t.settle();
}

const PROLOGUE_ERRAND_EVENT = 'prologue.errands';
const eventCategories = new Map<string, 'daily' | 'security'>([
  [PROLOGUE_ERRAND_EVENT, 'daily'],
  ...STORY_EXPERIENCE_EVALUATION.map(event => [event.id, event.category] as const),
]);
const securityEpisode = new Map<string, string>([
  ...Object.entries(INCIDENT_PARENT),
  ...UNIV_RESPONSE_EPISODES.map(([incident, response]) => [response, incident] as const),
]);
const dailyEpisode = new Map<string, string>([
  [JH_GIFT_PREPARE_ID, JH_GIFT_ID],
  [UNIV_FATHER.notebook, UNIV_FATHER.firstDay],
  ...LATER_FATHER_EXPERIENCE.events.map(event => [event.id, LATER_FATHER_EXPERIENCE.steps[0].eventId] as const),
]);
const sampledDailyExperiences = new Set<string>([HS_FATHER_FESTIVAL_ID, HS_FATHER_CAREER_ID, UNIV_FATHER.notebook, UNIV_FATHER.firstDay]);

function eventRatioRow(route: string, era: string, events: ReadonlySet<string>) {
  let daily = 0;
  let security = 0;
  const dailyEpisodes = new Set<string>();
  const securityEpisodes = new Set<string>();
  for (const eventId of events) {
    const category = eventCategories.get(eventId);
    if (!category) throw new Error('集計対象のイベント定義が見つかりません: ' + eventId);
    if (category === 'daily') {
      daily++;
      dailyEpisodes.add(dailyEpisode.get(eventId) ?? eventId);
    } else {
      security++;
      securityEpisodes.add(securityEpisode.get(eventId) ?? eventId);
    }
  }
  const share = (dailyCount: number, securityCount: number) => dailyCount + securityCount === 0
    ? '—' : (100 * dailyCount / (dailyCount + securityCount)).toFixed(1) + '%';
  return {
    集計: route,
    年代: era,
    '出来事（日常:SEC）': daily + ':' + security,
    '話数（日常:SEC）': dailyEpisodes.size + ':' + securityEpisodes.size,
    '日常の割合（出来事）': share(daily, security),
    '日常の割合（話数）': share(dailyEpisodes.size, securityEpisodes.size),
  };
}

function eventRatioRows(route: string, eventsByEra: ReadonlyMap<string, ReadonlySet<string>>) {
  const total = new Set([...eventsByEra.values()].flatMap(events => [...events]));
  return [
    ...Array.from(eventsByEra, ([era, events]) => eventRatioRow(route, era, events)),
    eventRatioRow(route, '全体', total),
  ];
}

describe('story flow', () => {
  it.each([false, true])('restores a parallel revision 5 save around the ranking checkpoint (passed: %s)', passed => {
    // A parallel build recorded its feature marks without the ranking mark. An untagged revision 5 save is a released main save and already has it.
    const previous = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stepRevision: 5, stepFeatures: [], stageIndex: 0,
      stepsDone: ['story.jh.entrance', 'story.jh.club', JH_ACCOUNT_ID, ...(passed ? [PUZZLE_PERMISSIONS_EVENT_ID] : [])],
      choices: { [JH_ACCOUNT_ID]: 'friend-play', ...(passed ? { [PUZZLE_PERMISSIONS_EVENT_ID]: 'deny' } : {}) } };
    const resumed = parseStorySave(previous, STORY_EXPERIENCES.layout)!;
    const t = setup(resumed, undefined, false, 6);
    const phone = t.game.phone;
    phone.exchangeFriendContact('haru');
    phone.open(); phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
    expect(registerGameAccount(phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    expect(phone.recordPuzzle(12, 'win', { size: 24, points: 24 }, 'haru')).toBe(true);
    phone.close();
    expect(resumed.stepRevision).toBeGreaterThan(5);
    expect(resumed.stepsDone.includes(JH_MEMO_RANKING_ID)).toBe(passed);
    expect(t.story.currentStep?.eventId).toBe(passed ? SOFTWARE_UPDATE_EVENT_ID : JH_MEMO_RANKING_ID);
    expect(resumed.choices).toEqual(previous.choices);
    expect(t.life.state.experienced(JH_MEMO_RANKING_ID)).toBe(false);
    expect(parseStorySave(resumed, STORY_EXPERIENCES.layout)).toEqual(resumed);
  });

  it('resumes a revision 2 save after the parents scene without replaying the new repair-day activity', () => {
    const previous = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stepRevision: 2, stageIndex: 4,
      stepsDone: ['story.later.promotion', 'story.later.child-game', 'story.later.home', 'story.later.parents'],
      choices: { 'story.later.parents': 'service', 'story.work.usb': 'report', 'story.work.account-sale': 'check' } };
    const resumed = parseStorySave(previous, STORY_EXPERIENCES.layout)!;
    const t = setup(resumed, undefined, false, 6);
    expect(t.story.currentStep?.eventId).toBe('story.later.retire');
    expect(resumed.stepRevision).toBe(newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout).stepRevision);
    expect(resumed.choices).toEqual(previous.choices);
    expect(t.life.state.experienced(LATER_FATHER_EXPERIENCE.steps[0].eventId)).toBe(false);
  });

  it.each(['safe', 'risky'] as const)('plays the registered %s route from the prologue to the ending', route => {
    const t = setup(undefined, undefined, true, route === 'safe' ? 15 : 6);
    finishPrologue(t, route === 'safe' ? 'site-a' : STORY_BIKE.fakeChoiceId);
    const seen = new Map<string, Set<string>>([['序章', new Set([PROLOGUE_ERRAND_EVENT, STORY_BIKE.eventId])]]);
    let historyIndex = t.life.state.history.length;
    t.talk(JH_FATHER_BIKE.eventKey, [JH_FATHER_BIKE.areaId]);
    let uninstall: (() => void) | undefined;
    let installed: ReturnType<typeof activeExperiencePlacements> = [];
    const passed = new Set<string>();
    for (let frame = 0; frame < 1500 && t.story.phase !== 'finished'; frame++) {
      const events = seen.get(t.story.stage.id) ?? new Set<string>();
      seen.set(t.story.stage.id, events);
      for (const { eventId } of t.life.state.history.slice(historyIndex)) if (eventId !== STORY_ADVANCE_EVENT) events.add(eventId);
      historyIndex = t.life.state.history.length;
      if (t.life.pending) {
        const event = t.life.pending.event;
        const choices = (STORY_EXPERIENCE_EVALUATION.find(def => def.id === event.id)?.choices ?? [])
          .filter(choice => event.choices?.some(option => option.id === choice.id));
        const scored = event.category === 'security' && (choices.find(choice => choice.score?.judgment === route) ??
          choices.find(choice => choice.score?.response === (route === 'safe')));
        const preferred = event.id === 'story.jh.admissions.next-opportunity' ? 'retry'
          : event.id === 'story.hs.career-review' ? 'alternate'
          : event.id === 'story.work.usb' && route === 'safe' ? 'report' : undefined;
        t.choose(event.id === STORY_ADVANCE_EVENT ? 'go' : preferred ?? (scored || undefined)?.id ??
          event.choices!.find(choice => !choice.defer)!.id);
        continue;
      }
      if (t.game.dialog) { t.closeDialogs(); continue; }
      // Run the idle frame before the next interaction, so time cards and pending home returns can finish.
      t.tick(0);
      if (t.life.pending || t.game.dialog || t.story.save().pendingHomeReturn) continue;
      if (route === 'safe') installAvailableUpdate(t);
      if (t.story.phase === 'milestone') {
        t.tick(0);
        if (!t.game.dialog && t.story.phase === 'milestone') t.talk('home.bed');
        continue;
      }
      const step = t.story.currentStep;
      if (!step) { t.tick(0); continue; }
      if (route === 'safe' && t.story.stage.id === 'junior-high' && step.eventId === 'story.jh.first-account' &&
          !t.life.state.experienced(JH_GIFT_ID)) {
        // 誕生日を知った当日には当日にならない。授業などの出来事を一つ挟んでから、アオイに話しかける。
        const history = t.life.state.history;
        if (history.at(-1)?.eventId === JH_GIFT_PREPARE_ID) t.life.state.record('story.optional.jh.study', 'ask');
        t.talk('school.classmate');
        continue;
      }
      // ハルのメモリンクの誘いには、スマホのトークの返事ボタンで答える。
      if (step.eventId === JH_ACCOUNT_ID) {
        deliverJuniorHighAccountInvite(t.story.experiencePosition, t.game.phone, 1);
        expect(t.story.completeJuniorHighInvite('friend-play')).not.toBeNull();
        const phone = t.game.phone;
        phone.open(); phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
        expect(registerGameAccount(phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
        if (route === 'safe') {
          phone.navigate('preferences');
          expect(phone.setMemoLinkPrivacy({ ranking: false, history: false })).toBe(true);
          phone.back();
        }
        expect(phone.recordPuzzle(12, 'win', { size: 24, points: 24 }, 'haru')).toBe(true);
        phone.close(); t.tick(0);
        passed.add(step.eventId); continue;
      }
      const position = t.story.experiencePosition;
      const active = activeExperiencePlacements(STORY_EXPERIENCES.placements, position, t.life.state);
      if (active.length !== installed.length || active.some((item, index) => item !== installed[index])) {
        uninstall?.();
        uninstall = installExperiencePlacements(t.game.world, active);
        installed = active;
      }
      const scenes = STORY_EXPERIENCES.scenes.filter(entry => experienceWindowOpen(entry.at, position, t.life.state) &&
        t.life.meetsConditions(entry.scene.event.id) && !t.life.state.experienced(entry.scene.event.id));
      // Sample the optional family activities and Wi-Fi as well as the required story.
      const contactCheck = route === 'safe' ? scenes.find(entry => entry.scene.event.id === LATER_REFUND_CONTACT_CHECK_ID) : undefined;
      const scene = contactCheck ?? scenes.find(entry => sampledDailyExperiences.has(entry.scene.event.id)) ??
        scenes.find(entry => entry.scene.event.id === 'story.univ.free-wifi') ??
        scenes.find(entry => entry.mode === 'required') ?? scenes.find(entry => entry.mode === 'preparation');
      passed.add(step.eventId);
      if (scene) {
        const trigger = scene.scene.trigger;
        // 母に品物を渡す場面は、買って持っている状態にしてから話しかける（買い物そのものは別のテストで確かめる）。
        const handoff = (scene.scene as { handoff?: { kind: string; itemId: string } }).handoff;
        if (handoff?.kind === 'give') t.game.assets.addItem(handoff.itemId, 1);
        if (trigger.type === 'interact') t.talk(trigger.eventKey, trigger.areaIds);
        else { t.story.observeExperiencePhone(trigger); t.tick(0); }
      } else {
        if (step.trigger.kind === 'place' && !step.trigger.place.areaIds.includes(t.game.player.areaId)) t.goTo(step.trigger.place.areaIds[0]);
        t.tick(30);
      }
    }
    uninstall?.();
    expect(t.story.phase, `${t.story.currentStep?.eventId ?? t.story.stage.id}: ${[...passed].join(', ')}`).toBe('finished');
    if (route === 'safe') expect(t.game.phone.softwareUpdate?.status).toBe('installed');
    expect(seen.get('junior-high')).toContain('story.jh.admissions.ticket');
    expect(seen.get('junior-high')?.has(JH_GIFT_PREPARE_ID)).toBe(route === 'safe');
    expect(seen.get('junior-high')).toContain(JH_FATHER_BIKE_ID);
    expect(t.story.choices[JH_GIFT_ID]).toBe(route === 'safe' ? 'give-handmade-card' : undefined);
    expect(seen.get('high-school')).toContain(HS_FATHER_FESTIVAL_ID);
    expect(seen.get('high-school')).toContain(HS_FATHER_CAREER_ID);
    expect(seen.get('university')).toContain(UNIV_FATHER.firstDay);
    expect(seen.get('work')).toContain('story.work.usb');
    expect(seen.get('later')).toContain('story.later.reunion');
    expect(t.story.choices['story.later.refund-call']).toBe(route === 'safe' ? 'verify-contact' : 'atm-transfer');
    expect(seen.get('later')).toContain(LATER_FATHER_EXPERIENCE.steps[0].eventId);
    expect(seen.get('work')?.has('story.work.invoice-aftermath')).toBe(route === 'risky');
    if (route === 'safe') {
      const definitions = new Map<string, Set<string>>([['序章', new Set([PROLOGUE_ERRAND_EVENT, STORY_BIKE.eventId])]]);
      for (const stage of STORY_EXPERIENCES.layout.stages) {
        definitions.set(stage.id, new Set([
          ...stage.steps.map(step => step.eventId),
          ...STORY_EXPERIENCES.scenes.filter(entry => entry.at.stageId === stage.id).map(entry => entry.scene.event.id),
          ...OPTIONAL_STORY_EVENTS.filter(entry => entry.stageIds.includes(stage.id)).map(entry => entry.event.id),
          ...(stage.id === 'junior-high' ? [JH_GIFT_PREPARE_ID, JH_GIFT_ID] : []),
        ]));
      }
      console.table(eventRatioRows('定義（任意含む）', definitions));
    }
    console.table(eventRatioRows(route === 'safe' ? '安全経路' : '被害連鎖経路', seen));
  });
  it('keeps the phone-only invitation active until a completed match with Haru', () => {
    const seed = setup(undefined, undefined, false, 123);
    const saved = { ...seed.story.save(), phase: 'stage' as const, stageIndex: 0,
      stepsDone: ['story.jh.entrance', 'story.jh.club'] };
    const t = setup(saved, undefined, false, 123);
    t.tick(60);
    expect(t.game.dialog).toBeNull();
    expect(t.life.pending).toBeNull();
    expect(t.story.currentStep?.eventId).toBe(JH_ACCOUNT_ID);
    expect(t.story.completeJuniorHighInvite('guest-skip')).toBeNull();
    deliverJuniorHighAccountInvite(t.story.experiencePosition, t.game.phone, 1);
    expect(t.story.completeJuniorHighInvite('friend-play')).not.toBeNull();
    expect(t.story.completeJuniorHighInvite('friend-play')).toBeNull();
    t.tick(60);
    expect(t.story.currentStep?.eventId).toBe(JH_ACCOUNT_ID);
    expect(t.story.status().detail).toContain('ストア');
    const phone = t.game.phone;
    phone.open(); phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
    expect(t.story.status().detail).toContain('初回設定');
    expect(registerGameAccount(phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    expect(phone.markMemoLinkTutorialSeen()).toBe(true);
    expect(phone.recordPuzzle(12, 'win', { size: 24, points: 24 })).toBe(true);
    phone.close(); t.tick(60);
    expect(t.story.currentStep?.eventId).toBe(JH_ACCOUNT_ID);
    expect(t.story.status().detail).toContain('ハルと1回対戦');
    phone.open(); phone.launch('class-puzzle');
    expect(phone.recordPuzzle(12, 'lose', { size: 24, points: 12 }, 'haru')).toBe(true);
    phone.close(); t.tick(0);
    expect(t.story.stepsDone).toContain(JH_ACCOUNT_ID);
    expect(t.story.currentStep?.eventId).toBe(JH_MEMO_RANKING_ID);
    expect(phone.memoLinkProgress.haruExposure).toBe('history');
    t.tick(0); t.closeDialogs();
    t.talk('school.classmate', ['school-classroom-interior']);
    expect(t.story.stepsDone).toContain(JH_MEMO_RANKING_ID);
    expect(t.story.choices[JH_MEMO_RANKING_ID]).toBe('history');
    expect(t.story.currentStep?.eventId).toBe(PUZZLE_PERMISSIONS_EVENT_ID);
  });

  it('resumes story and possessions at an old stair landing without restarting progression', () => {
    const t = setup();
    finishPrologue(t);
    const progress = structuredClone(t.story.save());
    const saved = { ...t.game.serialize(), areaId: 'home-family-interior', x: 40, y: 30,
      facing: 'right' as const, story: progress };
    const resumed = setup(progress, saved);
    expect(resumed.story.save()).toEqual(progress);
    expect(resumed.game.player).toEqual({ areaId: 'home-family-interior', x: 40, y: 30, facing: 'right' });
    expect(resumed.game.assets.snapshot()).toEqual(t.game.assets.snapshot());
    expect(resumed.game.appearance).toEqual(t.game.appearance);
    expect(resumed.game.phone.isOwned).toBe(t.game.phone.isOwned);
    resumed.talk('home.mother');
    expect(resumed.game.dialog?.speaker).toBe('お母さん');
  });
  it('defines valid story events', () => {
    expect(validateLifeEvents([...CHILDHOOD_SAMPLE_EVENTS, ...STORY_EVENTS])).toEqual([]);
    for (const stage of STORY_STAGES) for (const f of stage.steps) expect(STORY_EVENTS.some(e => e.id === f.eventId), f.eventId).toBe(true);
  });

  it('wakes up upstairs without a phone, bicycle or way out before meeting the mother', () => {
    const t = setup();
    expect(t.game.player.areaId).toBe(STORY_BEDROOM.areaId);
    expect(t.game.phone.isOwned).toBe(false);
    expect(t.game.toggleBicycle()).toBe(false);
    t.tick();
    expect(t.game.dialog?.lines[0]).toContain('朝だ');
    t.closeDialogs();
    // Walk from the bottom of the stairs to the front door: the door stops the player and the mother calls out.
    t.game.player = { areaId: 'home-family-interior', ...feetAtTile(7, 10), facing: 'down' };
    for (let i = 0; i < 60; i++) t.game.update(1 / 30, { dir: 'down', run: false });
    expect(t.game.player.areaId).toBe('home-family-interior');
    expect(t.game.dialog?.speaker).toBe('母');
  });

  it('gives the phone, then requires every errand before the bicycle purchase', () => {
    const t = setup();
    t.settle();
    t.talk('home.mother');
    expect(t.game.phone.isOwned).toBe(true);
    expect(t.story.phase).toBe('errands');
    t.closeDialogs();
    t.talk('home.mother');
    expect(t.game.dialog?.lines[0]).toContain('あとは');
    t.closeDialogs();
    for (const [i, errand] of STORY_ERRANDS.entries()) {
      if (errand.buy) t.errand(errand);
      else {
        t.talk(errand.eventKey);
        expect(t.game.dialog?.speaker).toBe(errand.speaker);
        t.closeDialogs();
      }
      expect(t.story.errandsDone).toHaveLength(i + 1);
    }
    expect(t.game.assets.quantity('notebook')).toBe(1);
    expect(t.story.phase).toBe('return-home');
    expect(t.story.canRide).toBe(false);
  });

  it('requires a real purchase and restores a missing notebook budget via the mother', () => {
    const t = setup();
    t.settle();
    t.talk('home.mother'); t.closeDialogs();
    expect(t.game.assets.changeMoney(-t.game.assets.moneyYen).ok).toBe(true);
    const konbini = STORY_ERRANDS.find(e => e.buy)!;
    t.talk(konbini.eventKey);
    expect(t.game.dialog?.lines.join()).toContain('ノート代が足りない');
    t.closeDialogs();
    expect(t.story.errandsDone).not.toContain(konbini.id);
    expect(t.game.assets.quantity('notebook')).toBe(0);
    t.talk('home.mother'); t.closeDialogs();
    expect(t.game.assets.moneyYen).toBe(notebookPrice);
    t.errand(konbini);
    expect(t.story.errandsDone).toContain(konbini.id);
    expect(t.game.assets.quantity('notebook')).toBe(1);
  });

  it('gives the errand money with the phone, and the notebook price is on the konbini shelf', () => {
    const t = setup();
    const before = t.game.assets.moneyYen;
    t.settle();
    t.talk('home.mother'); t.closeDialogs();
    expect(t.game.assets.moneyYen).toBe(before + STORY_ERRAND_ALLOWANCE_YEN);
    expect(notebookPrice).toBeGreaterThan(0);
    expect(notebookPrice).toBeLessThanOrEqual(STORY_ERRAND_ALLOWANCE_YEN);
  });

  it('marks the remaining errands and then the home on the minimap', () => {
    const t = setup();
    t.settle();
    expect(t.story.mapGoals()).toBeUndefined();
    t.talk('home.mother');
    t.closeDialogs();
    const facilities = new Set(t.game.world.facilities.keys());
    for (const errand of STORY_ERRANDS) expect(facilities.has(errand.facilityId), errand.id).toBe(true);
    expect(t.story.mapGoals()).toEqual({ pending: STORY_ERRANDS.map(e => e.facilityId), done: [] });
    t.talk(STORY_ERRANDS[0].eventKey);
    t.closeDialogs();
    expect(t.story.mapGoals()?.done).toEqual([STORY_ERRANDS[0].facilityId]);
    expect(t.story.mapGoals()?.pending).not.toContain(STORY_ERRANDS[0].facilityId);
    for (const errand of STORY_ERRANDS.slice(1)) t.errand(errand);
    expect(t.story.mapGoals()?.pending).toEqual(['home-family']);
    expect(facilities.has('home-family')).toBe(true);
  });

  it('buys the bicycle at the fair site with the change left over', () => {
    const t = setup();
    const before = t.game.assets.moneyYen;
    finishPrologue(t, 'site-a');
    expect(t.game.assets.moneyYen).toBe(before + STORY_ERRAND_ALLOWANCE_YEN - notebookPrice + STORY_BIKE.budgetYen - STORY_BIKE.fairPriceYen);
    expect(t.story.phase).toBe('stage');
    expect(t.story.stage.id).toBe(STORY_STAGES[0].id);
    expect(t.story.canRide).toBe(true);
  });

  it.each([
    ['site-a', '玄関に自転車が届いた'],
    ['site-j', '傷があるし'],
    [STORY_BIKE.fakeChoiceId, 'まだ自転車が届かない'],
    ['site-i', '予定を過ぎても届かない'],
  ])('returns home after the delivery time skip for %s, preserving the outcome', (choice, result) => {
    const t = setup({ ...newStoryState(), phase: 'return-home', bikeChoice: choice });
    t.goTo('town-main');
    t.tick(0);
    expect(t.game.player.areaId).toBe('town-main');
    t.closeDialogs();
    t.tick(0); // time card
    expect(t.game.player.areaId).toBe('town-main');
    t.tick(0); // after the time card closes, before the result dialogue
    const entry = INTERIOR_ENTRIES.home;
    expect(t.game.player).toMatchObject({ areaId: entry.areaId, ...feetAtTile(entry.x, entry.y), facing: entry.facing });
    expect(t.game.dialog?.lines.join()).toContain(result);
    t.settle();
    expect(t.story.canRide).toBe(true);
    expect(t.story.phase).toBe('stage');
  });

  it('still gets the bicycle after the fake site, with the warning signs explained and no money left over', () => {
    const t = setup();
    const before = t.game.assets.moneyYen;
    t.settle();
    t.talk('home.mother'); t.closeDialogs();
    for (const errand of STORY_ERRANDS) t.errand(errand);
    t.settle();
    t.talk('home.mother');
    t.choose(STORY_BIKE.fakeChoiceId);
    const said: string[] = [];
    for (let i = 0; i < 30; i++) { if (t.game.dialog) { said.push(...t.game.dialog.lines); t.closeDialogs(); } t.tick(0); }
    expect(said.join()).toContain('偽の通販サイト');
    expect(t.story.save().bikeChoice).toBe(STORY_BIKE.fakeChoiceId);
    expect(t.game.assets.moneyYen).toBe(before + STORY_ERRAND_ALLOWANCE_YEN - notebookPrice);
    expect(t.story.canRide).toBe(true);
  });

  it('plays every stage to the end without a timer, following earlier choices', () => {
    const definitions = new Map<string, Set<string>>([
      ['序章', new Set([PROLOGUE_ERRAND_EVENT, STORY_BIKE.eventId])],
      ...STORY_STAGES.map(stage => [stage.id, new Set([
        ...stage.steps.map(step => step.eventId),
        ...OPTIONAL_STORY_EVENTS.filter(item => item.stageIds.includes(stage.id)).map(item => item.event.id),
      ])] as const),
    ]);
    const report = eventRatioRows('定義（任意含む）', definitions);
    for (const route of ['risky', 'safe'] as const) {
      const t = setup(undefined, undefined, true);
      finishPrologue(t, route === 'safe' ? 'site-a' : STORY_BIKE.fakeChoiceId);
      expect(t.story.errandsDone).toHaveLength(STORY_ERRANDS.length);
      const seenByEra = new Map<string, Set<string>>([
        ['序章', new Set([PROLOGUE_ERRAND_EVENT])],
        ...STORY_STAGES.map(stage => [stage.id, new Set<string>()] as const),
      ]);
      let historyIndex = 0;
      const collectHistory = (era: string) => {
        const events = seenByEra.get(era)!;
        for (const { eventId } of t.life.state.history.slice(historyIndex)) {
          if (eventId !== STORY_ADVANCE_EVENT) events.add(eventId);
        }
        historyIndex = t.life.state.history.length;
      };
      collectHistory('序章');
      expect(seenByEra.get('序章')).toContain(STORY_BIKE.eventId);
      const said: string[] = [];
      for (let i = 0; i < 2000 && t.story.phase !== 'finished'; i++) {
        collectHistory(t.story.stage.id);
        const pending = t.life.pending;
        if (pending) {
          const choices = pending.event.choices!;
          const storyChoices = STORY_EVENTS.find(event => event.id === pending.event.id)?.choices ?? [];
          const scored = pending.event.category === 'security'
            ? storyChoices.find(choice => choice.score?.judgment === route) ??
              storyChoices.find(choice => choice.score?.response === (route === 'safe'))
            : undefined;
          const choice = pending.event.id === STORY_ADVANCE_EVENT ? 'go'
            : scored?.id ?? choices[route === 'risky' ? 0 : choices.length - 1].id;
          t.choose(choice);
          continue;
        }
        if (t.game.dialog) { said.push(...t.game.dialog.lines); t.closeDialogs(); continue; }
        if (route === 'safe') installAvailableUpdate(t);
        const step = t.story.currentStep;
        if (route === 'risky' && step?.eventId === PUZZLE_PERMISSIONS_EVENT_ID) {
          t.game.phone.open(); t.game.phone.launch('store'); t.game.phone.installApp('class-puzzle');
          t.game.phone.launch('class-puzzle');
          if (!t.game.phone.appHasAccount('class-puzzle')) expect(registerGameAccount(t.game.phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
          t.game.phone.navigate('preferences');
          expect(t.game.phone.setPuzzlePermissions('allow')).toBe(true);
          t.game.phone.close();
        }
        if (t.story.phase === 'milestone') {
          t.tick(1);
          if (!t.game.dialog && t.story.phase === 'milestone') t.talk('home.bed');
          continue;
        }
        if (step?.trigger.kind === 'place' && !step.trigger.place.areaIds.includes(t.game.player.areaId)) {
          t.goTo(step.trigger.place.areaIds[0]);
        }
        t.tick(1);
      }
      collectHistory(t.story.stage.id);
      expect(t.story.phase).toBe('finished');
      expect(t.story.stage.id).toBe(STORY_STAGES.at(-1)!.id);
      if (route === 'safe') expect(t.game.phone.softwareUpdate?.status).toBe('installed');
      expect(seenByEra.get('junior-high')).toContain('story.jh.entrance');
      expect(said.join()).toMatch(/【日常】幸福度 \d+点/);
      expect(said.join()).toMatch(/【セキュリティ】\d+点/);
      expect(t.mails.length).toBeGreaterThan(0);
      // The route is selected by its meaning, independent of the displayed choice order.
      // Earlier security decisions still lead to the same later consequences.
      // The festival photo (and its follow-up) is skipped for a player who left the trip photo up, so photo events do not pile up.
      const consequences = ['story.hs.contact-spam', 'story.hs.phone-hijack', 'story.univ.secret-question',
        'story.univ.shared-pc-aftermath', 'story.univ.pc-infected', 'story.univ.card-fraud', 'story.univ.footprint', 'story.work.account-frozen',
        'story.work.account-takeover', 'story.work.bank-fraud', 'story.work.invoice-aftermath', 'story.later.training',
        'story.later.home-loan-denied', 'story.later.refund-aftermath'];
      const seen = [...seenByEra.values()].flatMap(events => [...events]);
      if (route === 'risky') expect(seen).toEqual(expect.arrayContaining(consequences));
      else for (const id of consequences) expect(seen, id).not.toContain(id);
      report.push(...eventRatioRows(route === 'safe' ? '安全経路' : '被害連鎖経路', seenByEra));
    }
    const optionalCount = new Set(OPTIONAL_STORY_EVENTS.map(item => item.event.id)).size;
    console.log('任意イベントは全体で ' + optionalCount + ' 件。定義は年代ごとに数え、全体は重複を除きます。実走は必須のみです。');
    console.log('序章のお使いは日常1件です。話数は指定した同じ年代内のきっかけと被害を1話と数えます。');
    console.table(report);
  });

  it('leaks company data only when the reused password was also left unchanged after the leak notice', () => {
    const takeover = STORY_STAGES.flatMap(stage => stage.steps).find(step => step.eventId === 'story.work.account-takeover')!;
    expect(meetsCondition(takeover.when!, { 'story.jh.first-account': 'reuse', 'story.hs.leak-notice': 'ignore' })).toBe(true);
    expect(meetsCondition(takeover.when!, { 'story.jh.first-account': 'reuse', 'story.hs.leak-notice': 'change' })).toBe(false);
    expect(meetsCondition(takeover.when!, { 'story.jh.first-account': 'unique', 'story.hs.leak-notice': 'ignore' })).toBe(false);
  });

  it('delivers the update without opening a choice and continues with the next school task', () => {
    const junior = STORY_STAGES[0];
    const step = junior.steps.findIndex(candidate => candidate.eventId === SOFTWARE_UPDATE_EVENT_ID);
    const saved = { ...newStoryState(), phase: 'stage' as const,
      stepsDone: junior.steps.slice(0, step).map(candidate => candidate.eventId) };
    const t = setup(saved);
    expect(t.story.currentStep?.eventId).toBe(SOFTWARE_UPDATE_EVENT_ID);
    t.tick();
    expect(t.story.currentStep?.eventId).toBe('story.jh.career');
    expect(t.game.dialog).toBeNull();
    expect(t.life.pending).toBeNull();
    expect(t.game.phone.mails.find(mail => mail.id === SOFTWARE_UPDATE_MAIL_ID)?.read).toBe(false);
    expect(t.story.choices[SOFTWARE_UPDATE_EVENT_ID]).toBeUndefined();
    expect(t.story.evaluate().judgments).toMatchObject({ safe: 0, normal: 0, risky: 0 });
    t.game.phone.open(); t.game.phone.launch('settings'); t.game.phone.navigate(SOFTWARE_UPDATE_SCREEN);
    expect(t.game.phone.deferSoftwareUpdate()).toBe(true);
    expect(t.story.evaluate().judgments.normal).toBe(1);
    expect(t.game.phone.installSoftwareUpdate()).toBe(true);
    expect(t.story.evaluate().judgments).toMatchObject({ safe: 1, normal: 0 });
  });

  it('makes the permissions notice optional and preserves the later SMS condition', () => {
    const junior = STORY_STAGES[0];
    const index = junior.steps.findIndex(step => step.eventId === PUZZLE_PERMISSIONS_EVENT_ID);
    const t = setup({ ...newStoryState(), phase: 'stage',
      stepsDone: junior.steps.slice(0, index).map(step => step.eventId) });
    t.tick();
    expect(t.story.stepsDone).toContain(PUZZLE_PERMISSIONS_EVENT_ID);
    expect(t.life.pending).toBeNull();
    expect(t.story.choices[PUZZLE_PERMISSIONS_EVENT_ID]).toBeUndefined();
    const sms = STORY_STAGES[1].steps.find(step => step.eventId === 'story.hs.contact-spam')!;
    expect(meetsCondition(sms.when!, t.story.choices)).toBe(false);
    t.game.phone.open(); t.game.phone.launch('store'); t.game.phone.installApp('class-puzzle');
    t.game.phone.launch('class-puzzle');
    expect(registerGameAccount(t.game.phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    t.game.phone.navigate('preferences');
    expect(t.game.phone.setPuzzlePermissions('allow')).toBe(true);
    expect(meetsCondition(sms.when!, t.story.choices)).toBe(true);
    expect(t.game.phone.setPuzzlePermissions('deny')).toBe(true);
    expect(meetsCondition(sms.when!, t.story.choices)).toBe(false);
  });

  it('records the timed SMS incident separately from revoking the app permission', () => {
    const saved = { ...newStoryState(), phase: 'stage' as const, stageIndex: 1,
      stepsDone: ['story.hs.entrance'], choices: { [PUZZLE_PERMISSIONS_EVENT_ID]: 'allow' } };
    const t = setup(saved);
    const mailId = `story.${CONTACT_SPAM_EVENT_ID}`;
    expect(t.story.status().detail).toContain('このまま町を歩いていると');
    expect(t.story.status().detail).toContain('中学からの友達');
    expect(t.story.status().detail).toContain('あと5秒');
    t.tick(4);
    expect(t.story.status().detail).toContain('あと1秒');
    expect(t.story.status().detail).not.toContain('メールが届いた');
    expect(t.mails).not.toContain(mailId);
    expect(t.story.evaluate().damages).toBe(0);
    t.tick(1);
    expect(t.mails.filter(id => id === mailId)).toHaveLength(1);
    expect(t.life.state.history).toContainEqual({ eventId: CONTACT_SPAM_EVENT_ID, choiceId: null });
    expect(t.game.dialog).toBeNull();
    expect(t.life.pending).toBeNull();
    expect(t.story.currentStep?.eventId).not.toBe(CONTACT_SPAM_EVENT_ID);
    expect(t.story.choices[CONTACT_SPAM_EVENT_ID]).toBeUndefined();
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 0, ties: -1, growth: 0,
      securityMemories: [expect.any(String), expect.stringContaining('リンクを開いた友達もいた')] });

    t.game.phone.open(); t.game.phone.launch('store'); t.game.phone.installApp('class-puzzle');
    t.game.phone.launch('class-puzzle');
    expect(registerGameAccount(t.game.phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    t.game.phone.navigate('preferences');
    expect(t.game.phone.setPuzzlePermissions('deny')).toBe(true);
    expect(t.story.choices).toMatchObject({ [PUZZLE_PERMISSIONS_EVENT_ID]: 'deny', [CONTACT_SPAM_EVENT_ID]: CONTACT_SPAM_REVOKED });
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 1, ties: 0, growth: 1,
      judgments: { risky: 1, safe: 0 }, securityMemories: [expect.any(String), expect.stringContaining('取り消して')] });
    expect(t.game.phone.setPuzzlePermissions('allow')).toBe(true);
    expect(t.game.phone.setPuzzlePermissions('deny')).toBe(true);
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 1 });
    expect(t.life.state.history.filter(entry => entry.eventId === CONTACT_SPAM_EVENT_ID)).toHaveLength(1);
  });

  it.each([
    ['ignore', 0, -1, 0, '止められなかった'],
    ['fix', 1, 0, 1, 'すぐアプリを消して友達に知らせた'],
  ])('keeps the old SMS outcome %s in a saved game', (choice, responses, ties, growth, memory) => {
    const saved = parseStorySave({ ...newStoryState(), phase: 'stage', stageIndex: 1,
      stepsDone: ['story.hs.entrance', CONTACT_SPAM_EVENT_ID],
      choices: { [PUZZLE_PERMISSIONS_EVENT_ID]: 'allow', [CONTACT_SPAM_EVENT_ID]: choice } })!;
    const t = setup(saved);
    expect(STORY_EVENTS.find(event => event.id === CONTACT_SPAM_EVENT_ID)?.trigger.eventKey).toBe(CONTACT_SPAM_EVENT_ID);
    t.tick(10);
    expect(t.mails).not.toContain(`story.${CONTACT_SPAM_EVENT_ID}`);
    expect(t.story.choices[CONTACT_SPAM_EVENT_ID]).toBe(choice);
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses, ties, growth,
      securityMemories: [expect.any(String), expect.stringContaining(memory)] });
  });

  it.each([
    ['deny', false, 'story.hs.phone-hijack'],
    ['allow', false, 'story.hs.phone-hijack'],
    ['deny', true, 'story.hs.sns-profile'],
    ['allow', true, 'story.hs.sns-profile'],
  ] as const)('requires an unpatched phone regardless of app permission (%s, installed=%s)', (permission, installed, next) => {
    const saved = { ...newStoryState(), phase: 'stage' as const, stageIndex: 1,
      stepsDone: ['story.hs.entrance', 'story.hs.contact-spam'],
      choices: { 'story.jh.app-permission': permission } };
    const phone = { v: 1, owned: true, softwareUpdate: { status: installed ? 'installed' : 'available', checked: installed } };
    const t = setup(saved);
    t.game.phone.restoreLegacySoftwareUpdate(installed ? 'now' : undefined);
    if (!installed) {
      const notice = STORY_STAGES[0].steps.find(step => step.eventId === SOFTWARE_UPDATE_EVENT_ID)!.notice!;
      t.game.phone.deliverMail({ ...notice, links: undefined, id: SOFTWARE_UPDATE_MAIL_ID, atMs: 1_000 });
    }
    expect(t.game.phone.softwareUpdate).toEqual(phone.softwareUpdate);
    expect(t.story.currentStep?.eventId).toBe(next);
  });

  it.each(['all', 'public-pet'])('delivers the PicDays incident for %s and continues before a recovery request', profile => {
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex: 2,
      stepsDone: ['story.univ.living', 'story.univ.entrance'], choices: { 'story.hs.sns-profile': profile } });
    expect(t.story.currentStep?.eventId).toBe(PICDAYS_RECOVERY_EVENT_ID);
    expect(t.story.status().detail).toContain('あと5秒');
    t.tick(4);
    expect(t.story.status().detail).not.toContain('メールが届いた');
    expect(t.story.requestPicDaysRecovery()).toBe(false);
    expect(t.story.evaluate().damages).toBe(0);
    t.tick(1);
    expect(t.mails).toEqual([`story.${PICDAYS_RECOVERY_EVENT_ID}`]);
    expect(t.story.picDaysRecoveryStatus).toBe('available');
    expect(t.life.pending).toBeNull();
    expect(t.game.dialog).toBeNull();
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 0, ties: -2 });
    expect(t.story.choices[PICDAYS_RECOVERY_EVENT_ID]).toBeUndefined();
    t.goTo('university-interior');
    t.tick();
    expect(t.life.pending?.event.id).toBe('story.univ.shared-pc');

    expect(t.story.requestPicDaysRecovery()).toBe(true);
    expect(t.story.requestPicDaysRecovery()).toBe(false);
    expect(t.story.picDaysRecoveryStatus).toBe('submitted');
    expect(t.story.choices[PICDAYS_RECOVERY_EVENT_ID]).toBe('recover');
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 1, ties: 0 });
  });

  it.each(['abandon', 'recover'])('keeps the original PicDays choice %s from a save', choice => {
    const t = setup(parseStorySave({ ...newStoryState(), phase: 'stage', stageIndex: 2,
      stepsDone: ['story.univ.living', 'story.univ.entrance', PICDAYS_RECOVERY_EVENT_ID],
      choices: { 'story.hs.sns-profile': 'all', [PICDAYS_RECOVERY_EVENT_ID]: choice } })!);
    t.tick(15);
    expect(t.mails).not.toContain(`story.${PICDAYS_RECOVERY_EVENT_ID}`);
    expect(t.story.requestPicDaysRecovery()).toBe(false);
    expect(t.story.choices[PICDAYS_RECOVERY_EVENT_ID]).toBe(choice);
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: choice === 'recover' ? 1 : 0 });
  });

  it('continues after the shared PC notice and records a fix only after both actions', () => {
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex: 2,
      stepsDone: ['story.univ.living', 'story.univ.entrance', UNIV_SECURITY.sharedPc], choices: { [UNIV_SECURITY.sharedPc]: 'leave' } });
    const eventId = UNIV_SECURITY.sharedPcAftermath;
    expect(t.story.status().detail).toContain('あと5秒');
    t.tick(4);
    expect(t.story.status().detail).not.toContain('メールが届いた');
    expect(t.story.resolvePicDaysActivity('remove-post')).toBe(false);
    expect(t.mails).not.toContain(`story.${eventId}`);
    t.tick(1);
    expect(t.mails).toContain(`story.${eventId}`);
    expect(t.game.dialog).toBeNull();
    expect(t.story.currentStep?.eventId).toBe('story.univ.part-time');
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 0, ties: -1 });
    expect(t.story.resolvePicDaysActivity('sign-out')).toBe(true);
    expect(t.story.resolvePicDaysActivity('sign-out')).toBe(false);
    expect(t.story.choices[eventId]).toBeUndefined();
    expect(t.story.picDaysActivityStatus).toEqual({ 'remove-post': false, 'sign-out': true });
    expect(t.story.resolvePicDaysActivity('remove-post')).toBe(true);
    expect(t.story.choices[eventId]).toBe('fix');
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: 1, ties: 0 });
    expect(t.life.state.history.filter(item => item.eventId === eventId)).toHaveLength(1);
  });

  it.each(['leave', 'fix'])('preserves the old shared PC aftermath choice %s', choice => {
    const eventId = UNIV_SECURITY.sharedPcAftermath;
    const t = setup(parseStorySave({ ...newStoryState(), phase: 'stage', stageIndex: 2,
      stepsDone: ['story.univ.living', 'story.univ.entrance', UNIV_SECURITY.sharedPc, eventId],
      choices: { [UNIV_SECURITY.sharedPc]: 'leave', [eventId]: choice } })!);
    t.tick(15);
    expect(t.mails).not.toContain(`story.${eventId}`);
    expect(t.story.resolvePicDaysActivity('remove-post')).toBe(false);
    expect(t.story.choices[eventId]).toBe(choice);
    expect(t.story.evaluate()).toMatchObject({ damages: 1, responses: choice === 'fix' ? 1 : 0 });
  });

  it('waits at the milestone until the player chooses to move on at the bed', () => {
    const t = setup();
    finishPrologue(t);
    for (let i = 0; i < 500 && t.story.phase === 'stage'; i++) {
      const pending = t.life.pending;
      if (pending) { t.choose(pending.event.choices![0].id); continue; }
      t.closeDialogs();
      const step = t.story.currentStep;
      if (step?.trigger.kind === 'place') t.goTo(step.trigger.place.areaIds[0]);
      t.tick(1);
    }
    expect(t.story.phase).toBe('milestone');
    for (let i = 0; i < 100; i++) { t.tick(1); t.closeDialogs(); }
    expect(t.story.stage.id).toBe(STORY_STAGES[0].id);
    t.talk('home.bed');
    t.choose('stay');
    t.settle();
    expect(t.story.phase).toBe('milestone');
    t.talk('home.bed');
    t.choose('go');
    t.settle();
    expect(t.story.stage.id).toBe(STORY_STAGES[1].id);
    expect(t.game.player.areaId).toBe(STORY_BEDROOM.areaId);
  });

  it('scores daily and security choices on two axes (Issue #62)', () => {
    const careful = evaluateLife({ 'story.univ.captcha': 'close', 'story.work.usb': 'report', 'story.jh.club': 'culture' }, 500_000, STORY_EVENTS);
    const careless = evaluateLife({ 'story.univ.captcha': 'follow', 'story.univ.pc-infected': 'pay', 'story.work.usb': 'plug' }, 500_000, STORY_EVENTS);
    expect(careful.security).toMatchObject({ judgment: 100, damage: 100, response: 100 });
    expect(careless.security).toMatchObject({ judgment: 0, damage: 0, response: 0 });
    expect(careless.securityMemories).toHaveLength(3);
    expect(careful.daily.ties).toBeGreaterThan(careless.daily.ties);
    // Money: more is better, but each yen counts for less.
    expect(moneyPoints(1_000_000) - moneyPoints(500_000)).toBeLessThan(moneyPoints(500_000) - moneyPoints(0));
  });

  it('resumes from a save, and an old timed save restarts its stage', () => {
    const t = setup();
    finishPrologue(t);
    const story = t.story.save();
    expect(parseStorySave(JSON.parse(JSON.stringify(story)))).toEqual(story);
    const resumed = setup(story, { ...t.game.serialize(), story });
    expect(resumed.story.phase).toBe('stage');
    expect(resumed.game.phone.isOwned).toBe(true);
    expect(resumed.story.canRide).toBe(true);
    expect(parseStorySave({ v: 1, phase: 'stage-ending', errandsDone: ['nope', 'school'], bikeChoice: 'site-a', stageIndex: 99, stageElapsed: 50, forcedDone: ['x'] }))
      .toMatchObject({ v: 2, phase: 'stage', errandsDone: ['school'], stageIndex: STORY_STAGES.length - 1, stepsDone: [], choices: {} });
    expect(parseStorySave({ v: 3 })).toBeNull();
  });
});

describe('university card fraud refund', () => {
  const stageIndex = STORY_STAGES.findIndex(stage => stage.id === 'university');
  const steps = STORY_EXPERIENCES.layout.stages[stageIndex].steps;
  const beforePhishing = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage' as const, stageIndex,
    stepsDone: steps.slice(0, steps.findIndex(step => step.eventId === UNIV_SECURITY.phishing)).map(step => step.eventId),
  };

  it.each([
    [0, 0, 0], [29_800, 29_800, 29_800], [50_000, 50_000, 30_000], [80_000, 50_000, 30_000],
  ])('uses the saved debit from a %i-yen balance when refunding after a reload', (balance, debit, refund) => {
    const t = setup(beforePhishing, undefined, false, 1);
    expect(t.game.assets.changeMoney(balance - t.game.assets.moneyYen).ok).toBe(true);
    t.story.observeExperiencePhone({ type: 'mail', target: UNIV_CARD_REVIEW_MAIL_ID });
    t.tick(0);
    expect(t.life.pending?.event.id).toBe(UNIV_SECURITY.phishing);
    t.choose('link');
    expect(t.game.assets.moneyYen).toBe(balance - debit);
    expect(t.story.save().univCardDebitYen).toBe(debit);

    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())), STORY_EXPERIENCES.layout)!;
    const resumed = setup(saved, t.game.serialize(), false, 1);
    resumed.tick(0);
    expect(resumed.life.pending?.event.id).toBe(UNIV_SECURITY.cardFraud);
    resumed.choose('call');
    expect(resumed.game.assets.moneyYen).toBe(balance - debit + refund);
    expect(resumed.story.save().univCardDebitYen).toBeUndefined();
    expect(resumed.story.evaluate().judgments).toEqual({ risky: 1, normal: 0, safe: 0 });
    expect(resumed.story.evaluate().responses).toBe(1);
    resumed.tick(0); // The security result card is queued before the refund dialogue.
    resumed.tick(0);
    expect(resumed.game.dialog?.lines?.join(' ')).toContain(refund > 0
      ? `${refund.toLocaleString('ja-JP')}円が戻った` : '返金はなかった');
  });

  it('honors an old save without a recorded debit when the refund is still pending', () => {
    const old = parseStorySave({
      ...beforePhishing, stepsDone: [...beforePhishing.stepsDone, UNIV_SECURITY.phishing],
      choices: { [UNIV_SECURITY.phishing]: 'link' },
    }, STORY_EXPERIENCES.layout)!;
    const t = setup(old, undefined, false, 1);
    expect(t.game.assets.changeMoney(-t.game.assets.moneyYen).ok).toBe(true);
    t.tick(0);
    expect(t.life.pending?.event.id).toBe(UNIV_SECURITY.cardFraud);
    t.choose('call');
    expect(t.game.assets.moneyYen).toBe(30_000);
    expect(t.story.save().univCardDebitYen).toBeUndefined();
  });
});

describe('reduced travel and independent living', () => {
  it('starts high school at the school after the exam without a round trip', () => {
    const t = setup({ ...newStoryState(), phase: 'milestone' });
    expect(t.story.mapGoals()?.pending).toEqual(['high-school']);
    t.talk('school.high.teacher');
    t.choose('go');
    t.settle();
    expect(t.story.stage.id).toBe('high-school');
    expect(t.game.player.areaId).toBe('high-school-interior');
  });

  it.each(['alone', 'home'] as const)('respects the university housing choice: %s', choice => {
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex: 2 });
    const door = t.game.world.areas.get('town-neighbor')!.def.portals.find(p => p.id === 'neighbor-home-enter')!;
    expect(t.story.canUsePortal(door)).toBe(false);
    t.goTo('home-family-interior');
    t.tick(0);
    expect(t.life.pending?.event.id).toBe('story.univ.living');
    t.choose(choice);
    // 一人暮らしは「引っ越しの日」の札で暗転してから隣町のアパートへ移る（#290）。
    t.settle();
    expect(t.game.player.areaId).toBe(choice === 'alone' ? 'neighbor-home-interior' : 'home-family-interior');
    expect(t.story.canUsePortal(door)).toBe(choice === 'alone');
    expect(t.story.currentStep?.eventId).toBe('story.univ.entrance');
    const resumed = setup({ ...t.story.save(), phase: 'milestone' }, t.game.serialize());
    expect(resumed.story.mapGoals()?.pending).toEqual([choice === 'alone' ? 'neighbor-home' : 'home-family']);
    expect(resumed.story.canUsePortal(door)).toBe(choice === 'alone');
    if (choice === 'alone') {
      resumed.talk('neighbor.home.bed');
      resumed.choose('go');
      resumed.settle();
      expect(resumed.story.stage.id).toBe('work');
      expect(resumed.game.player.areaId).toBe('neighbor-home-interior');
    }
  });

  // 一人暮らしを選んだ直後（結果の会話中）や「引っ越しの日」の札を閉じる前に自動保存から再開しても、引っ越しをやり直す。
  it.each(['result', 'card'] as const)('resumes an unfinished move to the apartment after reloading during the %s', moment => {
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex: 2 });
    t.goTo('home-family-interior');
    t.tick(0);
    expect(t.life.pending?.event.id).toBe('story.univ.living');
    t.choose('alone');
    if (moment === 'card') {
      t.tick(0);
      expect(t.game.dialog).toBeTruthy();
    }
    expect(t.game.player.areaId).toBe('home-family-interior');
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
    expect(saved.pendingNeighborMove).toBe(true);
    expect(saved.stepsDone).toContain('story.univ.living');

    const resumed = setup(saved, t.game.serialize());
    expect(resumed.game.player.areaId).toBe('home-family-interior');
    resumed.settle();
    expect(resumed.game.player.areaId).toBe('neighbor-home-interior');
    expect(resumed.story.save().pendingNeighborMove).toBeUndefined();
    expect(resumed.story.currentStep?.eventId).toBe('story.univ.entrance');

    // 移ったあとに再読み込みしても、もう一度引っ越さない。
    const again = setup(parseStorySave(JSON.parse(JSON.stringify(resumed.story.save())))!, resumed.game.serialize());
    again.goTo('town-neighbor');
    again.settle();
    expect(again.game.player.areaId).toBe('town-neighbor');
    expect(again.story.save().pendingNeighborMove).toBeUndefined();
  });

  it('drops a stale unfinished move when the saved housing choice is not living alone', () => {
    const base = { ...newStoryState(), phase: 'stage' as const, stageIndex: 2, stepsDone: ['story.univ.living'] };
    expect(parseStorySave({ ...base, pendingNeighborMove: true, stepsDone: [] })?.pendingNeighborMove).toBeUndefined();
    const t = setup({ ...base, pendingNeighborMove: true, choices: { 'story.univ.living': 'home' } });
    t.goTo('home-family-interior');
    t.settle();
    expect(t.game.player.areaId).toBe('home-family-interior');
    expect(t.story.save().pendingNeighborMove).toBeUndefined();
  });
});

describe('prologue school route at the real gate', () => {
  it('completes on arrival without entering or talking, and preserves completion on reload', () => {
    const t = setup({ ...newStoryState(), phase: 'errands' });
    const gate = LANDMARKS.schoolGate;
    const move = (x: number, y: number, areaId = 'town-main') => {
      t.game.player = { areaId, ...feetAtTile(x, y), facing: 'up' };
      t.tick(0);
    };
    move(gate.x, gate.y + 2);
    expect(t.story.errandsDone).not.toContain('school');
    move(gate.x + 2, gate.y);
    expect(t.story.errandsDone).not.toContain('school');
    move(gate.x, gate.y);
    expect(t.game.player.areaId).toBe('town-main');
    expect(t.story.errandsDone).toEqual(['school']);
    t.settle();
    t.tick(0);
    expect(t.story.errandsDone).toEqual(['school']);
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
    const resumed = setup(saved);
    resumed.game.player = { areaId: 'town-main', ...feetAtTile(gate.x, gate.y), facing: 'up' };
    resumed.tick(0);
    expect(resumed.story.errandsDone).toEqual(['school']);
    expect(resumed.game.dialog).toBeNull();
  });
});


describe('school onboarding: voluntary end of the first school day', () => {
  it('does not warp or advance on entering school, waiting, or resuming; rest unlocks club once', () => {
    const save = {...newStoryState(), phase: 'stage' as const, schoolOnboarding: true as const,
      classConfirmed: true as const, bikeChoice: 'site-a', stepsDone: ['story.jh.entrance']};
    const t = setup(save);
    t.goTo('school-classroom-interior');
    t.settle();
    t.tick(1000);
    expect(t.story.awaitingClubDay).toBe(true);
    expect(t.game.player.areaId).toBe('school-classroom-interior');
    expect(t.story.save().clubDayReady).toBeUndefined();
    expect(t.story.mapGoals()?.pending).toEqual([STORY_HOME_FACILITY]);
    const resumed = setup(t.story.save());
    resumed.talk(STORY_BED_KEY);
    resumed.settle();
    expect(resumed.story.save().clubDayReady).toBe(true);
    expect(resumed.story.awaitingClubDay).toBe(false);
    expect(resumed.story.currentStep?.eventId).toBe('story.jh.club');
    expect(resumed.story.save().stepsDone).toEqual(['story.jh.entrance']);
    const again = setup(resumed.story.save());
    again.settle();
    expect(again.story.awaitingClubDay).toBe(false);
  });
});
