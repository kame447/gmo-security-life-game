import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState, type LifeStateData } from '../src/events/life-state';
import { PlayerAssets, type AssetSnapshot } from '../src/state/assets';
import { STORY_STAGES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { LATER_TIMELINE, laterStepApplies } from '../src/story/experience/later-timeline';
import { evaluateLife } from '../src/story/score';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';

const stageIndex = STORY_STAGES.findIndex(stage => stage.id === 'later');
const later = STORY_EXPERIENCES.layout.stages[stageIndex];
const week = LATER_TIMELINE.week;
const refund = 'story.later.refund-call';
const retire = 'story.later.retire';

function savedBefore(eventId: string, patch: Partial<StorySave> = {}): StorySave {
  const index = later.steps.findIndex(step => step.eventId === eventId);
  if (index < 0) throw new Error(`Unknown later checkpoint: ${eventId}`);
  return {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex,
    stepsDone: later.steps.slice(0, index).map(step => step.eventId),
    choices: {
      'story.univ.living': 'home', 'story.univ.confession': 'friends',
      'story.work.usb': 'report', 'story.work.account-sale': 'check',
      'story.later.parents': 'service', [retire]: 'retire',
    },
    ...patch,
  };
}

function setup(saved: StorySave, progress?: LifeStateData, wallet?: AssetSnapshot) {
  const state = progress ? LifeState.from(progress) : new LifeState();
  if (!progress) for (const [id, choice] of Object.entries(saved.choices)) state.record(id, choice);
  const life = new LifeEventDirector(storyExperienceEvents(state), state);
  const story = StoryDirector.resume(saved, life);
  const assets = new PlayerAssets(wallet ?? { moneyYen: 400_000, items: [] });
  let areaId = 'home-family-interior';
  story.attach({
    experienceAssets: assets, areaId: () => areaId,
    say: () => true, warp: spawn => { areaId = spawn.areaId; return true; },
    setPhoneOwned: () => {}, changeMoney: delta => assets.changeMoney(delta).ok,
    addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id),
    money: () => assets.moneyYen, notice: () => {}, deliverMail: () => {},
  });
  const beginWeek = () => {
    const entry = STORY_EXPERIENCES.scenes.find(scene => scene.mode === 'required' && scene.scene.event.id === week);
    if (entry?.scene.trigger.type === 'interact') {
      const trigger = entry.scene.trigger;
      areaId = trigger.areaIds?.[0] ?? areaId;
      story.onMapEvent({ type: 'interact', areaId, eventKey: trigger.eventKey, interactionId: trigger.eventKey });
    } else {
      const step = story.currentStep;
      if (step?.trigger.kind === 'place') areaId = step.trigger.place.areaIds[0];
      story.tick(0, true);
    }
  };
  return { story, life, assets, beginWeek };
}

describe('the later-life checkpoint and older saves', () => {
  it('places the new daily routine between retirement and the refund call', () => {
    const order = later.steps.map(step => step.eventId);
    expect(order.slice(order.indexOf(retire), order.indexOf(refund) + 1)).toEqual([retire, week, refund]);
    expect(new Set(order).size).toBe(order.length);
    const original = STORY_STAGES[stageIndex].steps.map(step => step.eventId);
    expect(order.filter(id => original.includes(id))).toEqual(original);
  });

  it.each([undefined, 4, 5])('keeps the next task of an already-retired save from revision %s', revision => {
    const raw = { ...savedBefore(week, { stepRevision: revision }), stepFeatures: undefined };
    const parsed = parseStorySave(JSON.parse(JSON.stringify(raw)), STORY_EXPERIENCES.layout)!;
    expect(parsed.stepsDone).toContain(week);
    const t = setup(parsed);
    expect(t.story.currentStep?.eventId).toBe(refund);
    expect(t.story.choices[week]).toBeUndefined();
    expect(t.life.state.experienced(week)).toBe(false);
    expect(parseStorySave(JSON.parse(JSON.stringify(parsed)), STORY_EXPERIENCES.layout)).toEqual(parsed);
  });

  it('offers the routine after retirement in a save created with the current timeline', () => {
    const raw = savedBefore(week);
    const parsed = parseStorySave(JSON.parse(JSON.stringify(raw)), STORY_EXPERIENCES.layout)!;
    expect(parsed.stepsDone).not.toContain(week);
    expect(setup(parsed).story.currentStep?.eventId).toBe(week);
    expect(parsed).toEqual(raw);
  });

  it.each([4, 5, 6, 7])('does not return an older post-refund save to a new routine (revision %s)', stepRevision => {
    const raw = savedBefore('story.later.reunion', { stepRevision });
    raw.stepsDone = raw.stepsDone.filter(id => id !== week);
    raw.choices[refund] = 'family';
    const parsed = parseStorySave(raw, STORY_EXPERIENCES.layout)!;
    const t = setup(parsed);
    expect(t.story.currentStep?.eventId).toBe('story.later.reunion');
    expect(t.story.choices).toEqual(raw.choices);
    expect(t.assets.moneyYen).toBe(400_000);
  });

  it.each([
    [refund, 'family'], ['story.later.refund-aftermath', 'police'],
    ['story.later.reunion', 'talk'], ['story.later.partner-time', 'cook'],
    ['story.later.grandchild', 'fun'],
  ])('recognizes %s from either story progress or life history without relying on a revision number', (id, choice) => {
    const storyOnly = savedBefore(week, { stepsDone: [id], choices: {} });
    expect(laterStepApplies(week, storyOnly, new LifeState())).toBe(false);
    const choicesOnly = savedBefore(week, { stepsDone: [], choices: { [id]: choice } });
    expect(laterStepApplies(week, choicesOnly, new LifeState())).toBe(false);
    const history = new LifeState();
    history.record(id, choice);
    expect(laterStepApplies(week, savedBefore(week, { stepsDone: [], choices: {} }), history)).toBe(false);
  });

  it('keeps an unfinished parent-care choice and the following retirement available', () => {
    const raw = savedBefore('story.later.parents', {
      stepRevision: 4, choices: { 'story.univ.living': 'home', 'story.work.usb': 'report' },
    });
    const parsed = parseStorySave(raw, STORY_EXPERIENCES.layout)!;
    expect(parsed.stepsDone).not.toContain('story.later.parents');
    expect(parsed.stepsDone).not.toContain(retire);
    expect(parsed.stepsDone).not.toContain(week);
    expect(setup(parsed).story.currentStep?.eventId).toBe('story.later.parents');
  });

  it.each(['milestone', 'finished'] as const)('does not reopen completed later-life progress in phase %s', phase => {
    const raw = savedBefore(week, { phase, stepRevision: 4 });
    const parsed = parseStorySave(raw, STORY_EXPERIENCES.layout)!;
    const t = setup(parsed);
    expect(t.story.phase).toBe(phase);
    expect(t.story.currentStep).toBeUndefined();
    expect(t.story.choices).toEqual(raw.choices);
  });
});

