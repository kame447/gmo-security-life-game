import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { HS_CAREER_ALTERNATE, HS_CAREER_CHECK, HS_CAREER_RETRY } from '../src/story/experience/hs-career';
import { HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID } from '../src/story/experience/hs-career-flow';
import { renderHighSchoolCareerChoice } from '../src/story/experience/hs-career-controls';
import { HS_FESTIVAL_ID, HS_PART_TIME_ID, HS_TRIP_ID } from '../src/story/experience/hs-daily';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { HS_FLOW_REGISTRATION } from '../src/story/hs-flow';
import { renderHighSchoolSchoolChoice } from '../src/story/experience/hs-school-controls';
import { renderHighSchoolTrip, renderHighSchoolTripPlan } from '../src/story/experience/hs-trip-controls';
import { shopDom } from './fixtures/shop-review-dom';

const tripPlayback = vi.hoisted(() => ({ finish: undefined as undefined | (() => void) }));
vi.mock('../src/scenes/cutscene', () => ({
  playCutscene: vi.fn((_container: HTMLElement, _scene: unknown, finish: () => void) => { tripPlayback.finish = finish; }),
}));

function pending(eventId: string): PendingLifeChoice {
  const event = HS_FLOW_REGISTRATION.events.find(item => item.id === eventId);
  if (!event) throw new Error(`Missing event ${eventId}`);
  return { event, areaId: 'high-school-career-interior', interactionId: 'high-school-teacher' };
}

function button(view: HTMLElement, label: string): HTMLButtonElement {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(item => item.textContent === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}

function textOf(view: HTMLElement): string {
  return [view.textContent ?? '', ...Array.from(view.children).map(child => textOf(child as HTMLElement))].join('\n');
}

function dom(): HTMLElement {
  const { document } = shopDom();
  const create = document.createElement;
  document.createElement = (tag: string) => {
    const node = create(tag);
    if (tag === 'canvas') Object.assign(node, { getContext: () => null });
    return node;
  };
  return document.createElement('div') as unknown as HTMLElement;
}

function schoolAction(view: HTMLElement, id: string): HTMLButtonElement {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(item => item.dataset.schoolAction === id);
  if (!found) throw new Error(`Missing school action: ${id}`);
  return found;
}

afterEach(() => { vi.unstubAllGlobals(); tripPlayback.finish = undefined; });

describe('high-school selection controls', () => {
  it.each(['apply-info', 'apply-econ', 'apply-edu', 'vocational', 'employment'])(
    'keeps the %s application pending until its answer has been reviewed and submitted once', application => {
      shopDom();
      const life = new LifeState();
      life.record(HS_CAREER_CHECK, application);
      const saved = life.toJSON();
      const choose = vi.fn();
      const view = renderHighSchoolCareerChoice(pending(HS_CAREER_EXAM_ID), choose, life)!;
      expect(view.dataset.careerStage).toBe('arrival');
      button(view, '受付で持ち物を確認する').click();
      expect(view.dataset.careerStage).toBe('arrival');
      expect(choose).not.toHaveBeenCalled();
      expect(textOf(view)).toContain('指定された席へ進もう');
      button(view, '会場に入る').click();
      expect(view.dataset.careerStage).toBe('task');
      const review = button(view, '回答を見直す');
      expect(review.disabled).toBe(true);
      // Calling the listener directly still cannot advance an unanswered task.
      review.click();
      expect(view.dataset.careerStage).toBe('task');
      const answers = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).filter(item => item.dataset.answerId);
      expect(answers.length).toBeGreaterThan(1);
      answers[0].click();
      expect(choose).not.toHaveBeenCalled();
      review.click();
      expect(view.dataset.careerStage).toBe('review');
      expect(textOf(view)).toContain(answers[0].textContent);
      const firstReview = textOf(view);
      button(view, '回答に戻る').click();
      const revised = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).filter(item => item.dataset.answerId)[1];
      revised.click();
      button(view, '回答を見直す').click();
      expect(textOf(view)).toContain(revised.textContent);
      expect(textOf(view)).not.toBe(firstReview);
      expect(choose).not.toHaveBeenCalled();
      expect(life.toJSON()).toEqual(saved);
      const submit = button(view, application.startsWith('apply-') ? '答案を提出する' : '説明を終える');
      submit.click();
      submit.click();
      expect(choose.mock.calls).toEqual([[application]]);
    },
  );

  it('uses the second-round application rather than the first one', () => {
    shopDom();
    const life = new LifeState();
    life.record(HS_CAREER_CHECK, 'apply-info');
    life.record(HS_CAREER_RETRY, 'employment');
    const choose = vi.fn();
    const view = renderHighSchoolCareerChoice(pending(HS_CAREER_RETRY_EXAM_ID), choose, life)!;
    expect(textOf(view)).toContain('地域の店の面接室');
    expect(textOf(view)).not.toContain('大学の試験室');
    button(view, '会場に入る').click();
    Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(item => item.dataset.answerId)!.click();
    button(view, '回答を見直す').click();
    button(view, '説明を終える').click();
    expect(choose.mock.calls).toEqual([['employment']]);
  });

  it('can compare and change the alternative candidate without submitting either one early', () => {
    shopDom();
    const choose = vi.fn();
    const view = renderHighSchoolCareerChoice(pending(HS_CAREER_ALTERNATE), choose, new LifeState())!;
    const candidate = (id: string) => Array.from(view.querySelectorAll<HTMLButtonElement>('button'))
      .find(item => item.dataset.careerCandidate === id)!;
    candidate('apply-university').click();
    expect(view.dataset.careerStage).toBe('confirm');
    expect(textOf(view)).toContain('受け入れ条件');
    expect(choose).not.toHaveBeenCalled();
    button(view, '候補の比較に戻る').click();
    candidate('apply-employment').click();
    expect(textOf(view)).toContain('新人研修のある地域の店');
    expect(choose).not.toHaveBeenCalled();
    const submit = button(view, '内容を確認して申し込む');
    submit.click();
    submit.click();
    expect(choose.mock.calls).toEqual([['apply-employment']]);
  });
});

