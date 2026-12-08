import { expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { LATER_CITY_CONTACT, LATER_REFUND_CALL_MAIL, LATER_REFUND_WEB_PAGES } from '../src/data/later-refund-call';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { WebModel } from '../src/phone/web/model';
import { STORY_STAGES } from '../src/story/config';
import { meetsCondition, StoryDirector } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { LATER_PARENTS, LATER_PARENTS_GIFTS, LATER_PARENTS_GREETING } from '../src/story/experience/later-parents';
import { LATER_REFUND_CALL_ID, LATER_REFUND_CONTACT_CHECK_ID, recordLaterRefundContactVisit } from '../src/story/experience/later-refund-call';
import { INCIDENT_PARENT, LATER_REGISTRATION } from '../src/story/experience/later-registration';
import { laterHaruGreeting, LATER_REUNION } from '../src/story/experience/later-reunion';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene } from '../src/story/experience/registry';
import { experiencePhoneSignal } from '../src/story/experience/scene';
import { evaluateLife, type StoryEventDef } from '../src/story/score';
import { newStoryState, parseStorySave } from '../src/story/state';
import { buildWorld, isSolidTile } from '../src/world';

const definitions = experienceEventDefinitions(STORY_EVENTS, [LATER_REGISTRATION]);
const areaId = 'home-family-interior';
const parents = { stageId: 'later', stepId: LATER_PARENTS.event.id };

it.each([['apple'], ['mask']])('passes one real shop item to the mother (%s)', itemId => {
  const life = new LifeEventDirector(definitions);
  const assets = new PlayerAssets();
  const gift = LATER_PARENTS_GIFTS.find(item => 'handoff' in item.scene && item.scene.handoff.itemId === itemId)!;
  const signal = { type: 'interact', areaId, interactionId: gift.interaction.id, eventKey: gift.interaction.eventKey } as const;
  expect(findExperienceScene(LATER_REGISTRATION.scenes, parents, life.state, signal)).toBeUndefined();
  life.begin(LATER_PARENTS_GREETING.event.id, { areaId });
  const scene = findExperienceScene(LATER_REGISTRATION.scenes, parents, life.state, signal)!;
  expect(beginExperienceScene(scene, parents, life, assets, signal).kind).toBe('handoff-blocked');
  expect(life.state.experienced(gift.scene.event.id)).toBe(false);
  expect(assets.addItem(itemId, 2).ok).toBe(true);
  expect(beginExperienceScene(scene, parents, life, assets, signal).kind).toBe('started');
  expect(beginExperienceScene(scene, parents, life, assets, signal).kind).toBe('unavailable');
  expect(assets.quantity(itemId)).toBe(1);
});

it('opens the final conversation only after the mother has been given something', () => {
  const life = new LifeEventDirector(definitions);
  life.begin(LATER_PARENTS_GREETING.event.id, { areaId });
  life.begin(LATER_PARENTS_GIFTS.at(-1)!.scene.event.id, { areaId: 'town-main' });
  const signal = { type: 'interact', areaId, interactionId: 'home-mother', eventKey: 'home.mother' } as const;
  expect(findExperienceScene(LATER_REGISTRATION.scenes, parents, life.state, signal)).toBeUndefined();
  life.begin(LATER_PARENTS_GIFTS[0].scene.event.id, { areaId });
  expect(findExperienceScene(LATER_REGISTRATION.scenes, parents, life.state, signal)?.mode).toBe('required');
});

it('recognizes all club choices and has a fallback for a save without one', () => {
  const life = new LifeState();
  const lines = ['sports', 'culture', 'none', ''].map(value => laterHaruGreeting(life, { 'story.jh.club': value }));
  expect(new Set(lines).size).toBe(4);
  expect(lines[0]).toContain('運動部だった');
  expect(lines[1]).toContain('文化部だった');
  expect(lines[2]).toContain('帰宅部だった');
  expect(lines.join(' ')).not.toMatch(/公園で待っていた|発表のとき|よくこの辺を歩いた|前に待ち合わせた/);
  expect(lines.every(line => line.length > 20)).toBe(true);
  for (const shift of ['many', 'few', 'help-often', 'help-sometimes']) {
    expect(laterHaruGreeting(life, { 'story.jh.club': 'sports', 'story.univ.part-time': shift })).toContain('マスターを手伝っていた');
  }
  expect(laterHaruGreeting(life, { 'story.later.week': 'photo', 'story.univ.part-time': 'many' })).toContain('町の写真');
  expect(laterHaruGreeting(life, { 'story.univ.part-time': 'decline' })).toContain('久しぶり');
  expect(LATER_REUNION.choices.map(choice => choice.id)).toEqual(['talk', 'phone']);
});

