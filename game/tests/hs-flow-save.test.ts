import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life';
import { PlayerAssets } from '../src/state/assets';
import { PUZZLE_PERMISSIONS_EVENT_ID } from '../src/phone/puzzle-permissions';
import { HIGH_SCHOOL_LOCATIONS as H } from '../src/world/school-layout';
import { STORY_BED_KEY, STORY_BEDROOM, STORY_STAGES } from '../src/story/config';
import { StoryDirector, type StoryHost } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { HS_FLOW } from '../src/story/hs-flow';
import { HS_CAREER, HS_CAREER_ALTERNATE, HS_CAREER_CHECK, HS_CAREER_PREPARE_AGAIN, HS_CAREER_RECOVERY,
  HS_CAREER_RETRY, HS_CAREER_REVIEW } from '../src/story/experience/hs-career';
import { HS_CAREER_EXAM_ID, HS_CAREER_RESULT_IDS, HS_CAREER_RETRY_EXAM_ID } from '../src/story/experience/hs-career-flow';
import { HS_STEP_INSERTIONS } from '../src/story/experience/hs-registration';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { JH_PIN_PEEK_ID } from '../src/story/experience/jh-pin-peek';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';

const layout = STORY_EXPERIENCES.layout;
const ids = layout.stages[1].steps.map(step => step.eventId);
function saveAt(id: string, choices: Record<string, string> = {}): StorySave {
  expect(ids).toContain(id);
  return { ...newStoryState(EXPERIENCE_STEP_LAYOUT, layout), phase: 'stage', stageIndex: 1,
    choices, stepsDone: ids.slice(0, ids.indexOf(id)) };
}
function attached(save: StorySave, area = 'high-school-interior', extra: Partial<StoryHost> = {}, life = new LifeState()) {
  const events = new LifeEventDirector(storyExperienceEvents(life), life);
  const story = StoryDirector.resume(save, events);
  const assets = new PlayerAssets({ moneyYen: 0, items: [] });
  const present = vi.fn(() => true);
  story.attach({ present, experienceAssets: assets, say: () => true, warp: () => true, areaId: () => area,
    setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 0,
    itemCount: id => assets.quantity(id), notice: () => {}, deliverMail: () => {}, ...extra });
  return { story, events, life, present };
}

