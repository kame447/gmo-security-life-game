import { expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EVENTS } from '../src/story/events';
import { LATER_PARENTS, LATER_PARENTS_GIFTS, LATER_PARENTS_GREETING } from '../src/story/experience/later-parents';
import { INCIDENT_PARENT, LATER_REGISTRATION } from '../src/story/experience/later-registration';
import { laterHaruGreeting, LATER_REUNION } from '../src/story/experience/later-reunion';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene } from '../src/story/experience/registry';
import { evaluateLife } from '../src/story/score';
import { buildWorld, isSolidTile } from '../src/world';

const definitions = experienceEventDefinitions(STORY_EVENTS, [LATER_REGISTRATION]);
const areaId = 'home-family-interior';
const parents = { stageId: 'later', stepId: LATER_PARENTS.event.id };

it.each([['apple'], ['mask']])('passes one real shop item to the mother (%s)', itemId => {
  const life = new LifeEventDirector(definitions);
  const assets = new PlayerAssets();
  const gift = LATER_PARENTS_GIFTS.find(item => item.scene.handoff.itemId === itemId)!;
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

it('keeps the conversation with the mother open without a gift', () => {
  const life = new LifeEventDirector(definitions);
  life.begin(LATER_PARENTS_GREETING.event.id, { areaId });
  const signal = { type: 'interact', areaId, interactionId: 'home-mother', eventKey: 'home.mother' } as const;
  expect(findExperienceScene(LATER_REGISTRATION.scenes, parents, life.state, signal)?.mode).toBe('required');
});

it('recognizes all club choices and has a fallback for a save without one', () => {
  const life = new LifeState();
  const lines = ['sports', 'culture', 'none', ''].map(value => laterHaruGreeting(life, { 'story.jh.club': value }));
  expect(new Set(lines).size).toBe(4);
  expect(lines.every(line => line.length > 20)).toBe(true);
  expect(LATER_REUNION.choices.map(choice => choice.id)).toEqual(['talk', 'phone']);
});

it('keeps separately saved results and counts the three two-stage incidents once', () => {
  const oldChoices = {
    'story.later.parents': 'service',
    'story.later.refund-call': 'atm',
    'story.later.refund-aftermath': 'police',
    'story.later.nephew-game': 'settings',
  };
  for (const replacement of LATER_REGISTRATION.events) {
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
    expect(isSolidTile(world.areas.get(areaId)!, actor.x, actor.y), actor.id).toBe(false);
  }
});
