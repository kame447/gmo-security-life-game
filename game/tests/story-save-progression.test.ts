import { describe, expect, it } from 'vitest';
import { STORY_STAGES, type StoryStage, type StoryStep } from '../src/story/config';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySaveLayout } from '../src/story/state';

const [legacyJH, legacyHS, legacyUniversity] = STORY_STAGES;
const courseNotice = 'story.jh.admissions.application';
const ticket = 'story.jh.admissions.ticket';
const reception = 'story.jh.admissions.reception';
const oldExam = 'story.jh.exam';
const commute = 'story.hs.admissions.first-commute';
const oldEntrance = 'story.hs.entrance';
const cafeOrder = 'story.univ.part-time.order';
const oldCafeShift = 'story.univ.part-time';

function withInsertedSteps(stage: StoryStage, before: string, stepIds: readonly string[]): StoryStage {
  return { ...stage, steps: stage.steps.flatMap(step => step.eventId === before
    ? [...stepIds.map((eventId): StoryStep => ({ ...step, eventId })), step] : [step]) };
}

const stages = [
  withInsertedSteps(legacyJH, oldExam, [courseNotice, ticket, reception]),
  withInsertedSteps(legacyHS, oldEntrance, [commute]),
  withInsertedSteps(legacyUniversity, oldCafeShift, [cafeOrder]),
  ...STORY_STAGES.slice(3),
];

const layout: StorySaveLayout = {
  stages,
  legacyStages: STORY_STAGES,
  insertions: [
    { stageId: legacyJH.id, beforeEventId: oldExam, stepIds: [courseNotice, ticket, reception] },
    { stageId: legacyHS.id, beforeEventId: oldEntrance, stepIds: [commute] },
    { stageId: legacyUniversity.id, beforeEventId: oldCafeShift, stepIds: [cafeOrder] },
  ],
};

function nextInStage(stage: StoryStage, done: readonly string[]): string | undefined {
  return stage.steps.find(step => !done.includes(step.eventId))?.eventId;
}

describe('restoring story positions across step insertions', () => {
  it.each(['skip', 'stuck'])('does not replay an entrance exam or its preparation in an old v2 save (%s)', choice => {
    const saved = { ...newStoryState(), phase: 'stage', stepsDone: legacyJH.steps.map(step => step.eventId),
      choices: { [oldExam]: choice } };
    const result = parseStorySave(saved, layout)!;
    expect(result.stepsDone).toEqual(expect.arrayContaining([oldExam, courseNotice, ticket, reception]));
    expect(nextInStage(stages[0], result.stepsDone)).toBeUndefined();
    expect(result.choices).toEqual(saved.choices);
    expect(parseStorySave(JSON.parse(JSON.stringify(result)), layout)).toEqual(result);
  });

  it('retains the current position of a new save after application and ticket pickup', () => {
    const prior = legacyJH.steps.filter(step => step.eventId !== oldExam).map(step => step.eventId);
    const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, layout), phase: 'stage', stepsDone: [...prior, courseNotice, ticket],
      choices: { [courseNotice]: 'general' } };
    const result = parseStorySave(saved, layout)!;
    expect(result).toEqual(saved);
    expect(nextInStage(stages[0], result.stepsDone)).toBe(reception);
  });

  it('can keep an old career choice and resume at the legacy exam', () => {
    const oldCareer = 'story.jh.career';
    const inserted = [courseNotice, ticket, reception];
    const stage = withInsertedSteps(legacyJH, oldCareer, inserted);
    const legacyLayout: StorySaveLayout = {
      ...layout, stages: [stage, ...stages.slice(1)],
      insertions: [{ stageId: legacyJH.id, beforeEventId: oldCareer, stepIds: inserted }],
    };
    const saved = { ...newStoryState(), phase: 'stage',
      stepsDone: legacyJH.steps.filter(step => step.eventId !== oldExam).map(step => step.eventId),
      choices: { [oldCareer]: 'academic' } };
    const result = parseStorySave(saved, legacyLayout)!;
    expect(nextInStage(stage, result.stepsDone)).toBe(oldExam);
    expect(result.choices).toEqual(saved.choices);
  });

  it('uses the last reached legacy checkpoint even when an earlier branch did not occur', () => {
    const legacy = legacyUniversity.steps.map(step => step.eventId);
    const later = 'story.univ.free-wifi';
    const saved = { ...newStoryState(), phase: 'stage', stageIndex: 2,
      stepsDone: legacy.slice(0, legacy.indexOf(later) + 1).filter(id => id !== oldCafeShift) };
    expect(parseStorySave(saved, layout)?.stepsDone).toContain(cafeOrder);
    const current = { ...saved, stepLayout: EXPERIENCE_STEP_LAYOUT };
    expect(parseStorySave(current, layout)?.stepsDone).toEqual(saved.stepsDone);
  });

  it('leaves added steps open before a legacy checkpoint and uses the same rule in other eras', () => {
    const untouched = { ...newStoryState(), phase: 'stage', stageIndex: 1 };
    expect(nextInStage(stages[1], parseStorySave(untouched, layout)!.stepsDone)).toBe(commute);
    const old = { ...untouched, stepsDone: [oldEntrance] };
    expect(parseStorySave(old, layout)?.stepsDone).toEqual([oldEntrance, commute]);
    expect(parseStorySave({ ...old, phase: 'milestone' }, layout)?.phase).toBe('milestone');
  });

  describe('after an experience layout is already in use', () => {
    const gift = 'story.jh.gift';
    const giftPrep = 'story.jh.gift.prepare';
    const stage = withInsertedSteps(stages[0], gift, [giftPrep]);
    const updated: StorySaveLayout = {
      ...layout, stages: [stage, ...stages.slice(1)],
      insertions: [...layout.insertions, { stageId: stage.id, beforeEventId: gift, stepIds: [giftPrep], sinceRevision: 2 }],
    };
    const beforeGift = legacyJH.steps.slice(0, legacyJH.steps.findIndex(step => step.eventId === gift)).map(step => step.eventId);

    it.each([undefined, EXPERIENCE_STEP_LAYOUT] as const)('continues after a completed birthday for layout %s', stepLayout => {
      const saved = { ...newStoryState(stepLayout), phase: 'stage', stepsDone: [...beforeGift, gift], choices: { [gift]: 'card' } };
      const result = parseStorySave(saved, updated)!;
      expect(result.stepRevision).toBe(2);
      expect(result.stepsDone).toEqual([...saved.stepsDone, giftPrep]);
      expect(nextInStage(stage, result.stepsDone)).toBe('story.jh.os-update');
      expect(result.choices).toEqual(saved.choices);
      expect(parseStorySave(JSON.parse(JSON.stringify(result)), updated)).toEqual(result);
    });

    it('keeps the current birthday step in a new save and leaves preparation open in an earlier save', () => {
      const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, updated), phase: 'stage', stepsDone: [...beforeGift, giftPrep],
        choices: { [giftPrep]: 'handmade' }, stepElapsed: 7 };
      const resumed = parseStorySave(saved, updated)!;
      expect(resumed).toEqual(saved);
      expect(nextInStage(stage, resumed.stepsDone)).toBe(gift);
      const before = parseStorySave({ ...newStoryState(EXPERIENCE_STEP_LAYOUT), phase: 'stage', stepsDone: beforeGift }, updated)!;
      expect(nextInStage(stage, before.stepsDone)).toBe(giftPrep);
    });

    it('can migrate a subsequent rollout without reapplying the rules for earlier revisions', () => {
      const newCheckpoint = 'story.jh.os-update';
      const newStep = 'story.jh.os-update.prepare';
      const revised: StorySaveLayout = {
        ...updated, stages: [withInsertedSteps(stage, newCheckpoint, [newStep]), ...updated.stages.slice(1)],
        insertions: [...updated.insertions, { stageId: stage.id, beforeEventId: newCheckpoint, stepIds: [newStep], sinceRevision: 3 }],
      };
      const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, updated), phase: 'stage', stepsDone: [...beforeGift, gift, newCheckpoint] };
      const resumed = parseStorySave(saved, revised)!;
      expect(resumed.stepRevision).toBe(3);
      expect(resumed.stepsDone).toEqual([...saved.stepsDone, newStep]);
    });
  });
});

