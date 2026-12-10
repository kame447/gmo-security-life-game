import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { STORY_STAGES } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { FRIEND_INTRODUCTIONS } from '../src/story/friend-introductions';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { JH_COURSES, jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';

function atStep(id: string, modern = true, choices: Record<string, string> = {}, life = new LifeState(),
  progress: Partial<Pick<StorySave, 'stepsDone' | 'highSchoolTimeCards'>> = {}) {
  const stage = (modern ? STORY_EXPERIENCES.layout.stages : STORY_STAGES)[1];
  const index = stage.steps.findIndex(step => step.eventId === id);
  expect(index).toBeGreaterThanOrEqual(0);
  const saved = {
    ...(modern ? newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout) : newStoryState()),
    phase: 'stage' as const, stageIndex: 1, choices, ...progress,
    stepsDone: [...stage.steps.slice(0, index).map(step => step.eventId), ...(progress.stepsDone ?? [])],
  };
  const story = StoryDirector.resume(saved, new LifeEventDirector(modern ? storyExperienceEvents(life) : STORY_EVENTS, life));
  expect(story.currentStep?.eventId).toBe(id);
  return story;
}

function attachTimeCards(story: StoryDirector) {
  const present = vi.fn(() => true);
  story.attach({ present, say: () => true, warp: () => true, areaId: () => 'high-school-interior',
    setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
    itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
  return present;
}

describe('high school next objective', () => {
  it.each(['story.hs.sns-invite', 'story.hs.farewell'])('keeps the conversation topic out of the objective (%s)', id => {
    const life = new LifeState();
    life.record(FRIEND_INTRODUCTIONS.aoi.eventId, null);
    const story = atStep(id, true, {}, life);
    expect(story.status().detail).toMatch(/^高校[123]階・[123]年1組の教室でアオイと話そう$/);
    expect(story.highSchoolInteractionTarget?.eventKey).toBe('school.high.friend');
  });

  it.each([true, false])('identifies the school trip rather than ordinary commuting (modern=%s)', modern => {
    const story = atStep('story.hs.trip', modern);
    expect(story.status().detail).toBe('修学旅行：隣町の駅に集合しよう');
    expect(storyMapGoals(story)?.pending).toEqual(['station-neighbor']);
    expect(storyMapGoals(story)?.targets).toEqual([{ id: 'station-neighbor', areaIds: ['station-neighbor-interior'] }]);
  });

  it('switches to the photo task once the trip is complete', () => {
    const story = atStep('story.hs.trip-photo');
    expect(story.status().detail).toContain('トークで写真');
    expect(storyMapGoals(story)?.pending).toEqual(['high-school']);
  });

  it('identifies why the player is visiting the convenience store', () => {
    const story = atStep('story.hs.part-time', true, { 'story.jh.club': 'none' });
    expect(story.status().detail).toBe('アルバイト：隣町のコンビニで店長に声をかけ、レジのお客さんに応対しよう');
    expect(storyMapGoals(story, new LifeState())?.targets).toEqual([{ id: 'neighbor-shop-konbini', eventKey: 'story.hs.part-time.customer' }]);
  });

  it('keeps a new first shift in year one after its calendar card is saved and loaded', () => {
    const story = atStep('story.hs.part-time', true, { [HS_SCHOOL_LIFE.activity]: 'part-time' });
    const present = attachTimeCards(story);
    expect(story.status().title).toMatch(/^高校1年生/);
    story.tick(0, true);
    expect(present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '高校1年生・初めてのシフト' }));
    const life = new LifeState();
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(storyExperienceEvents(life), life));
    const replay = attachTimeCards(resumed);
    resumed.tick(0, true);
    expect(resumed.status().title).toMatch(/^高校1年生/);
    expect(replay).not.toHaveBeenCalled();
  });

  it.each([
    ['story.hs.club-sports', '高校2年生・春', 'high-school-interior', 'high-school-classroom-2-1'],
    ['story.hs.career-survey', '高校3年生・春', 'high-school-classroom-2-1', 'high-school-classroom-3-1'],
  ])('does not leave the player in the previous classroom after the promotion card (%s)', (stepId, title, from, to) => {
    const story = atStep(stepId, true, { 'story.jh.club': 'sports' });
    const warp = vi.fn(() => true);
    story.attach({ present: () => true, say: () => true, warp, areaId: () => from,
      setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
      itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    story.tick(0, true);
    expect(warp).not.toHaveBeenCalled(); // 札を見せている間は動かさない
    story.tick(0, true);
    expect(warp).toHaveBeenCalledWith(expect.objectContaining({ areaId: to }));
    expect(title).toMatch(/^高校[23]年生・春$/);
  });

  it('rescues an older save that was stored in the previous classroom after the promotion card, once', () => {
    const story = atStep('story.hs.club-sports', true, { 'story.jh.club': 'sports' }, new LifeState(),
      { highSchoolTimeCards: ['story.hs.club-sports'] });
    const warp = vi.fn(() => true), present = vi.fn(() => true);
    story.attach({ present, say: () => true, warp, areaId: () => 'high-school-interior',
      setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
      itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    story.tick(0, true); story.tick(0, true);
    expect(present).not.toHaveBeenCalled(); // 札は再表示しない
    expect(warp).toHaveBeenCalledTimes(1);
    expect(warp).toHaveBeenCalledWith(expect.objectContaining({ areaId: 'high-school-classroom-2-1' }));
  });

  it('does not move a player who is already in the new classroom or elsewhere', () => {
    for (const area of ['high-school-classroom-2-1', 'high-school-gym-interior', 'home-family-2f']) {
      const story = atStep('story.hs.club-sports', true, { 'story.jh.club': 'sports' });
      const warp = vi.fn(() => true);
      story.attach({ present: () => true, say: () => true, warp, areaId: () => area,
        setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
        itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
      story.tick(0, true); story.tick(0, true);
      expect(warp).not.toHaveBeenCalled();
    }
  });

  it('starts the first shift at the neighbor convenience store after the calendar card (#290)', () => {
    const story = atStep('story.hs.part-time', true, { [HS_SCHOOL_LIFE.activity]: 'part-time' });
    const present = vi.fn(() => true), warp = vi.fn(() => true), say = vi.fn(() => true);
    story.attach({ present, say, warp, areaId: () => 'high-school-interior',
      setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
      itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    story.tick(0, true);
    expect(present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '高校1年生・初めてのシフト' }));
    expect(warp).not.toHaveBeenCalled();
    story.observeDialog(null);
    story.tick(0, true);
    expect(warp).toHaveBeenCalledWith(expect.objectContaining({ areaId: 'neighbor-shop-konbini-interior' }));
    expect(say).toHaveBeenCalledWith('自分', expect.arrayContaining([expect.stringContaining('はじめてのアルバイトの日')]), undefined);
  });

  it('starts the school trip at home from the classroom, and keeps players already at the station (#290)', () => {
    for (const [areaId, warped] of [['high-school-classroom-2-1', true], ['station-neighbor-interior', false]] as const) {
      const story = atStep('story.hs.trip', true, {}, new LifeState(), { highSchoolTimeCards: [HS_SCHOOL_LIFE.tripPlan] });
      const present = vi.fn(() => true), warp = vi.fn(() => true);
      story.attach({ present, say: () => true, warp, areaId: () => areaId,
        setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
        itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
      story.tick(0, true);
      expect(present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '修学旅行の朝' }));
      if (warped) expect(warp).toHaveBeenCalledWith(story.homePoint); else expect(warp).not.toHaveBeenCalled();
    }
  });

  it.each([
    { evidence: 'completed SNS', progress: { stepsDone: ['story.hs.sns-invite', 'story.hs.sns-profile'] } },
    { evidence: 'a previous second-year card', progress: { highSchoolTimeCards: ['story.hs.club-sports'] } },
  ])('keeps the old second-year shift after $evidence, including a reload during the shift', ({ progress }) => {
    const story = atStep('story.hs.part-time', true, { [HS_SCHOOL_LIFE.activity]: 'part-time' }, new LifeState(), progress);
    const present = attachTimeCards(story);
    expect(story.status().title).toMatch(/^高校2年生/);
    story.tick(0, true);
    expect(present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '高校2年生・初めてのシフト' }));
    const life = new LifeState();
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(storyExperienceEvents(life), life));
    const replay = attachTimeCards(resumed);
    resumed.tick(0, true);
    expect(resumed.status().title).toMatch(/^高校2年生/);
    expect(replay).not.toHaveBeenCalled();
  });

  it.each(JH_COURSES)('names the actual first-day meeting action ($id)', course => {
    const life = new LifeState();
    life.apply([{ kind: 'flag', flag: jhEnrollmentFlag(course.id) }]);
    const story = atStep(`story.hs.arrival.${course.id}.meet`, true, {}, life);
    expect(story.status().detail).toBe(`${course.firstDay.meeting.label}で${course.firstDay.classmate}に話しかけよう`);
    expect(storyMapGoals(story)?.targets?.[0]).toMatchObject({ eventKey: story.currentStep?.eventId });
  });
});

describe('promotion classroom save and resume', () => {
  it.each([
    ['story.hs.club-sports', 'high-school-interior', 'high-school-classroom-2-1', 2],
    ['story.hs.career-survey', 'high-school-classroom-2-1', 'high-school-classroom-3-1', 3],
  ] as const)('preserves deliberate return after promotion and parsed reload (%s)', (stepId, from, to, grade) => {
    let story = atStep(stepId, true, { 'story.jh.club': 'sports' });
    let area: string = from;
    const warp = vi.fn((point: { areaId: string }) => { area = point.areaId; return true; });
    const present = vi.fn(() => true);
    const host = { present, say: () => true, warp, areaId: () => area,
      setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
      itemCount: () => 0, notice: () => {}, deliverMail: () => {} };
    const resume = () => {
      const saved = parseStorySave(JSON.parse(JSON.stringify(story.save())), STORY_EXPERIENCES.layout);
      expect(saved).not.toBeNull();
      const life = new LifeState();
      story = StoryDirector.resume(saved!, new LifeEventDirector(storyExperienceEvents(life), life));
      story.attach(host);
    };
    story.attach(host);
    story.tick(0, true);
    expect(warp).not.toHaveBeenCalled();
    expect(story.save().highSchoolClassroomGrade).toBeUndefined();
    // Reload while the promotion card is still open: finish placement once.
    resume(); present.mockClear();
    story.tick(0, true);
    expect(area).toBe(to);
    expect(warp).toHaveBeenCalledTimes(1);
    expect(present).not.toHaveBeenCalled();
    expect(story.save().highSchoolClassroomGrade).toBe(grade);
    area = from;
    resume(); warp.mockClear();
    story.tick(0, true);
    expect(warp).not.toHaveBeenCalled();
    expect(area).toBe(from);
    expect(story.save().highSchoolClassroomGrade).toBe(grade);
  });

  it('does not relocate a player returning to the old classroom after promotion elsewhere', () => {
    const story = atStep('story.hs.club-sports', true, { 'story.jh.club': 'sports' });
    let area = 'home-family-2f';
    const warp = vi.fn(() => true);
    const host = { present: () => true, say: () => true, warp, areaId: () => area,
      setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
      itemCount: () => 0, notice: () => {}, deliverMail: () => {} };
    story.attach(host); story.tick(0, true); story.tick(0, true);
    expect(story.save().highSchoolClassroomGrade).toBe(2);
    area = 'high-school-interior';
    const life = new LifeState();
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(storyExperienceEvents(life), life));
    resumed.attach(host); resumed.tick(0, true);
    expect(warp).not.toHaveBeenCalled();
  });
});
