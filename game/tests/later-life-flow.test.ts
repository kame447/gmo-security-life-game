import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { WORK_INVOICE_ACTOR } from '../src/story/experience/work-invoice';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

const prefix = 'story.later.';
const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === 'later');
const later = STORY_EXPERIENCES.layout.stages[stageIndex];

function setup(step: string, extra: Record<string, string> = {}, living: string | null = 'home') {
  const choices: Record<string, string> = {
    'story.univ.confession': 'date', 'story.work.partner': 'marry',
    'story.work.usb': 'report', 'story.work.job-offer': 'stay',
    ...(living === null ? {} : { 'story.univ.living': living }), ...extra,
  };
  const before = later.steps.findIndex(entry => entry.eventId === prefix + step);
  if (before < 0) throw new Error(`Unknown later step: ${step}`);
  const saved: StorySave = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex, choices,
    stepsDone: later.steps.slice(0, before).map(entry => entry.eventId),
  };
  const state = new LifeState();
  for (const [id, choice] of Object.entries(choices)) state.record(id, choice);
  const definitions = storyExperienceEvents(state);
  const life = new LifeEventDirector(definitions, state);
  const story = StoryDirector.resume(saved, life);
  const world = buildWorld();
  const game = new Game(world, { start: story.homePoint,
    sink: { onMapEvent: event => story.onMapEvent(event) ?? life.onMapEvent(event) } });
  game.assets.changeMoney(250_000);
  story.attach({
    experienceAssets: game.assets, say: (speaker, lines, sources) => game.say(speaker, lines, sources),
    warp: spawn => game.warp(spawn), areaId: () => game.player.areaId,
    setPhoneOwned: owned => game.phone.setOwned(owned),
    changeMoney: delta => game.assets.changeMoney(delta).ok,
    addItem: id => game.assets.addItem(id, 1).ok, itemCount: id => game.assets.quantity(id),
    money: () => game.assets.moneyYen, notice: () => {}, deliverMail: () => {},
  });
  let restore: (() => void) | undefined;
  const refresh = () => {
    restore?.();
    restore = installExperiencePlacements(world,
      activeExperiencePlacements(STORY_EXPERIENCES.placements, story.experiencePosition, state));
  };
  const close = () => {
    for (let i = 0; i < 80 && game.dialog; i++) game.action();
    expect(game.dialog).toBeNull();
  };
  const tick = () => { story.tick(0, !game.dialog && !life.pending); refresh(); };
  const go = (areaId: string) => {
    const area = world.areas.get(areaId)!;
    for (let y = 1; y < area.height; y++) for (let x = 1; x < area.width; x++) {
      const feet = feetAtTile(x, y);
      if (canStand(area, feet.x, feet.y) && game.warp({ areaId, x, y, facing: 'up' })) return;
    }
    throw new Error(`No walkable tile in ${areaId}`);
  };
  const talk = (areaId: string, eventKey: string) => {
    close();
    const area = world.areas.get(areaId)!;
    const target = area.interactions.find(actor => actor.eventKey === eventKey);
    expect(target, `Actor for ${eventKey} in ${areaId}`).toBeDefined();
    for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
      const feet = feetAtTile(x, y);
      if (!canStand(area, feet.x, feet.y)) continue;
      for (const facing of ['up', 'right', 'down', 'left'] as const) {
        game.player = { areaId, ...feet, facing };
        if (game.facingInteraction()?.id === target!.id) { game.action(); return; }
      }
    }
    throw new Error(`Actor ${target!.id} cannot be reached from a walkable tile`);
  };
  const choose = (id: string) => {
    close();
    const outcome = life.choose(id);
    expect(outcome).not.toBeNull();
    story.onLifeOutcome(outcome!);
    refresh();
    return outcome!;
  };
  refresh();
  return { story, life, state, definitions, game, world, refresh, close, tick, go, talk, choose };
}

