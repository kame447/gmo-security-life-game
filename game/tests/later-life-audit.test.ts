import { describe, expect, it } from 'vitest';
import { LATER_CITY_CONTACT } from '../src/data/later-refund-call';
import { dialogReply } from '../src/events/dialog';
import { LifeEventDirector } from '../src/events/director';
import { LifeState, type LifeStateData } from '../src/events/life-state';
import { PlayerAssets, type AssetSnapshot } from '../src/state/assets';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { LATER_REFUND_CONTACT_CHECK_ID, LATER_REFUND_TRANSFER_YEN, recordLaterRefundContactVisit } from '../src/story/experience/later-refund-call';
import type { ExperienceSignal } from '../src/story/experience/scene';
import { evaluateLife, voluntaryCostYen } from '../src/story/score';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';

const prefix = 'story.later.';
const refund = prefix + 'refund-call';
const aftermath = prefix + 'refund-aftermath';
const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === 'later');
const later = STORY_EXPERIENCES.layout.stages[stageIndex];
const home = 'home-family-interior';

function savedBefore(eventId: string, choices: Record<string, string> = {}): StorySave {
  const index = later.steps.findIndex(step => step.eventId === eventId);
  if (index < 0) throw new Error(`Unknown later event: ${eventId}`);
  return {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex, stepsDone: later.steps.slice(0, index).map(step => step.eventId),
    choices: { 'story.univ.living': 'home', 'story.univ.confession': 'date',
      'story.work.partner': 'marry', 'story.work.account-sale': 'check', 'story.work.usb': 'report',
      ...choices },
  };
}

function setup(saved: StorySave, moneyYen = 700_000, progress?: LifeStateData, wallet?: AssetSnapshot) {
  const state = progress ? LifeState.from(progress) : new LifeState();
  if (!progress) for (const [id, choice] of Object.entries(saved.choices)) state.record(id, choice);
  const assets = new PlayerAssets(wallet ?? { moneyYen, items: [] });
  const definitions = storyExperienceEvents(state, () => 0, () => assets.moneyYen);
  const life = new LifeEventDirector(definitions, state);
  const story = StoryDirector.resume(saved, life);
  let areaId = home;
  const spoken: string[] = [];
  story.attach({
    experienceAssets: assets, areaId: () => areaId,
    say: (_speaker, lines) => { spoken.push(...lines); return true; },
    warp: point => { areaId = point.areaId; return true; }, setPhoneOwned: () => {},
    changeMoney: delta => assets.changeMoney(delta).ok,
    addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id),
    money: () => assets.moneyYen, notice: () => {}, deliverMail: () => {},
  });
  const observe = (signal: ExperienceSignal) => {
    recordLaterRefundContactVisit(story.experiencePosition, state, signal);
    story.observeExperiencePhone(signal);
  };
  const start = () => {
    const step = story.currentStep;
    const scene = STORY_EXPERIENCES.scenes.find(entry => entry.mode === 'required' && entry.scene.event.id === step?.eventId)?.scene;
    if (scene?.trigger.type === 'interact') {
      areaId = scene.trigger.areaIds?.[0] ?? home;
      story.onMapEvent({ type: 'interact', areaId, eventKey: scene.trigger.eventKey, interactionId: scene.trigger.eventKey });
    } else if (scene?.trigger.type === 'mail') {
      story.observeExperiencePhone({ type: 'mail', target: scene.trigger.target });
      story.tick(0, true);
    } else {
      if (step?.trigger.kind === 'place') areaId = step.trigger.place.areaIds[0];
      story.tick(0, true);
    }
  };
  const choose = (id: string) => {
    const outcome = life.choose(id);
    expect(outcome, `${story.currentStep?.eventId}/${id}`).not.toBeNull();
    story.onLifeOutcome(outcome!);
    return outcome!;
  };
  return { state, assets, definitions, life, story, spoken, start, choose, observe };
}