describe('high-school everyday tasks', () => {
  it('lets a lesson answer be corrected before recording its selected learning method', () => {
    const container = dom(), choose = vi.fn(), life = new LifeState();
    expect(renderHighSchoolSchoolChoice(container, pending(HS_SCHOOL_LIFE.lesson), choose, life)).toBe(true);
    // The exercise follows the teacher's explanation: the board summary stays visible with the practice problem.
    expect(textOf(container)).toContain('手元に残る金額＝売上−材料費');
    schoolAction(container, 'lesson-solve').click();
    schoolAction(container, 'lesson-answer-sales').click();
    expect(textOf(container)).toContain('3,000−1,800＝1,200円');
    expect(choose).not.toHaveBeenCalled();
    expect(Array.from(container.querySelectorAll<HTMLButtonElement>('button')).some(item => item.dataset.schoolAction === 'finish')).toBe(false);
    schoolAction(container, 'lesson-answer-profit').click();
    expect(choose).not.toHaveBeenCalled();
    expect(textOf(container)).toContain('チャイムが鳴った');
    const finish = schoolAction(container, 'finish');
    finish.click(); finish.click();
    expect(choose.mock.calls).toEqual([['solve']]);
  });

  it('lets an activity trial be abandoned and another activity chosen without recording the trial', () => {
    const container = dom(), choose = vi.fn(), life = new LifeState();
    const before = life.toJSON();
    renderHighSchoolSchoolChoice(container, pending(HS_SCHOOL_LIFE.activity), choose, life);
    schoolAction(container, 'activity-preview-badminton').click();
    schoolAction(container, 'activity-try-back').click();
    schoolAction(container, 'activity-back').click();
    expect(choose).not.toHaveBeenCalled();
    schoolAction(container, 'activity-preview-photography').click();
    schoolAction(container, 'activity-try-close').click();
    expect(choose).not.toHaveBeenCalled();
    expect(life.toJSON()).toEqual(before);
    const finish = schoolAction(container, 'finish');
    finish.click(); finish.click();
    expect(choose.mock.calls).toEqual([['photography']]);
  });

  it('requires practice and a response during the performance before committing the club experience', () => {
    const container = dom(), choose = vi.fn(), life = new LifeState();
    renderHighSchoolSchoolChoice(container, pending(HS_SCHOOL_LIFE.badminton), choose, life);
    schoolAction(container, 'club-prepare-prepare-practice').click();
    schoolAction(container, 'club-practice-back').click();
    expect(choose).not.toHaveBeenCalled();
    schoolAction(container, 'club-performance').click();
    schoolAction(container, 'club-perform-cover').click();
    expect(textOf(container)).toContain('練習した声かけ');
    expect(choose).not.toHaveBeenCalled();
    const finish = schoolAction(container, 'finish');
    finish.click(); finish.click();
    expect(choose.mock.calls).toEqual([['prepare-practice']]);
  });

  it('waits for both price checks and the later payslip before paying the first wage', () => {
    const container = dom(), choose = vi.fn(), life = new LifeState();
    renderHighSchoolSchoolChoice(container, pending(HS_PART_TIME_ID), choose, life);
    const approach = schoolAction(container, 'work-approach-confirm-price');
    expect(approach.disabled).toBe(true);
    schoolAction(container, 'work-inspect-shelf').click();
    expect(approach.disabled).toBe(true);
    schoolAction(container, 'work-inspect-register').click();
    expect(approach.disabled).toBe(false);
    approach.click();
    schoolAction(container, 'work-change').click();
    expect(choose).not.toHaveBeenCalled();
    schoolAction(container, 'work-payday').click();
    expect(textOf(container)).toContain('30,000円');
    expect(choose).not.toHaveBeenCalled();
    const finish = schoolAction(container, 'finish');
    finish.click(); finish.click();
    expect(choose.mock.calls).toEqual([['confirm-price']]);
  });

  it.each(['cafe', 'cafe-plan', 'play', 'play-plan'])('uses the saved %s project for the festival task', choiceId => {
    const container = dom(), choose = vi.fn(), life = new LifeState();
    life.record(HS_FESTIVAL_ID, choiceId);
    renderHighSchoolSchoolChoice(container, pending(HS_SCHOOL_LIFE.festivalDay), choose, life);
    const cafe = choiceId.startsWith('cafe');
    expect(textOf(container)).toContain(cafe ? 'クラス喫茶店・当日' : 'クラス劇・当日');
    schoolAction(container, 'festival-role-role').click();
    expect(textOf(container)).toContain(cafe ? '紅茶1杯・ケーキ2皿' : '椅子を2脚置く');
    expect(textOf(container)).not.toContain(cafe ? '舞台からはけた' : '紅茶1杯・ケーキ2皿');
    schoolAction(container, 'festival-work-retry').click();
    expect(choose).not.toHaveBeenCalled();
    schoolAction(container, 'festival-work-correct').click();
    expect(choose).not.toHaveBeenCalled();
    const finish = schoolAction(container, 'finish');
    finish.click(); finish.click();
    expect(choose.mock.calls).toEqual([['role']]);
  });
});