describe('housing choices fit the life already being lived', () => {
  it.each([
    ['retained account', { 'story.work.account-sale': 'check' }, 'home', 'plan'],
    ['submitted records', { 'story.work.account-sale': 'send', 'story.work.account-frozen': 'explain' }, 'home', 'plan'],
    ['unresolved records', { 'story.work.account-sale': 'send', 'story.work.account-frozen': 'deny' }, 'home-loan-denied', 'replan'],
    ['missing old account choice', {}, 'home', 'plan'],
  ] as const)('offers a plan without an unseen purchase or debit: %s', (_name, history, event, choice) => {
    const t = setup('home', history, 'alone');
    const originalHome = t.story.homePoint;
    const originalMoney = t.game.assets.moneyYen;
    expect(t.story.currentStep?.eventId).toBe(prefix + event);
    t.go('neighbor-home-interior');
    t.tick();
    expect(t.life.pending?.event.id).toBe(prefix + event);
    const offered = t.life.pending?.event.choices?.map(item => item.id);
    expect(offered).not.toContain('build');
    expect(offered).not.toContain('save');
    const outcome = t.choose(choice);
    expect(outcome.lines.join(' ')).not.toMatch(/家を建てた|現金で購入した|引っ越した/);
    expect(t.story.choices[prefix + event]).toBe(choice);
    expect(t.story.homePoint).toEqual(originalHome);
    expect(t.story.choices['story.univ.living']).toBe('alone');
    expect(t.game.assets.moneyYen).toBe(originalMoney);
    expect(t.story.currentStep?.eventId).toBe('story.later.father-tools');
  });

  const completedHousingCases: Record<string, string>[] = [
    { 'story.work.account-sale': 'send', 'story.later.home': 'build' },
    { 'story.work.account-sale': 'check', 'story.later.home-loan-denied': 'save' },
  ];
  it.each(completedHousingCases)('does not offer the opposite housing branch after an earlier choice: %j', history => {
    const t = setup('home', history);
    expect(t.story.currentStep?.eventId).toBe('story.later.father-tools');
    const before = t.game.assets.moneyYen;
    t.go('home-family-interior');
    t.tick();
    expect(t.life.pending).toBeNull();
    expect(t.game.assets.moneyYen).toBe(before);
  });
});

describe('parent support changes daily life without moving the household', () => {
  it.each([['home'], ['alone']])('completes %s through shopping with the mother and keeps the current home', living => {
    const t = setup('parents', {}, living);
    const originalHome = t.story.homePoint;
    const beforeAbility = t.state.ability('living');
    t.talk('home-family-interior', 'home.mother');
    t.close();
    expect(t.state.experienced('story.later.parents.greeting')).toBe(true);
    expect(t.life.pending).toBeNull();
    // 買い物へ行く前は、母に話しかけても最後の会話は始まらない。
    t.talk('home-family-interior', 'home.mother');
    t.close();
    expect(t.life.pending).toBeNull();
    t.talk('town-main', 'story.later.parents.rest.interaction');
    t.close();
    expect(t.state.experienced('story.later.parents.rest')).toBe(true);
    // 品物を渡すまでは、会話に進めない。
    t.talk('home-family-interior', 'home.mother');
    t.close();
    expect(t.life.pending).toBeNull();
    expect(t.game.assets.addItem('apple', 1).ok).toBe(true);
    t.talk('home-family-interior', 'story.later.parents.give-apple.interaction');
    t.close();
    expect(t.state.flag('later.parents.gift')).toBe(true);
    t.talk('home-family-interior', 'home.mother');
    expect(t.life.pending?.event.choices?.map(item => item.id)).toEqual(['share-support', 'stay-talking']);
    t.choose('share-support');
    expect(t.story.stepsDone).toContain('story.later.parents');
    expect(t.state.ability('living')).toBeGreaterThan(beforeAbility);
    expect(t.state.relationship('family.mother').memories.map(memory => memory.id)).toContain('later.care-plan');
    expect(t.story.homePoint).toEqual(originalHome);
    const room = t.world.areas.get('home-family-interior')!;
    expect(room.interactions.filter(actor => actor.id === 'home-mother')).toHaveLength(1);
    expect(room.interactions.some(actor => actor.id === 'later-care-helper')).toBe(false);
    t.talk('home-family-interior', 'home.father');
    expect(t.game.dialog?.lines.join(' ')).toContain('買い物の日');
  });
});

