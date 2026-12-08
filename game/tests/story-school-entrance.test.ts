import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { JH_ADMISSIONS, JH_COURSES, jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { SCHOOL_ENTRANCES } from '../src/story/experience/school-entrance';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { PlayerAssets } from '../src/state/assets';

function setup(saved: StorySave, gymAvailable = true, state = new LifeState(), classroomSeat = false, supportsSchool = true) {
  const life = new LifeEventDirector(saved.stepLayout ? storyExperienceEvents(state) : STORY_EVENTS, state);
  const story = StoryDirector.resume(saved, life);
  let area = 'school-corridor-1f';
  const spoken: string[] = [];
  const presented: StoryPresentation[] = [];
  story.attach({
    say: (speaker, lines) => { spoken.push(speaker, ...lines); return true; },
    present: presentation => {
      if (presentation.kind === 'school' && !supportsSchool) return false;
      presented.push(presentation);
      // The world animation finishes before the next exploring tick.
      if (presentation.kind === 'school' && presentation.phase === 'to-gym') area = SCHOOL_ENTRANCES[presentation.school].gym;
      return true;
    },
    areaId: () => area,
    experienceAssets: new PlayerAssets(),
    hasMapInteraction: (areaId, eventKey, kind) => kind === 'npc'
      ? areaId === 'high-school-interior' && eventKey === 'school.high.friend'
      : Object.values(SCHOOL_ENTRANCES).some(school =>
        (gymAvailable && school.gym === areaId && school.seat === eventKey) ||
        (classroomSeat && school.classroom === areaId && school.classroomSeat === eventKey)),
    warp: spawn => { area = spawn.areaId; return true; }, setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true,
    money: () => 0, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
  });
  return {
    story, life, spoken, presented,
    walk: (areaId: string) => { area = areaId; story.tick(0, true); },
    interact: (areaId: string, eventKey: string) => story.onMapEvent({ type: 'interact', areaId, eventKey, interactionId: eventKey }),
  };
}

function advanceUntil(t: ReturnType<typeof setup>, done: () => boolean): void {
  for (let i = 0; i < 24 && !done(); i++) t.story.tick(0, true);
  expect(done()).toBe(true);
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
    t.walk('high-school-corridor-1f');
    expect(t.story.currentStep?.eventId).toBe('story.hs.entrance');
    advanceUntil(t, () => t.story.save().entranceCeremony === 'story.hs.entrance');
    expect(t.spoken[0]).toBe('森先生');
    expect(t.presented).toEqual([{ kind: 'cutscene', scene: 'entrance-ceremony' }]);
    expect(t.interact('high-school-interior', 'school.high.friend')?.speaker).toBe('アオイ');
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

  it.each(['story.jh.entrance'] as const)('lets the player finish %s with classmates after the ceremony, including after reload', id => {
    const school = SCHOOL_ENTRANCES[id];
    const middle = id === 'story.jh.entrance';
    const t = setup({ ...newStoryState(), phase: 'stage', stageIndex: middle ? 0 : 1, schoolOnboarding: true }, true, new LifeState(), true);
    expect(storyMapGoals(t.story)?.targets).toMatchObject([{ eventKey: school.classList }]);
    t.walk(school.classroom);
    expect(t.spoken).toEqual([]);
    expect(t.interact(school.classroom, school.classroomSeat)?.lines[0]).toContain('クラス案内');
    t.interact(`${school.facilityId}-corridor-1f`, school.classList);
    expect(t.interact(school.classroom, school.classroomSeat)?.lines[0]).toContain('自分の席');
    advanceUntil(t, () => t.story.save().entranceCeremony === id);
    expect(t.spoken).toContain('担任の先生');
    expect(t.spoken).toContain('校長先生');
    expect(t.presented).toEqual([
      { kind: 'school', school: id, phase: 'teacher-entry' },
      { kind: 'school', school: id, phase: 'to-gym' },
    ]);
    expect(t.story.stepsDone).not.toContain(id);
    expect(storyMapGoals(t.story)?.targets).toMatchObject([{ eventKey: school.classmate }]);
    const resumed = setup(parseStorySave(t.story.save())!, true, new LifeState(), true);
    expect(resumed.interact(school.gym, school.seat)).toBeUndefined();
    expect(resumed.interact(school.classroom, school.classmate)?.speaker).toBe('アオイ');
    expect(resumed.story.stepsDone).toContain(id);
    expect(resumed.story.awaitingClubDay).toBe(middle);
    expect(resumed.presented).toEqual([]);
    if (middle) {
      expect(storyMapGoals(resumed.story)?.targets).toMatchObject([{ eventKey: 'home.bed' }]);
      expect(resumed.story.save().clubDayReady).toBeUndefined();
      expect(resumed.interact(school.classroom, 'school.teacher')?.lines.join()).toContain('解散');
      expect(resumed.life.pending).toBeNull();
      resumed.walk(school.classroom);
      resumed.story.tick(1000, true);
      expect(resumed.presented).toEqual([]);
      const next = setup(parseStorySave(resumed.story.save())!, true, new LifeState(), true);
      expect(next.story.awaitingClubDay).toBe(true);
      next.interact('home-family-2f', 'home.bed');
      next.story.tick(0, true);
      expect(next.presented).toEqual([{ kind: 'time', title: '入学式の翌朝' }]);
      next.story.tick(0, true);
      next.walk(school.classroom);
      expect(next.story.awaitingClubLesson).toBe(true);
      expect(storyMapGoals(next.story)?.targets).toMatchObject([{ eventKey: school.classroomSeat }]);
      expect(next.story.status().detail).toContain('自分の席に座ろう');
      // The homeroom teacher cannot be used to skip the morning lesson.
      expect(next.interact(school.classroom, 'school.teacher')?.lines.join()).toContain('席に座って');
      expect(next.life.pending).toBeNull();
      next.story.tick(1, true);
      expect(next.life.pending).toBeNull();
      expect(next.interact(school.classroom, school.classroomSeat)?.seat).toBe(true);
      expect(next.story.save().clubLessonDone).toBe(true);
      next.story.tick(0, true);
      next.story.tick(0, true);
      // Film, then the time card; the club announcement follows automatically, once, without another seat or talk.
      expect(next.presented.slice(1)).toEqual([{ kind: 'cutscene', scene: 'class-lesson' }, { kind: 'time', title: '放課後',
        detail: expect.any(String) }]);
      next.story.tick(0, true);
      expect(next.life.pending?.event.id).toBe('story.jh.club');
      expect(next.spoken.join()).toContain('みなさん、今日から部活動の体験が始まります');
      expect(next.spoken.join()).not.toContain('今日の授業はここまで');
      const spokenCount = next.spoken.length;
      next.story.tick(0, true);
      next.story.tick(0, true);
      expect(next.spoken).toHaveLength(spokenCount);
      // After a reload at the afternoon the announcement restarts by itself in the classroom, and the lesson never replays.
      const reloaded = setup(parseStorySave(next.story.save())!, true, new LifeState(), true);
      reloaded.walk(school.classroom);
      reloaded.story.tick(0, true);
      expect(reloaded.life.pending?.event.id).toBe('story.jh.club');
      expect(reloaded.presented.filter(item => item.kind === 'cutscene')).toEqual([]);
    }
  });

  it.each(JH_COURSES)('shows a short movie then $name homeroom and classmate greeting', course => {
    const state = new LifeState();
    state.apply([{ kind: 'flag', flag: jhEnrollmentFlag(course.id) }]);
    const t = setup({
      ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage', stageIndex: 1,
      stepsDone: [`story.hs.arrival.${course.id}.meet`],
    }, true, state, true);
    const id = 'story.hs.entrance';
    const school = SCHOOL_ENTRANCES[id];
    expect(t.story.schoolClassListTarget).toBeUndefined();
    expect(t.story.schoolEntranceTarget).toMatchObject({ areaIds: ['high-school-corridor-1f', school.classroom] });
    t.walk('town-neighbor');
    expect(t.presented).toEqual([]);
    t.walk('high-school-corridor-1f');
    advanceUntil(t, () => t.presented.length === 1);
    expect(t.presented).toEqual([{ kind: 'cutscene', scene: 'entrance-ceremony' }]);
    expect(t.spoken).toEqual([]);
    expect(t.story.save().entranceSequence?.phase).toBe('high-school-movie');
    for (let frame = 0; frame < 30; frame++) t.story.tick(1 / 60, false);
    expect(t.spoken).toEqual([]);
    advanceUntil(t, () => t.story.save().entranceCeremony === id);
    expect(t.story.currentStep?.eventId).toBe(id);
    expect(t.spoken.filter(line => line === course.firstDay.teacher)).toHaveLength(1);
    expect(t.spoken).toContain(course.firstDay.teacherLine);
    expect(t.spoken.join()).not.toMatch(/二列|体育館へ|校長先生/);
    expect(t.story.schoolDay).toBe('after-ceremony');
    const resumed = setup(parseStorySave(t.story.save(), STORY_EXPERIENCES.layout)!, true, LifeState.from(state.toJSON()), true);
    expect(resumed.story.schoolDay).toBe('after-ceremony');
    expect(resumed.interact(school.classroom, school.classmate)?.speaker).toBe('アオイ');
    expect(resumed.story.stepsDone).toContain(id);
    expect(resumed.presented).toEqual([]);
  });

  it.each(['teacher-entry', 'homeroom', 'to-gym', 'ceremony', 'high-school-movie', 'high-school-welcome'] as const)(
    'resumes the high-school %s checkpoint without walking to the gym', phase => {
      const id = 'story.hs.entrance';
      const school = SCHOOL_ENTRANCES[id];
      const saved: StorySave = { ...newStoryState(), phase: 'stage', stageIndex: 1,
        entranceSequence: { school: id, phase } };
      const t = setup(parseStorySave(JSON.parse(JSON.stringify(saved)))!, true, new LifeState(), true);
      advanceUntil(t, () => t.story.save().entranceCeremony === id);
      expect(t.presented).toEqual(phase === 'high-school-welcome' ? [] : [{ kind: 'cutscene', scene: 'entrance-ceremony' }]);
      expect(t.story.save().entranceSequence).toBeUndefined();
      expect(t.interact(school.classroom, school.classmate)?.speaker).toBe('アオイ');
      expect(t.story.stepsDone.filter(step => step === id)).toHaveLength(1);
    });

  it('continues an older homeroom save from the gym without requiring an animation player', () => {
    const t = setup({ ...newStoryState(), phase: 'stage', classConfirmed: true, entranceHomeroom: 'story.jh.entrance' },
      true, new LifeState(), true, false);
    t.interact('school-gym-interior', 'school.gym.seat');
    t.story.tick(0, true);
    expect(t.presented).toEqual([]);
    expect(t.spoken[0]).toBe('校長先生');
    t.story.tick(0, true);
    t.story.tick(0, true);
    expect(t.interact('school-classroom-interior', 'school.classmate')?.speaker).toBe('アオイ');
    expect(t.story.stepsDone).toEqual(['story.jh.entrance']);
  });

  it('waits for the teacher to enter before homeroom and does not advance while the world animation is active', () => {
    const id = 'story.jh.entrance', school = SCHOOL_ENTRANCES[id];
    const t = setup({ ...newStoryState(), phase: 'stage', classConfirmed: true }, true, new LifeState(), true);
    t.interact(school.classroom, school.classroomSeat);
    t.story.tick(0, true);
    expect(t.presented).toEqual([{ kind: 'school', school: id, phase: 'teacher-entry' }]);
    expect(t.spoken).not.toContain('担任の先生');
    const checkpoint = t.story.save();
    for (let frame = 0; frame < 30; frame++) t.story.tick(1 / 60, false);
    expect(t.story.save()).toEqual(checkpoint);
    expect(t.spoken).not.toContain('担任の先生');
    advanceUntil(t, () => t.spoken.includes('担任の先生'));
    expect(t.spoken.join()).toContain('二列');
  });

  it.each(['teacher-entry', 'homeroom', 'to-gym', 'ceremony'] as const)(
    'resumes the %s checkpoint through the ceremony without completing the classmate step twice', phase => {
      const id = 'story.jh.entrance', school = SCHOOL_ENTRANCES[id];
      const saved: StorySave = { ...newStoryState(), phase: 'stage', classConfirmed: true,
        entranceSequence: { school: id, phase },
        ...(phase === 'to-gym' || phase === 'ceremony' ? { entranceHomeroom: id } : {}) };
      const t = setup(parseStorySave(JSON.parse(JSON.stringify(saved)))!, true, new LifeState(), true);
      advanceUntil(t, () => t.story.save().entranceCeremony === id);
      expect(t.story.save().entranceSequence).toBeUndefined();
      expect(t.presented.some(item => item.kind === 'cutscene')).toBe(false);
      expect(t.presented.filter(item => item.kind === 'school' && item.phase === 'teacher-entry')).toHaveLength(phase === 'teacher-entry' ? 1 : 0);
      expect(t.presented.filter(item => item.kind === 'school' && item.phase === 'to-gym')).toHaveLength(phase === 'ceremony' ? 0 : 1);
      expect(t.spoken.filter(line => line === '校長先生')).toHaveLength(1);
      expect(t.story.stepsDone).not.toContain(id);
      expect(t.interact(school.classroom, school.classmate)?.speaker).toBe('アオイ');
      const history = t.life.state.toJSON();
      t.interact(school.classroom, school.classmate);
      t.interact(school.gym, school.seat);
      t.story.tick(0, true);
      expect(t.story.stepsDone.filter(step => step === id)).toHaveLength(1);
      expect(t.life.state.toJSON()).toEqual(history);
    });

  it('starts a single procession even when the classroom seat is activated repeatedly', () => {
    const id = 'story.jh.entrance', school = SCHOOL_ENTRANCES[id];
    const t = setup({ ...newStoryState(), phase: 'stage', classConfirmed: true }, true, new LifeState(), true);
    t.interact(school.classroom, school.classroomSeat);
    t.interact(school.classroom, school.classroomSeat);
    t.interact(school.gym, school.seat);
    advanceUntil(t, () => t.story.save().entranceCeremony === id);
    expect(t.presented.filter(item => item.kind === 'school' && item.phase === 'teacher-entry')).toHaveLength(1);
    expect(t.presented.filter(item => item.kind === 'school' && item.phase === 'to-gym')).toHaveLength(1);
    expect(t.spoken.filter(line => line === '校長先生')).toHaveLength(1);
  });

  it('retains a manual gym route when a host cannot run the world procession', () => {
    const id = 'story.jh.entrance', school = SCHOOL_ENTRANCES[id];
    const t = setup({ ...newStoryState(), phase: 'stage', classConfirmed: true }, true, new LifeState(), true, false);
    t.interact(school.classroom, school.classroomSeat);
    advanceUntil(t, () => t.story.save().entranceHomeroom === id && !t.story.save().entranceSequence);
    expect(t.story.save().entranceCeremony).toBeUndefined();
    expect(t.story.schoolEntranceTarget).toMatchObject({ eventKey: school.seat });
    expect(t.spoken).not.toContain('校長先生');
    t.walk(school.gym);
    expect(t.interact(school.gym, school.seat)?.seat).toBe(true);
    advanceUntil(t, () => t.story.save().entranceCeremony === id);
    expect(t.presented).toEqual([]);
    expect(t.spoken.filter(line => line === '校長先生')).toHaveLength(1);
  });
});