describe('high-school trip planning and outing', () => {
  it('records the plan once without completing the later travel event', () => {
    dom();
    const choose = vi.fn();
    const view = renderHighSchoolTripPlan(pending(HS_SCHOOL_LIFE.tripPlan), choose);
    const select = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(item => item.dataset.choiceId === 'follow')!;
    select.click(); select.click();
    expect(choose.mock.calls).toEqual([['follow']]);
    expect(tripPlayback.finish).toBeUndefined();
  });

  it('keeps the saved route and waits for the outing, meeting time, photo consent, and return journey', () => {
    dom();
    const life = new LifeState(); life.record(HS_SCHOOL_LIFE.tripPlan, 'follow');
    const before = life.toJSON(), choose = vi.fn();
    const view = renderHighSchoolTrip(pending(HS_TRIP_ID), choose, undefined, life);
    expect(Array.from(view.querySelectorAll<HTMLButtonElement>('button')).map(item => item.dataset.choiceId)).toEqual(['follow']);
    button(view, '班のみんなと出発する').click();
    expect(choose).not.toHaveBeenCalled();
    expect(tripPlayback.finish).toBeTypeOf('function');
    tripPlayback.finish!();
    expect(view.dataset.tripStage).toBe('1');
    button(view, 'お菓子屋から一緒に歩き、撮影場所を探す').click();
    button(view, '班のみんなと次へ進む').click();
    button(view, 'あと20分、川沿いを進む案を確かめる').click();
    expect(textOf(view)).toContain('13時を過ぎる');
    expect(choose).not.toHaveBeenCalled();
    button(view, 'ここで一枚撮って、駅へ向かう').click();
    button(view, '班のみんなと次へ進む').click();
    button(view, '写る人に確認して、記念写真を撮る').click();
    expect(textOf(view)).toContain('SNSに載せるかは、まだ話していない');
    expect(choose).not.toHaveBeenCalled();
    button(view, '班のみんなと次へ進む').click();
    expect(view.dataset.tripStage).toBe('return');
    expect(life.toJSON()).toEqual(before);
    const finish = button(view, '帰りの列車に乗る');
    finish.click(); finish.click();
    expect(choose.mock.calls).toEqual([['follow']]);
  });
});
