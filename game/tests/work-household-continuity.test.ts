import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { dialogReply } from '../src/events/dialog';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector } from '../src/story/director';
import { STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { LIFE_CHANGES_REGISTRATION } from '../src/story/experience/life-changes';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { WORK_PARTNER, WORK_PARTNER_ACTOR, WORK_PARTNER_GREETING, WORK_PARTNER_PLANS } from '../src/story/experience/work-partner';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { evaluateLife, voluntaryCostYen, type StoryChoiceDef } from '../src/story/score';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

const partnerId = WORK_PARTNER.event.id;
const newlifeId = 'story.work.newlife';
const household = (life: LifeState, stageId: string, stepId?: string) =>
  activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements, { stageId, stepId }, life)
    .filter(placement => placement.interaction?.id === 'later-partner' && placement.areaId.includes('home'));

describe('marriage preparations and the start of living together', () => {
  it.each([
    ['home', 'home-family-interior'], ['alone', 'neighbor-home-interior'],
    ['move-for-school', 'neighbor-home-interior'], ['move-for-work', 'neighbor-home-interior'],
    [undefined, 'home-family-interior'],
  ])('starts cohabitation at newlife in the saved %s home', (living, areaId) => {
    const life = new LifeState();
    if (living) life.record('story.univ.living', living);
    life.record(partnerId, 'marry');
    expect(household(life, 'work', partnerId)).toHaveLength(0);
    expect(household(life, 'work', newlifeId).map(placement => placement.areaId)).toEqual([areaId]);

    life.record(newlifeId, 'share');
    life.record('story.work.invoice', 'call');
    const restored = LifeState.from(life.toJSON());
    for (const position of [
      { stageId: 'work', stepId: newlifeId },
      { stageId: 'work', stepId: 'story.work.career-review' },
      { stageId: 'work', stepId: undefined },
      { stageId: 'later', stepId: 'story.later.promotion' },
    ]) {
      expect(household(restored, position.stageId, position.stepId).map(placement => placement.areaId)).toEqual([areaId]);
    }
  });

  it.each(['work', 'later'])('keeps the household in an older %s save without a newlife record', stageId => {
    const life = new LifeState();
    life.record(partnerId, 'marry');
    expect(household(life, stageId, 'story.work.job-offer').map(placement => placement.areaId))
      .toEqual(['home-family-interior']);
    life.record('story.work.job-offer', 'stay');
    expect(household(LifeState.from(life.toJSON()), stageId).map(placement => placement.areaId))
      .toEqual(['home-family-interior']);
  });

  it.each(['marry', 'career'])('keeps one Aoi at the café during the saved %s decision', choice => {
    const life = new LifeState();
    life.record('story.univ.living', 'home');
    life.record(partnerId, choice);
    const world = buildWorld();
    const placements = [...WORK_REGISTRATION.placements, ...LIFE_CHANGES_REGISTRATION.placements];
    installExperiencePlacements(world, activeExperiencePlacements(placements, { stageId: 'work', stepId: partnerId }, life));
    const aoi = ['neighbor-shop-cafe-interior', 'home-family-interior', 'neighbor-home-interior']
      .flatMap(areaId => world.areas.get(areaId)!.interactions.filter(actor => actor.name === 'アオイ'));
    expect(aoi.map(actor => actor.id)).toEqual([WORK_PARTNER_ACTOR.id]);
  });
});

