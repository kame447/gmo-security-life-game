import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { JH_CLUB_ID } from '../src/story/experience/jh-club';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';
import { buildAreaMap } from '../src/minimap/model';
import { resolveGoalLocations } from '../src/minimap/targets';

function at(id: string, stageIndex: number, progress: Partial<StorySave> = {}) {
  const stage = STORY_EXPERIENCES.layout.stages[stageIndex];
  const index = stage.steps.findIndex(step => step.eventId === id);
  expect(index).toBeGreaterThanOrEqual(0);
  const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const,
    stageIndex, stepsDone: stage.steps.slice(0, index).map(step => step.eventId), ...progress };
  return resume(saved);
}

function resume(saved: StorySave) {
  const life = new LifeState();
  const events = new LifeEventDirector(storyExperienceEvents(life), life);
  return { story: StoryDirector.resume(saved, events), life, events };
}

const afterLesson = { schoolOnboarding: true, classConfirmed: true, clubDayReady: true, clubLessonDone: true } as const;
const world = buildWorld();

function points(story: StoryDirector, life: LifeState, areaId: string) {
  const area = world.areas.get(areaId)!;
  return resolveGoalLocations(world, area, buildAreaMap(area, world.facilities.values()).markers, storyMapGoals(story, life));
}

describe('club selection map guidance', () => {
  it('keeps the bed and seat goals before the junior-high lesson', () => {
    for (const [progress, key] of [
      [{ schoolOnboarding: true, classConfirmed: true }, 'home.bed'],
      [{ schoolOnboarding: true, classConfirmed: true, clubDayReady: true }, 'school.classroom.seat'],
    ] as const) {
      const { story, life } = at(JH_CLUB_ID, 0, progress);
      expect(story.currentStep?.eventId).toBe(JH_CLUB_ID);
      expect(storyMapGoals(story, life)?.targets?.[0]).toMatchObject({ eventKey: key });
    }
  });

  it('guides to the actual junior-high teacher after the lesson, including after reload', () => {
    const { story, life } = at(JH_CLUB_ID, 0, afterLesson);
    expect(story.currentStep?.eventId).toBe(JH_CLUB_ID);
    const saved = story.save();
    const room = world.areas.get('school-classroom-interior')!;
    const teacher = room.interactions.find(actor => actor.eventKey === 'school.teacher')!;
    const goal = { id: 'school', eventKey: 'school.teacher' };
    expect(storyMapGoals(story, life)?.targets).toEqual([goal]);
    expect(points(story, life, room.def.id)).toEqual([{ id: 'school', x: teacher.x + .5, y: teacher.y + .5 }]);
    expect(points(story, life, 'school-corridor-1f')).toHaveLength(1);
    const reloaded = resume(parseStorySave(saved, STORY_EXPERIENCES.layout)!);
    expect(storyMapGoals(reloaded.story, reloaded.life)?.targets).toEqual([goal]);
    expect(story.save()).toEqual(saved);
  });

  it('removes the junior-high club goal when the player chooses no club', () => {
    const { story, life, events } = at(JH_CLUB_ID, 0, afterLesson);
    const areaId = 'school-classroom-interior';
    story.attach({ areaId: () => areaId, say: () => true, warp: () => true, setPhoneOwned: () => {},
      changeMoney: () => true, addItem: () => true, money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    story.onMapEvent({ type: 'interact', areaId, eventKey: 'school.teacher', interactionId: 'school-teacher' });
    expect(events.pending?.event.id).toBe(JH_CLUB_ID);
    story.onLifeOutcome(events.choose('none')!);
    expect(story.currentStep?.eventId).not.toBe(JH_CLUB_ID);
    expect(storyMapGoals(story, life)?.targets).not.toEqual([{ id: 'school', eventKey: 'school.teacher' }]);
  });

  it('preserves the high-school activity choice teacher target', () => {
    const { story, life } = at(HS_SCHOOL_LIFE.activity, 1, { choices: { [JH_CLUB_ID]: 'none' } });
    expect(story.currentStep?.eventId).toBe(HS_SCHOOL_LIFE.activity);
    expect(storyMapGoals(story, life)?.targets).toEqual([{ id: 'high-school', eventKey: 'school.high.teacher' }]);
    expect(points(story, life, 'high-school-interior')).toHaveLength(1);
  });
});
