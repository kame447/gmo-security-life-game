import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { validateLifeEvents } from '../src/events/life-events';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { HS_PARK_GUIDE_ID, HS_PARK_MAP_ID, JH_PARK_NOTEBOOK_ID, JH_PARK_PROJECT_ID, parkProjectRegistration } from '../src/story/experience/jh-park-project';
import { beginExperienceScene, findExperienceScene } from '../src/story/experience/registry';
import { evaluateLife } from '../src/story/score';
import { buildWorld } from '../src/world';

const registration = parkProjectRegistration(STORY_EXPERIENCES.layout.stages);
const scenes = registration.scenes!;
const park = { type: 'interact', areaId: 'town-main', eventKey: 'park.friend', interactionId: 'park-friend' } as const;
const book = { type: 'interact', areaId: 'shop-bookstore-interior', eventKey: 'optional.bookstore.friend', interactionId: 'reader' } as const;
const club = { type: 'interact', areaId: 'high-school-interior', eventKey: 'school.high.club', interactionId: 'high-school-clubmate' } as const;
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

  it('needs a real notebook, can defer, and does not lock out players who skip it', () => {
    const life = new LifeState();
    const director = new LifeEventDirector(registration.events, life);
    const bag = new PlayerAssets({ moneyYen: 0, items: [] });
    const entry = findExperienceScene(scenes, junior, life, park)!;
    expect(beginExperienceScene(entry, junior, director, bag, park).kind).toBe('handoff-blocked');
    expect(life.history).toEqual([]);
    expect(bag.addItem('notebook', 1).ok).toBe(true);
    expect(beginExperienceScene(entry, junior, director, bag, park).kind).toBe('started');
    expect(life.experienced(JH_PARK_NOTEBOOK_ID)).toBe(true);
    const next = findExperienceScene(scenes, junior, life, park)!;
    expect(next.scene.event.id).toBe(JH_PARK_PROJECT_ID);
    expect(beginExperienceScene(next, junior, director, bag, park).kind).toBe('started');
    expect(director.choose('later')?.deferred).toBe(true);
    expect(life.history).toEqual([{ eventId: JH_PARK_NOTEBOOK_ID, choiceId: null }]);
    expect(bag.quantity('notebook')).toBe(1);
    expect(findExperienceScene(scenes, junior, life, park)).toBeDefined();
    expect(findExperienceScene(scenes, senior, life, book)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, life, club)).toBeUndefined();
    expect(findExperienceScene(scenes, { stageId: 'work', stepId: 'story.work.first-day' }, life, park)).toBeUndefined();
  });

  it.each([
    ['map', 'creativity', 'jh.park.map', HS_PARK_MAP_ID, book, club, 'landmarks'],
    ['organize', 'communication', 'jh.park.organize', HS_PARK_GUIDE_ID, club, book, 'pair'],
  ] as const)('offers only the matching later experience after %s and saves it once', (choice, ability, memoryId, eventId, target, other, followup) => {
    const life = new LifeState();
    const director = new LifeEventDirector(registration.events, life);
    const bag = assets();
    expect(bag.addItem('notebook', 1).ok).toBe(true);
    expect(beginExperienceScene(findExperienceScene(scenes, junior, life, park)!, junior, director, bag, park).kind).toBe('started');
    expect(life.experienced(JH_PARK_NOTEBOOK_ID)).toBe(true);
    expect(beginExperienceScene(findExperienceScene(scenes, junior, life, park)!, junior, director, bag, park).kind).toBe('started');
    expect(director.choose(choice)?.choice.id).toBe(choice);
    expect(life.ability(ability)).toBeGreaterThan(0);
    expect(life.relationship('town.park.friend').memories[0]?.id).toBe(memoryId);
    const resumed = LifeState.from(life.toJSON());
    expect(findExperienceScene(scenes, junior, resumed, park)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, resumed, other)).toBeUndefined();
    const next = findExperienceScene(scenes, senior, resumed, target)!;
    expect(next.scene.event.id).toBe(eventId);
    const laterDirector = new LifeEventDirector(registration.events, resumed);
    expect(beginExperienceScene(next, senior, laterDirector, bag, target).kind).toBe('started');
    expect(laterDirector.choose(followup)?.choice.id).toBe(followup);
    const reloaded = LifeState.from(resumed.toJSON());
    expect(findExperienceScene(scenes, senior, reloaded, target)).toBeUndefined();
    expect(findExperienceScene(scenes, senior, reloaded, other)).toBeUndefined();
    expect(bag.quantity('notebook')).toBe(1);
    expect(reloaded.history.map(entry => entry.eventId)).toEqual([JH_PARK_NOTEBOOK_ID, JH_PARK_PROJECT_ID, eventId]);
    expect(reloaded.experienced(senior.stepId)).toBe(false);
  });

  it('trades growth against ties without extra money or security points', () => {
    const a = evaluateLife({ [JH_PARK_PROJECT_ID]: 'map' }, 1000, registration.events);
    const b = evaluateLife({ [JH_PARK_PROJECT_ID]: 'organize' }, 1000, registration.events);
    expect([a.growth, a.ties]).toEqual([1, 0]);
    expect([b.growth, b.ties]).toEqual([0, 1]);
    expect(a.security).toEqual(b.security);
    expect(a.moneyYen).toEqual(b.moneyYen);
  });
});