it('keeps separately saved results and counts the three two-stage incidents once', () => {
  const oldChoices = {
    'story.later.parents': 'service',
    'story.later.refund-call': 'atm',
    'story.later.refund-aftermath': 'police',
    'story.later.nephew-game': 'settings',
  };
  const replacements: readonly StoryEventDef[] = LATER_REGISTRATION.events;
  for (const replacement of replacements) {
    const previous = STORY_EVENTS.find(event => event.id === replacement.id);
    for (const choice of previous?.choices ?? []) {
      expect(replacement.choices?.find(item => item.id === choice.id)?.score).toEqual(choice.score);
      expect(evaluateLife({ [replacement.id]: choice.id }, 100_000, definitions))
        .toEqual(evaluateLife({ [replacement.id]: choice.id }, 100_000, STORY_EVENTS));
    }
  }
  const evaluated = evaluateLife(oldChoices, 100_000, definitions);
  expect(evaluated.dailyMemories).toEqual(['介護サービスを使いながら、週末は母に会いに行った。']);
  expect(evaluated).toMatchObject({ damages: 1, responses: 1, judgments: { safe: 1, risky: 1 } });
  expect(INCIDENT_PARENT['story.later.refund-aftermath']).toBe('story.later.refund-call');
  expect(Object.keys(INCIDENT_PARENT)).toHaveLength(3);
});

it('updates purchase approval and card settings only for the selected actions', () => {
  for (const [event, choice, cardRemoved] of [
    ['story.later.child-game', 'rules', false], ['story.later.nephew-game', 'settings', true],
  ] as const) {
    const life = new LifeEventDirector(definitions);
    life.begin(event, { areaId });
    expect(life.choose('review')?.deferred).toBe(true);
    expect(life.state.flag('later.device.approval-on')).toBe(false);
    life.begin(event, { areaId });
    expect(life.choose(choice)?.choice.id).toBe(choice);
    const restored = LifeState.from(life.state.toJSON());
    expect(restored.flag('later.device.approval-on')).toBe(true);
    expect(restored.flag('later.device.card-removed')).toBe(cardRemoved);
  }
});

it('uses clear tiles for later actors and handoffs', () => {
  const world = buildWorld();
  for (const { areaId, interaction: actor } of LATER_REGISTRATION.placements) {
    if (!actor) continue; // A removal placement has no new footprint.
    expect(isSolidTile(world.areas.get(areaId)!, actor.x, actor.y), actor.id).toBe(false);
  }
});

it('guides an old save after retirement to the mail that starts the required refund-call step', () => {
  const legacySave = {
    ...newStoryState(), phase: 'stage', stageIndex: STORY_STAGES.findIndex(stage => stage.id === 'later'),
    stepsDone: ['story.later.promotion', 'story.later.parents', 'story.later.retire'],
    choices: { 'story.later.promotion': 'expert', 'story.later.parents': 'service', 'story.later.retire': 'retire' },
  };
  const saved = parseStorySave(legacySave, STORY_EXPERIENCES.layout)!;
  const state = new LifeState();
  const life = new LifeEventDirector(storyExperienceEvents(state), state);
  const story = StoryDirector.resume(saved, life);
  const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false, webPages: LATER_REFUND_WEB_PAGES });
  story.attach({
    experienceAssets: new PlayerAssets(),
    say: () => true, warp: () => false, areaId: () => 'office-interior',
    setPhoneOwned: owned => phone.setOwned(owned), changeMoney: () => false,
    addItem: () => false, money: () => 0, itemCount: () => 0, notice: () => {},
    deliverMail: (id, { from, fromAddress, subject, body }) => {
      phone.deliverMail({ id, from, fromAddress, subject, body, atMs: 0 });
    },
  });
  phone.onChange(() => {
    const signal = experiencePhoneSignal(phone);
    if (signal) {
      recordLaterRefundContactVisit(story.experiencePosition, state, signal);
      story.observeExperiencePhone(signal);
    }
  });

  story.tick(0, true);
  expect(story.currentStep?.eventId).toBe(LATER_REFUND_CALL_ID);
  expect(story.status().detail).toContain(LATER_REFUND_CALL_MAIL.subject);
  expect(phone.mails).toContainEqual(expect.objectContaining({ id: LATER_REFUND_CALL_MAIL.id, read: false }));
  expect(life.pending).toBeNull();

  phone.open();
  expect(phone.launch('mail')).toBe(true);
  expect(phone.openMail(LATER_REFUND_CALL_MAIL.id)).toBe(true);
  phone.close();
  story.tick(0, true);
  expect(life.pending?.event.id).toBe(LATER_REFUND_CALL_ID);
  const lookup = life.choose('check-contact');
  expect(lookup?.deferred).toBe(true);
  story.onLifeOutcome(lookup!);
  expect(story.currentStep?.eventId).toBe(LATER_REFUND_CALL_ID);

  phone.open();
  expect(phone.launch('web')).toBe(true);
  expect(phone.webSearch('役場 代表番号')).toBe(true);
  expect(phone.webOpen(LATER_CITY_CONTACT)).toBe(true);
  expect(state.experienced(LATER_REFUND_CONTACT_CHECK_ID)).toBe(true);
  // Switching back to mail inside the phone must retain the evidence just read.
  expect(phone.launch('mail')).toBe(true);
  expect(phone.openMail(LATER_REFUND_CALL_MAIL.id)).toBe(true);
  phone.close();
  story.tick(0, true);
  const outcome = life.choose('verify-contact');
  expect(outcome).not.toBeNull();
  story.onLifeOutcome(outcome!);
  expect(story.currentStep?.eventId).toBe(LATER_REUNION.id);
  expect(story.save().choices[LATER_REFUND_CALL_ID]).toBe('verify-contact');
});