describe('new billing choices record the existing loss and the subsequent response', () => {
  it.each([
    ['child-game', 'pause-device', 30_000, 0, false, false],
    ['child-game', 'configure-approval', 15_000, 1, true, false],
    ['nephew-game', 'leave-card', 60_000, 0, false, false],
    ['nephew-game', 'remove-card', 30_000, 1, true, true],
  ] as const)('%s / %s counts one incident and preserves the selected settings', (event, choice, cost, responses, approval, card) => {
    const id = prefix + event;
    const choices: Record<string, string> = event === 'nephew-game'
      ? { 'story.work.partner': 'career', 'story.univ.confession': 'friends' } : {};
    const t = setup(savedBefore(id, choices));
    t.start();
    expect(t.life.pending?.event.id).toBe(id);
    t.choose(choice);
    expect(t.assets.moneyYen).toBe(700_000 - cost);
    expect(evaluateLife({ [id]: choice }, t.assets.moneyYen, STORY_EXPERIENCE_EVALUATION))
      .toMatchObject({ damages: 1, responses });
    const restored = LifeState.from(t.state.toJSON());
    expect(restored.flag('later.device.approval-on')).toBe(approval);
    expect(restored.flag('later.device.card-removed')).toBe(card);
    expect(restored.chose(id, choice)).toBe(true);
  });
});

describe('refund transfers use the actual balance and persist their transaction record', () => {
  it.each([300_000, 150_000, 0])('uses an opening balance of %i yen without inventing a larger loss', money => {
    const t = setup(savedBefore(refund), money);
    t.start();
    expect(t.life.pending?.event.id).toBe(refund);
    const selected = money ? 'atm-transfer' : 'atm-unfunded';
    const outcome = t.choose(selected);
    expect(t.assets.moneyYen).toBe(0);
    expect(t.state.stat(LATER_REFUND_TRANSFER_YEN)).toBe(money);
    const evaluation = evaluateLife(t.story.choices, t.assets.moneyYen, STORY_EXPERIENCE_EVALUATION);
    expect(evaluation).toMatchObject({ damages: money ? 1 : 0, responses: 0 });
    if (money) {
      expect(outcome.lines.join(' ')).toContain(`${money.toLocaleString('ja-JP')}円`);
      expect(t.story.currentStep?.eventId).toBe(aftermath);
    } else {
      expect(outcome.lines.join(' ')).toMatch(/残高|送金.*成立|振込.*成立/);
      expect(t.story.currentStep?.eventId).toBe(prefix + 'reunion');
    }

    const serialized = JSON.parse(JSON.stringify({ story: t.story.save(), life: t.state.toJSON(), assets: t.assets.snapshot() }));
    const resumed = setup(parseStorySave(serialized.story, STORY_EXPERIENCES.layout)!, 0, serialized.life, serialized.assets);
    expect(resumed.state.stat(LATER_REFUND_TRANSFER_YEN)).toBe(money);
    expect(resumed.assets.moneyYen).toBe(0);
    expect(evaluateLife(resumed.story.choices, 0, STORY_EXPERIENCE_EVALUATION)).toEqual(evaluation);
    if (money) {
      resumed.start();
      expect(resumed.life.pending?.event.id).toBe(aftermath);
      const intro = dialogReply(undefined, resumed.life.pending!.event.intro).lines.join(' ');
      expect(intro).toContain(`${money.toLocaleString('ja-JP')}円`);
      if (money < 300_000) expect(intro).not.toMatch(/30万円|300,000円/);
      resumed.choose('report-now');
      expect(resumed.assets.moneyYen).toBe(0);
      expect(evaluateLife(resumed.story.choices, 0, STORY_EXPERIENCE_EVALUATION)).toMatchObject({ damages: 1, responses: 1 });
      expect(resumed.story.currentStep?.eventId).toBe(prefix + 'reunion');
    }
    for (let frame = 0; frame < 3; frame++) resumed.story.tick(0, true);
    expect(resumed.state.history.filter(entry => entry.eventId === refund)).toHaveLength(1);
    expect(resumed.assets.moneyYen).toBe(0);
  });

  it('requires the official contact to be opened before recording a completed verification', () => {
    const t = setup(savedBefore(refund));
    t.start();
    expect(t.life.pending?.event.choices?.map(choice => choice.id)).not.toContain('verify-contact');
    const deferred = t.choose('check-contact');
    expect(deferred.deferred).toBe(true);
    expect(t.state.experienced(refund)).toBe(false);
    expect(t.story.choices[refund]).toBeUndefined();
    t.observe({ type: 'web', target: LATER_CITY_CONTACT });
    t.observe({ type: 'mail', target: 'later-refund-voicemail' });
    t.story.tick(0, true);
    expect(t.state.experienced(LATER_REFUND_CONTACT_CHECK_ID)).toBe(true);
    expect(t.life.pending?.event.choices?.map(choice => choice.id)).toContain('verify-contact');

    const resumed = setup(parseStorySave(JSON.parse(JSON.stringify(t.story.save())), STORY_EXPERIENCES.layout)!,
      t.assets.moneyYen, t.state.toJSON(), t.assets.snapshot());
    resumed.start();
    expect(resumed.life.pending?.event.choices?.map(choice => choice.id)).toContain('verify-contact');
    resumed.choose('verify-contact');
    expect(resumed.story.currentStep?.eventId).toBe(prefix + 'reunion');
    expect(resumed.assets.moneyYen).toBe(700_000);
    expect(evaluateLife({ [refund]: 'verify-contact' }, 700_000, STORY_EXPERIENCE_EVALUATION))
      .toMatchObject({ damages: 0, responses: 0, judgments: { safe: 1 } });
    expect(t.state.experienced(refund + '.family')).toBe(false);
    expect(t.state.experienced(refund + '.father')).toBe(false);
  });

  it('records only an actual official-page visit at the refund decision, and only once', () => {
    const life = new LifeState();
    const position = { stageId: 'later', stepId: refund };
    expect(recordLaterRefundContactVisit(position, life, { type: 'web', target: '役場 代表番号' })).toBe(false);
    expect(recordLaterRefundContactVisit(position, life, { type: 'web', target: 'https://honmachi-town.example/other' })).toBe(false);
    expect(recordLaterRefundContactVisit({ stageId: 'work', stepId: refund }, life, { type: 'web', target: LATER_CITY_CONTACT })).toBe(false);
    expect(recordLaterRefundContactVisit({ stageId: 'later', stepId: aftermath }, life, { type: 'web', target: LATER_CITY_CONTACT })).toBe(false);
    expect(life.experienced(LATER_REFUND_CONTACT_CHECK_ID)).toBe(false);
    expect(recordLaterRefundContactVisit(position, life, { type: 'web', target: LATER_CITY_CONTACT })).toBe(true);
    expect(recordLaterRefundContactVisit(position, life, { type: 'web', target: LATER_CITY_CONTACT })).toBe(false);
    expect(life.history.filter(entry => entry.eventId === LATER_REFUND_CONTACT_CHECK_ID)).toHaveLength(1);
  });
});

