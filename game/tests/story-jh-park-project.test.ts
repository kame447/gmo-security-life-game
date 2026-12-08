import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { validateLifeEvents } from '../src/events/life-events';
import { describePersonality, PERSONALITY_IDS } from '../src/life/personality';
import { ABILITY_LABELS, type AbilityId } from '../src/life/types';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { HS_PARK_GUIDE_CATCH_ID, HS_PARK_GUIDE_ID, HS_PARK_MAP_ID, JH_PARK_NOTEBOOK_ID, JH_PARK_PROJECT_ID, parkProjectRegistration } from '../src/story/experience/jh-park-project';
import { beginExperienceScene, findExperienceScene } from '../src/story/experience/registry';
import { evaluateLife } from '../src/story/score';
import { buildWorld } from '../src/world';

const registration = parkProjectRegistration(STORY_EXPERIENCES.layout.stages);
const scenes = registration.scenes!;
/** 旧セーブが選んだ map / organize も、同じ定義に残っている。 */
const legacyEvents = registration.events;
const park = { type: 'interact', areaId: 'town-main', eventKey: 'park.friend', interactionId: 'park-friend' } as const;
const book = { type: 'interact', areaId: 'shop-bookstore-interior', eventKey: 'optional.bookstore.friend', interactionId: 'reader' } as const;
const club = { type: 'interact', areaId: 'high-school-gym-interior', eventKey: 'school.high.club', interactionId: 'high-school-clubmate' } as const;
const junior = { stageId: 'junior-high', stepId: 'story.jh.entrance' };
const senior = { stageId: 'high-school', stepId: 'story.hs.festival' };
const assets = () => new PlayerAssets({ moneyYen: 0, items: [] });

