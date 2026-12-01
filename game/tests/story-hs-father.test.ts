import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { HS_FATHER_CAREER_ID, HS_FATHER_FESTIVAL_ID, HS_FATHER_REGISTRATION } from '../src/story/experience/hs-father';
import { HS_REGISTRATION, highSchoolEvaluationEvents } from '../src/story/experience/hs-registration';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene } from '../src/story/experience/registry';
import { evaluateLife } from '../src/story/score';

// The stacked PR carries the scenes. The integration picks up the canonical catalog entry from #135.
vi.mock('../src/life/people', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/life/people')>();
  return { ...actual, lifePerson: (id: string) => actual.lifePerson(id) ?? (id === 'family.father' ? { id, name: '父' } : undefined) };
});

const father = { type: 'interact', areaId: 'home-family-interior', eventKey: 'home.father', interactionId: 'home-father' } as const;
const festival = { stageId: 'high-school', stepId: 'story.hs.festival-materials' };
const career = { stageId: 'high-school', stepId: 'story.hs.career' };
const scene = (life: LifeState, position: typeof festival) => findExperienceScene(HS_FATHER_REGISTRATION.scenes, position, life, father);

describe('high-school father scenes', () => {
  it('opens through the father interaction in the matching preparation windows', () => {
    const life = new LifeState();
    expect(scene(life, festival)?.scene.event.id).toBe(HS_FATHER_FESTIVAL_ID);
    expect(scene(life, career)?.scene.event.id).toBe(HS_FATHER_CAREER_ID);
    expect(scene(life, { ...festival, stepId: 'story.hs.festival' })?.scene.event.id).toBe(HS_FATHER_FESTIVAL_ID);
    expect(scene(life, { ...career, stepId: 'story.hs.study' })?.scene.event.id).toBe(HS_FATHER_CAREER_ID);
    expect(scene(life, { ...festival, stepId: 'story.hs.photo' })).toBeUndefined();
    expect(scene(life, { ...career, stageId: 'university' })).toBeUndefined();
    expect(findExperienceScene(HS_FATHER_REGISTRATION.scenes, career, life, { ...father, eventKey: 'home.mother' })).toBeUndefined();
    expect(findExperienceScene(HS_FATHER_REGISTRATION.scenes, career, life, { ...father, areaId: 'high-school-interior' })).toBeUndefined();
    expect(HS_FATHER_REGISTRATION.scenes.every(entry => entry.mode === 'preparation')).toBe(true);
  });

  it('checks the actual notebook, keeps it after showing it, and saves the work once', () => {
    const life = new LifeState();
    const director = new LifeEventDirector(HS_FATHER_REGISTRATION.events, life);
    const assets = new PlayerAssets({ moneyYen: 0, items: [] });
    const entry = scene(life, festival)!;
    expect(beginExperienceScene(entry, festival, director, assets, father).kind).toBe('handoff-blocked');
    expect(life.history).toEqual([]);
    expect(life.ability('creativity')).toBe(0);
    expect(assets.addItem('notebook', 1).ok).toBe(true);
    expect(beginExperienceScene(entry, festival, director, assets, father)).toMatchObject({ kind: 'started', awaitsChoice: false });
    expect(assets.quantity('notebook')).toBe(1);
    expect(life.ability('creativity')).toBeGreaterThan(0);
    expect(life.relationship('family.father').memories[0]?.id).toBe('hs.father.festival-board');
    const resumed = LifeState.from(life.toJSON());
    expect(resumed.experienced(HS_FATHER_FESTIVAL_ID)).toBe(true);
    expect(scene(resumed, festival)).toBeUndefined();
    expect(resumed.history).toEqual([{ eventId: HS_FATHER_FESTIVAL_ID, choiceId: null }]);
    expect(resumed.experienced(festival.stepId)).toBe(false);
  });

  it.each([
    ['compare-weekdays', 'living', '高校で、卒業後の一日の過ごし方を父と比べた。'],
    ['rehearse-first-day', 'communication', '高校で、進路先の初日に尋ねたいことを父と練習した。'],
  ] as const)('records the career activity %s after choosing it', (id, ability, memory) => {
    const life = new LifeState();
    const director = new LifeEventDirector(HS_FATHER_REGISTRATION.events, life);
    const assets = new PlayerAssets({ moneyYen: 0, items: [] });
    expect(beginExperienceScene(scene(life, career)!, career, director, assets, father)).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(director.choose('later')?.deferred).toBe(true);
    expect(life.history).toEqual([]);
    expect(life.ability(ability)).toBe(0);
    expect(beginExperienceScene(scene(life, career)!, career, director, assets, father)).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(director.choose(id)?.choice.id).toBe(id);
    expect(life.ability(ability)).toBeGreaterThan(0);
    expect(life.relationship('family.father').memories[0]?.id).toBe('hs.father.career-planning');
    expect(life.experienced(career.stepId)).toBe(false);
    expect(evaluateLife({ [HS_FATHER_CAREER_ID]: id }, 0, HS_FATHER_REGISTRATION.events).dailyMemories).toEqual([memory]);
    expect(scene(life, career)).toBeUndefined();
  });

  it('adds two daily events while preserving existing evaluation definitions', () => {
    const existing = highSchoolEvaluationEvents(HS_REGISTRATION.events);
    const combined = experienceEventDefinitions(existing, [HS_FATHER_REGISTRATION]);
    expect(combined.slice(0, existing.length)).toEqual(existing);
    expect(combined.slice(existing.length).map(event => event.category)).toEqual(['daily', 'daily']);
  });
});
