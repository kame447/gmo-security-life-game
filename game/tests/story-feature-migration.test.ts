import { describe, expect, it } from 'vitest';
import { STORY_STAGES, type StoryStep } from '../src/story/config';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave, type StorySaveLayout } from '../src/story/state';

// Two independently released flows use the same numeric revision. Keep the fixture
// independent of either feature module so the parser change can ship on its own.
const highSchoolFeature = 'high-school-flow-v1';
const laterFeature = 'later-week-v1';
const firstNight = 'test.hs.first-night';
const lesson = 'test.hs.lesson';
const trip = 'story.hs.trip';
const retire = 'story.later.retire';
const week = 'test.later.week';
const addedStep = (eventId: string, source: StoryStep): StoryStep => ({ ...source, eventId });

function flowLayout(highSchool: boolean, later: boolean): StorySaveLayout {
  return {
    stages: STORY_STAGES.map(stage => ({ ...stage, steps: stage.steps.flatMap(step => {
      if (highSchool && stage.id === 'high-school' && step.eventId === trip) {
        return [addedStep(firstNight, step), addedStep(lesson, step), step];
      }
      if (later && stage.id === 'later' && step.eventId === retire) return [step, addedStep(week, step)];
      return [step];
    }) })),
    legacyStages: STORY_STAGES,
    insertions: [
      ...(highSchool ? [{ stageId: 'high-school', beforeEventId: trip, stepIds: [firstNight, lesson],
        sinceRevision: 6, featureId: highSchoolFeature, introductionStepId: firstNight }] : []),
      ...(later ? [{ stageId: 'later', beforeEventId: retire, stepIds: [week],
        sinceRevision: 6, featureId: laterFeature }] : []),
    ],
  };
}

const both = flowLayout(true, true);
function savedAfter(layout: StorySaveLayout, stageId: string, checkpoint: string): StorySave {
  const stageIndex = layout.stages.findIndex(stage => stage.id === stageId);
  const ids = layout.stages[stageIndex].steps.map(step => step.eventId);
  expect(ids, checkpoint).toContain(checkpoint);
  return { ...newStoryState(EXPERIENCE_STEP_LAYOUT, layout), phase: 'stage', stageIndex,
    stepsDone: ids.slice(0, ids.indexOf(checkpoint) + 1), choices: { [checkpoint]: 'recorded-choice' }, stepElapsed: 17 };
}

const next = (save: StorySave) => both.stages[save.stageIndex].steps.find(step => !save.stepsDone.includes(step.eventId))?.eventId;
const restore = (save: unknown) => parseStorySave(JSON.parse(JSON.stringify(save)), both)!;

describe('independent feature rollouts sharing a revision', () => {
  it.each([
    { source: flowLayout(false, true), stage: 'high-school', checkpoint: trip, skipped: [firstNight, lesson] },
    { source: flowLayout(true, false), stage: 'later', checkpoint: retire, skipped: [week] },
  ])('preserves the next action in $stage when another stage already supplied revision 6', test => {
    const raw = savedAfter(test.source, test.stage, test.checkpoint);
    expect(raw.stepRevision).toBe(6);
    const sourceNext = test.source.stages[raw.stageIndex].steps.find(step => !raw.stepsDone.includes(step.eventId))?.eventId;
    const restored = restore(raw);
    expect(restored.stepsDone).toEqual(expect.arrayContaining([...raw.stepsDone, ...test.skipped]));
    expect(next(restored)).toBe(sourceNext);
    expect(restored.choices).toEqual(raw.choices);
    expect(restored.stepElapsed).toBe(raw.stepElapsed);
    expect(new Set(restored.stepFeatures)).toEqual(new Set([highSchoolFeature, laterFeature]));
    expect(restore(restored)).toEqual(restored);
  });

  it('does not skip a routine already installed in the saved flow even if its numeric revision is older', () => {
    const raw = { ...savedAfter(both, 'later', retire), stepRevision: 1 };
    const restored = restore(raw);
    expect(restored.stepsDone).toEqual(raw.stepsDone);
    expect(next(restored)).toBe(week);
    expect(restored.choices).toEqual(raw.choices);
  });

  it('leaves a new high-school lesson available after its introduction', () => {
    const raw = savedAfter(both, 'high-school', firstNight);
    expect(next(restore(raw))).toBe(lesson);
    expect(restore(raw)).toEqual(raw);
  });

  it('adopts the current flow before its checkpoint without completing any unplayed step', () => {
    const source = flowLayout(true, false);
    const raw = savedAfter(source, 'later', 'story.later.parents');
    const restored = restore(raw);
    expect(restored.stepsDone).toEqual(raw.stepsDone);
    expect(restored.stepsDone).not.toContain(retire);
    expect(restored.stepsDone).not.toContain(week);
    expect(restored.stepFeatures).toContain(laterFeature);
    const afterRetirement = { ...restored, stepsDone: [...restored.stepsDone, retire],
      choices: { ...restored.choices, [retire]: 'retire' } };
    expect(next(restore(afterRetirement))).toBe(week);
  });

  it('treats a recorded empty feature list as known absence, independently of the revision number', () => {
    const raw = { ...savedAfter(flowLayout(false, false), 'later', retire), stepRevision: 20, stepFeatures: [] };
    const restored = restore(raw);
    expect(restored.stepsDone).toContain(week);
    expect(next(restored)).toBe('story.later.refund-call');
    expect(restored.stepRevision).toBe(20);
  });
});

