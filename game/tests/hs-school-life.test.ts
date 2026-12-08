import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import {
  HS_CLUB_CULTURE_ID, HS_CLUB_SPORTS_ID, HS_DAILY_EVENTS, HS_FESTIVAL_MATERIALS_ID,
  HS_PART_TIME_ID, HS_TRIP_ID, HS_FESTIVAL_ID, highSchoolFestivalPlan, festivalBoardPlan,
} from '../src/story/experience/hs-daily';
import {
  highSchoolActivityEvent, HS_AFTER_SCHOOL, HS_SCHOOL_LIFE, HS_SCHOOL_LIFE_REGISTRATION, HS_SELECTABLE_ACTIVITY_IDS,
} from '../src/story/experience/hs-school-life';
import { SELECTABLE_CLUB_IDS } from '../src/story/experience/jh-club';
import {
  activeExperiencePlacements, beginExperienceScene, experienceEventDefinitions, findExperienceScene,
  installExperiencePlacements,
} from '../src/story/experience/registry';
import { TRAIN_NETWORK } from '../src/travel/network';
import { buildWorld, validateWorld } from '../src/world';
import { HIGH_SCHOOL_LOCATIONS as H } from '../src/world/school-layout';

const registration = HS_SCHOOL_LIFE_REGISTRATION;
const definitions = experienceEventDefinitions(HS_DAILY_EVENTS, [registration]);
const scene = (eventId: string) => registration.scenes.find(entry => entry.scene.event.id === eventId)!;
const position = (stepId: string) => ({ stageId: 'high-school', stepId });
const classroom = { areaId: H.classroom.areaId, interactionId: 'high-school-teacher' };

