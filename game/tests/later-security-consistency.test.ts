import { describe, expect, it } from 'vitest';
import { LATER_GAME_INITIAL_TOTAL_YEN, LATER_GAME_PAGES, LATER_GAME_PURCHASE_LINES, LATER_GAME_PURCHASES } from '../src/data/later-game';
import { LATER_CITY_CONTACT, LATER_REFUND_WEB_PAGES } from '../src/data/later-refund-call';
import { LifeEventDirector } from '../src/events/director';
import { dialogReply } from '../src/events/dialog';
import { LifeState } from '../src/events/life-state';
import { WebModel } from '../src/phone/web/model';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS, STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { APP_SCREENS } from '../src/story/experience/app-screens';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { LATER_CHILD_GAME, LATER_NEPHEW_GAME } from '../src/story/experience/later-game';
import { LATER_REFUND_AFTERMATH, LATER_REFUND_CALL } from '../src/story/experience/later-refund-call';
import { assertSavedStoryChoices } from '../src/story/experience/registry';
import { evaluateLife } from '../src/story/score';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';

const events = [LATER_CHILD_GAME.event, LATER_NEPHEW_GAME.event, LATER_REFUND_CALL.event, LATER_REFUND_AFTERMATH];
const areaId = 'neighbor-home-interior';