describe('saving a newly chosen retirement routine', () => {
  it.each(['photo', 'walk'])('records %s once and resumes at the security task without another reward', choice => {
    const t = setup(savedBefore(week));
    t.beginWeek();
    expect(t.life.pending?.event.id).toBe(week);
    expect(t.life.pending?.event.category).toBe('daily');
    const outcome = t.life.choose(choice);
    expect(outcome).not.toBeNull();
    t.story.onLifeOutcome(outcome!);
    expect(t.story.choices[week]).toBe(choice);
    expect(t.story.stepsDone.filter(id => id === week)).toHaveLength(1);
    expect(t.story.currentStep?.eventId).toBe(refund);

    const serialized = JSON.stringify({ story: t.story.save(), life: t.life.state.toJSON(), assets: t.assets.snapshot() });
    const saved = JSON.parse(serialized);
    const restoredStory = parseStorySave(saved.story, STORY_EXPERIENCES.layout)!;
    const resumed = setup(restoredStory, saved.life, saved.assets);
    for (let frame = 0; frame < 3; frame++) resumed.story.tick(0, true);
    expect(resumed.story.currentStep?.eventId).toBe(refund);
    expect(resumed.life.state.toJSON()).toEqual(saved.life);
    expect(resumed.assets.snapshot()).toEqual(saved.assets);
    expect(resumed.life.available(week)).toBeUndefined();
    expect(resumed.life.state.history.filter(entry => entry.eventId === week)).toHaveLength(1);
    expect(evaluateLife(resumed.story.choices, resumed.assets.moneyYen, STORY_EXPERIENCE_EVALUATION))
      .toEqual(evaluateLife(t.story.choices, t.assets.moneyYen, STORY_EXPERIENCE_EVALUATION));
  });
});

describe('later-life evaluation compatibility', () => {
  it('preserves every previously saved later-life score and memory, including retired housing and care choices', () => {
    for (const previous of STORY_EVENTS.filter(event => event.id.startsWith('story.later.'))) {
      const current = STORY_EXPERIENCE_EVALUATION.find(event => event.id === previous.id);
      for (const choice of previous.choices ?? []) {
        const retained = current?.choices?.find(item => item.id === choice.id);
        expect(retained?.score, `${previous.id}/${choice.id}`).toEqual(choice.score);
        expect(retained?.memory, `${previous.id}/${choice.id}`).toEqual(choice.memory);
        expect(evaluateLife({ [previous.id]: choice.id }, 400_000, STORY_EXPERIENCE_EVALUATION))
          .toEqual(evaluateLife({ [previous.id]: choice.id }, 400_000, STORY_EVENTS));
      }
    }
  });

  it.each(['photo', 'walk'])('does not treat the daily %s choice as another security judgment or incident', choice => {
    const base = { [refund]: 'atm', 'story.later.refund-aftermath': 'police' };
    const before = evaluateLife(base, 400_000, STORY_EXPERIENCE_EVALUATION);
    const after = evaluateLife({ ...base, [week]: choice }, 400_000, STORY_EXPERIENCE_EVALUATION);
    expect(after.security).toEqual(before.security);
    expect(after.judgments).toEqual(before.judgments);
    expect(after.damages).toBe(before.damages);
    expect(after.responses).toBe(before.responses);
    expect(after.severeRisks).toBe(before.severeRisks);
    expect(after.securityMemories).toEqual(before.securityMemories);
    expect(after.dailyMemories.length).toBe(before.dailyMemories.length + 1);
  });
});
