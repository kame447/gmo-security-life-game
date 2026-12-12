import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { resolveGoalLocations } from '../src/minimap/targets';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { JH_ADMISSIONS, JH_GUIDE_READ_FLAG, JH_COURSES, JH_COURSE_SEARCH, jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { FRIEND_INTRODUCTIONS } from '../src/story/friend-introductions';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

function atStep(stepId: string, life = new LifeState({rollSeed: 15}), stageIndex = 0) {
  const stage = STORY_EXPERIENCES.layout.stages[stageIndex];
  const index = stage.steps.findIndex(step => step.eventId === stepId);
  expect(index).toBeGreaterThanOrEqual(0);
  const saved = {
    ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const,
    stageIndex, stepsDone: stage.steps.slice(0, index).map(step => step.eventId),
  };
  const story = StoryDirector.resume(saved, new LifeEventDirector(storyExperienceEvents(life), life));
  expect(story.currentStep?.eventId).toBe(stepId);
  return story;
}

describe('junior high grade shown for the classroom', () => {
  it('moves from year 1 to 2 at the school-life step and to 3 after it', () => {
    expect(atStep('story.jh.first-account').juniorHighGrade).toBe(1);
    expect(atStep(JH_ADMISSIONS.schoolLife).juniorHighGrade).toBe(2);
    expect(atStep(JH_ADMISSIONS.application).juniorHighGrade).toBe(3);
    expect(atStep('story.hs.entrance', new LifeState(), 1).juniorHighGrade).toBe(1);
  });
});

describe('admissions guidance', () => {
  it('includes ordinary school life before career consultation and does not replay it after consultation', () => {
    const stage = STORY_EXPERIENCES.layout.stages[0];
    const order = stage.steps.map(step => step.eventId);
    expect(order.indexOf(JH_ADMISSIONS.schoolLife)).toBeGreaterThan(order.indexOf('story.jh.os-update'));
    expect(order.indexOf(JH_ADMISSIONS.schoolLife) + 1).toBe(order.indexOf(JH_ADMISSIONS.application));
    const story = atStep(JH_ADMISSIONS.schoolLife);
    expect(story.admissionPreparationTasks).toEqual([]);
    expect(story.status().detail).toContain('班の発表');
    expect(storyMapGoals(story)?.targets?.[0]).toMatchObject({ eventKey: 'school.teacher' });
    const life = new LifeState();
    life.record(JH_ADMISSIONS.orientation, null);
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(storyExperienceEvents(life), life));
    expect(resumed.currentStep?.eventId).toBe(JH_ADMISSIONS.application);
    const old = { ...atStep(JH_ADMISSIONS.ticket).save(), stepRevision: 3,
      stepsDone: atStep(JH_ADMISSIONS.ticket).stepsDone.filter(id => id !== JH_ADMISSIONS.schoolLife) };
    expect(parseStorySave(old, STORY_EXPERIENCES.layout)?.stepsDone).toContain(JH_ADMISSIONS.schoolLife);
  });

  it('reports only actual preparation history without modifying scores or rolling an exam', () => {
    const life = new LifeState({rollSeed: 15});
    const story = atStep(JH_ADMISSIONS.application, life);
    expect(story.admissionPreparationTasks).toEqual([]);
    expect(story.status().detail).not.toContain('Web');
    expect(story.webSearchExample).toBeUndefined();
    life.record(JH_ADMISSIONS.orientation, null);
    expect(story.admissionPreparationTasks.map(t => t.id)).toEqual(['guide', 'teacher', 'classmate', 'friend', 'mother']);
    expect(story.admissionPreparationTasks.find(t => t.id === 'guide')?.label).toContain(JH_COURSE_SEARCH);
    expect(story.webSearchExample).toBe(JH_COURSE_SEARCH);
    expect(story.admissionPreparationTasks.find(t => t.id === 'teacher')?.label).toBe('教卓の対策プリントを調べる');
    expect(story.admissionPreparationTasks.every(t => !t.done)).toBe(true);
    life.apply([{kind:'flag', flag:JH_GUIDE_READ_FLAG}]);
    life.record('story.jh.admissions.ask-teacher','evidence');
    life.record('story.jh.admissions.ask-mother', 'route');
    const before = life.toJSON();
    expect(story.admissionPreparationTasks.filter(t => t.done).map(t => t.id)).toEqual(['guide','teacher','mother']);
    expect(story.webSearchExample).toBeUndefined();
    expect(life.toJSON()).toEqual(before);
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(storyExperienceEvents(life), LifeState.from(before)));
    expect(resumed.admissionPreparationTasks).toEqual(story.admissionPreparationTasks);
    expect(atStep(JH_ADMISSIONS.ticket, life).admissionPreparationTasks).toEqual([]);
    expect(atStep(JH_ADMISSIONS.ticket, life).webSearchExample).toBeUndefined();
  });

  it('resumes an older save with the family route choice and lets the student apply', () => {
    const life = new LifeState({ rollSeed: 15 });
    const oldEvent = 'story.jh.admissions.ask-mother';
    life.record(oldEvent, 'route');
    life.record(JH_ADMISSIONS.orientation, null);
    const oldStory = { ...atStep(JH_ADMISSIONS.application, life).save(), choices: { [oldEvent]: 'route' } };
    const loaded = parseStorySave(JSON.parse(JSON.stringify(oldStory)), STORY_EXPERIENCES.layout)!;
    const restored = LifeState.from(JSON.parse(JSON.stringify(life.toJSON())));
    const events = new LifeEventDirector(storyExperienceEvents(restored), restored);
    const story = StoryDirector.resume(loaded, events);
    const assets = new PlayerAssets();
    const areaId = 'school-classroom-3-1';
    story.attach({
      experienceAssets: assets, say: () => true, warp: () => true, areaId: () => areaId,
      setPhoneOwned: () => {}, changeMoney: amount => assets.changeMoney(amount).ok, money: () => assets.moneyYen,
      addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id), notice: () => {}, deliverMail: () => {},
    });
    expect(story.currentStep?.eventId).toBe(JH_ADMISSIONS.application);
    const teacher = { type: 'interact', areaId, interactionId: 'school-teacher', eventKey: 'school.teacher' } as const;
    expect(story.onMapEvent({ ...teacher, areaId: 'school-classroom-interior' })).toBeUndefined();
    expect(story.onMapEvent(teacher)?.lines).toBeTruthy();
    const applied = events.choose('academic')!;
    expect(applied.event.id).toBe(JH_ADMISSIONS.application);
    story.onLifeOutcome(applied);
    expect(story.choices[oldEvent]).toBe('route');
    expect(story.currentStep?.eventId).toBe(JH_ADMISSIONS.ticket);
  });
  it.each([
    [JH_ADMISSIONS.application, 'school.teacher'],
    [JH_ADMISSIONS.ticket, 'school.teacher'],
    [JH_ADMISSIONS.reception, 'school.high.teacher'],
    [JH_ADMISSIONS.exam, 'school.high.exam-seat'],
  ])('points directly to the actual interaction for %s', (step, key) => {
    const life = new LifeState({rollSeed:15});
    const story = atStep(step, life);
    const goals = storyMapGoals(story)!;
    expect(goals.targets).toEqual([{id:goals.pending[0], eventKey:key}]);
    const world = buildWorld();
    const restore = installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, story.experiencePosition, life));
    try {
      const area = [...world.areas.values()].find(a => a.interactions.some(i => i.eventKey === key))!;
      const actor = area.interactions.find(i => i.eventKey === key)!;
      expect(resolveGoalLocations(world, area, [], goals)).toContainEqual({id:goals.pending[0], x:actor.x+(actor.w??1)/2, y:actor.y+(actor.h??1)/2});
    } finally {restore();}
  });
});