describe('high-school classes and chosen activities', () => {
  it('adds new events without re-registering existing daily events', () => {
    const existingIds = new Set(HS_DAILY_EVENTS.map(event => event.id));
    expect(registration.events.every(event => !existingIds.has(event.id))).toBe(true);
    expect(definitions).toHaveLength(HS_DAILY_EVENTS.length + registration.events.length);
    expect(() => new LifeEventDirector(definitions)).not.toThrow();
  });

  it.each([
    ['solve', 'study'], ['discuss', 'communication'], ['diagram', 'creativity'],
  ] as const)('records the %s lesson and its growth once, including after loading', (choiceId, ability) => {
    const life = new LifeEventDirector(definitions, new LifeState({ abilities: { [ability]: 2 }, rollSeed: 19 }));
    const assets = new PlayerAssets(), entry = scene(HS_SCHOOL_LIFE.lesson), at = position(HS_SCHOOL_LIFE.lesson);
    expect(beginExperienceScene(entry, at, life, assets, classroom)).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(life.choose(choiceId)).not.toBeNull();
    expect(life.state.ability(ability)).toBeGreaterThan(2);
    expect(life.state.changeHistory().filter(change => change.kind === 'ability')).toHaveLength(1);
    expect(life.choose(choiceId)).toBeNull();
    const saved = life.state.toJSON();
    const loaded = new LifeEventDirector(definitions, LifeState.from(saved));
    expect(beginExperienceScene(entry, at, loaded, assets, classroom)).toEqual({ kind: 'unavailable' });
    expect(loaded.state.toJSON()).toEqual(saved);
    expect(loaded.state.history).toEqual([{ eventId: HS_SCHOOL_LIFE.lesson, choiceId }]);
  });

  it('shows six new high-school activities without offering a middle-school club again', () => {
    const entry = scene(HS_SCHOOL_LIFE.activity), life = new LifeEventDirector(definitions);
    expect(entry.scene.choiceIds).toEqual(HS_SELECTABLE_ACTIVITY_IDS);
    expect(HS_SELECTABLE_ACTIVITY_IDS).toEqual(['badminton', 'table-tennis', 'photography', 'light-music', 'part-time', 'free']);
    expect(HS_SELECTABLE_ACTIVITY_IDS.filter(id => SELECTABLE_CLUB_IDS.includes(id))).toEqual([]);
    expect(beginExperienceScene(entry, position(HS_SCHOOL_LIFE.activity), life, new PlayerAssets(), classroom))
      .toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(HS_SELECTABLE_ACTIVITY_IDS);
    for (const legacy of ['soccer', 'basketball', 'drawing', 'music']) {
      expect(life.choose(legacy)).toBeNull();
    }
    expect(life.state.history).toEqual([]);
    expect(life.choose('badminton')).not.toBeNull();
  });

  it.each([
    ['badminton', HS_SCHOOL_LIFE.badminton], ['table-tennis', HS_SCHOOL_LIFE.tableTennis],
    ['photography', HS_SCHOOL_LIFE.photography], ['light-music', HS_SCHOOL_LIFE.lightMusic],
    ['part-time', HS_PART_TIME_ID], ['free', HS_SCHOOL_LIFE.freeTime],
  ] as const)('uses the high-school %s choice independently of middle school', (choiceId, activityEvent) => {
    const life = new LifeEventDirector(definitions);
    const former = choiceId === 'badminton' || choiceId === 'table-tennis' ? 'music' : 'soccer';
    life.state.record('story.jh.club', former);
    expect(beginExperienceScene(scene(HS_SCHOOL_LIFE.activity), position(HS_SCHOOL_LIFE.activity),
      life, new PlayerAssets(), classroom)).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(life.choose(choiceId)).not.toBeNull();
    expect(life.state.chose('story.jh.club', former)).toBe(true);
    expect(life.state.changeHistory()).toEqual([]);
    expect(highSchoolActivityEvent({ 'story.jh.club': former, [HS_SCHOOL_LIFE.activity]: choiceId }))
      .toBe(activityEvent);
  });

  it.each([
    ['soccer', HS_CLUB_SPORTS_ID, 'practice', '高校ではサッカー部で仲間と練習することにした。'],
    ['basketball', HS_CLUB_SPORTS_ID, 'practice', '高校ではバスケ部で仲間と練習することにした。'],
    ['drawing', HS_SCHOOL_LIFE.art, 'paint', '高校では美術部で作品を作ることにした。'],
    ['music', HS_SCHOOL_LIFE.music, 'ensemble', '高校では吹奏楽部で合奏に取り組むことにした。'],
  ] as const)('keeps the saved high-school %s decision and its original follow-up', (choiceId, eventId, followup, memory) => {
    const choice = HS_AFTER_SCHOOL.choices!.find(candidate => candidate.id === choiceId)!;
    expect(choice.memory).toBe(memory);
    expect(choice.score).toBeUndefined();
    expect(choice.effects).toBeUndefined();
    const old = new LifeState();
    old.record(HS_SCHOOL_LIFE.activity, choiceId);
    const loaded = new LifeEventDirector(definitions, LifeState.from(old.toJSON()));
    expect(loaded.state.chose(HS_SCHOOL_LIFE.activity, choiceId)).toBe(true);
    expect(highSchoolActivityEvent({ 'story.jh.club': 'none', [HS_SCHOOL_LIFE.activity]: choiceId })).toBe(eventId);
    expect(beginExperienceScene(scene(HS_SCHOOL_LIFE.activity), position(HS_SCHOOL_LIFE.activity),
      loaded, new PlayerAssets(), classroom)).toEqual({ kind: 'unavailable' });
    expect(loaded.begin(eventId, { areaId: choiceId === 'drawing' ? H.art.areaId
      : choiceId === 'music' ? H.music.areaId : H.sports.areaId })).not.toBeNull();
    expect(loaded.choose(followup)).not.toBeNull();
    expect(loaded.state.history).toEqual([
      { eventId: HS_SCHOOL_LIFE.activity, choiceId }, { eventId, choiceId: followup },
    ]);
  });

  it('retains historical routes only when the high-school decision is absent', () => {
    for (const choice of ['sports', 'soccer', 'basketball']) {
      expect(highSchoolActivityEvent({ 'story.jh.club': choice })).toBe(HS_CLUB_SPORTS_ID);
    }
    for (const choice of ['culture', 'drawing', 'music']) {
      expect(highSchoolActivityEvent({ 'story.jh.club': choice })).toBe(HS_CLUB_CULTURE_ID);
    }
    expect(highSchoolActivityEvent({ 'story.jh.club': 'none' })).toBe(HS_PART_TIME_ID);
    expect(highSchoolActivityEvent({})).toBe(HS_SCHOOL_LIFE.freeTime);
  });

  it.each([
    [HS_SCHOOL_LIFE.badminton, H.sports.areaId, 'high-school-clubmate', 'school.high.club'],
    [HS_SCHOOL_LIFE.tableTennis, H.sports.areaId, 'high-school-clubmate', 'school.high.club'],
    [HS_SCHOOL_LIFE.photography, H.culture.areaId, 'high-school-classmate', 'school.high.friend'],
    [HS_SCHOOL_LIFE.lightMusic, H.music.areaId, 'high-school-classmate', 'school.high.friend'],
    [HS_SCHOOL_LIFE.art, H.art.areaId, 'high-school-classmate', 'school.high.friend'],
    [HS_SCHOOL_LIFE.music, H.music.areaId, 'high-school-classmate', 'school.high.friend'],
    [HS_SCHOOL_LIFE.tripPlan, H.classroom.areaId, 'high-school-clubmate', 'school.high.club'],
  ] as const)('places a single reachable companion for %s in its actual room', (stepId, areaId, actorId, eventKey) => {
    const world = buildWorld(), life = new LifeState(), at = position(stepId);
    const placements = activeExperiencePlacements(registration.placements, at, life);
    const restore = installExperiencePlacements(world, placements);
    const area = world.areas.get(areaId)!;
    expect(area.interactions.find(actor => actor.id === actorId)?.eventKey).toBe(eventKey);
    expect([...world.areas.values()].flatMap(room => room.interactions).filter(actor => actor.id === actorId)).toHaveLength(1);
    expect(findExperienceScene(registration.scenes, at, life,
      { type: 'interact', areaId, interactionId: actorId, eventKey })).toBe(scene(stepId));
    expect(registration.steps.find(step => step.eventId === stepId)?.trigger)
      .toMatchObject({ kind: 'place', place: { areaIds: [areaId] } });
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
    restore();
    expect(activeExperiencePlacements(registration.placements, position(HS_SCHOOL_LIFE.lesson), life)).toEqual([]);
  });

  it.each([
    [HS_SCHOOL_LIFE.badminton, 'prepare-practice', 'fitness', H.sports.areaId],
    [HS_SCHOOL_LIFE.badminton, 'prepare-balance', 'study', H.sports.areaId],
    [HS_SCHOOL_LIFE.tableTennis, 'prepare-practice', 'fitness', H.sports.areaId],
    [HS_SCHOOL_LIFE.tableTennis, 'prepare-balance', 'study', H.sports.areaId],
    [HS_SCHOOL_LIFE.photography, 'prepare-select', 'creativity', H.culture.areaId],
    [HS_SCHOOL_LIFE.photography, 'prepare-display', 'communication', H.culture.areaId],
    [HS_SCHOOL_LIFE.lightMusic, 'prepare-ensemble', 'creativity', H.music.areaId],
    [HS_SCHOOL_LIFE.lightMusic, 'prepare-balance', 'study', H.music.areaId],
  ] as const)('records %s / %s and its ability once after resuming', (eventId, choiceId, ability, areaId) => {
    const entry = scene(eventId), at = position(eventId), assets = new PlayerAssets();
    const life = new LifeEventDirector(definitions, new LifeState({ abilities: { [ability]: 2 }, rollSeed: 19 }));
    expect(beginExperienceScene(entry, at, life, assets, { areaId })).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(life.choose(choiceId)).not.toBeNull();
    expect(life.state.ability(ability)).toBeGreaterThan(2);
    expect(life.state.changeHistory().filter(change => change.kind === 'ability')).toHaveLength(1);
    expect(life.choose(choiceId)).toBeNull();
    const saved = life.state.toJSON(), loaded = new LifeEventDirector(definitions, LifeState.from(saved));
    expect(beginExperienceScene(entry, at, loaded, assets, { areaId })).toEqual({ kind: 'unavailable' });
    expect(loaded.state.toJSON()).toEqual(saved);
    expect(loaded.state.history).toEqual([{ eventId, choiceId }]);
  });

  it('records preparation separately, then keeps the existing travel choice and reward', () => {
    const life = new LifeEventDirector(definitions), assets = new PlayerAssets();
    expect(beginExperienceScene(scene(HS_SCHOOL_LIFE.tripPlan), position(HS_SCHOOL_LIFE.tripPlan),
      life, assets, { ...classroom, interactionId: 'high-school-clubmate' }))
      .toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(life.choose('plan')).not.toBeNull();
    expect(life.state.experienced(HS_TRIP_ID)).toBe(false);
    expect(life.state.changeHistory()).toEqual([]);
    expect(life.state.history).toEqual([{ eventId: HS_SCHOOL_LIFE.tripPlan, choiceId: 'plan' }]);
    const trip = definitions.find(event => event.id === HS_TRIP_ID)!;
    expect(trip.choices?.map(choice => choice.id)).toEqual(['plan', 'follow']);
    expect(life.begin(HS_TRIP_ID, { areaId: 'city-station-interior' })).not.toBeNull();
    expect(life.choose('plan')).not.toBeNull();
    expect(life.state.chose(HS_TRIP_ID, 'plan')).toBe(true);
    expect(life.state.changeHistory().filter(change => change.kind === 'ability')).toHaveLength(1);
  });

  it('keeps old club memories but offers the new preparation choices to fresh players', () => {
    const event = definitions.find(item => item.id === HS_SCHOOL_LIFE.badminton)!;
    expect(event.choices!.find(choice => choice.id === 'practice')?.memory)
      .toBe('高校のバドミントン部で、ハルとダブルスの大会に出た。');
    const saved = new LifeState(); saved.record(event.id, 'practice');
    const loaded = new LifeEventDirector(definitions, LifeState.from(saved.toJSON()));
    expect(beginExperienceScene(scene(event.id), position(event.id), loaded, new PlayerAssets(), { areaId: H.sports.areaId }))
      .toEqual({ kind: 'unavailable' });
    const fresh = new LifeEventDirector(definitions);
    beginExperienceScene(scene(event.id), position(event.id), fresh, new PlayerAssets(), { areaId: H.sports.areaId });
    expect(fresh.pending!.event.choices!.map(choice => choice.id)).toEqual(['prepare-practice', 'prepare-balance']);
    expect(fresh.choose('practice')).toBeNull();
    expect(fresh.state.history).toEqual([]);
  });

  it.each(['cafe', 'cafe-plan', 'play', 'play-plan'])('uses saved and current %s plans for the sign and festival day', choiceId => {
    const life = new LifeState(); life.record(HS_FESTIVAL_ID, choiceId);
    expect(highSchoolFestivalPlan(life)).toBe(choiceId.startsWith('cafe') ? 'cafe' : 'play');
    expect(festivalBoardPlan(life).title).toBe(choiceId.startsWith('cafe') ? 'クラス喫茶店' : 'クラス劇');
  });

  it('records a proposed festival without claiming success before opening day', () => {
    const festival = definitions.find(item => item.id === HS_FESTIVAL_ID)!;
    expect(festival.choices!.find(choice => choice.id === 'cafe')!.memory).toBe('文化祭で、クラスの喫茶店を大盛況にした。');
    expect(festival.choices!.find(choice => choice.id === 'cafe-plan')!.memory).toBe('文化祭の企画で、クラス喫茶店を提案して準備を始めた。');
    const life = new LifeEventDirector(definitions);
    life.begin(HS_FESTIVAL_ID, classroom);
    life.choose('cafe-plan');
    expect(life.state.experienced(HS_FESTIVAL_MATERIALS_ID)).toBe(false);
    expect(life.state.experienced(HS_SCHOOL_LIFE.festivalDay)).toBe(false);
  });

  it('does not complete the festival day when the sign is prepared', () => {
    const life = new LifeEventDirector(definitions), assets = new PlayerAssets();
    expect(life.begin(HS_FESTIVAL_MATERIALS_ID, classroom)).not.toBeNull();
    expect(life.choose('stock')).not.toBeNull();
    expect(life.state.experienced(HS_SCHOOL_LIFE.festivalDay)).toBe(false);
    const entry = scene(HS_SCHOOL_LIFE.festivalDay), at = position(HS_SCHOOL_LIFE.festivalDay);
    expect(beginExperienceScene(entry, at, life, assets, classroom)).toMatchObject({ kind: 'started', awaitsChoice: true });
    expect(life.choose('help')).not.toBeNull();
    const saved = life.state.toJSON();
    expect(beginExperienceScene(entry, at, new LifeEventDirector(definitions, LifeState.from(saved)), assets, classroom))
      .toEqual({ kind: 'unavailable' });
    expect(life.state.history.map(item => item.eventId)).toEqual([HS_FESTIVAL_MATERIALS_ID, HS_SCHOOL_LIFE.festivalDay]);
  });
});