describe('park experience carried into high school', () => {
  it('registers only optional daily scenes on existing actors with no required step added', () => {
    expect(validateLifeEvents(registration.events)).toEqual([]);
    const world = buildWorld();
    for (const entry of scenes) {
      expect(entry.mode).toBe('preparation');
      expect(entry.scene.event.category).toBe('daily');
      expect(STORY_EXPERIENCES.scenes.some(item => item.scene.event.id === entry.scene.event.id)).toBe(true);
      const trigger = entry.scene.trigger;
      if (trigger.type !== 'interact') throw new Error('Expected map interaction');
      for (const area of trigger.areaIds!) {
        expect(world.areas.get(area)?.interactions.some(actor => actor.eventKey === trigger.eventKey), area).toBe(true);
      }
      expect(STORY_EXPERIENCES.layout.stages.flatMap(stage => stage.steps).some(step => step.eventId === entry.scene.event.id)).toBe(false);
    }
  });

  it('starts the catch-ball scene without a notebook, can defer, and does not lock out players who skip it', () => {
    const life = new LifeState();
    const director = new LifeEventDirector(registration.events, life);
    const bag = assets();
    const entry = findExperienceScene(scenes, junior, life, park)!;
    expect(entry.scene.event.id).toBe(JH_PARK_PROJECT_ID);
    expect(entry.scene.handoff).toBeUndefined();
    expect(beginExperienceScene(entry, junior, director, bag, park).kind).toBe('started');
    expect(director.choose('later')?.deferred).toBe(true);
    expect(life.history).toEqual([]);
    expect(findExperienceScene(scenes, junior, life, park)).toBeDefined();
    expect(findExperienceScene(scenes, senior, life, book)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, life, club)).toBeUndefined();
    expect(findExperienceScene(scenes, { stageId: 'work', stepId: 'story.work.first-day' }, life, park)).toBeUndefined();
  });

  it('plays catch-ball: raises fitness and the friendship once, keeps the notebook, and adds no high school follow-up', () => {
    const life = new LifeState();
    const director = new LifeEventDirector(registration.events, life);
    const bag = assets();
    expect(bag.addItem('notebook', 1).ok).toBe(true);
    expect(beginExperienceScene(findExperienceScene(scenes, junior, life, park)!, junior, director, bag, park).kind).toBe('started');
    const outcome = director.choose('catch')!;
    expect(outcome.choice.id).toBe('catch');
    expect(outcome.lines.length).toBeLessThanOrEqual(8);
    expect(life.ability('fitness')).toBeGreaterThan(0);
    expect(life.relationship('town.park.friend').memories.map(item => item.id)).toEqual(['jh.park.catch']);
    expect(bag.quantity('notebook')).toBe(1);
    const resumed = LifeState.from(life.toJSON());
    expect(findExperienceScene(scenes, junior, resumed, park)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, resumed, book)).toBeUndefined();
    expect(resumed.history).toEqual([{ eventId: JH_PARK_PROJECT_ID, choiceId: 'catch' }]);
  });

  it.each(['pair', 'setup'] as const)('offers the catch-ball variant of the new-student preparation in high school (%s), without the notebook', followup => {
    const life = new LifeState();
    const director = new LifeEventDirector(registration.events, life);
    const bag = assets();
    expect(beginExperienceScene(findExperienceScene(scenes, junior, life, park)!, junior, director, bag, park).kind).toBe('started');
    director.choose('catch');
    const resumed = LifeState.from(life.toJSON());
    expect(findExperienceScene(scenes, senior, resumed, book)).toBeUndefined();
    const next = findExperienceScene(scenes, senior, resumed, club)!;
    expect(next.scene.event.id).toBe(HS_PARK_GUIDE_CATCH_ID);
    expect(next.scene.event.intro.join('')).not.toMatch(/ノート|地図/);
    expect(next.scene.event.intro.join('')).toContain('キャッチボール');
    const later = new LifeEventDirector(registration.events, resumed);
    expect(beginExperienceScene(next, senior, later, bag, club).kind).toBe('started');
    expect(later.choose(followup)?.choice.id).toBe(followup);
    const reloaded = LifeState.from(resumed.toJSON());
    expect(findExperienceScene(scenes, senior, reloaded, club)).toBeUndefined();
    expect(reloaded.history.map(entry => entry.eventId)).toEqual([JH_PARK_PROJECT_ID, HS_PARK_GUIDE_CATCH_ID]);
  });

  it('keeps the old notebook wording only for the old organize route', () => {
    const life = new LifeState();
    life.record(JH_PARK_PROJECT_ID, 'organize');
    const entry = findExperienceScene(scenes, senior, life, club)!;
    expect(entry.scene.event.id).toBe(HS_PARK_GUIDE_ID);
    expect(entry.scene.event.intro.join('')).toContain('あのノート');
  });

  it('lets a save that already showed the notebook (old flow) continue to the catch-ball scene', () => {
    const old = new LifeState();
    old.record(JH_PARK_NOTEBOOK_ID, null);
    const resumed = LifeState.from(old.toJSON());
    const entry = findExperienceScene(scenes, junior, resumed, park)!;
    expect(entry.scene.event.id).toBe(JH_PARK_PROJECT_ID);
    const director = new LifeEventDirector(registration.events, resumed);
    expect(beginExperienceScene(entry, junior, director, assets(), park).kind).toBe('started');
    expect(director.choose('catch')?.choice.id).toBe('catch');
    expect(resumed.experienced(JH_PARK_NOTEBOOK_ID)).toBe(true);
  });

  it.each([
    ['map', 'creativity', 'jh.park.map', HS_PARK_MAP_ID, book, club, 'landmarks'],
    ['organize', 'communication', 'jh.park.organize', HS_PARK_GUIDE_ID, club, book, 'pair'],
  ] as const)('keeps an old %s save: no new play, the matching later experience, and a saved memory', (choice, ability, memoryId, eventId, target, other, followup) => {
    const life = new LifeState();
    life.record(JH_PARK_NOTEBOOK_ID, null);
    const director = new LifeEventDirector(legacyEvents, life);
    const bag = assets();
    expect(bag.addItem('notebook', 1).ok).toBe(true);
    expect(beginExperienceScene(findExperienceScene(scenes, junior, life, park)!, junior, director, bag, park).kind).toBe('started');
    expect(director.choose(choice)?.choice.id).toBe(choice);
    expect(life.ability(ability)).toBeGreaterThan(0);
    expect(life.relationship('town.park.friend').memories[0]?.id).toBe(memoryId);
    const resumed = LifeState.from(life.toJSON());
    expect(findExperienceScene(scenes, junior, resumed, park)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, resumed, other)).toBeUndefined();
    const next = findExperienceScene(scenes, senior, resumed, target)!;
    expect(next.scene.event.id).toBe(eventId);
    const laterDirector = new LifeEventDirector(legacyEvents, resumed);
    expect(beginExperienceScene(next, senior, laterDirector, bag, target).kind).toBe('started');
    expect(laterDirector.choose(followup)?.choice.id).toBe(followup);
    const reloaded = LifeState.from(resumed.toJSON());
    expect(findExperienceScene(scenes, senior, reloaded, target)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, reloaded, other)).toBeUndefined();
    expect(bag.quantity('notebook')).toBe(1);
    expect(reloaded.history.map(entry => entry.eventId)).toEqual([JH_PARK_NOTEBOOK_ID, JH_PARK_PROJECT_ID, eventId]);
  });

  it('scores catch-ball and the old choices without extra money or security points', () => {
    const a = evaluateLife({ [JH_PARK_PROJECT_ID]: 'map' }, 1000, legacyEvents);
    const b = evaluateLife({ [JH_PARK_PROJECT_ID]: 'organize' }, 1000, legacyEvents);
    const c = evaluateLife({ [JH_PARK_PROJECT_ID]: 'catch' }, 1000, legacyEvents);
    expect([a.growth, a.ties]).toEqual([1, 0]);
    expect([b.growth, b.ties]).toEqual([0, 1]);
    expect([c.growth, c.ties]).toEqual([0, 1]);
    expect(a.security).toEqual(b.security);
    expect(a.security).toEqual(c.security);
    expect(a.moneyYen).toEqual(b.moneyYen);
    expect(c.dailyMemories).toEqual(['中学で、公園でハルとキャッチボールをして、帰りに話した。']);
    expect(a.dailyMemories).toEqual(['中学で、ハルと公園の地図をノートに描いた。']);
  });
});