describe('high-school flow and save compatibility', () => {
  it('keeps the intended school-year order while preserving the stage ID', () => {
    const checkpoints = ['story.hs.entrance', HS_FLOW.firstNight, HS_SCHOOL_LIFE.lesson,
      HS_SCHOOL_LIFE.activity, HS_FLOW.snsInvite, 'story.hs.sns-profile', HS_SCHOOL_LIFE.tripPlan,
      'story.hs.trip', 'story.hs.trip-photo', 'story.hs.festival', 'story.hs.festival-materials',
      HS_SCHOOL_LIFE.festivalDay, 'story.hs.photo', 'story.hs.photo-followup', 'story.hs.career-survey',
      'story.hs.study', 'story.hs.career', HS_CAREER_EXAM_ID, HS_FLOW.farewell];
    expect(checkpoints.map(id => ids.indexOf(id))).toEqual(checkpoints.map(id => ids.indexOf(id)).sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(ids.length);
    expect(layout.stages[1].id).toBe('high-school');
  });

  it('ends admission day at the bed before lessons, activities, or notices', () => {
    const t = attached(saveAt(HS_FLOW.firstNight, { [PUZZLE_PERMISSIONS_EVENT_ID]: 'allow' }));
    t.story.tick(100, true);
    expect(t.story.currentStep?.eventId).toBe(HS_FLOW.firstNight);
    for (const eventKey of ['school.high.teacher', 'school.high.friend', 'school.high.club']) {
      const dialogue = t.story.onMapEvent({ type: 'interact', eventKey, interactionId: eventKey, areaId: 'high-school-interior' });
      expect(dialogue?.lines.join('')).toContain('解散');
      expect(t.events.pending).toBeNull();
    }
    expect(t.story.onMapEvent({ type: 'interact', eventKey: STORY_BED_KEY, interactionId: 'bed', areaId: STORY_BEDROOM.areaId })).toBeTruthy();
    expect(t.story.currentStep?.eventId).toBe(HS_SCHOOL_LIFE.lesson);
    expect(t.life.history.filter(entry => entry.eventId === HS_FLOW.firstNight)).toHaveLength(1);
    t.story.onMapEvent({ type: 'interact', eventKey: STORY_BED_KEY, interactionId: 'bed', areaId: STORY_BEDROOM.areaId });
    expect(t.life.history.filter(entry => entry.eventId === HS_FLOW.firstNight)).toHaveLength(1);
  });

  it('saves each school-year transition so loading does not replay it', () => {
    const t = attached(saveAt(HS_SCHOOL_LIFE.lesson));
    t.story.tick(0, true);
    expect(t.present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '高校1年生・4月' }));
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())), layout)!;
    expect(saved.highSchoolTimeCards).toEqual([HS_SCHOOL_LIFE.lesson]);
    const resumed = attached(saved);
    resumed.story.tick(0, true);
    expect(resumed.present).not.toHaveBeenCalled();
    expect(resumed.story.currentStep?.eventId).toBe(HS_SCHOOL_LIFE.lesson);
  });

  it.each(['allow', 'deny'])('unpatched software has the same cause with contact permission=%s', permission => {
    const save = saveAt('story.hs.phone-hijack', { [PUZZLE_PERMISSIONS_EVENT_ID]: permission });
    const t = attached(save, 'high-school-interior', { softwareUpdate: () => ({ status: 'deferred', checked: true }) });
    expect(t.story.currentStep?.eventId).toBe('story.hs.phone-hijack');
  });

  it('an installed OS update prevents its aftermath even when contact permission was allowed', () => {
    const save = saveAt('story.hs.phone-hijack', { [PUZZLE_PERMISSIONS_EVENT_ID]: 'allow', 'story.jh.os-update': 'later' });
    const t = attached(save, 'high-school-interior', { softwareUpdate: () => ({ status: 'installed', checked: true }) });
    expect(t.story.currentStep?.eventId).toBe(HS_SCHOOL_LIFE.tripPlan);
  });

  it.each(['ask', 'leave'])('the player can post their festival photo after trip photo choice=%s', choice => {
    const t = attached(saveAt('story.hs.photo', { 'story.hs.trip-photo': choice }));
    expect(t.story.currentStep?.eventId).toBe('story.hs.photo');
  });

  it.each(['story.hs.club-sports', 'story.hs.club-culture', 'story.hs.part-time', 'story.hs.trip', 'story.hs.study', 'story.hs.career'])(
    'migrates a revision-4 save after %s without replaying newly inserted earlier scenes', checkpoint => {
      const old = STORY_STAGES[1].steps.map(step => step.eventId);
      const save: StorySave = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), stepRevision: 4,
        phase: 'stage', stageIndex: 1, choices: { 'story.jh.club': 'none', 'story.hs.trip-photo': 'leave' },
        stepsDone: old.slice(0, old.indexOf(checkpoint) + 1) };
      const restored = parseStorySave(save, layout)!;
      expect(restored.stepRevision).toBe(7);
      // 中学に後から足した pin-peek は、高校に入った旧セーブでは「未経験の今のステップ」として再生しない。
      expect(layout.stages[restored.stageIndex].steps.map(step => step.eventId)).not.toContain(JH_PIN_PEEK_ID);
      expect(restored.stepsDone).not.toContain(JH_PIN_PEEK_ID);
      expect(restored.stepsDone).toEqual(expect.arrayContaining(save.stepsDone));
      expect(restored.choices).toEqual(save.choices);
      expect(restored.stepsDone).toEqual(expect.arrayContaining([HS_FLOW.firstNight, HS_SCHOOL_LIFE.lesson, HS_SCHOOL_LIFE.activity, HS_FLOW.snsInvite]));
      if (old.indexOf(checkpoint) >= old.indexOf('story.hs.trip')) expect(restored.stepsDone).toContain(HS_SCHOOL_LIFE.tripPlan);
      if (old.indexOf(checkpoint) >= old.indexOf('story.hs.study')) {
        expect(restored.stepsDone).toEqual(expect.arrayContaining([HS_SCHOOL_LIFE.festivalDay, 'story.hs.photo', 'story.hs.career-survey']));
      }
      if (checkpoint === 'story.hs.career') {
        expect(restored.stepsDone).not.toContain(HS_CAREER_EXAM_ID);
        expect(restored.stepsDone).not.toContain(HS_CAREER_RETRY_EXAM_ID);
        expect(HS_CAREER_RESULT_IDS.some(id => restored.stepsDone.includes(id))).toBe(false);
      }
    });

  it('a completed high-school save remains at its graduation milestone', () => {
    const saved: StorySave = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'milestone', stageIndex: 1, stepRevision: 4 };
    const restored = parseStorySave(saved, layout)!;
    const t = attached(restored);
    expect(t.story.phase).toBe('milestone');
    expect(t.story.currentStep).toBeUndefined();
  });

  it.each(['ask', 'leave'])('does not repeat the former festival day after a revision-5 materials save (%s)', tripPhoto => {
    const old = STORY_STAGES[1].steps.map(step => step.eventId);
    const saved: StorySave = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), stepRevision: 5, phase: 'stage', stageIndex: 1,
      choices: { 'story.jh.club': 'none', 'story.hs.trip-photo': tripPhoto },
      stepsDone: [...old.slice(0, old.indexOf('story.hs.festival') + 1), 'story.hs.festival-materials'] };
    const restored = parseStorySave(saved, layout)!;
    expect(restored.stepsDone).toContain(HS_SCHOOL_LIFE.festivalDay);
    expect(restored.stepsDone.includes('story.hs.photo')).toBe(tripPhoto === 'leave');
    const t = attached(restored);
    expect(t.story.currentStep?.eventId).toBe(tripPhoto === 'leave' ? 'story.hs.career-survey' : 'story.hs.photo');
  });

  it('keeps the main objective usable with no money and marks preparation as optional', () => {
    const t = attached(saveAt('story.hs.study'));
    expect(t.story.status().detail).toContain('図書室');
    expect(t.story.highSchoolPreparationTasks).toHaveLength(4);
    expect(t.story.highSchoolPreparationTasks.every(task => task.label.startsWith('任意イベント：'))).toBe(true);
    const dialogue = t.story.onMapEvent({ type: 'interact', eventKey: 'school.high.friend', interactionId: 'high-school-classmate', areaId: H.study.areaId });
    expect(dialogue).toBeTruthy();
    expect(t.events.pending?.event.choices?.some(choice => choice.id === 'ready')).toBe(true);
    t.story.onLifeOutcome(t.events.choose('ready')!);
    expect(t.story.currentStep?.eventId).toBe('story.hs.career');
    expect(t.story.highSchoolPreparationTasks).toContainEqual(expect.objectContaining({
      id: 'hs-practice', label: '任意イベント：2階の図書室でアオイと勉強',
    }));
  });
});