describe('untagged saves made before independent rollout tracking', () => {
  it('recognizes an old high-school checkpoint without the mandatory introduction despite revision 6', () => {
    const raw = { ...savedAfter(flowLayout(false, true), 'high-school', trip), stepFeatures: undefined };
    const restored = restore(raw);
    expect(restored.stepsDone).toEqual(expect.arrayContaining([firstNight, lesson, trip]));
    expect(restored.choices).toEqual(raw.choices);
    expect(restore(restored)).toEqual(restored);
  });

  it('keeps an untagged high-school save that already completed the new introduction on its next lesson', () => {
    const raw = { ...savedAfter(both, 'high-school', firstNight), stepFeatures: undefined };
    const restored = restore(raw);
    expect(restored.stepsDone).toEqual(raw.stepsDone);
    expect(next(restored)).toBe(lesson);
  });

  it('does not identify an untagged revision 6 retirement save as an absent routine without evidence', () => {
    const raw = { ...savedAfter(flowLayout(true, false), 'later', retire), stepFeatures: undefined };
    const restored = restore(raw);
    expect(restored.stepsDone).not.toContain(week);
    expect(next(restored)).toBe(week);
    expect(restore(restored)).toEqual(restored);
  });

  it('retains the numeric migration for untagged saves from before the routine rollout', () => {
    const raw = { ...savedAfter(flowLayout(true, false), 'later', retire), stepRevision: 5, stepFeatures: undefined };
    const restored = restore(raw);
    expect(restored.stepsDone).toContain(week);
    expect(next(restored)).toBe('story.later.refund-call');
  });
});

describe('feature metadata round trips', () => {
  it('records a known empty list when the supplied layout has not introduced any named flow yet', () => {
    const base = flowLayout(false, false);
    const fresh = newStoryState(EXPERIENCE_STEP_LAYOUT, base);
    expect(fresh.stepFeatures).toEqual([]);
    const older = { ...fresh, stepFeatures: undefined };
    expect(parseStorySave(older, base)?.stepFeatures).toEqual([]);
  });

  it('retains unknown feature IDs and removes duplicates without dropping saved progress', () => {
    const raw = { ...savedAfter(both, 'later', retire),
      stepFeatures: [laterFeature, 'future-flow-v2', highSchoolFeature, laterFeature] };
    const restored = restore(raw);
    expect(restored.stepFeatures).toEqual([laterFeature, 'future-flow-v2', highSchoolFeature]);
    expect(restored.stepsDone).toEqual(raw.stepsDone);
    expect(restored.choices).toEqual(raw.choices);
    expect(parseStorySave(restored)?.stepFeatures).toEqual(restored.stepFeatures);
    const throughAnotherBranch = parseStorySave(restored, flowLayout(false, true))!;
    expect(throughAnotherBranch.stepFeatures).toEqual(restored.stepFeatures);
    expect(restore(throughAnotherBranch)).toEqual(restored);
    expect(restore(restored)).toEqual(restored);
  });

  it.each([null, 'later-week-v1', {}, [7], ['']])('does not turn malformed feature metadata into known absence: %j', stepFeatures => {
    const raw = { ...savedAfter(both, 'later', retire), stepFeatures };
    expect(next(restore(raw))).toBe(week);
  });

  it.each(['milestone', 'finished'] as const)('keeps completed progress closed in phase %s', phase => {
    const raw = { ...savedAfter(flowLayout(true, false), 'later', retire), phase };
    const restored = restore(raw);
    expect(restored.phase).toBe(phase);
    expect(restored.stepsDone).toEqual(raw.stepsDone);
    expect(restored.choices).toEqual(raw.choices);
  });
});
