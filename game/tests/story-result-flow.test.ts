import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { STORY_ADVANCE_GO, STORY_BED_KEY, STORY_BEDROOM, STORY_STAGES } from '../src/story/config';
import { StoryDirector, type StoryHost } from '../src/story/director';
import { STORY_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { evaluateLife, type LifeEvaluation } from '../src/story/score';
import { newStoryState, parseStorySave, type StorySave } from '../src/story/state';

function setup(saved?: StorySave) {
  const state = saved ?? {
    ...newStoryState(), phase: 'milestone' as const, stageIndex: STORY_STAGES.length - 1,
    bikeChoice: 'site-a', choices: { 'story.jh.club': 'culture', 'story.work.usb': 'report' },
  };
  const progress = new LifeState();
  const life = new LifeEventDirector(state.stepLayout ? storyExperienceEvents(progress) : STORY_EVENTS, progress);
  const story = StoryDirector.resume(state, life);
  let dialog = false;
  let money = 600_000;
  let areaId = STORY_BEDROOM.areaId;
  const showResult = vi.fn<(evaluation: LifeEvaluation) => void>();
  const host: StoryHost = {
    experienceAssets: new PlayerAssets(),
    say: () => { dialog = true; return true; }, warp: () => true, areaId: () => areaId,
    setPhoneOwned: () => {}, changeMoney: delta => { money += delta; return true; },
    addItem: () => true, money: () => money, itemCount: () => 0, notice: () => {}, deliverMail: () => {}, showResult,
  };
  story.attach(host);
  const chooseAtBed = (choiceId: string) => {
    areaId = STORY_BEDROOM.areaId;
    story.onMapEvent({ type: 'interact', areaId: STORY_BEDROOM.areaId, interactionId: 'bed', eventKey: STORY_BED_KEY });
    const outcome = life.choose(choiceId);
    expect(outcome).not.toBeNull();
    story.onLifeOutcome(outcome!);
  };
  return { story, life, showResult, host, chooseAtBed, tick: () => story.tick(0, !dialog),
    talkAtHome: (eventKey: string) => {
      areaId = 'home-family-interior';
      return story.onMapEvent({ type: 'interact', areaId, interactionId: eventKey, eventKey });
    },
    closeDialog: () => { dialog = false; }, get dialog() { return dialog; } };
}

describe('dedicated life reflection flow', () => {
  it('waits for the final milestone dialogue, then finishes before opening exactly once', () => {
    const t = setup();
    let savedAtOpen: StorySave | undefined;
    t.showResult.mockImplementation(() => { savedAtOpen = t.story.save(); });
    t.chooseAtBed(STORY_ADVANCE_GO);
    t.tick();
    expect(t.dialog).toBe(true);
    expect(t.story.phase).toBe('milestone');
    expect(t.showResult).not.toHaveBeenCalled();
    t.tick();
    expect(t.showResult).not.toHaveBeenCalled();
    t.closeDialog();
    t.tick();
    expect(t.story.phase).toBe('finished');
    expect(savedAtOpen?.phase).toBe('finished');
    expect(t.showResult).toHaveBeenCalledExactlyOnceWith(evaluateLife(t.story.choices, 600_000, STORY_EVENTS));
    for (let i = 0; i < 10; i++) t.tick();
    expect(t.showResult).toHaveBeenCalledTimes(1);
    expect(t.dialog).toBe(false);
  });

  it('staying at the final milestone leaves exploration available without a result', () => {
    const t = setup();
    t.chooseAtBed('stay');
    for (let i = 0; i < 5; i++) t.tick();
    expect(t.story.phase).toBe('milestone');
    expect(t.showResult).not.toHaveBeenCalled();
    expect(t.dialog).toBe(false);
  });

  it('an earlier milestone still advances to the next stage', () => {
    const t = setup({ ...newStoryState(), phase: 'milestone', stageIndex: 0, bikeChoice: 'site-a' });
    t.chooseAtBed(STORY_ADVANCE_GO);
    t.tick();
    t.closeDialog();
    // 中学から高校へは「2ヶ月後」の札を挟む（#290）。
    for (let i = 0; i < 3 && t.story.phase !== 'stage'; i++) { t.tick(); t.closeDialog(); }
    t.tick();
    expect(t.story.phase).toBe('stage');
    expect(t.story.stage.id).toBe(STORY_STAGES[1].id);
    expect(t.showResult).not.toHaveBeenCalled();
  });

  it('restores finished history without replaying the ending and recalculates from current money', () => {
    const t = setup();
    t.chooseAtBed(STORY_ADVANCE_GO);
    t.tick();
    t.closeDialog();
    t.tick();
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
    const resumed = setup(saved);
    resumed.tick();
    expect(resumed.story.phase).toBe('finished');
    expect(resumed.story.choices).toEqual(t.story.choices);
    expect(resumed.showResult).not.toHaveBeenCalled();
    expect(resumed.story.evaluate()).toEqual(t.story.evaluate());
    resumed.host.changeMoney(-10_000);
    expect(resumed.story.evaluate().moneyYen).toBe(590_000);
    expect(resumed.story.evaluate().dailyMemories).toEqual(t.story.evaluate().dailyMemories);
  });
});


describe('the last later-life step after reunion', () => {
  const grandchild = 'story.later.grandchild';
  const stageIndex = STORY_STAGES.findIndex(stage => stage.id === 'later');

  function resumeAfterReunion(partner: 'career' | 'marry', alreadyMetGrandchild = false) {
    const oldSave = {
      ...newStoryState(), phase: 'stage', stageIndex,
      stepsDone: ['story.later.promotion', partner === 'career' ? 'story.later.nephew-game' : 'story.later.child-game',
        'story.later.parents', 'story.later.retire', 'story.later.refund-call', 'story.later.reunion',
        ...(alreadyMetGrandchild ? [grandchild] : [])],
      choices: { 'story.work.partner': partner, 'story.later.refund-call': 'family', 'story.later.reunion': 'talk',
        ...(alreadyMetGrandchild ? { [grandchild]: 'safety' } : {}) },
    };
    return setup(parseStorySave(oldSave, STORY_EXPERIENCES.layout)!);
  }

  it('reaches the final milestone with no grandchild entry after choosing separate lives', () => {
    const t = resumeAfterReunion('career');
    const expected = evaluateLife(t.story.choices, 600_000, STORY_EXPERIENCE_EVALUATION);
    t.tick();
    expect(t.life.pending).toBeNull();
    expect(t.story.phase).toBe('milestone');
    expect(t.story.choices).not.toHaveProperty([grandchild]);
    t.tick();
    t.closeDialog();
    t.chooseAtBed(STORY_ADVANCE_GO);
    t.tick();
    t.closeDialog();
    t.tick();
    expect(t.story.phase).toBe('finished');
    expect(t.showResult).toHaveBeenCalledExactlyOnceWith(expected);
    expect(expected.judgments).toEqual({ safe: 1, normal: 0, risky: 0 });
  });

  it('keeps the old grandchild choice and evaluation without replaying the event', () => {
    const t = resumeAfterReunion('career', true);
    t.tick();
    expect(t.story.phase).toBe('milestone');
    expect(t.life.pending).toBeNull();
    expect(t.story.choices[grandchild]).toBe('safety');
    expect(t.story.evaluate()).toEqual(evaluateLife(t.story.choices, 600_000, STORY_EVENTS));
    expect(t.story.evaluate().dailyMemories).toContain('孫に、自分の経験から怪しいメールやサイトの見分け方を教えた。');
  });

  it('keeps the anniversary and grandchild steps required after choosing marriage', () => {
    const t = resumeAfterReunion('marry');
    // 結婚した人は、再会のあとに結婚記念日、その次に孫の出来事がある。
    expect(t.story.currentStep?.eventId).toBe('story.later.partner-time');
    t.tick();
    expect(t.life.pending).toBeNull();
    t.talkAtHome('later.partner');
    expect(t.life.pending?.event.id).toBe('story.later.partner-time');
    t.story.onLifeOutcome(t.life.choose('cook')!);
    t.closeDialog();
    expect(t.story.currentStep?.eventId).toBe(grandchild);
    t.tick();
    expect(t.story.phase).toBe('stage');
    expect(t.life.pending).toBeNull();
    t.talkAtHome('later.grandchild');
    expect(t.life.pending?.event.id).toBe(grandchild);
    const outcome = t.life.choose('safety')!;
    t.story.onLifeOutcome(outcome);
    t.closeDialog();
    t.tick();
    expect(t.story.phase).toBe('milestone');
  });
});
