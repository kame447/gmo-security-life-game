import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { lifeChangeText } from '../src/life/progress';
import { STORY_PLACES, STORY_STAGES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { OPTIONAL_STORY_EVENTS, availableOptionalEvent } from '../src/story/optional';
import { newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

function setup(saved: StorySave) {
  const life = new LifeEventDirector(STORY_EVENTS);
  const story = StoryDirector.resume(saved, life);
  let areaId = 'home-family-2f', money = 1_000;
  const said: string[] = [];
  story.attach({
    say: (_speaker, lines) => { said.push(...lines); return true; }, warp: spawn => { areaId = spawn.areaId; return true; },
    areaId: () => areaId, setPhoneOwned: () => {}, changeMoney: value => { money += value; return true; },
    addItem: () => true, money: () => money, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
  });
  const talk = (area: string, eventKey: string) => story.onMapEvent({ type: 'interact', areaId: area, eventKey, interactionId: 'test-person' });
  const choose = (id: string) => { const outcome = life.choose(id)!; expect(outcome).toBeTruthy(); story.onLifeOutcome(outcome); return outcome; };
  return { life, story, said, talk, choose, goTo: (value: string) => { areaId = value; } };
}

describe('optional school and everyday activities', () => {
  it('binds every event to an existing person and stage while keeping it out of mandatory steps', () => {
    const world = buildWorld();
    const required = STORY_STAGES.flatMap(stage => stage.steps.map(step => step.eventId));
    for (const item of OPTIONAL_STORY_EVENTS) {
      expect(required).not.toContain(item.event.id);
      expect(item.stageIds.every(id => STORY_STAGES.some(stage => stage.id === id))).toBe(true);
      expect(world.areas.get(item.areaId)?.interactions.some(person => person.eventKey === item.eventKey), item.event.id).toBe(true);
      expect(item.event.trigger.eventKey).not.toBe(item.eventKey);
    }
  });

  it('does not interrupt the prologue or trigger in a different area or stage', () => {
    for (const phase of ['meet-mother', 'errands', 'return-home', 'finished'] as const) {
      const t = setup({ ...newStoryState(), phase });
      expect(t.talk('school-classroom-interior', 'school.classmate')).toBeUndefined();
      expect(t.life.pending).toBeNull();
      expect(t.life.onMapEvent({ type: 'interact', areaId: 'school-classroom-interior', eventKey: 'school.classmate', interactionId: 'x' })).toBeUndefined();
    }
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex: 1 });
    expect(t.talk('school-classroom-interior', 'school.classmate')).toBeUndefined();
    expect(t.talk('town-neighbor', 'school.high.friend')).toBeUndefined();
    expect(t.life.pending).toBeNull();
  });

  it('records the choice and memory without advancing or resetting the current required event', () => {
    const t = setup({ ...newStoryState(), phase: 'stage', stepsDone: ['story.jh.entrance'], stepElapsed: 7 });
    const before = t.story.currentStep;
    expect(t.talk('school-classroom-interior', 'school.classmate')).toBeTruthy();
    const outcome = t.choose('listen');
    expect(t.story.choices['story.optional.jh.lunch']).toBe('listen');
    expect(t.story.stepsDone).toEqual(['story.jh.entrance']);
    expect(t.story.save().stepElapsed).toBe(7);
    expect(t.story.currentStep).toBe(before);
    expect(t.story.evaluate().dailyMemories).toContain('中学の昼休みに、友達の好きなことを知った。');
    t.story.onLifeOutcome(outcome);
    expect(t.story.evaluate().ties).toBe(1);
  });

  it.each([
    { stageIndex: 0, area: 'school-classroom-interior', teacher: 'school.teacher', choice: 'ask', reason: '理科の観察を先生と振り返った' },
    { stageIndex: 1, area: 'high-school-interior', teacher: 'school.high.teacher', choice: 'group', reason: '文章題を友達と解き直した' },
  ])('increases study ability once and shows the reason in $area', ({ stageIndex, area, teacher, choice, reason }) => {
    const t = setup({ ...newStoryState(), phase: 'milestone', stageIndex });
    expect(t.life.state.ability('study')).toBe(0);
    t.talk(area, teacher);
    const outcome = t.choose(choice);
    expect(outcome.changes).toEqual([{ kind: 'ability', ability: 'study', delta: 1, reason }]);
    expect(outcome.changes?.map(lifeChangeText)).toEqual(['学力 +1（' + reason + '）']);
    expect(t.life.state.ability('study')).toBe(1);
    expect(t.talk(area, teacher)).toBeUndefined();
    const resumed = LifeState.from(JSON.parse(JSON.stringify(t.life.state.toJSON())));
    expect(resumed.ability('study')).toBe(1);
    expect(resumed.changeHistory().map(lifeChangeText)).toEqual(['学力 +1（' + reason + '）']);
  });

  it('grants no study ability when the player declines the lesson', () => {
    const t = setup({ ...newStoryState(), phase: 'milestone' });
    t.talk('school-classroom-interior', 'school.teacher');
    expect(t.choose('skip').changes).toBeUndefined();
    expect(t.life.state.ability('study')).toBe(0);
  });

  it('does not replay a completed or declined activity after saving and reloading', () => {
    for (const selected of ['listen', 'skip']) {
      const t = setup({ ...newStoryState(), phase: 'milestone' });
      t.talk('school-classroom-interior', 'school.classmate'); t.choose(selected);
      const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
      const resumed = setup(saved);
      expect(resumed.story.phase).toBe('milestone');
      expect(resumed.talk('school-classroom-interior', 'school.classmate')).toBeUndefined();
      expect(resumed.life.pending).toBeNull();
      expect(resumed.story.choices['story.optional.jh.lunch']).toBe(selected);
      if (selected === 'skip') expect(resumed.story.evaluate().dailyMemories).toEqual([]);
    }
  });

  it('can retry after cancelling before choosing and preserves an untouched legacy save', () => {
    const state = { ...newStoryState(), phase: 'stage' as const };
    const t = setup(state);
    t.talk('school-classroom-interior', 'school.classmate'); t.life.cancel();
    t.story.tick(0, true);
    expect(t.story.choices).toEqual({});
    expect(t.talk('school-classroom-interior', 'school.classmate')).toBeTruthy();
    expect(state).toEqual({ ...newStoryState(), phase: 'stage' });
    t.choose('share');
    expect(t.story.choices['story.optional.jh.lunch']).toBe('share');
  });

  it.each(OPTIONAL_STORY_EVENTS)('offers and records $event.title once during its intended stage', item => {
    const stageIndex = STORY_STAGES.findIndex(stage => stage.id === item.stageIds[0]);
    const t = setup({ ...newStoryState(), phase: 'milestone', stageIndex });
    t.talk(item.areaId, item.eventKey);
    expect(t.life.pending?.event.id).toBe(item.event.id);
    t.choose(item.event.choices![0].id);
    expect(t.story.stepsDone).toEqual([]);
    expect(t.story.phase).toBe('milestone');
    expect(t.talk(item.areaId, item.eventKey)).toBeUndefined();
  });
});

