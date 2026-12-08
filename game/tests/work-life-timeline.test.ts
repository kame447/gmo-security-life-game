import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { WORK_FOUND_USB } from '../src/data/work-usb';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { StoryDirector } from '../src/story/director';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import {
  activeExperiencePlacements, assertSavedStoryChoices, experienceWindowOpen, installExperiencePlacements,
} from '../src/story/experience/registry';
import { WORK_USB_ID, WORK_USB_PC, WORK_USB_PICKUP, WORK_USB_SUPPORT } from '../src/story/experience/work-followups';
import { WORK_TIMELINE, WORK_TIMELINE_REGISTRATION, workStepApplies } from '../src/story/experience/work-timeline';
import { type StoryChoiceDef } from '../src/story/score';
import { securityReport } from '../src/story/security-report';
import { hasAuthoredCharacter } from '../src/render/people/profiles';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

type Route = 'university' | 'vocational' | 'employment';

function setup(route: Route = 'university', saved?: StorySave, previousLife?: LifeState, moneyYen = 700_000,
  initialChoices: Record<string, string> = {}) {
  const state = previousLife ?? new LifeState({ rollSeed: 15 });
  state.apply([{ kind: 'flag', flag: `hs.route.${route}` }]);
  const progress = saved ?? {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex: 3,
    choices: { 'story.univ.living': 'home', 'story.univ.confession': 'date', ...initialChoices },
  } satisfies StorySave;
  for (const [id, choice] of Object.entries(progress.choices)) {
    if (!state.experienced(id)) state.record(id, choice);
  }
  let wallet = () => moneyYen;
  const life = new LifeEventDirector(storyExperienceEvents(state, undefined, () => wallet()), state);
  const story = StoryDirector.resume(progress, life);
  const game = new Game(buildWorld(), {
    start: { areaId: 'office-interior', x: 10, y: 10, facing: 'up' },
    sink: { onMapEvent: event => story.onMapEvent(event) ?? life.onMapEvent(event) },
  });
  game.assets.changeMoney(moneyYen - game.assets.moneyYen);
  wallet = () => game.assets.moneyYen;
  const spoken: string[] = [], moneyChanges: number[] = [];
  story.attach({
    experienceAssets: game.assets,
    say: (speaker, lines, sources) => { spoken.push(...lines); return game.say(speaker, lines, sources); },
    warp: point => game.warp(point), areaId: () => game.player.areaId, playerPosition: () => game.player,
    setPhoneOwned: owned => game.phone.setOwned(owned),
    changeMoney: delta => { moneyChanges.push(delta); return game.assets.changeMoney(delta).ok; },
    addItem: id => game.assets.addItem(id, 1).ok, itemCount: id => game.assets.quantity(id),
    money: () => game.assets.moneyYen, notice: () => {},
    deliverMail: (id, mail) => game.phone.deliverMail({ ...mail, links: mail.links?.map(link => ({ ...link })), id, atMs: 1 }),
  });
  let restore: (() => void) | undefined;
  let active: ReturnType<typeof activeExperiencePlacements> = [];
  const placeActors = () => {
    const placements = activeExperiencePlacements(STORY_EXPERIENCES.placements, story.experiencePosition, state);
    if (placements.length === active.length && placements.every((item, index) => item === active[index])) return;
    restore?.();
    restore = installExperiencePlacements(game.world, placements);
    active = placements;
  };
  const close = () => { for (let i = 0; i < 80 && game.dialog; i++) game.action(); };
  const tick = (dt = 0) => { placeActors(); story.tick(dt, !game.dialog && !life.pending); };
  const choose = (id: string) => {
    close();
    const outcome = life.choose(id);
    expect(outcome, `Cannot choose ${id} in ${life.pending?.event.id}`).not.toBeNull();
    story.onLifeOutcome(outcome!);
    game.say('', outcome!.lines);
    close();
    return outcome!;
  };
  const talk = (eventKey: string, areaIds?: readonly string[]) => {
    placeActors();
    for (const area of game.world.areas.values()) {
      if (areaIds && !areaIds.includes(area.def.id)) continue;
      const target = area.interactions.find(actor => actor.eventKey === eventKey);
      if (!target) continue;
      for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
        const feet = feetAtTile(x, y);
        if (!canStand(area, feet.x, feet.y)) continue;
        for (const facing of ['up', 'right', 'down', 'left'] as const) {
          game.player = { areaId: area.def.id, ...feet, facing };
          if (game.facingInteraction()?.id === target.id) {
            game.action();
            return;
          }
        }
      }
    }
    throw new Error(`No reachable actor for ${story.currentStep?.eventId}: ${eventKey} in ${areaIds}`);
  };
  const advance = (risky: boolean) => {
    if (game.dialog) { close(); return; }
    if (life.pending) {
      const event = life.pending.event;
      const options = event.choices as StoryChoiceDef[];
      const preferred = event.id === WORK_TIMELINE.accountSetup ? risky ? 'reuse' : 'unique'
        : event.id === 'story.work.partner' ? risky ? 'career' : 'marry'
        : event.id === 'story.work.job-offer' ? risky ? 'stay' : 'move' : undefined;
      const scored = options.find(choice => choice.score?.judgment === (risky ? 'risky' : 'safe')) ??
        options.find(choice => choice.score?.response === !risky);
      choose(preferred ?? scored?.id ?? options.find(choice => !choice.defer)!.id);
      return;
    }
    placeActors();
    const step = story.currentStep;
    if (!step) { tick(); return; }
    const scenes = STORY_EXPERIENCES.scenes.filter(entry =>
      experienceWindowOpen(entry.at, story.experiencePosition, state) &&
      life.meetsConditions(entry.scene.event.id) && !state.experienced(entry.scene.event.id));
    const required = scenes.filter(entry => entry.mode === 'required');
    const scene = step.eventId === WORK_USB_ID
      ? required.find(entry => entry.scene.trigger.type === 'interact' &&
        entry.scene.trigger.eventKey === (risky ? WORK_USB_PC.eventKey : WORK_USB_SUPPORT.eventKey)) ??
        scenes.find(entry => entry.mode === 'preparation')
      : required[0] ?? scenes.find(entry => entry.mode === 'preparation');
    if (scene) {
      const trigger = scene.scene.trigger;
      if (trigger.type === 'interact') talk(trigger.eventKey, trigger.areaIds);
      else { story.observeExperiencePhone(trigger); tick(); }
      return;
    }
    if (step.trigger.kind === 'place') {
      const areaId = step.trigger.place.areaIds[0];
      const area = game.world.areas.get(areaId)!;
      const index = area.solid.findIndex(value => value === 0);
      game.warp({ areaId, x: index % area.width, y: Math.floor(index / area.width), facing: 'up' });
    }
    tick(30);
  };
  return { life, state, story, game, spoken, moneyChanges, close, tick, choose, talk, advance,
    dispose: () => restore?.() };
}