describe('saving an entrance-day world sequence', () => {
  it.each(['teacher-entry', 'homeroom', 'to-gym', 'ceremony'] as const)('preserves the %s checkpoint across JSON save/load', phase => {
    for (const [school, stageIndex] of [['story.jh.entrance', 0], ['story.hs.entrance', 1]] as const) {
      const saved = { ...newStoryState(), phase: 'stage', stageIndex,
        entranceSequence: { school, phase } };
      const restored = parseStorySave(JSON.parse(JSON.stringify(saved)))!;
      expect(restored.entranceSequence).toEqual(saved.entranceSequence);
      expect(parseStorySave(JSON.parse(JSON.stringify(restored)))).toEqual(restored);
    }
  });

  it.each([
    null,
    ['story.jh.entrance', 'to-gym'],
    { school: 'story.jh.club', phase: 'to-gym' },
    { school: 'story.jh.entrance', phase: 'unknown' },
    { school: 'story.jh.entrance' },
    { phase: 'teacher-entry' },
  ])('ignores a damaged checkpoint without discarding the existing story: %j', entranceSequence => {
    const saved = { ...newStoryState(), phase: 'stage', classConfirmed: true,
      bikeChoice: 'site-a', entranceSequence };
    const restored = parseStorySave(saved)!;
    expect(restored).toMatchObject({ phase: 'stage', classConfirmed: true, bikeChoice: 'site-a' });
    expect(restored.entranceSequence).toBeUndefined();
  });

  it('keeps old homeroom and completed-ceremony saves readable without inventing a new sequence', () => {
    const saved = { ...newStoryState(), phase: 'stage', classConfirmed: true,
      entranceHomeroom: 'story.jh.entrance', entranceCeremony: 'story.jh.entrance' };
    expect(parseStorySave(saved)).toEqual(saved);
  });

  it.each([
    { phase: 'milestone' },
    { stageIndex: 1 },
    { stepsDone: ['story.jh.entrance'] },
    { entranceCeremony: 'story.jh.entrance' },
  ])('does not replay a stale entrance checkpoint after its stage or ceremony: %j', completed => {
    const saved = { ...newStoryState(), phase: 'stage',
      entranceSequence: { school: 'story.jh.entrance', phase: 'to-gym' }, ...completed };
    expect(parseStorySave(saved)?.entranceSequence).toBeUndefined();
  });
});
