import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { cutsceneFrame } from '../src/scenes/cutscene';
import { STORY_SHOT_MS, storyCutscene, type StoryCutsceneId } from '../src/scenes/library';
import { STORY_ADVANCE_GO, STORY_BEDROOM, STORY_BED_KEY, STORY_STAGES } from '../src/story/config';
import { StoryDirector, stageTimeSkip, type StoryPresentation } from '../src/story/director';
import { JH_CLUB_ID, JH_CLUB_VISIT } from '../src/story/experience/jh-club';
import { HS_CONSULTATION_ID, HS_STUDY_ID } from '../src/story/experience/hs-career-scenes';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { WORK_FIRST_DAY_ID } from '../src/story/experience/work-followups';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { storyMapGoals } from '../src/story/map-goals';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { UNIV_DAILY } from '../src/story/experience/univ-daily';

describe('story cutscenes', () => {
  it('uses the same deterministic three-shot timeline for story scenes and club trials', () => {
    const ids: StoryCutsceneId[] = ['entrance-ceremony', 'class-lesson', 'high-school-lesson', 'university-lecture', 'vocational-lesson',
      'first-workday', 'soccer', 'basketball', 'drawing', 'music',
      'high-school-badminton', 'high-school-table-tennis', 'high-school-photography', 'high-school-light-music',
      'junior-high-graduation', 'high-school-graduation', 'university-graduation', 'vocational-graduation'];
    for (const id of ids) {
      const scene = storyCutscene(id, DEFAULT_APPEARANCE);
      expect(scene.shots).toHaveLength(3);
      expect(scene.size).toEqual({ width: 256, height: 160 });
      expect(new Set(scene.shots.map(shot => shot.caption)).size).toBe(3);
      expect(scene.shotMs).toBe(STORY_SHOT_MS);
      expect(cutsceneFrame(0, scene.shotMs)).toEqual({ shot: 0, progress: 0 });
      expect(cutsceneFrame(scene.shotMs * 1.5, scene.shotMs)).toEqual({ shot: 1, progress: 0.5 });
      expect(scene.shots[cutsceneFrame(scene.shotMs * 3, scene.shotMs).shot]).toBeUndefined();
    }
  });

  it('names Haru in sports scenes and Aoi in cultural scenes', () => {
    for (const [id, expected, other] of [
      ['soccer', 'ハル', 'アオイ'], ['basketball', 'ハル', 'アオイ'],
      ['drawing', 'アオイ', 'ハル'], ['music', 'アオイ', 'ハル'],
    ] as const) {
      const text = storyCutscene(id, DEFAULT_APPEARANCE, 'junior-high').shots.map(shot => shot.caption).join('');
      expect(text).toContain(expected);
      expect(text).not.toContain(other);
    }
  });

  function attach(save: StorySave, areaId: string, play: boolean, seats = false) {
    const life = new LifeState();
    const events = new LifeEventDirector(save.stepLayout === EXPERIENCE_STEP_LAYOUT ? storyExperienceEvents(life) : STORY_EVENTS, life);
    const story = StoryDirector.resume(save, events);
    const presentations: StoryPresentation[] = [];
    const spoken: string[] = [];
    story.attach({
      experienceAssets: new PlayerAssets(),
      present: clip => { presentations.push(clip); return play; },
      say: (_speaker, lines) => { spoken.push(...lines); return true; },
      hasMapInteraction: () => seats,
      warp: () => false, areaId: () => areaId, setPhoneOwned: () => {}, changeMoney: () => true,
      addItem: () => true, money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
    });
    return { events, story, presentations, spoken };
  }

  it.each([
    [0, 'university', 'junior-high-graduation'],
    [1, 'university', 'high-school-graduation'],
    [1, 'employment', 'high-school-graduation'],
    [2, 'university', 'university-graduation'],
    [2, 'vocational', 'vocational-graduation'],
    [2, 'employment', null],
    [3, 'employment', null],
  ] as const)('advances stage %s on the %s route with the correct graduation', (stageIndex, route, scene) => {
    const life = new LifeState();
    life.apply([{ kind: 'flag', flag: `hs.route.${route}`, value: true }]);
    const events = new LifeEventDirector(storyExperienceEvents(life), life);
    const save = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'milestone' as const, stageIndex };
    const story = StoryDirector.resume(save, events);
    const presentations: StoryPresentation[] = [];
    let blocked = false;
    story.attach({
      present: clip => { presentations.push(clip); blocked = true; return true; },
      say: () => { blocked = true; return true; },
      warp: () => true, areaId: () => STORY_BEDROOM.areaId, setPhoneOwned: () => {}, changeMoney: () => true,
      addItem: () => true, money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
    });
    const interact = () => story.onMapEvent({ type: 'interact', eventKey: STORY_BED_KEY,
      areaId: STORY_BEDROOM.areaId, interactionId: 'bed' });
    interact();
    story.onLifeOutcome(events.choose('stay')!);
    story.tick(0, true);
    expect(presentations).toEqual([]);
    expect(story.phase).toBe('milestone');
    interact();
    story.onLifeOutcome(events.choose(STORY_ADVANCE_GO)!);
    story.tick(0, true);
    expect(presentations).toEqual(scene ? [{ kind: 'cutscene', scene }] : []);
    expect(story.save().stageIndex).toBe(stageIndex);
    story.tick(0, !blocked);
    expect(story.save().stageIndex).toBe(stageIndex);
    // Skipping or completing the movie leaves the ordinary milestone dialogue intact.
    blocked = false;
    story.tick(0, true);
    if (scene) {
      expect(story.save().stageIndex).toBe(stageIndex);
      blocked = false;
      story.tick(0, true);
    }
    // 年代が変わるときは、卒業などのあと時間の札を出してから次の年代を始める（#290）。
    const timeSkip = stageTimeSkip(STORY_STAGES[stageIndex].id, route);
    if (timeSkip) {
      expect(presentations.at(-1)).toMatchObject({ kind: 'time', ...timeSkip });
      expect(story.save().stageIndex).toBe(stageIndex);
      blocked = false;
      story.tick(0, true);
    }
    expect(story.save().stageIndex).toBe(stageIndex + 1);
    expect(story.phase).toBe('stage');
    expect(presentations).toHaveLength((scene ? 1 : 0) + (timeSkip ? 1 : 0));
  });

  it('opens the club event without an unrelated lesson movie, then resumes the unconfirmed choice', () => {
    const areaId = 'school-classroom-interior';
    const save: StorySave = { ...newStoryState(), phase: 'stage', schoolOnboarding: true, classConfirmed: true,
      clubDayReady: true, clubLessonDone: true, stepsDone: ['story.jh.entrance'] };
    const first = attach(save, areaId, true);
    const talk = { type: 'interact', eventKey: 'school.teacher', areaId, interactionId: 'school-teacher' } as const;
    expect(first.story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(first.presentations).toEqual([]);
    expect(first.events.pending?.event.id).toBe(JH_CLUB_ID);
    expect(first.story.save()).toEqual(save);
    expect(attach(first.story.save(), areaId, false).story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
  });

  it('preserves the first-day dialogue and outcome when its presentation is unavailable', () => {
    const { events, story, presentations, spoken } = attach({ ...newStoryState(), phase: 'stage', stageIndex: 3 },
      'office-interior', false);
    story.tick(0, true);
    expect(presentations).toEqual([{ kind: 'cutscene', scene: 'first-workday' }]);
    expect(spoken.length).toBeGreaterThan(0);
    expect(events.pending?.event.id).toBe(WORK_FIRST_DAY_ID);
    story.onLifeOutcome(events.choose('ask')!);
    expect(story.save().stepsDone).toContain(WORK_FIRST_DAY_ID);
    expect(story.save().choices[WORK_FIRST_DAY_ID]).toBe('ask');
    const resumed = attach(story.save(), 'office-interior', true);
    resumed.story.tick(0, true);
    expect(resumed.presentations).toEqual([]);
  });

  function highSchoolSaveAt(eventId: string): StorySave {
    const steps = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'high-school')!.steps;
    const index = steps.findIndex(step => step.eventId === eventId);
    expect(index).toBeGreaterThanOrEqual(0);
    return { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 1,
      stepsDone: steps.slice(0, index).map(step => step.eventId) };
  }

  it.each([true, false])('keeps the required high-school lesson choice when movie playback is %s', play => {
    const areaId = 'high-school-interior';
    const { events, story, presentations } = attach(highSchoolSaveAt(HS_SCHOOL_LIFE.lesson), areaId, play);
    const talk = { type: 'interact', eventKey: 'school.high.teacher', areaId, interactionId: 'high-school-teacher' } as const;
    const before = events.state.toJSON();
    expect(story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(events.pending?.event.id).toBe(HS_SCHOOL_LIFE.lesson);
    expect(presentations).toEqual([]);
    expect(events.state.toJSON()).toEqual(before);
    story.onLifeOutcome(events.choose('solve')!);
    expect(story.save().stepsDone).toContain(HS_SCHOOL_LIFE.lesson);
    expect(story.save().choices[HS_SCHOOL_LIFE.lesson]).toBe('solve');
    expect(story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(events.pending?.event.id).toBe(HS_SCHOOL_LIFE.activity);
    expect(presentations).toEqual([]);
  });

  function saveAt(stageId: string, eventId: string): StorySave {
    const stages = STORY_EXPERIENCES.layout.stages;
    const steps = stages.find(stage => stage.id === stageId)!.steps;
    const index = steps.findIndex(step => step.eventId === eventId);
    expect(index).toBeGreaterThanOrEqual(0);
    return { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage',
      stageIndex: stages.findIndex(stage => stage.id === stageId), stepsDone: steps.slice(0, index).map(step => step.eventId) };
  }

  it('does not repeat the lesson film for the second-year presentation prep or the first university class', () => {
    const jh = attach(saveAt('junior-high', JH_ADMISSIONS.schoolLife), 'school-classroom-interior', true, true);
    jh.story.tick(0, true);
    const teacher = { type: 'interact', eventKey: 'school.teacher', areaId: 'school-classroom-interior', interactionId: 'school-teacher' } as const;
    expect(jh.story.onMapEvent(teacher)?.lines.length).toBeGreaterThan(0);
    expect(jh.events.pending?.event.id).toBe(JH_ADMISSIONS.schoolLife);
    expect(jh.presentations.filter(item => item.kind === 'cutscene')).toEqual([]);
    const univ = attach(saveAt('university', UNIV_DAILY.entrance), 'university-interior', true, true);
    univ.story.tick(0, true);
    expect(univ.events.pending?.event.id).toBe(UNIV_DAILY.entrance);
    expect(univ.presentations.filter(item => item.kind === 'cutscene')).toEqual([]);
  });

  it('plays the high-school lesson film only after sitting at the own seat, once, and keeps old saves moving', () => {
    const areaId = 'high-school-interior';
    const { events, story, presentations } = attach(highSchoolSaveAt(HS_SCHOOL_LIFE.lesson), areaId, true, true);
    const talk = { type: 'interact', eventKey: 'school.high.teacher', areaId, interactionId: 'high-school-teacher' } as const;
    const seat = { type: 'interact', eventKey: 'school.high.classroom.seat', areaId, interactionId: 'own-seat' } as const;
    expect(story.awaitingHighSchoolLesson).toBe(true);
    expect(story.status().detail).toContain('席に座って');
    expect(storyMapGoals(story)?.targets).toMatchObject([{ eventKey: 'school.high.classroom.seat' }]);
    story.tick(0, true);
    expect(presentations.filter(item => item.kind === 'cutscene')).toEqual([]);
    // Talking to the teacher first neither starts the lesson nor plays the film.
    expect(story.onMapEvent(talk)?.lines.join()).toContain('席に座って');
    expect(events.pending).toBeNull();
    expect(story.onMapEvent(seat)?.seat).toBe(true);
    expect(story.save().highSchoolLessonSeated).toBe(true);
    story.tick(0, true);
    expect(presentations.filter(item => item.kind === 'cutscene')).toEqual([{ kind: 'cutscene', scene: 'high-school-lesson' }]);
    expect(story.awaitingHighSchoolLesson).toBe(false);
    expect(story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(events.pending?.event.id).toBe(HS_SCHOOL_LIFE.lesson);
    // Reloading after the film neither replays it nor blocks the lesson.
    const reloaded = attach(parseStorySave(story.save())!, areaId, true, true);
    expect(reloaded.story.awaitingHighSchoolLesson).toBe(false);
    reloaded.story.tick(0, true);
    expect(reloaded.presentations).toEqual([]);
    // A save from before this flag, taken mid-step, can still be started by sitting down.
    const legacy = attach(highSchoolSaveAt(HS_SCHOOL_LIFE.lesson), areaId, true, true);
    expect(legacy.story.onMapEvent(seat)?.seat).toBe(true);
    expect(legacy.story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(legacy.events.pending?.event.id).toBe(HS_SCHOOL_LIFE.lesson);
  });

  it.each([
    ['badminton', HS_SCHOOL_LIFE.badminton, 'high-school-badminton', 'high-school-gym-interior', 'school.high.club', 'ハル'],
    ['table-tennis', HS_SCHOOL_LIFE.tableTennis, 'high-school-table-tennis', 'high-school-gym-interior', 'school.high.club', 'ハル'],
    ['photography', HS_SCHOOL_LIFE.photography, 'high-school-photography', 'high-school-activities-interior', 'school.high.friend', 'アオイ'],
    ['light-music', HS_SCHOOL_LIFE.lightMusic, 'high-school-light-music', 'high-school-music-interior', 'school.high.friend', 'アオイ'],
  ] as const)('plays the selected %s club recap only after its playable event is committed', (choice, eventId, scene, areaId, eventKey, companion) => {
    const save = { ...highSchoolSaveAt(eventId), choices: { [HS_SCHOOL_LIFE.activity]: choice } };
    const { events, story, presentations } = attach(save, areaId, true);
    expect(story.currentStep?.eventId).toBe(eventId);
    expect(story.onMapEvent({ type: 'interact', eventKey, areaId, interactionId: 'club-companion' })?.lines.length).toBeGreaterThan(0);
    expect(presentations).toEqual([]);
    expect(events.pending?.event.id).toBe(eventId);
    const clip = storyCutscene(scene, DEFAULT_APPEARANCE, 'high-school');
    expect(clip.shots.map(shot => shot.caption).join('')).toContain(companion);
    const outcome = events.choose(events.pending!.event.choices![0].id);
    expect(outcome).not.toBeNull();
    story.onLifeOutcome(outcome!);
    expect(story.save().stepsDone).toContain(eventId);
    expect(presentations).toEqual([]);
    story.tick(0, true);
    expect(presentations).toEqual([]);
    story.tick(0, true);
    expect(presentations).toEqual([{ kind: 'cutscene', scene }]);
    const resumed = attach(story.save(), areaId, true);
    resumed.story.tick(0, true);
    expect(resumed.presentations.some(presentation => presentation.kind === 'cutscene' && presentation.scene === scene)).toBe(false);
  });

  it('opens the optional career consultation without replaying the lesson movie', () => {
    const areaId = 'high-school-career-interior';
    const { events, story, presentations } = attach(highSchoolSaveAt(HS_STUDY_ID), areaId, true);
    const talk = { type: 'interact', eventKey: 'school.high.teacher', areaId, interactionId: 'high-school-teacher' } as const;
    expect(story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(events.pending?.event.id).toBe(HS_CONSULTATION_ID);
    expect(presentations).toEqual([]);
    story.onLifeOutcome(events.choose('compare-routines')!);
    expect(story.currentStep?.eventId).toBe(HS_STUDY_ID);
    expect(story.save().stepsDone).not.toContain(HS_STUDY_ID);
  });
});

it.each([
  ['sports', 'fitness'],
  ['culture', 'creativity'],
  ['soccer', 'fitness'],
  ['basketball', 'fitness'],
  ['drawing', 'creativity'],
  ['music', 'creativity'],
  ['none', null],
] as const)('applies %s club effects on submission and restores them once', (choice, ability) => {
  const person = ability === 'fitness' ? 'town.park.friend' : 'school.junior-high.classmate';
  const other = person === 'town.park.friend' ? 'school.junior-high.classmate' : 'town.park.friend';
  const origin = { areaId: 'school-classroom-interior' };
  const events = new LifeEventDirector([JH_CLUB_VISIT]);
  const before = events.state.toJSON();
  expect(events.begin(JH_CLUB_ID, origin)).toBeTruthy();
  expect(events.state.toJSON()).toEqual(before);
  expect(events.choose(choice)?.choice.id).toBe(choice);
  expect(events.choose(choice)).toBeNull();
  const saved = events.state.toJSON();
  const resumed = LifeState.from(saved);
  if (ability) {
    expect(resumed.ability(ability)).toBeGreaterThan(LifeState.from(before).ability(ability));
    expect(resumed.relationship(person).points).toBeGreaterThan(0);
  } else expect(resumed.relationship(person).points).toBe(0);
  expect(resumed.relationship(other).points).toBe(LifeState.from(before).relationship(other).points);
  expect(resumed.history).toHaveLength(1);
  expect(resumed.history[0].choiceId).toBe(choice);
});