function prepareMarriage(moneyYen: number) {
  const assets = new PlayerAssets({ moneyYen, items: [] });
  const state = new LifeState();
  const choices = { 'story.univ.living': 'home', 'story.univ.confession': 'date' };
  for (const [id, choice] of Object.entries(choices)) state.record(id, choice);
  state.record(WORK_PARTNER_GREETING.event.id, null);
  state.record(WORK_PARTNER_PLANS.event.id, 'weekdays');
  const steps = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'work')!.steps;
  const saved: StorySave = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 3, choices,
    stepsDone: steps.slice(0, steps.findIndex(step => step.eventId === partnerId)).map(step => step.eventId),
  };
  const life = new LifeEventDirector(storyExperienceEvents(state, undefined, () => assets.moneyYen), state);
  const story = StoryDirector.resume(saved, life);
  const spoken: string[] = [];
  story.attach({
    experienceAssets: assets, areaId: () => 'neighbor-shop-cafe-interior', setPhoneOwned: () => {},
    say: (_speaker, lines) => { spoken.push(...lines); return true; }, warp: () => true,
    changeMoney: delta => assets.changeMoney(delta).ok, money: () => assets.moneyYen,
    addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id), notice: () => {}, deliverMail: () => {},
  });
  expect(story.currentStep?.eventId).toBe(partnerId);
  story.onMapEvent({ type: 'interact', eventKey: WORK_PARTNER_ACTOR.eventKey,
    areaId: 'neighbor-shop-cafe-interior', interactionId: WORK_PARTNER_ACTOR.id });
  expect(life.pending?.event.id).toBe(partnerId);
  return { assets, state, life, story, spoken };
}

describe('the affordable preparation budget', () => {
  it.each([[0, 0], [50_000, 50_000], [300_000, 300_000], [600_000, 300_000]])(
    'shows and charges an affordable amount from a %i yen wallet', (wallet, payment) => {
      const { assets, state, life, story, spoken } = prepareMarriage(wallet);
      const chosen = life.pending!.event.choices!.find(choice => choice.id === 'marry')!;
      expect(chosen.label).toContain(`${payment.toLocaleString('ja-JP')}円`);
      expect(voluntaryCostYen(chosen)).toBe(0);
      const outcome = life.choose('marry')!;
      story.onLifeOutcome(outcome);
      for (let turn = 0; turn < 4; turn++) story.tick(0, true);
      expect(assets.moneyYen).toBe(wallet - payment);
      expect(assets.moneyYen).toBeGreaterThanOrEqual(0);
      expect((outcome.choice as StoryChoiceDef).score?.moneyYen).toBe(payment === 0 ? 0 : -payment);
      expect([...outcome.lines, ...spoken].join('')).not.toMatch(/失った|足りない|借金/);
      if (payment === 0) expect(outcome.lines.join('')).toContain('今回は支出をせず');
      expect(story.currentStep?.eventId).toBe(newlifeId);
      expect(state.chose(partnerId, 'marry')).toBe(true);
      expect(household(state, 'work', newlifeId)).toHaveLength(1);

      const restoredLife = LifeState.from(state.toJSON());
      const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(
        storyExperienceEvents(restoredLife, undefined, () => assets.moneyYen), restoredLife));
      expect(resumed.currentStep?.eventId).toBe(newlifeId);
      const catalog = STORY_EXPERIENCE_EVALUATION.find(event => event.id === partnerId)!;
      expect(catalog.choices?.find(choice => choice.id === 'marry')?.score?.moneyYen).toBe(-300_000);
      expect(evaluateLife({ [partnerId]: 'marry' }, assets.moneyYen, [catalog]).dailyMemories)
        .toEqual(['大切な人と家族になった。']);
      expect(dialogReply(undefined, WORK_PARTNER.event.intro).lines.join('')).toContain('手持ちの範囲で上限30万円');
    });
});

it.each(['work', 'later'])('keeps ordinary workplace dialogue consistent with settled %s employment', stageId => {
  const life = new LifeState();
  life.record('story.work.job-offer', 'move');
  const placements = activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements, { stageId }, life);
  const lines = placements.filter(placement => placement.areaId.startsWith('office'))
    .flatMap(placement => placement.interaction?.lines ?? []).join('');
  expect(lines).not.toMatch(/転職してきたんだよね|入館証を間違え|まずは担当/);
  expect(lines).toContain(stageId === 'work' ? 'この3か月' : '長い付き合い');
});