describe('first commute guidance', () => {
  it.each(JH_COURSES)('meets Aoi at the neighbor station and points to the actual actor in $id', course => {
    const life = new LifeState({rollSeed:15});
    life.apply([{kind:'flag', flag:jhEnrollmentFlag(course.id)}]);
    const key = 'story.hs.arrival.' + course.id + '.meet';
    const story = atStep(key, life, 1);
    const goals = storyMapGoals(story)!;
    expect(story.status().detail).toBe('隣町の駅前でアオイに話しかけよう');
    expect(story.status().detail).not.toContain('待ち合わせ');
    expect(goals.targets).toEqual([{id:goals.pending[0], eventKey:key}]);
    const world = buildWorld();
    const restore = installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, story.experiencePosition, life));
    try {
      const town = world.areas.get('town-neighbor')!;
      const actor = town.interactions.find(i => i.eventKey === key)!;
      expect(resolveGoalLocations(world, town, [], goals)).toContainEqual({id:goals.pending[0], x:actor.x+.5, y:actor.y+.5});
      const event = storyExperienceEvents(life).find(e => e.id === key)!;
      expect(event.speaker).toBe('アオイ');
      expect(event.intro?.join('')).not.toMatch(/同じクラス|はじめまして|初めまして/);
      expect(event.intro?.join('')).not.toContain('待っててくれてありがとう');
    } finally {restore();}
    const classroom = atStep('story.hs.arrival.' + course.id + '.classroom', life, 1);
    const arrival = storyMapGoals(classroom)!;
    expect(arrival.targets).toEqual([{id:arrival.pending[0], eventKey:'school.high.teacher'}]);
  });
});