describe('later daily learning and spending remain separate from incident response', () => {
  it.each(['defer-review', 'review-procedure'])('does not use training %s to close an unrelated outstanding incident', choice => {
    const t = setup(savedBefore(prefix + 'training', { 'story.work.usb': 'plug' }));
    t.start();
    expect(t.life.pending?.event.id).toBe(prefix + 'training');
    t.choose(choice);
    const before = evaluateLife({ [refund]: 'atm' }, 0, STORY_EXPERIENCE_EVALUATION);
    const after = evaluateLife({ [refund]: 'atm', [prefix + 'training']: choice }, 0, STORY_EXPERIENCE_EVALUATION);
    expect(after.damages).toBe(before.damages);
    expect(after.responses).toBe(before.responses);
    expect(after.security.response).toBe(before.security.response);
  });

  it('requires the full optional trip cost and keeps a free anniversary choice', () => {
    const t = setup(savedBefore(prefix + 'partner-time'));
    t.start();
    const offered = t.life.pending!.event.choices!;
    expect(voluntaryCostYen(offered.find(choice => choice.id === 'travel')!)).toBe(50_000);
    expect(voluntaryCostYen(offered.find(choice => choice.id === 'cook')!)).toBe(0);
  });

  it('recognizes learning from a grandchild as well as sharing safety experience', () => {
    const t = setup(savedBefore(prefix + 'grandchild'));
    t.start();
    const choices = t.life.pending!.event.choices!.map(choice => choice.id);
    expect(choices).toEqual(['safety', 'photo-learning']);
    const safety = evaluateLife({ [prefix + 'grandchild']: 'safety' }, 0, STORY_EXPERIENCE_EVALUATION);
    const photo = evaluateLife({ [prefix + 'grandchild']: 'photo-learning' }, 0, STORY_EXPERIENCE_EVALUATION);
    expect(photo).toMatchObject({ ties: safety.ties, growth: safety.growth, damages: 0, responses: 0 });
    expect(photo.growth).toBe(1);
    const old = { [prefix + 'grandchild']: 'fun' };
    expect(evaluateLife(old, 0, STORY_EXPERIENCE_EVALUATION)).toEqual(evaluateLife(old, 0, STORY_EVENTS));
  });
});
