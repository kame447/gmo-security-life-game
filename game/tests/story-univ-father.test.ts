import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EVENTS } from '../src/story/events';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene } from '../src/story/experience/registry';
import { UNIV_DAILY } from '../src/story/experience/univ-daily';
import { UNIV_FATHER, UNIV_FATHER_EXPERIENCE } from '../src/story/experience/univ-father';
import { UNIV_EXPERIENCE } from '../src/story/experience/univ-registration';
import { evaluateLife } from '../src/story/score';

// #135 supplies the Father entry. This stacked branch runs the same scene tests before that PR is integrated.
vi.mock(import('../src/life/people'), async importOriginal => {
  const catalog = await importOriginal();
  return {
    ...catalog,
    lifePerson: id => catalog.lifePerson(id) ?? (id === 'family.father' ? { id, name: '父' } : undefined),
  };
});

const position = { stageId: 'university', stepId: UNIV_DAILY.living };
const father = { type: 'interact', areaId: 'home-family-interior', interactionId: 'home-father', eventKey: 'home.father' } as const;
const mother = { ...father, interactionId: 'home-mother', eventKey: 'home.mother' };
const scenes = [...UNIV_EXPERIENCE.scenes ?? [], ...UNIV_FATHER_EXPERIENCE.scenes ?? []];
const original = experienceEventDefinitions(STORY_EVENTS, [UNIV_EXPERIENCE]);
const events = experienceEventDefinitions(original, [UNIV_FATHER_EXPERIENCE]);

function atFather(director: LifeEventDirector, assets: PlayerAssets) {
  const entry = findExperienceScene(scenes, position, director.state, father);
  return entry && beginExperienceScene(entry, position, director, assets, father);
}

describe('prepare for the first day with father', () => {
  it('is optional while choosing a home and uses the existing father interaction', () => {
    const life = new LifeState();
    expect(findExperienceScene(scenes, position, life, father)).toMatchObject({ mode: 'preparation', scene: { event: { id: UNIV_FATHER.notebook } } });
    expect(findExperienceScene(scenes, position, life, mother)).toMatchObject({ mode: 'required', scene: { event: { id: UNIV_DAILY.living } } });
    expect(findExperienceScene(scenes, { ...position, stageId: 'work' }, life, father)).toBeUndefined();
    expect(findExperienceScene(scenes, { ...position, stepId: UNIV_DAILY.entrance }, life, father)).toBeUndefined();
    expect(findExperienceScene(scenes, position, life, { ...father, areaId: 'neighbor-home-interior' })).toBeUndefined();
  });

  it.each([
    { choice: 'pack', ability: 'living', memory: '父と、初日に使う物を取り出す順にそろえた。' },
    { choice: 'walk-through', ability: 'communication', memory: '父と、家を出る前の段取りを確認した。' },
  ] as const)('receives one notebook and commits $choice after resuming', ({ choice, ability, memory }) => {
    const first = new LifeEventDirector(events);
    const bag = new PlayerAssets();
    expect(atFather(first, bag)).toMatchObject({ kind: 'started', awaitsChoice: false });
    expect(bag.quantity('notebook')).toBe(1);
    expect(first.state.relationship(UNIV_FATHER.personId).points).toBe(0);

    const director = new LifeEventDirector(events, LifeState.from(first.state.toJSON()));
    const resumedBag = new PlayerAssets(bag.snapshot());
    expect(atFather(director, resumedBag)).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(director.pending?.event.id).toBe(UNIV_FATHER.firstDay);
    expect(director.choose(choice)?.choice.id).toBe(choice);
    expect(director.state.ability(ability)).toBe(1);
    expect(director.state.relationship(UNIV_FATHER.personId).memories.map(item => item.id)).toEqual([UNIV_FATHER.memoryId]);
    expect(resumedBag.quantity('notebook')).toBe(1);
    expect(atFather(director, resumedBag)).toBeUndefined();
    expect(director.state.experienced(UNIV_DAILY.living)).toBe(false);
    expect(evaluateLife({ [UNIV_FATHER.firstDay]: choice }, 0, events)).toMatchObject({
      growth: 1, ties: 1, dailyMemories: [memory], securityMemories: [],
    });
  });

  it('lets the player continue with mother if the notebook stack is full', () => {
    const director = new LifeEventDirector(events);
    const assets = new PlayerAssets();
    expect(assets.addItem('notebook', 99).ok).toBe(true);
    expect(atFather(director, assets)).toMatchObject({ kind: 'handoff-blocked' });
    expect(director.state.experienced(UNIV_FATHER.notebook)).toBe(false);
    expect(assets.quantity('notebook')).toBe(99);
    const home = findExperienceScene(scenes, position, director.state, mother);
    expect(home && beginExperienceScene(home, position, director, assets, mother)).toMatchObject({ kind: 'started', awaitsChoice: true });
  });

  it('leaves old housing and security results unchanged', () => {
    const history = { [UNIV_DAILY.living]: 'alone', 'story.univ.shared-pc': 'leave' };
    expect(evaluateLife(history, 0, events)).toEqual(evaluateLife(history, 0, original));
  });
});