describe('high school interaction guidance', () => {
  it.each([
    ['story.hs.club-sports', 'sports', 'school.high.club', 'ハル', '部活の友達', 'haru'],
    ['story.hs.club-culture', 'culture', 'school.high.friend', 'アオイ', 'クラスメイト', 'aoi'],
    ['story.hs.sns-profile', 'culture', 'school.high.friend', 'アオイ', 'クラスメイト', 'aoi'],
    ['story.hs.festival', 'culture', 'school.high.friend', 'アオイ', 'クラスメイト', 'aoi'],
    ['story.hs.study', 'culture', 'school.high.friend', 'アオイ', 'クラスメイト', 'aoi'],
    ['story.hs.career', 'culture', 'school.high.teacher', '担任', undefined, undefined],
  ] as const)('guides %s to its registered actor and preserves the save', (stepId, club, key, name, role, friend) => {
    const life = new LifeState({ rollSeed: 15 });
    const stage = STORY_EXPERIENCES.layout.stages[1];
    const index = stage.steps.findIndex(step => step.eventId === stepId);
    expect(index).toBeGreaterThanOrEqual(0);
    const saved = {
      ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const,
      stageIndex: 1, stepsDone: stage.steps.slice(0, index).map(step => step.eventId),
      choices: { 'story.jh.club': club },
    };
    const story = StoryDirector.resume(saved, new LifeEventDirector(storyExperienceEvents(life), life));
    expect(story.currentStep?.eventId).toBe(stepId);
    if (friend) {
      expect(story.status().detail).toContain(role);
      expect(story.status().detail).not.toContain(name);
      life.record(FRIEND_INTRODUCTIONS[friend].eventId, null);
    }
    const before = story.save();
    const lifeBefore = life.toJSON();
    expect(story.status().detail).toContain(name);
    const goals = storyMapGoals(story)!;
    expect(goals.targets).toEqual([{ id: 'high-school', eventKey: key }]);
    const world = buildWorld();
    installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, story.experiencePosition, life));
    const destination = story.currentStep!.trigger;
    if (destination.kind !== 'place') throw new Error('Expected a room goal');
    const classroom = world.areas.get(destination.place.areaIds[0])!;
    const actor = classroom.interactions.find(i => i.eventKey === key)!;
    expect(actor).toBeDefined();
    expect(resolveGoalLocations(world, classroom, [], goals)).toContainEqual({
      id: 'high-school', x: actor.x + (actor.w ?? 1) / 2, y: actor.y + (actor.h ?? 1) / 2,
    });
    expect(story.save()).toEqual(before);
    expect(life.toJSON()).toEqual(lifeBefore);
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(storyExperienceEvents(life), LifeState.from(lifeBefore)));
    expect(resumed.status()).toEqual(story.status());
    expect(storyMapGoals(resumed)).toEqual(goals);
  });
});

// 2026-12-08 のテストプレイ：受験の日は家から始め、時間が進んだことを見せる（#290）。
describe('examination day', () => {
  const host = (areaId: string) => {
    const warps: { areaId: string }[] = [], presentations: unknown[] = [];
    const port = {
      present: (clip: unknown) => { presentations.push(clip); return true; },
      say: () => true, warp: (to: { areaId: string }) => { warps.push(to); return true; }, areaId: () => areaId,
      setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0, itemCount: () => 0,
      notice: () => {}, deliverMail: () => {},
    };
    return { port, warps, presentations };
  };

  it('starts the examination day at home with a time card after the ticket is handed over at school', () => {
    const story = atStep(JH_ADMISSIONS.reception), h = host('school-classroom-3-1');
    story.attach(h.port as never);
    story.tick(0, true);
    expect(h.warps.map(to => to.areaId)).toEqual([story.homePoint.areaId]);
    expect(h.presentations).toEqual([{ kind: 'time', title: '数週間後', detail: '高校受験の日を迎えた。家からみなと高校へ向かおう' }]);
    story.tick(0, true);
    expect(h.warps).toHaveLength(1);
  });

  it('does not send the player home again when the save is resumed outside the junior high school', () => {
    const story = atStep(JH_ADMISSIONS.reception), h = host('town-neighbor');
    story.attach(h.port as never);
    story.tick(0, true);
    expect(h.warps).toEqual([]);
    expect(h.presentations).toEqual([]);
  });
});
