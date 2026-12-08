import { describe, expect, it } from 'vitest';
import { WORK_FOUND_USB } from '../src/data/work-usb';
import { LifeEventDirector } from '../src/events/director';
import { dialogReply } from '../src/events/dialog';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { meetsCondition } from '../src/story/director';
import { STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { assertSavedStoryChoices, beginExperienceScene, findExperienceScene } from '../src/story/experience/registry';
import { finishWorkUsbHandoff, WORK_BANK_FRAUD, WORK_USB, WORK_USB_OBJECT, WORK_USB_PC } from '../src/story/experience/work-followups';
import { workEvaluationEvents } from '../src/story/experience/work-history';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { evaluateLife, type StoryChoiceDef } from '../src/story/score';

const usbId = 'story.work.usb';
const bankId = 'story.work.bank-fraud';
const trainingId = 'story.later.training';

describe('work incident responses and their final memories', () => {
  it('can resume a deferred USB choice, return the item once, and credit the response separately from the unsafe connection', () => {
    let state = new LifeState();
    let life = new LifeEventDirector(storyExperienceEvents(state), state);
    let assets = new PlayerAssets();
    const position = { stageId: 'work', stepId: usbId };
    const use = (eventKey: string) => {
      const signal = { type: 'interact' as const, areaId: 'office-interior', eventKey, interactionId: eventKey };
      const scene = findExperienceScene(WORK_REGISTRATION.scenes, position, state, signal);
      return scene && beginExperienceScene(scene, position, life, assets, signal);
    };

    expect(use(WORK_USB_OBJECT.eventKey)?.kind).toBe('started');
    expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);
    expect(use(WORK_USB_PC.eventKey)?.kind).toBe('started');
    expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(['plug-report', 'back']);
    expect(life.choose('plug')).toBeNull();
    const back = life.choose('back')!;
    expect(finishWorkUsbHandoff(assets, back)).toBeUndefined();
    expect(state.experienced(usbId)).toBe(false);

    const saved = JSON.parse(JSON.stringify({ life: state.toJSON(), assets: assets.snapshot() }));
    state = LifeState.from(saved.life);
    life = new LifeEventDirector(storyExperienceEvents(state), state);
    assets = new PlayerAssets(saved.assets);
    expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);
    expect(use(WORK_USB_OBJECT.eventKey)).toBeUndefined();
    expect(use(WORK_USB_PC.eventKey)?.kind).toBe('started');
    const outcome = life.choose('plug-report')!;
    expect(outcome.lines.join('')).toContain('作業を止めて情報システムへ連絡');
    expect(finishWorkUsbHandoff(assets, outcome)).toEqual({ ok: true });
    expect(assets.quantity(WORK_FOUND_USB.id)).toBe(0);
    expect(use(WORK_USB_PC.eventKey)).toBeUndefined();
    expect(finishWorkUsbHandoff(assets, { ...outcome, replayed: true })).toBeUndefined();
    expect(state.chose(usbId, 'plug-report')).toBe(true);

    const evaluation = evaluateLife({ [usbId]: 'plug-report' }, assets.moneyYen, STORY_EXPERIENCE_EVALUATION);
    expect(evaluation).toMatchObject({ judgments: { safe: 0, normal: 0, risky: 1 }, damages: 1, responses: 1,
      security: { judgment: 0, response: 100 } });
    expect(evaluation.securityMemories).toEqual([(outcome.choice as StoryChoiceDef).memory]);
    expect(evaluation.securityMemories[0]).toContain('調査に協力');
  });

  it('keeps old USB and bank scores and memories unchanged when the new response choices are added', () => {
    const old = [WORK_USB, WORK_BANK_FRAUD];
    const catalog = workEvaluationEvents(old);
    expect(() => assertSavedStoryChoices(old, catalog)).not.toThrow();
    for (const event of old) {
      for (const choice of event.choices.filter(choice => !('defer' in choice && choice.defer))) {
        const saved = { [event.id]: choice.id };
        expect(evaluateLife(saved, 450_000, STORY_EXPERIENCE_EVALUATION)).toEqual(evaluateLife(saved, 450_000, old));
      }
    }
    expect(evaluateLife({ [usbId]: 'plug' }, 450_000, catalog).responses).toBe(0);
    expect(workEvaluationEvents(catalog).map(event => event.choices?.length)).toEqual(catalog.map(event => event.choices?.length));
  });

  it.each(['university', 'vocational', 'employment'] as const)('records banking actions without asserting an unconfirmed cause on the %s route', route => {
    for (const [choiceId, expectedCost, responses] of [['delay-review', -400_000, 0], ['stop-report', -100_000, 1]] as const) {
      const state = new LifeState();
      state.apply([{ kind: 'flag', flag: `hs.route.${route}` }]);
      const life = new LifeEventDirector(storyExperienceEvents(state), state);
      expect(life.begin(bankId, { areaId: 'office-interior' })).not.toBeNull();
      expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(['delay-review', 'stop-report']);
      for (const retired of ['leave', 'report', 'leave-post-school', 'report-post-school']) expect(life.choose(retired)).toBeNull();
      const outcome = life.choose(choiceId)!;
      const choice = outcome.choice as StoryChoiceDef;
      expect(choice.score?.moneyYen).toBe(expectedCost);
      const evaluation = evaluateLife({ [bankId]: choiceId }, 500_000 + expectedCost, STORY_EXPERIENCE_EVALUATION);
      expect(evaluation).toMatchObject({ damages: 1, responses, securityMemories: [choice.memory] });
      expect(evaluation.securityMemories.join('')).not.toMatch(/Wi-Fi|ログインした結果|大学/);
      expect(evaluation.securityMemories.join('')).toContain('原因');
    }
  });

  it.each(['plug', 'plug-report'])('connects saved USB choice %s to later training without awarding the same response again', choiceId => {
    const state = new LifeState();
    state.record(usbId, choiceId);
    const training = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'later')!.steps.find(step => step.eventId === trainingId)!;
    expect(meetsCondition(training.when!, { [usbId]: choiceId })).toBe(true);
    expect(meetsCondition(training.when!, { [usbId]: 'report' })).toBe(false);
    const life = new LifeEventDirector(storyExperienceEvents(state), state);
    const introduction = life.begin(trainingId, { areaId: 'office-interior' });
    expect(introduction?.lines.join('')).toContain('当時の調査と対応は済んでいる');
    const before = evaluateLife({ [usbId]: choiceId }, 450_000, STORY_EXPERIENCE_EVALUATION);
    const outcome = life.choose('review-procedure')!;
    expect((outcome.choice as StoryChoiceDef).score?.response).toBeUndefined();
    const after = evaluateLife({ [usbId]: choiceId, [trainingId]: 'review-procedure' }, 450_000, STORY_EXPERIENCE_EVALUATION);
    expect(after.responses).toBe(before.responses);
    expect(after.security.response).toBe(before.security.response);
  });

  it('connects the actual company settings to the investigation without claiming a confirmed leak source', () => {
    const state = new LifeState();
    const event = storyExperienceEvents(state).find(item => item.id === 'story.work.account-takeover')!;
    state.record('story.work.account-setup', 'reuse');
    state.record('story.work.project', 'records');
    const intro = dialogReply(event.speaker, event.intro).lines.join('');
    expect(intro).toContain('報告会から数週間');
    expect(intro).not.toContain('配属1年目');
    expect(intro).toContain('追加の認証は設定されていませんでした');
    expect(intro).toContain('可能性も含め');
    expect(intro).toContain('原因は調査中');
  });
});
