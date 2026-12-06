import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { JH_ADMISSIONS, jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { SCHOOL_ENTRANCES } from '../src/story/experience/school-entrance';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';

function setup(saved: StorySave, gymAvailable = true, state = new LifeState()) {
  const life = new LifeEventDirector(saved.stepLayout ? storyExperienceEvents(state) : STORY_EVENTS, state);
  const story = StoryDirector.resume(saved, life);
  let area = 'school-corridor-1f';
  const spoken: string[] = [];
  const presented: StoryPresentation[] = [];
  story.attach({
    say: (speaker, lines) => { spoken.push(speaker, ...lines); return true; },
    present: presentation => { presented.push(presentation); return true; },
    areaId: () => area,
    hasMapInteraction: (areaId, eventKey, kind) => kind === 'npc'
      ? areaId === 'high-school-interior' && eventKey === 'school.high.friend'
      : gymAvailable && Object.values(SCHOOL_ENTRANCES).some(gym => gym.gym === areaId && gym.seat === eventKey),
    warp: () => true, setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true,
    money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
  });
  return {
    story, life, spoken, presented,
    walk: (areaId: string) => { area = areaId; story.tick(0, true); },
    interact: (areaId: string, eventKey: string) => story.onMapEvent({ type: 'interact', areaId, eventKey, interactionId: eventKey }),
  };
}

describe('school entrance ceremonies', () => {
  it('requires the junior-high class list and homeroom before taking the gym seat, including after reload', () => {
    const id = 'story.jh.entrance';
    const { classroom, gym, seat } = SCHOOL_ENTRANCES[id];
    const t = setup({ ...newStoryState(), phase: 'stage', schoolOnboarding: true });
    expect(storyMapGoals(t.story)?.targets).toMatchObject([{ eventKey: 'school.class-list' }]);
    t.walk(classroom);
    expect(t.spoken).toEqual([]);
    expect(t.interact(gym, seat)).toBeUndefined();

    t.interact('school-corridor-1f', 'school.class-list');
    expect(storyMapGoals(t.story)?.targets).toMatchObject([{ areaIds: [classroom] }]);
    t.walk(classroom);
    expect(t.spoken).toEqual(['担任の先生', ...SCHOOL_ENTRANCES[id].homeroom]);
    expect(storyMapGoals(t.story)?.targets).toMatchObject([{ eventKey: seat }]);
    expect(t.story.stepsDone).not.toContain(id);

    const resumed = setup(parseStorySave(t.story.save())!);
    resumed.walk(classroom);
    expect(resumed.spoken).toEqual([]);
    expect(resumed.interact(classroom, seat)).toBeUndefined();
    resumed.walk(gym);
    expect(resumed.story.stepsDone).not.toContain(id);
    expect(resumed.interact(gym, seat)?.lines[0]).toContain('席に座った');
    resumed.story.tick(0, true);
    expect(resumed.spoken).toEqual(['校長先生', ...SCHOOL_ENTRANCES[id].address]);
    expect(resumed.story.stepsDone).not.toContain(id);
    expect(resumed.story.status().detail).toBe('入学式に出席中');
    resumed.story.tick(0, true);
    resumed.story.tick(0, true);
    expect(resumed.story.stepsDone).toEqual([id]);
    expect(resumed.story.awaitingClubDay).toBe(true);
    expect(resumed.interact(gym, seat)).toBeUndefined();
    resumed.story.tick(0, true);
    expect(resumed.presented).toEqual([]);
    resumed.interact('home-family-2f', 'home.bed');
    resumed.story.tick(0, true);
    expect(resumed.presented).toEqual([{ kind: 'time', title: '入学式の翌朝' }]);
  });

  it('keeps the classroom ceremony on maps with no gym seat', () => {
    const t = setup({ ...newStoryState(), phase: 'stage' }, false);
    t.walk('school-classroom-interior');
    expect(t.spoken[0]).toBe('校長先生');
    expect(t.story.stepsDone).toEqual(['story.jh.entrance']);
  });

  it('adds the high-school ceremony after the first commute and skips it for saves already past that point', () => {
    const state = new LifeState();
    state.apply([{ kind: 'flag', flag: jhEnrollmentFlag('academic') }]);
    const saved: StorySave = {
      ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 1,
      stepsDone: ['story.hs.arrival.academic.meet', 'story.hs.arrival.academic.classroom'],
    };
    const t = setup(saved, true, state);
    t.walk('high-school-interior');
    expect(t.story.currentStep?.eventId).toBe('story.hs.entrance');
    expect(t.spoken[0]).toBe('担任の先生');
    t.walk('high-school-gym-interior');
    expect(t.interact('high-school-gym-interior', 'school.high.gym.seat')?.lines[0]).toContain('席に座った');
    for (let i = 0; i < 3; i++) t.story.tick(0, true);
    expect(t.story.stepsDone).toContain('story.hs.entrance');

    const previous = setup({ ...saved, stepsDone: [...saved.stepsDone, 'story.hs.sns-profile'] }, true, state);
    expect(previous.story.currentStep?.eventId).not.toBe('story.hs.entrance');
    const noGym = setup(saved, false, state);
    expect(noGym.story.currentStep?.eventId).not.toBe('story.hs.entrance');
  });

  it('keeps ordinary classroom chatter out of the active exam room', () => {
    const { layout } = STORY_EXPERIENCES;
    const saved = newStoryState(EXPERIENCE_STEP_LAYOUT, layout);
    const steps = layout.stages[0].steps.map(step => step.eventId);
    const waiting = steps.slice(0, steps.indexOf(JH_ADMISSIONS.exam));
    const t = setup({ ...saved, phase: 'stage', stepsDone: waiting });
    expect(t.story.currentStep?.eventId).toBe(JH_ADMISSIONS.exam);
    expect(t.interact('high-school-interior', 'school.high.friend')?.lines.join()).toContain('静かにお待ちください');
    expect(t.interact('school-classroom-interior', 'school.high.friend')).toBeUndefined();
    const after = setup({ ...saved, phase: 'stage', stepsDone: [...waiting, JH_ADMISSIONS.exam] });
    expect(after.interact('high-school-interior', 'school.high.friend')).toBeUndefined();
  });
});
