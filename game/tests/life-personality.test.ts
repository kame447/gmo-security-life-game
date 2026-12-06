import { describe, expect, it } from 'vitest';
import { LocalSaveStore, SAVE_KEY, type SaveStorage } from '../src/app/local-save';
import { LifeEventDirector } from '../src/events/director';
import { LifeState, withLifeRollSeed } from '../src/events/life-state';
import {
  ABILITY_LABELS, DEFAULT_LIFE_PROFILE, LIFE_TUNING, PERSONALITY_IDS, describePersonality, lifePerson,
  type AbilityId, type GenderId, type GrowthAmount, type LifeGrowthEffect, type PersonalityId,
} from '../src/life';
import { lifeChangeText } from '../src/life/progress';
import { parseSave } from '../src/state/save';
import { STORY_EVENTS } from '../src/story/events';
import { StoryDirector } from '../src/story/director';
import { newStoryState } from '../src/story/state';
import { buildWorld } from '../src/world';
import { admissionCheck, foundationDemoEvents } from './fixtures/life-foundation/demo-events';
import oldLife from './fixtures/life-foundation/life-v1.json';
import oldStory from './fixtures/life-foundation/story-v2.json';

const abilities = Object.keys(ABILITY_LABELS) as AbilityId[];
const growthAmounts = Object.keys(LIFE_TUNING.growth) as GrowthAmount[];
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

const createLife = (personality: PersonalityId, gender: GenderId = 'unspecified') =>
  LifeState.create({ profile: { gender, personality } });
const study: LifeGrowthEffect = { kind: 'ability', ability: 'study', gain: 'medium', reason: '図書室で復習' };

const comparableLife = (state: LifeState) => LifeState.from(withLifeRollSeed(state.toJSON(), 712));