it('locates the official city record independently of the call', () => {
  const web = new WebModel({ pages: LATER_REFUND_WEB_PAGES });
  expect(web.search('役場 代表番号')).toBe(true);
  expect(web.view).toMatchObject({ kind: 'results', results: [{ address: LATER_CITY_CONTACT }] });
  expect(web.open(LATER_CITY_CONTACT)).toBe(true);
  expect(web.view).toMatchObject({ kind: 'page', page: { paragraphs: expect.arrayContaining(['代表番号　ゲーム内受付 101']) } });
});

it('counts both USB choices as eligible for daily mentoring and training only after connection', () => {
  const stage = STORY_STAGES.find(stage => stage.id === 'later')!;
  const promotion = LATER_REGISTRATION.steps.find(step => step.eventId === 'story.later.promotion');
  const training = stage.steps.find(step => step.eventId === 'story.later.training')!;
  expect(promotion).toBeDefined();
  expect(promotion && 'when' in promotion).toBe(false);
  expect(meetsCondition(training.when!, { 'story.work.usb': 'plug' })).toBe(true);
  expect(meetsCondition(training.when!, { 'story.work.usb': 'report' })).toBe(false);
});

it.each([
  ['safe', [13, 5], [13, 5]], ['damage', [8, 12], [8, 9]],
] as const)('counts the selected required events in a representative %s route', (route, separate, grouped) => {
  const bad = route === 'damage';
  const choices: Record<string, string> = {
    'story.jh.first-account': bad ? 'reuse' : 'unique',
    'story.hs.leak-notice': bad ? 'ignore' : 'change',
    'story.univ.free-wifi': bad ? 'login' : 'leave',
    // Dating decides whether the marriage talk (and later couple events) happen at all.
    'story.univ.confession': bad ? 'friends' : 'date',
  };
  const selected: Record<string, string> = {
    'story.work.account-sale': bad ? 'send' : 'check',
    'story.work.usb': bad ? 'plug' : 'report',
    'story.work.partner': bad ? 'career' : 'marry',
    'story.work.invoice': bad ? 'pay' : 'call',
    'story.later.refund-call': bad ? 'atm' : 'family',
  };
  const all = experienceEventDefinitions(STORY_EVENTS, [WORK_REGISTRATION, LATER_REGISTRATION]);
  const life = new LifeEventDirector(all);
  const overrides = [...WORK_REGISTRATION.steps, ...LATER_REGISTRATION.steps];
  const events: StoryEventDef[] = [];
  for (const stage of STORY_STAGES.filter(entry => entry.id === 'work' || entry.id === 'later')) {
    for (const original of stage.steps) {
      const step = overrides.find(candidate => candidate.eventId === original.eventId) ?? original;
      if ('when' in step && step.when && !meetsCondition(step.when, choices)) continue;
      const event = all.find(candidate => candidate.id === step.eventId)!;
      const choice = selected[event.id] ?? event.choices?.[0]?.id;
      expect(life.begin(event.id, { areaId })).not.toBeNull();
      if (choice) {
        expect(life.choose(choice)?.choice.id).toBe(choice);
        choices[event.id] = choice;
      }
      events.push(event);
    }
  }
  const daily = events.filter(event => event.category === 'daily').length;
  expect([daily, events.length - daily]).toEqual(separate);
  const incidents = new Set(events.filter(event => event.category === 'security')
    .map(event => (INCIDENT_PARENT as Readonly<Record<string, string>>)[event.id] ?? event.id));
  expect([daily, incidents.size]).toEqual(grouped);
});