describe('dedicated life-stage buildings', () => {
  it.each([
    [0, 'story.jh.exam', STORY_PLACES.highSchool],
    [1, 'story.hs.entrance', STORY_PLACES.highSchool],
    [2, 'story.univ.entrance', STORY_PLACES.university],
    [3, 'story.work.first-day', STORY_PLACES.office],
  ] as const)('starts %s/%s only inside the dedicated building', (stageIndex, eventId, place) => {
    const stage = STORY_STAGES[stageIndex];
    const stepIndex = stage.steps.findIndex(step => step.eventId === eventId);
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex, stepsDone: stage.steps.slice(0, stepIndex).map(step => step.eventId) });
    t.goTo('town-neighbor'); t.story.tick(1, true);
    expect(t.life.pending).toBeNull();
    expect(t.said).toEqual([]);
    expect(t.story.mapGoals()?.pending).toEqual([place.facilityId]);
    t.goTo(place.areaIds[0]); t.story.tick(0, true);
    expect(t.said.length).toBeGreaterThan(0);
    expect(t.life.pending?.event.id === eventId || t.story.stepsDone.includes(eventId)).toBe(true);
  });
});


describe('optional event route consistency', () => {
  const universityEvents = OPTIONAL_STORY_EVENTS.filter(item => item.event.id.startsWith('story.optional.univ.'));
  it.each(['university', 'vocational', 'employment'] as const)('offers university-specific events only on the corresponding route (%s)', route => {
    for (const item of universityEvents) {
      const result = availableOptionalEvent('university', item.areaId, item.eventKey, {}, route);
      expect(result?.event.id, item.event.id).toBe(route === 'university' ? item.event.id : undefined);
    }
    expect(availableOptionalEvent('university', 'shop-bookstore-interior', 'optional.bookstore.friend', {}, route)?.event.id).toBe('story.optional.bookshare');
  });
  it.each(['vocational', 'employment'] as const)('does not begin an incompatible campus event via the director (%s)', route => {
    const t = setup({ ...newStoryState(), phase: 'milestone', stageIndex: 2 });
    t.life.state.apply([{ kind: 'flag', flag: 'hs.route.' + route }]);
    expect(t.talk('university-interior', 'school.university.teacher')).toBeUndefined();
    expect(t.life.pending).toBeNull();
  });
  it('uses the cafe friend, not the elderly reading customer, for a university trip', () => {
    expect(availableOptionalEvent('university', 'shop-cafe-interior', 'customer.cafe.reader', {})).toBeUndefined();
    expect(availableOptionalEvent('university', 'shop-cafe-interior', 'optional.cafe.friend', {})?.event.id).toBe('story.optional.univ.trip');
    expect(availableOptionalEvent('work', 'shop-cafe-interior', 'customer.cafe.reader', {})?.event.speaker).toBe('読書中の客');
  });
});