describe('work life connections', () => {
  it('carries the known colleague appearance and account-specific explanation into the new activities', () => {
    const lunch = WORK_TIMELINE_REGISTRATION.placements.find(item => item.at.stepIds.includes(WORK_TIMELINE.payday))!.interaction;
    expect(hasAuthoredCharacter(lunch.sprite!, lunch.id)).toBe(true);
    const account = storyExperienceEvents(new LifeState()).find(item => item.id === WORK_TIMELINE.accountSetup)!;
    for (const choice of account.choices ?? []) {
      expect(securityReport(account, choice)?.lesson).toMatch(/会社用と私用.*追加の認証/);
    }
  });

  it.each(['story.later.father-tools', 'story.later.father-tools.ask', 'story.later.father-tools.inspect',
    'story.later.parents.greeting', 'story.later.parents.father'])(
    'does not go back to housing while an older save is already preparing %s', id => {
      const life = new LifeState();
      life.record(id, null);
      const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stageIndex: 4 } satisfies StorySave;
      expect(workStepApplies('story.later.home', saved, life)).toBe(false);
      expect(workStepApplies('story.later.home-loan-denied', saved, life)).toBe(false);
    });

  it('keeps old scores and memories while accepting all new recorded choices', () => {
    expect(() => assertSavedStoryChoices(STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION)).not.toThrow();
    const life = new LifeState();
    for (const event of storyExperienceEvents(life).filter(event => event.id.startsWith('story.work.'))) {
      const evaluation = STORY_EXPERIENCE_EVALUATION.find(item => item.id === event.id);
      for (const choice of event.choices ?? []) {
        if (choice.defer) continue;
        expect(evaluation?.choices?.some(item => item.id === choice.id), `${event.id}/${choice.id}`).toBe(true);
      }
    }
  });

  it.each(['university', 'vocational', 'employment'] as const)(
    'plays every required work action for the %s route without inaccessible actors or time reversal', route => {
      for (const risky of [false, true]) {
        const t = setup(route, undefined, undefined, 700_000,
          risky ? { 'story.univ.free-wifi': 'login' } : {});
        const sequence: string[] = [];
        try {
          for (let turn = 0; turn < 350 && t.story.phase === 'stage'; turn++) {
            const id = t.story.currentStep?.eventId;
            if (id && sequence.at(-1) !== id) sequence.push(id);
            t.advance(risky);
          }
          expect(t.story.phase, `${route}/${risky}: ${sequence.join(' → ')}`).toBe('milestone');
          const before = (a: string, b: string) => {
            expect(sequence).toContain(a);
            expect(sequence).toContain(b);
            expect(sequence.indexOf(a), `${a} before ${b}`).toBeLessThan(sequence.indexOf(b));
          };
          before('story.work.first-day', WORK_TIMELINE.onboarding);
          before(WORK_TIMELINE.onboarding, 'story.work.welcome');
          before('story.work.welcome', WORK_TIMELINE.firstAssignment);
          before(WORK_TIMELINE.firstAssignment, 'story.work.account-sale');
          before('story.work.account-sale', WORK_TIMELINE.payday);
          before(WORK_TIMELINE.payday, 'story.work.mistake');
          before('story.work.mistake', WORK_TIMELINE.project);
          before(WORK_TIMELINE.project, 'story.work.usb');
          before('story.work.usb', WORK_TIMELINE.mentor);
          before(WORK_TIMELINE.mentor, 'story.work.partner');
          before(WORK_TIMELINE.mentor, 'story.work.invoice');
          before('story.work.invoice', WORK_TIMELINE.careerReview);
          before(WORK_TIMELINE.careerReview, 'story.work.job-offer');
          before('story.work.job-offer', WORK_TIMELINE.nextTeam);
          expect(sequence.at(-1)).toBe(WORK_TIMELINE.nextTeam);
          expect(sequence.includes('story.work.account-takeover')).toBe(risky);
          expect(sequence.includes('story.work.account-frozen')).toBe(risky);
          // The payroll incident has already stopped this account: it cannot transfer money again.
          expect(sequence.includes('story.work.bank-fraud')).toBe(false);
          expect(sequence.includes('story.work.invoice-aftermath')).toBe(risky);
          expect(t.story.choices['story.work.invoice-aftermath']).toBe(risky ? 'delay' : undefined);
          expect(t.game.player.areaId).toBe(risky ? 'office-interior' : 'office-floor-3');
          expect(t.state.history.filter(entry => entry.eventId === WORK_TIMELINE.payday)).toHaveLength(1);
        } finally { t.dispose(); }
      }
    });

  it.each(['share', 'delay'])('does not charge personal savings for the company invoice response %s', response => {
    const t = setup();
    try {
      for (let turn = 0; turn < 250 && t.life.pending?.event.id !== 'story.work.invoice-aftermath'; turn++) t.advance(true);
      expect(t.life.pending?.event.id).toBe('story.work.invoice-aftermath');
      const before = t.game.assets.moneyYen;
      const result = t.choose(response);
      expect(result.choice.id).toBe(response);
      expect(t.game.assets.moneyYen).toBe(before);
      expect(t.story.evaluate().securityMemories.some(memory => /請求|振込|経理/.test(memory))).toBe(true);
    } finally { t.dispose(); }
  });

  it.each(['university', 'vocational', 'employment'] as const)(
    'can still respond to an unexplained bank incident after past credential entry on the %s route', route => {
      const t = setup(route, undefined, undefined, 700_000, { 'story.univ.free-wifi': 'login' });
      try {
        for (let turn = 0; turn < 150 && t.life.pending?.event.id !== 'story.work.bank-fraud'; turn++) {
          if (t.life.pending?.event.id === 'story.work.account-sale') t.choose('check');
          else t.advance(false);
        }
        expect(t.story.stepsDone).not.toContain('story.work.account-frozen');
        expect(t.life.pending?.event.id).toBe('story.work.bank-fraud');
        const wallet = t.game.assets.moneyYen;
        t.choose('stop-report');
        expect(t.game.assets.moneyYen).toBe(wallet - 100_000);
        expect(t.story.currentStep?.eventId).toBe(WORK_TIMELINE.project);
      } finally { t.dispose(); }
    });

  it.each([5, 6])('resumes after payday from revision %s without paying the same representative month twice', stepRevision => {
    const t = setup();
    try {
      for (let turn = 0; turn < 160 && !t.story.stepsDone.includes(WORK_TIMELINE.payday); turn++) t.advance(false);
      expect(t.story.stepsDone).toContain(WORK_TIMELINE.payday);
      const wallet = t.game.assets.moneyYen;
      const saved = parseStorySave({ ...t.story.save(), stepRevision }, STORY_EXPERIENCES.layout)!;
      const resumed = setup('university', saved, LifeState.from(t.state.toJSON()), wallet);
      try {
        expect(resumed.story.currentStep?.eventId).toBe('story.work.mistake');
        for (let tick = 0; tick < 10; tick++) resumed.tick();
        expect(resumed.game.assets.moneyYen).toBe(wallet);
        expect(resumed.state.history.filter(entry => entry.eventId === WORK_TIMELINE.payday)).toHaveLength(1);
      } finally { resumed.dispose(); }
    } finally { t.dispose(); }
  });

  it('keeps an older save with a found USB inside that incident instead of inserting an earlier project', () => {
    const raw = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stageIndex: 3, stepRevision: 5,
      stepsDone: ['story.work.first-day', 'story.work.account-sale', 'story.work.welcome', 'story.work.mistake'],
      choices: { 'story.work.account-sale': 'check', 'story.univ.confession': 'friends' } };
    const state = new LifeState({ rollSeed: 15 });
    state.record(WORK_USB_PICKUP.event.id, null);
    const t = setup('university', parseStorySave(raw, STORY_EXPERIENCES.layout)!, state);
    try {
      expect(t.game.assets.addItem(WORK_FOUND_USB.id, 1).ok).toBe(true);
      expect(t.story.currentStep?.eventId).toBe(WORK_USB_ID);
      expect(t.game.assets.quantity(WORK_FOUND_USB.id)).toBe(1);
      expect(t.state.experienced(WORK_TIMELINE.project)).toBe(false);
      expect(t.story.choices).toEqual(raw.choices);
      expect(t.moneyChanges).toEqual([]);
      const resumed = setup('university', parseStorySave(t.story.save(), STORY_EXPERIENCES.layout)!, LifeState.from(state.toJSON()));
      try { expect(resumed.story.currentStep?.eventId).toBe(WORK_USB_ID); }
      finally { resumed.dispose(); }
    } finally { t.dispose(); }
  });

  it.each([
    ['story.work.welcome', WORK_TIMELINE.payday],
    ['story.work.usb', WORK_TIMELINE.mentor],
    ['story.work.invoice', WORK_TIMELINE.careerReview],
  ])('does not replay early new activities after an older save completed %s', (checkpoint, next) => {
    const oldOrder = ['story.work.first-day', 'story.work.account-sale', 'story.work.welcome', 'story.work.mistake',
      'story.work.usb', 'story.work.partner', 'story.work.newlife', 'story.work.invoice',
      'story.work.job-offer'];
    const stepsDone = oldOrder.slice(0, oldOrder.indexOf(checkpoint) + 1);
    const candidateChoices = { 'story.work.account-sale': 'check',
      'story.work.usb': 'report', 'story.work.partner': 'marry', 'story.work.invoice': 'call' };
    const choices = { 'story.univ.confession': 'date',
      ...Object.fromEntries(Object.entries(candidateChoices).filter(([id]) => stepsDone.includes(id))) };
    const raw = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stageIndex: 3, stepsDone, choices };
    const parsed = parseStorySave(raw, STORY_EXPERIENCES.layout)!;
    const t = setup('university', parsed);
    try {
      // The former ordering already passed salary before the welcome party. It must not re-enter onboarding.
      expect(t.story.currentStep?.eventId).not.toBe(WORK_TIMELINE.onboarding);
      expect(t.story.currentStep?.eventId).not.toBe(WORK_TIMELINE.accountSetup);
      expect(t.story.currentStep?.eventId).not.toBe(WORK_TIMELINE.firstAssignment);
      if (checkpoint !== 'story.work.welcome') {
        expect(t.story.currentStep?.eventId).not.toBe(WORK_TIMELINE.payday);
        expect(t.story.currentStep?.eventId).not.toBe(WORK_TIMELINE.project);
      }
      expect(t.story.choices).toEqual(choices);
      expect(t.moneyChanges).toEqual([]);
      // Later new activities stay available, while past work and pay cannot be replayed.
      expect(t.story.currentStep?.eventId).toBe(next);
    } finally { t.dispose(); }
  });

  it.each([
    ['check', undefined, 'story.later.home'],
    ['send', 'explain', 'story.later.home'],
    ['send', 'deny', 'story.later.home-loan-denied'],
    [undefined, undefined, 'story.later.home'],
  ])('routes the later home once after account handling %s / %s', (sent, response, expected) => {
    const choices: Record<string, string> = {};
    if (sent) choices['story.work.account-sale'] = sent;
    if (response) choices['story.work.account-frozen'] = response;
    const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
      phase: 'stage', stageIndex: 4,
      stepsDone: ['story.later.promotion', 'story.later.training', 'story.later.child-game', 'story.later.nephew-game'], choices,
    } satisfies StorySave;
    const t = setup('university', saved);
    try {
      expect(t.story.currentStep?.eventId).toBe(expected);
      for (let turn = 0; turn < 30 && !t.story.stepsDone.includes(expected); turn++) t.advance(false);
      expect(t.story.stepsDone).toContain(expected);
      expect(t.story.currentStep?.eventId).not.toMatch(/^story\.later\.(home|home-loan-denied)$/);
    } finally { t.dispose(); }
  });

  it.each([
    ['unique', false], ['reuse', true], [undefined, true],
  ])('uses actual company setup %s before the old school-password history', (setupChoice, expectedIncident) => {
    const stage = STORY_EXPERIENCES.layout.stages.find(item => item.id === 'work')!;
    const index = stage.steps.findIndex(step => step.eventId === 'story.work.account-takeover');
    const choices: Record<string, string> = { 'story.jh.first-account': 'reuse', 'story.hs.leak-notice': 'ignore',
      'story.work.account-sale': 'check', 'story.work.usb': 'report' };
    if (setupChoice) choices[WORK_TIMELINE.accountSetup] = setupChoice;
    const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 3,
      stepsDone: stage.steps.slice(0, index).map(step => step.eventId)
        .filter(id => setupChoice || id !== WORK_TIMELINE.accountSetup), choices } satisfies StorySave;
    const t = setup('university', saved);
    try {
      expect(t.story.currentStep?.eventId === 'story.work.account-takeover').toBe(expectedIncident);
    } finally { t.dispose(); }
  });

  it.each([1, 5])('resumes a completed legacy career decision from revision %s without repeating a new job or salary period', stepRevision => {
    const oldSteps = ['story.work.first-day', 'story.work.account-sale', 'story.work.welcome', 'story.work.mistake',
      'story.work.usb', 'story.work.invoice', 'story.work.job-offer'];
    const raw = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stageIndex: 3, stepRevision,
      stepsDone: oldSteps, choices: { 'story.univ.confession': 'friends', 'story.work.account-sale': 'check',
        'story.work.usb': 'report', 'story.work.invoice': 'call', 'story.work.job-offer': 'move' } };
    const parsed = parseStorySave(raw, STORY_EXPERIENCES.layout)!;
    expect(parsed.stepsDone).toEqual(expect.arrayContaining([
      WORK_TIMELINE.onboarding, WORK_TIMELINE.payday, WORK_TIMELINE.careerReview,
    ]));
    expect(parsed.choices).toEqual(raw.choices);
    expect(parseStorySave(parsed, STORY_EXPERIENCES.layout)).toEqual(parsed);
    const t = setup('university', parsed);
    try {
      expect(t.story.currentStep).toBeUndefined();
      t.tick();
      expect(t.story.phase).toBe('milestone');
      expect(t.moneyChanges).toEqual([]);
      expect(t.state.experienced(WORK_TIMELINE.careerReview)).toBe(false);
      expect(t.state.experienced(WORK_TIMELINE.nextTeam)).toBe(false);
    } finally { t.dispose(); }
  });

  it('does not insert a housing decision into an older save that already reached retirement', () => {
    const raw = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stageIndex: 4,
      stepsDone: ['story.later.promotion', 'story.later.parents', 'story.later.retire'],
      choices: { 'story.later.promotion': 'expert', 'story.later.parents': 'service', 'story.later.retire': 'retire' } };
    const t = setup('university', parseStorySave(raw, STORY_EXPERIENCES.layout)!);
    try {
      expect(t.story.currentStep?.eventId).toBe('story.later.refund-call');
      expect(t.moneyChanges).toEqual([]);
    } finally { t.dispose(); }
  });
});
