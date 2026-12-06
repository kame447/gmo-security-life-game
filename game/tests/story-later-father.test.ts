import { expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { LATER_FATHER_EXPERIENCE, LATER_FATHER_LEGACY_INSERTIONS } from '../src/story/experience/later-father';
import {
  activeExperiencePlacements, beginExperienceScene, experienceEventDefinitions, findExperienceScene, installExperiencePlacements,
} from '../src/story/experience/registry';
import { STORY_EVENTS } from '../src/story/events';
import { evaluateLife } from '../src/story/score';
import { buildWorld, isSolidTile } from '../src/world';
import { Game } from '../src/session/game';
import { feetAtTile } from '../src/core/coords';

// #135 supplies the catalog entry once the age branches are integrated.
vi.mock(import('../src/life/people'), async importOriginal => {
  const catalog = await importOriginal();
  return { ...catalog, lifePerson: id => catalog.lifePerson(id) ?? (id === 'family.father' ? { id, name: '父' } : undefined) };
});

const module = LATER_FATHER_EXPERIENCE;
const position = { stageId: 'later', stepId: module.steps[0].eventId };
const areaId = 'home-family-interior';
const father = { type: 'interact', areaId, interactionId: 'home-father', eventKey: 'home.father' } as const;
const prop = module.placements[0].interaction;
const toolbox = { type: 'interact', areaId, interactionId: prop.id, eventKey: prop.eventKey } as const;
const events = experienceEventDefinitions(STORY_EVENTS, [module]);

it.each([
  { choice: 'sort', ability: 'living' },
  { choice: 'lend', ability: 'communication' },
] as const)('resumes after inspecting the toolbox and commits $choice once', ({ choice, ability }) => {
  let life = new LifeEventDirector(events);
  const assets = new PlayerAssets();
  const find = (signal: typeof father | typeof toolbox) => findExperienceScene(module.scenes, position, life.state, signal);
  const act = (signal: typeof father | typeof toolbox) => {
    const entry = find(signal);
    expect(entry).toBeDefined();
    return beginExperienceScene(entry!, position, life, assets, signal);
  };
  const placements = () => activeExperiencePlacements(module.placements, position, life.state);

  expect(find(toolbox)).toBeUndefined();
  expect(find(father)?.mode).toBe('preparation');
  expect(placements()).toEqual([]);
  expect(act(father)).toMatchObject({ kind: 'started', awaitsChoice: false });
  expect(placements()).toEqual(module.placements);
  expect(act(toolbox)).toMatchObject({ kind: 'started', awaitsChoice: false });
  expect(placements()).toEqual([]);

  life = new LifeEventDirector(events, LifeState.from(life.state.toJSON()));
  const before = life.state.ability(ability);
  expect(act(father)).toMatchObject({ kind: 'started', awaitsChoice: true });
  life.cancel();
  expect(life.state.experienced(position.stepId)).toBe(false);
  expect(act(father)).toMatchObject({ kind: 'started', awaitsChoice: true });
  expect(life.choose(choice)?.choice.id).toBe(choice);
  expect(find(father)).toBeUndefined();
  expect(life.state.ability(ability)).toBeGreaterThan(before);
  expect(life.state.relationship('family.father').memories.map(memory => memory.id)).toEqual(['later.father-repair-tools']);

  const score = evaluateLife({ [position.stepId]: choice }, assets.moneyYen, events);
  expect(score.dailyMemories).toHaveLength(1);
  expect(score).toMatchObject({ judgments: { safe: 0, normal: 0, risky: 0 }, damages: 0, responses: 0 });
});

it('uses the dining table in the one new step before the existing visit', () => {
  const world = buildWorld();
  const room = world.areas.get(areaId)!;
  expect(isSolidTile(room, prop.x, prop.y)).toBe(true);
  expect(isSolidTile(room, prop.x, prop.y + 1)).toBe(false);
  const restore = installExperiencePlacements(world, module.placements);
  const game = new Game(world);
  game.player = { areaId, ...feetAtTile(prop.x, prop.y + 1), facing: 'up' };
  expect(game.facingInteraction()?.id).toBe(toolbox.interactionId);
  expect(world.areas.get(areaId)?.interactions.find(actor => actor.id === toolbox.interactionId)).toEqual(prop);
  restore();
  expect(world.areas.get(areaId)).toBe(room);
  expect(findExperienceScene(module.scenes, { stageId: 'later', stepId: 'story.later.parents' }, new LifeState(), father)).toBeUndefined();
  expect(LATER_FATHER_LEGACY_INSERTIONS).toEqual([{ stageId: 'later', beforeEventId: 'story.later.parents', stepIds: [position.stepId] }]);
  expect(evaluateLife({ 'story.later.parents': 'service' }, 0, events))
    .toEqual(evaluateLife({ 'story.later.parents': 'service' }, 0, STORY_EVENTS));
});