function oldFailedCareer(pollutedRevision6: boolean) {
  const seed = Array.from({ length: 2_000 }, (_, index) => index)
    .find(value => deterministicPercent(value, HS_CAREER_CHECK) > 95)!;
  const life = new LifeState({ rollSeed: seed });
  const oldEvents = new LifeEventDirector([HS_CAREER, ...HS_CAREER_RECOVERY], life);
  expect(oldEvents.begin(HS_CAREER_CHECK, { areaId: H.career.areaId })).toBeTruthy();
  expect(oldEvents.choose('apply-info')?.check?.succeeded).toBe(false);
  // Revision 4 already used the experience registration's inserted material-preparation
  // step. STORY_STAGES alone is the earlier, pre-experience order.
  const oldIds = STORY_STAGES[1].steps.flatMap(step => [step.eventId,
    ...HS_STEP_INSERTIONS.filter(insertion => insertion.after === step.eventId).flatMap(insertion => insertion.eventIds)]);
  const saved: StorySave = { ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stageIndex: 1, stepRevision: 4,
    choices: { 'story.jh.club': 'none', 'story.hs.trip-photo': 'leave', [HS_CAREER_CHECK]: 'apply-info' },
    stepsDone: oldIds.slice(0, oldIds.indexOf(HS_CAREER_CHECK) + 1) };
  const restored = parseStorySave(saved, layout)!;
  if (pollutedRevision6) {
    // This is what the previous revision-6 migration stored before this repair.
    restored.stepsDone.push(HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID,
      ...HS_CAREER_RESULT_IDS.filter(id => id.startsWith('story.hs.career-result.')));
  }
  return { saved: restored, life };
}

function careerSession(saved: StorySave, life: LifeState) {
  let area: string = H.career.areaId;
  const t = attached(saved, area, { areaId: () => area, warp: destination => { area = destination.areaId; return true; } }, life);
  const choose = (eventId: string, choiceId: string) => {
    expect(t.story.currentStep?.eventId).toBe(eventId);
    expect(t.story.onMapEvent({ type: 'interact', areaId: area, eventKey: 'school.high.teacher', interactionId: 'high-school-teacher' })).toBeTruthy();
    expect(t.events.pending?.event.id).toBe(eventId);
    const outcome = t.events.choose(choiceId);
    expect(outcome).toBeTruthy();
    t.story.onLifeOutcome(outcome!);
  };
  const readAfterReturning = (eventId: string) => {
    expect(t.story.save().pendingHomeReturn).toBeTruthy();
    t.story.tick(0, true); // show the saved time transition
    t.story.tick(0, false); // keep the card open
    expect(area).toBe(H.career.areaId);
    t.story.tick(0, true); // close it and actually return home
    expect(area).toBe('home-family-interior');
    expect(t.story.save().pendingHomeReturn).toBeUndefined();
    expect(t.story.currentStep?.eventId).toBe(eventId);
    expect(t.story.onMapEvent({ type: 'interact', areaId: area, eventKey: 'home.mother', interactionId: 'mother' })).toBeTruthy();
    expect(life.experienced(eventId)).toBe(true);
  };
  return { ...t, choose, readAfterReturning };
}