describe('retirement is an in-person handover and changes the following week', () => {
  it.each([
    ['stay', 'stay', 'office-interior'], ['stay', 'retire', 'office-interior'],
    ['move', 'stay', 'office-floor-3'], ['move', 'retire', 'office-floor-3'],
  ])('meets the actual colleague for job=%s, retirement=%s', (job, retirement, office) => {
    const t = setup('retire', { 'story.work.job-offer': job });
    t.go(office);
    t.tick();
    expect(t.life.pending).toBeNull();
    expect(t.story.stepsDone).not.toContain('story.later.retire');
    const elsewhere = office === 'office-interior' ? 'office-floor-3' : 'office-interior';
    expect(t.world.areas.get(elsewhere)!.interactions.some(actor => actor.id === WORK_INVOICE_ACTOR.id)).toBe(false);
    t.talk(office, WORK_INVOICE_ACTOR.eventKey);
    expect(t.life.pending?.event.id).toBe('story.later.retire');
    expect(t.life.pending?.event.choices?.map(choice => choice.id)).toEqual(['stay', 'retire']);
    t.choose(retirement);
    expect(t.story.currentStep?.eventId).toBe('story.later.week');
    t.go('home-family-interior');
    t.tick();
    expect(t.life.pending?.event.id).toBe('story.later.week');
    expect(t.game.dialog?.lines.join(' ')).toContain(retirement === 'stay' ? '週3日の勤務' : '最後の出勤日');
    expect(t.life.pending?.event.choices?.map(choice => choice.id)).toEqual(['photo', 'walk']);
  });
});

describe('family visits happen at the current home', () => {
  it.each([
    ['home', 'home-family-interior'], ['alone', 'neighbor-home-interior'],
    ['move-for-school', 'neighbor-home-interior'], ['move-for-work', 'neighbor-home-interior'],
    [null, 'home-family-interior'],
  ] as const)('requires the spouse and keeps the visiting grandchild visible (%s)', (living, home) => {
    const t = setup('partner-time', {}, living);
    if (living === null) expect(t.story.choices['story.univ.living']).toBeUndefined();
    t.go(home);
    t.tick();
    expect(t.life.pending).toBeNull();
    t.talk(home, 'later.partner');
    expect(t.life.pending?.event.id).toBe('story.later.partner-time');
    t.choose('cook');
    expect(t.story.currentStep?.eventId).toBe('story.later.grandchild');
    t.tick();
    expect(t.life.pending).toBeNull();
    const other = home === 'home-family-interior' ? 'neighbor-home-interior' : 'home-family-interior';
    expect(t.world.areas.get(other)!.interactions.some(actor => actor.id === 'later-grandchild')).toBe(false);
    t.talk(home, 'later.grandchild');
    expect(t.life.pending?.event.id).toBe('story.later.grandchild');
    expect(t.state.experienced('story.later.grandchild')).toBe(false);
    t.choose('photo-learning');
    expect(t.state.experienced('story.later.grandchild')).toBe(true);
    t.tick();
    expect(t.story.phase).toBe('milestone');
    expect(t.world.areas.get(home)!.interactions.filter(actor => actor.id === 'later-grandchild')).toHaveLength(1);
    const events = t.state.history.filter(entry => entry.eventId === 'story.later.grandchild').length;
    t.talk(home, 'later.grandchild');
    expect(t.life.pending).toBeNull();
    expect(t.state.history.filter(entry => entry.eventId === 'story.later.grandchild')).toHaveLength(events);
    for (const areaId of [home, other]) {
      const ids = t.world.areas.get(areaId)!.interactions.map(actor => actor.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
