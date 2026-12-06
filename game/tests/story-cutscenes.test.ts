import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { cutsceneDurations, timedCutsceneFrame } from '../src/scenes/cutscene';
import { STORY_SHOT_MS, storyCutscene, type StoryCutsceneId } from '../src/scenes/library';
import { STORY_ADVANCE_GO, STORY_BEDROOM, STORY_BED_KEY } from '../src/story/config';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { JH_CLUB_ID, JH_CLUB_VISIT } from '../src/story/experience/jh-club';
import { WORK_FIRST_DAY_ID } from '../src/story/experience/work-followups';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, type StorySave } from '../src/story/state';

describe('story cutscenes', () => {
  it('uses deterministic scene-specific timing with three shots', () => {
    const ids: StoryCutsceneId[] = ['entrance-ceremony', 'class-lesson', 'high-school-lesson', 'university-lecture', 'vocational-lesson',
      'first-workday', 'soccer', 'basketball', 'drawing', 'music', 'junior-high-graduation', 'high-school-graduation', 'university-graduation', 'vocational-graduation'];
    for (const id of ids) {
      const scene = storyCutscene(id, DEFAULT_APPEARANCE);
      expect(scene.shots).toHaveLength(3);
      expect(new Set(scene.shots.map(shot => shot.caption)).size).toBe(3);
      expect(scene.shotMs).toBe(STORY_SHOT_MS);
      const durations = cutsceneDurations(scene);
      expect(durations.every(ms => ms >= 800 && ms <= 2500)).toBe(true);
      expect(timedCutsceneFrame(0, durations)).toEqual({ shot: 0, progress: 0 });
      expect(timedCutsceneFrame(durations[0] + durations[1] / 2, durations)).toEqual({ shot: 1, progress: 0.5 });
      expect(scene.shots[timedCutsceneFrame(durations.reduce((a,b) => a+b, 0), durations).shot]).toBeUndefined();
    }
  });

  it('keeps fast sports sequences shorter than formal ceremonies', () => {
    const total = (id: StoryCutsceneId) => cutsceneDurations(storyCutscene(id, DEFAULT_APPEARANCE)).reduce((a,b) => a+b, 0);
    expect(total('soccer')).toBeLessThan(4000);
    expect(total('basketball')).toBeLessThan(4000);
    expect(total('university-graduation')).toBeGreaterThan(total('soccer'));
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

  function attach(save: StorySave, areaId: string, play: boolean) {
    const events = new LifeEventDirector(STORY_EVENTS);
    const story = StoryDirector.resume(save, events);
    const presentations: StoryPresentation[] = [];
    const spoken: string[] = [];
    story.attach({
      present: clip => { presentations.push(clip); return play; },
      say: (_speaker, lines) => { spoken.push(...lines); return true; },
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
    expect(story.save().stageIndex).toBe(stageIndex + 1);
    expect(story.phase).toBe('stage');
    expect(presentations).toHaveLength(scene ? 1 : 0);
  });

  it('opens the lesson on the club day, then resumes at the unconfirmed club event', () => {
    const areaId = 'school-classroom-interior';
    const save: StorySave = { ...newStoryState(), phase: 'stage', schoolOnboarding: true, classConfirmed: true,
      clubDayReady: true, stepsDone: ['story.jh.entrance'] };
    const first = attach(save, areaId, true);
    const talk = { type: 'interact', eventKey: 'school.teacher', areaId, interactionId: 'school-teacher' } as const;
    expect(first.story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(first.presentations).toEqual([{ kind: 'cutscene', scene: 'class-lesson' }]);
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

  it('plays the high-school lesson from the optional study interaction', () => {
    const areaId = 'high-school-interior';
    const { events, story, presentations } = attach({ ...newStoryState(), phase: 'stage', stageIndex: 1 }, areaId, true);
    const talk = { type: 'interact', eventKey: 'school.high.teacher', areaId, interactionId: 'high-school-teacher' } as const;
    expect(story.onMapEvent(talk)?.lines.length).toBeGreaterThan(0);
    expect(events.pending?.event.id).toBe('story.optional.hs.study');
    expect(presentations).toEqual([{ kind: 'cutscene', scene: 'high-school-lesson' }]);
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