describe('old failed high-school applications can still recover after migration', () => {
  it.each([false, true])('keeps the new alternate notification reachable (already migrated revision 6=%s)', polluted => {
    const fixture = oldFailedCareer(polluted);
    const t = careerSession(fixture.saved, fixture.life);
    const originalCheck = fixture.life.checkResult(HS_CAREER_CHECK);
    t.choose(HS_CAREER_REVIEW, 'alternate');
    t.choose(HS_CAREER_ALTERNATE, 'apply-employment');
    const resultId = 'story.hs.career-alternate-result.employment';
    expect(t.story.currentStep?.eventId).toBe(resultId);
    expect(fixture.life.flag('hs.route.employment')).toBe(false);
    const savedLife = fixture.life.toJSON();
    const resumed = careerSession(parseStorySave(t.story.save(), layout)!, LifeState.from(savedLife));
    expect(resumed.life.toJSON()).toEqual(savedLife);
    resumed.readAfterReturning(resultId);
    expect(resumed.life.flag('hs.route.employment')).toBe(true);
    expect(resumed.life.checkResult(HS_CAREER_CHECK)).toEqual(originalCheck);
    expect(resumed.life.checkResult(HS_CAREER_CHECK, 2)).toBeUndefined();
    const finished = careerSession(parseStorySave(resumed.story.save(), layout)!, LifeState.from(resumed.life.toJSON()));
    expect(finished.story.currentStep?.eventId).toBe(HS_FLOW.farewell);
    expect(finished.life.history.filter(row => row.eventId === resultId)).toHaveLength(1);
  });

  it.each([false, true])('reaches a new second-round exam without repeating a completed attempt (already migrated revision 6=%s)', polluted => {
    const fixture = oldFailedCareer(polluted);
    const t = careerSession(fixture.saved, fixture.life);
    const firstCheck = fixture.life.checkResult(HS_CAREER_CHECK);
    t.choose(HS_CAREER_REVIEW, 'second-round');
    t.choose(HS_CAREER_PREPARE_AGAIN, 'practice');
    t.choose(HS_CAREER_RETRY, 'employment');
    expect(t.story.currentStep?.eventId).toBe(HS_CAREER_RETRY_EXAM_ID);
    expect(fixture.life.checkResult(HS_CAREER_CHECK, 2)).toBeUndefined();
    const pendingLife = fixture.life.toJSON();
    const pendingSave = t.story.save();
    const resumed = careerSession(parseStorySave(pendingSave, layout)!, LifeState.from(pendingLife));
    expect(resumed.story.save().stepsDone).toEqual(pendingSave.stepsDone);
    expect(resumed.life.toJSON()).toEqual(pendingLife);
    resumed.choose(HS_CAREER_RETRY_EXAM_ID, 'employment');
    const check = resumed.life.checkResult(HS_CAREER_CHECK, 2)!;
    expect(check).toBeTruthy();
    expect(resumed.life.checkResult(HS_CAREER_CHECK)).toEqual(firstCheck);
    const resultId = 'story.hs.career-result.2.' + check.routeId;
    const examinedLife = resumed.life.toJSON();
    const examined = careerSession(parseStorySave(resumed.story.save(), layout)!, LifeState.from(examinedLife));
    expect(examined.story.save().stepsDone).toContain(HS_CAREER_RETRY_EXAM_ID);
    expect(examined.story.currentStep?.eventId).toBe(resultId);
    expect(examined.life.toJSON()).toEqual(examinedLife);
    examined.readAfterReturning(resultId);
    const readLife = examined.life.toJSON();
    const finished = careerSession(parseStorySave(examined.story.save(), layout)!, LifeState.from(readLife));
    expect(finished.story.save().stepsDone).toContain(resultId);
    expect(finished.story.currentStep?.eventId).not.toBe(HS_CAREER_RETRY_EXAM_ID);
    expect(finished.story.currentStep?.eventId).not.toBe(resultId);
    expect(finished.life.toJSON()).toEqual(readLife);
    expect(finished.life.toJSON().progress?.checks).toHaveLength(2);
  });
});