describe('park route balance across personalities', () => {
  const routes = [
    { first: 'map', second: 'landmarks', eventId: HS_PARK_MAP_ID, target: book, excluded: club },
    { first: 'map', second: 'walkable', eventId: HS_PARK_MAP_ID, target: book, excluded: club },
    { first: 'organize', second: 'pair', eventId: HS_PARK_GUIDE_ID, target: club, excluded: book },
    { first: 'organize', second: 'setup', eventId: HS_PARK_GUIDE_ID, target: club, excluded: book },
  ] as const;
  const abilityIds = Object.keys(ABILITY_LABELS) as AbilityId[];

  it.each(PERSONALITY_IDS)('compares all four old follow-up routes for %s using the same seed', personality => {
    const profile = { gender: 'unspecified' as const, personality };
    const initialAbilities = describePersonality(personality).initialAbilities;
    const play = (route: typeof routes[number]) => {
      const life = new LifeState({ rollSeed: 20261203, abilities: initialAbilities }, profile);
      const director = new LifeEventDirector(legacyEvents, life);
      const bag = new PlayerAssets({ moneyYen: 1000, items: [] });
      expect(bag.addItem('notebook', 1).ok).toBe(true);
      life.record(JH_PARK_NOTEBOOK_ID, null);
      expect(beginExperienceScene(findExperienceScene(scenes, junior, life, park)!, junior, director, bag, park).kind).toBe('started');
      expect(director.choose(route.first)?.choice.id).toBe(route.first);

      const resumed = LifeState.from(life.toJSON());
      expect(resumed.profile).toEqual(profile);
      expect(findExperienceScene(scenes, senior, resumed, route.excluded)).toBeUndefined();
      const next = findExperienceScene(scenes, senior, resumed, route.target)!;
      expect(next.scene.event.id).toBe(route.eventId);
      const followup = new LifeEventDirector(legacyEvents, resumed);
      expect(beginExperienceScene(next, senior, followup, bag, route.target).kind).toBe('started');
      expect(followup.choose(route.second)?.choice.id).toBe(route.second);
      const reloaded = LifeState.from(resumed.toJSON());
      expect(findExperienceScene(scenes, senior, reloaded, route.target)).toBeUndefined();
      expect(findExperienceScene(scenes, senior, reloaded, route.excluded)).toBeUndefined();
      expect(bag.quantity('notebook')).toBe(1);
      expect(reloaded.history.map(entry => entry.eventId)).toEqual([JH_PARK_NOTEBOOK_ID, JH_PARK_PROJECT_ID, route.eventId]);
      const evaluation = evaluateLife({
        [JH_PARK_PROJECT_ID]: route.first,
        [route.eventId]: route.second,
      }, 1000, legacyEvents);
      expect(evaluation.growth + evaluation.ties).toBe(2);
      expect(evaluation.judgments).toEqual({ safe: 0, normal: 0, risky: 0 });
      expect(evaluation.damages).toBe(0);
      expect(evaluation.responses).toBe(0);
      return {
        vector: [...abilityIds.map(id => reloaded.ability(id) - initialAbilities[id]), evaluation.growth, evaluation.ties],
        daily: evaluation.daily,
        security: evaluation.security,
        money: evaluation.moneyYen,
      };
    };
    const outcomes = routes.map(play);
    // Within a fixed personality, every route has a real tradeoff rather than
    // being at least as good on every measured dimension as another route.
    for (let i = 0; i < outcomes.length; i++) {
      for (let j = i + 1; j < outcomes.length; j++) {
        const a = outcomes[i], b = outcomes[j];
        expect(a.vector.some((value, k) => value > b.vector[k])).toBe(true);
        expect(b.vector.some((value, k) => value > a.vector[k])).toBe(true);
        expect(a.security).toEqual(b.security);
        expect(a.money).toBe(b.money);
      }
    }
  });
});