describe('later security tasks use consistent evidence and actions', () => {
  it('shows the same initial 30,000 yen purchases in both decision screens and the searchable record', () => {
    expect(LATER_GAME_PURCHASES.reduce((sum, item) => sum + item.amountYen, 0)).toBe(30_000);
    expect(LATER_GAME_INITIAL_TOTAL_YEN).toBe(30_000);
    expect(LATER_GAME_PAGES[0].paragraphs).toEqual(LATER_GAME_PURCHASE_LINES);
    for (const { event } of [LATER_CHILD_GAME, LATER_NEPHEW_GAME]) {
      const screen = APP_SCREENS[event.id];
      expect(screen.body.slice(0, LATER_GAME_PURCHASE_LINES.length)).toEqual(LATER_GAME_PURCHASE_LINES);
      expect(screen.body.join(' ')).not.toMatch(/60,000|6,000.*10/);
    }
    const repeated = LATER_NEPHEW_GAME.event.choices.find(choice => choice.id === 'pay')!;
    expect(repeated.score!.moneyYen).toBe(-LATER_GAME_INITIAL_TOTAL_YEN * 2);
    expect(dialogReply(undefined, repeated.result).lines.join(' ')).toMatch(/翌月.*合計60,000円/);
  });

  it('makes leaving approval off visible and leaves device settings unchanged on that branch', () => {
    const event = LATER_CHILD_GAME.event;
    expect(APP_SCREENS[event.id].actions!.scold).toContain('承認はオフのまま');
    const life = new LifeEventDirector(events);
    expect(life.begin(event.id, { areaId })).not.toBeNull();
    expect(life.choose('scold')?.choice.id).toBe('scold');
    expect(life.state.flag('later.device.approval-on')).toBe(false);
    expect(life.state.flag('later.device.card-removed')).toBe(false);
  });

  it('keeps review reversible and saves the actual approval/card changes after choosing settings', () => {
    const event = LATER_NEPHEW_GAME.event;
    const life = new LifeEventDirector(events);
    life.begin(event.id, { areaId });
    expect(life.choose('review')?.deferred).toBe(true);
    expect(life.state.experienced(event.id)).toBe(false);
    expect(life.state.flag('later.device.approval-on')).toBe(false);
    life.begin(event.id, { areaId });
    expect(life.choose('settings')?.choice.id).toBe('settings');
    const restored = LifeState.from(life.state.toJSON());
    expect(restored.flag('later.device.approval-on')).toBe(true);
    expect(restored.flag('later.device.card-removed')).toBe(true);
  });

  it('can confirm the city contact after ending the call without visiting a parent', () => {
    const event = LATER_REFUND_CALL.event;
    const life = new LifeEventDirector(events);
    life.begin(event.id, { areaId });
    expect(life.choose('review')?.deferred).toBe(true);
    expect(life.state.experienced(event.id)).toBe(false);
    const web = new WebModel({ pages: LATER_REFUND_WEB_PAGES });
    expect(web.search('役場 代表番号')).toBe(true);
    expect(web.search('市役所 代表番号')).toBe(true); // 旧来の言い方でも公式案内に届く
    expect(web.open(LATER_CITY_CONTACT)).toBe(true);
    expect(APP_SCREENS[event.id].alert).toBeUndefined();
    expect(APP_SCREENS[event.id].body.join(' ')).toContain('着信メモ');
    life.begin(event.id, { areaId });
    expect(life.choose('family')?.choice.id).toBe('family');
    expect(life.state.experienced(event.id + '.family')).toBe(false);
    expect(life.state.experienced(event.id + '.father')).toBe(false);
  });

  it('leads from recognizing the transfer directly to a response and preserves the separate outcomes', () => {
    const life = new LifeEventDirector(events);
    life.begin(LATER_REFUND_CALL.event.id, { areaId });
    const sent = life.choose('atm')!;
    const responseIntro = LATER_REFUND_AFTERMATH.intro;
    const immediate = dialogReply(undefined, [...sent.choice.result, ...responseIntro]).lines.join(' ');
    expect(immediate).not.toMatch(/数日|ニュース|母と|母に/);
    expect(LATER_REFUND_AFTERMATH.speaker).toBe('自分');
    expect(life.begin(LATER_REFUND_AFTERMATH.id, { areaId })).not.toBeNull();
    const reported = life.choose('police')!;
    expect(reported.choice.id).toBe('police');
    expect(dialogReply(undefined, reported.choice.result).lines.join(' ')).toContain('残っていた資金');
    const result = evaluateLife({
      [LATER_REFUND_CALL.event.id]: sent.choice.id,
      [LATER_REFUND_AFTERMATH.id]: reported.choice.id,
    }, 0, events);
    expect(result).toMatchObject({ damages: 1, responses: 1, judgments: { risky: 1 } });
  });

  it('preserves all existing choice scores and memories for saved runs', () => {
    const ids = new Set(events.map(event => event.id));
    expect(() => assertSavedStoryChoices(STORY_EVENTS.filter(event => ids.has(event.id)), events)).not.toThrow();
  });

  it('offers prompt reporting in a resumed zero-balance run without creating a cash recovery bonus', () => {
    const stageIndex = STORY_EXPERIENCES.layout.stages.findIndex(stage => stage.id === 'later');
    const stage = STORY_EXPERIENCES.layout.stages[stageIndex];
    const stepIndex = stage.steps.findIndex(step => step.eventId === LATER_REFUND_AFTERMATH.id);
    const saved = {
      ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
      phase: 'stage' as const, stageIndex,
      stepsDone: stage.steps.slice(0, stepIndex).map(step => step.eventId),
      choices: { 'story.univ.living': 'home', 'story.work.account-sale': 'check',
        'story.later.retire': 'retire', [LATER_REFUND_CALL.event.id]: 'atm' },
    };
    const state = new LifeState();
    for (const [id, choice] of Object.entries(saved.choices)) state.record(id, choice);
    const life = new LifeEventDirector(storyExperienceEvents(state), state);
    const story = StoryDirector.resume(saved, life);
    const assets = new PlayerAssets({ moneyYen: 0, items: [] });
    story.attach({
      experienceAssets: assets, areaId: () => areaId, say: () => true, warp: () => false,
      setPhoneOwned: () => {}, changeMoney: delta => assets.changeMoney(delta).ok,
      addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id),
      money: () => assets.moneyYen, notice: () => {}, deliverMail: () => {},
    });
    expect(story.currentStep?.eventId).toBe(LATER_REFUND_AFTERMATH.id);
    story.observeExperiencePhone({ type: 'mail', target: 'later-refund-followup' });
    story.tick(0, true);
    expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(['silent', 'report-now']);
    const reported = life.choose('report-now');
    expect(reported).not.toBeNull();
    story.onLifeOutcome(reported!);
    expect(assets.moneyYen).toBe(0);
    expect(story.choices[LATER_REFUND_AFTERMATH.id]).toBe('report-now');
    expect(evaluateLife(story.choices, assets.moneyYen, STORY_EXPERIENCE_EVALUATION))
      .toMatchObject({ damages: 1, responses: 1 });
    const legacy = STORY_EXPERIENCE_EVALUATION.find(event => event.id === LATER_REFUND_AFTERMATH.id)!;
    expect(legacy.choices!.find(choice => choice.id === 'police')!.score!.moneyYen).toBe(100_000);
  });
});