describe('protagonist personality and profile', () => {
  it.each(PERSONALITY_IDS)('%s keeps its actual rounded starting and growth totals balanced', id => {
    const personality = describePersonality(id);
    const balanced = describePersonality('balanced');
    expect(sum(Object.values(personality.initialAbilities))).toBe(sum(Object.values(balanced.initialAbilities)));
    expect(sum(Object.values(personality.growthMultipliers))).toBe(abilities.length);
    const startingDifferences = abilities.map(ability => personality.initialAbilities[ability] - balanced.initialAbilities[ability]);
    expect(startingDifferences.filter(n => n !== 0).sort()).toEqual(id === 'balanced' ? [] : [-1, 1]);
    const startingLife = createLife(id);
    expect(abilities.map(ability => startingLife.ability(ability))).toEqual(Object.values(personality.initialAbilities));

    for (const gain of growthAmounts) {
      const state = createLife(id);
      const changes = state.apply(abilities.map(ability => ({ kind: 'ability', ability, gain, reason: '放課後の活動' })));
      const growthDifferences = changes.flatMap(change => change.kind === 'ability' ? [change.delta - LIFE_TUNING.growth[gain]] : []);
      expect(changes.length).toBe(abilities.length);
      expect(sum(growthDifferences)).toBe(0);
      const hasRoundedBias = id !== 'balanced' && gain !== 'small';
      expect(growthDifferences.filter(n => n !== 0).sort()).toEqual(hasRoundedBias ? [-1, 1] : []);
    }
  });

  it('lets experience improve a lower starting ability and shows only the applied personality contribution', () => {
    const state = createLife('steady');
    expect(state.ability('communication')).toBe(0);
    const change = state.apply([{ kind: 'ability', ability: 'communication', gain: 'medium', reason: '発表練習' }])[0];
    expect(state.ability('communication')).toBe(1);
    expect(change).toMatchObject({ kind: 'ability', delta: 1, personality: { id: 'steady', delta: -1 } });
    expect(lifeChangeText(change)).toBe('コミュニケーション +1（発表練習・コツコツ型 -1）');

    const saved = state.toJSON();
    saved.progress!.abilities.study = LIFE_TUNING.ability.maximum - 1;
    const capped = LifeState.from(saved).apply([study])[0];
    expect(capped).toEqual({ kind: 'ability', ability: 'study', delta: 1, reason: study.reason });
  });

  it('does not apply growth on reevaluation, reload or replay of a settled choice', () => {
    const state = createLife('steady');
    const fixture = foundationDemoEvents[1];
    const defs = [...foundationDemoEvents];
    defs[1] = { ...fixture, choices: [{ ...fixture.choices![0], effects: [study] }, ...fixture.choices!.slice(1)] };
    const director = new LifeEventDirector(defs, state);
    director.begin(fixture.id, { areaId: 'town-main' });
    const initial = state.toJSON();
    for (let i = 0; i < 2; i++) {
      expect(state.previewCheck(admissionCheck)).toEqual(state.previewCheck(admissionCheck));
      expect(state.toJSON()).toEqual(initial);
    }
    const outcome = director.choose('apply')!;
    expect(outcome.changes).toEqual([{ kind: 'ability', ability: 'study', reason: study.reason,
      delta: 3, personality: { id: 'steady', delta: 1 } }]);
    expect(lifeChangeText(outcome.changes![0])).toBe('学力 +3（図書室で復習・コツコツ型 +1）');
    expect(state.ability('study')).toBe(5);
    const saved = state.toJSON();
    const reloaded = LifeState.from(JSON.parse(JSON.stringify(saved)));
    const sameDirector = new LifeEventDirector(defs, reloaded);
    sameDirector.begin(fixture.id, { areaId: 'town-main' });
    expect(sameDirector.choose('general')).toMatchObject({ replayed: true, check: outcome.check });
    expect(reloaded.toJSON()).toEqual(saved);
    expect(reloaded.apply([study])[0]).toMatchObject({ delta: 3, personality: { id: 'steady', delta: 1 } });
    expect(reloaded.ability('study')).toBe(8);
    expect(study.gain).toBe('medium');
  });

  it('restores the profile and the already modified ability value from a real recovery point', () => {
    const world = buildWorld();
    const savedWorld = parseSave(oldStory, world)!;
    const raw = new Map<string, string>();
    const storage: SaveStorage = {
      getItem: key => raw.get(key) ?? null,
      setItem: (key, value) => { raw.set(key, value); },
      removeItem: key => { raw.delete(key); },
    };
    const store = new LocalSaveStore(SAVE_KEY, () => storage);
    const state = createLife('steady', 'female');
    state.apply([study]);
    const first = state.toJSON();
    expect(store.save({ ...savedWorld, life: first }, true).ok).toBe(true);
    state.apply([study]);
    expect(store.save({ ...savedWorld, life: state.toJSON() }, true).ok).toBe(true);
    expect(store.restore(store.history()[0].id, world).ok).toBe(true);

    const restored = new LocalSaveStore(SAVE_KEY, () => storage).inspect(world);
    if (restored.kind !== 'valid') throw new Error(`Cannot inspect the restored save: ${restored.kind}`);
    const life = LifeState.from(restored.data.life);
    expect(life.toJSON()).toEqual(first);
    expect(life.ability('study')).toBe(5);
    expect(life.profile).toEqual({ gender: 'female', personality: 'steady' });
    expect(life.changeHistory().map(lifeChangeText)).toEqual(['学力 +3（図書室で復習・コツコツ型 +1）']);
  });

  it('loads legacy and malformed profiles independently of existing state', () => {
    const legacy = LifeState.from(oldLife);
    expect(legacy.profile).toEqual(DEFAULT_LIFE_PROFILE);
    expect(legacy.toJSON()).toEqual(oldLife);
    expect(legacy.apply([study])[0]).toEqual({ kind: 'ability', ability: 'study', delta: 2, reason: study.reason });
    const legacyWithAbility = LifeState.from(legacy.toJSON());
    expect(legacyWithAbility.ability('study')).toBe(2);

    const damaged = LifeState.from({ ...legacy.toJSON(), profile: { gender: '?', personality: 'steady' } });
    expect(damaged.profile).toEqual({ gender: 'unspecified', personality: 'steady' });
    expect(damaged.ability('study')).toBe(2);
    expect(LifeState.from({ ...damaged.toJSON(), profile: { gender: 'male', personality: 'invalid' } }).profile)
      .toEqual({ gender: 'male', personality: 'balanced' });
    expect(LifeState.from(withLifeRollSeed(damaged.toJSON(), 1)).profile).toEqual(damaged.profile);
  });

  it('starts with parents as family and keeps their memories independent', () => {
    expect(lifePerson('family.father')).toEqual({ id: 'family.father', name: '父', family: true });
    expect(lifePerson('family.mother')).toEqual({ id: 'family.mother', name: '母', family: true });
    const state = createLife('active');
    state.apply([{ kind: 'relationship', personId: 'family.father', gain: 'large', reason: '道具を整備',
      memory: { id: 'tools', label: '父と道具を整備' } }]);
    expect(state.relationship('family.father')).toMatchObject({ points: 0, level: 'family', memories: [{ id: 'tools' }] });
    expect(state.relationship('family.mother')).toEqual({ points: 0, level: 'family', memories: [] });
  });

  it('loads parent memories, keeps friendship points for other people and preserves family help rules', () => {
    const old = LifeState.fresh().toJSON();
    const memory = { id: 'jh.exam.family', label: '母と入試の道を確認した' };
    old.progress!.relationships = {
      'family.mother': { points: 3, memories: [memory] },
      'town.park.friend': { points: 3, memories: [] },
    };
    const state = LifeState.from(old);
    expect(state.relationship('family.mother')).toEqual({ points: 0, level: 'family', memories: [memory] });
    expect(state.relationship('town.park.friend')).toEqual({ points: 3, level: 'familiar', memories: [] });
    const help = { ...admissionCheck, help: [{ personId: 'family.mother', label: '母と準備', memoryId: memory.id }] };
    const saved = LifeState.from(state.toJSON());
    expect(saved.previewCheck(help).contributions).toContainEqual({ kind: 'help', label: '母と準備', points: 5 });
    expect(LifeState.fresh().previewCheck(help).contributions).toContainEqual({ kind: 'help', label: '母と準備', points: 0 });
  });

  it('keeps gender out of ability, relationship, check and evaluation values', () => {
    const lives = (['female', 'male', 'unspecified'] as const).map(gender => comparableLife(createLife('steady', gender)));
    expect(lives.map(life => life.profile.gender)).toEqual(['female', 'male', 'unspecified']);
    const results = lives.map(life => {
      const changes = life.apply([study, { kind: 'relationship', personId: 'family.father', gain: 'medium', reason: '相談' }]);
      return { changes, abilities: abilities.map(ability => life.ability(ability)), relationship: life.relationship('family.father'),
        preview: life.previewCheck(admissionCheck), check: life.resolveCheck(admissionCheck), evaluation: evaluateStory(life) };
    });
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });

  it('keeps the same security choices and judgement, damage, response and evaluation across personalities', () => {
    const results = PERSONALITY_IDS.map(id => {
      const life = comparableLife(createLife(id));
      life.apply([study]);
      life.resolveCheck(admissionCheck);
      const director = new LifeEventDirector(STORY_EVENTS, life);
      director.begin('story.bike-purchase', { areaId: 'town-main' });
      const choices = director.pending!.event.choices!.map(choice => choice.id);
      const outcome = director.choose('site-c');
      expect(outcome?.choice.id).toBe('site-c');
      return { choices, lines: outcome!.lines, evaluation: evaluateStory(life) };
    });
    for (const result of results) expect(result).toEqual(results[0]);
  });
});

function evaluateStory(life: LifeState) {
  return StoryDirector.resume({ ...newStoryState(), choices: {
    'story.bike-purchase': 'site-c',
    'story.optional.jh.study': 'ask',
  } }, new LifeEventDirector(STORY_EVENTS, life)).evaluate();
}
