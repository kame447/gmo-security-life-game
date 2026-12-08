import { describe, expect, it, vi } from 'vitest';
import type { PendingLifeChoice } from '../src/events/director';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life';
import { JH_ADMISSIONS, JH_CHECK_ID, JH_COURSES } from '../src/story/experience/jh-admissions';
import { JH_ADMISSIONS_EVENTS, admissionCheck, jhExamSubmitId, jhExamSubmittedCorrect } from '../src/story/experience/jh-admissions-scenes';
import { renderJuniorHighExam } from '../src/story/experience/jh-exam-controls';
import { bindJuniorHighExam } from '../src/story/experience/jh-exam';
import { JH_EXAM_QUESTIONS, jhExamCorrectCount } from '../src/story/experience/jh-exam-questions';
import { shopDom } from './fixtures/shop-review-dom';

const areaId = 'high-school-interior';
const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
const btn = (view: HTMLElement, label: string | RegExp) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => typeof label === 'string' ? b.textContent === label : label.test(b.textContent ?? ''));
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};

function open(attempt: 1 | 2 = 1, course = 'academic') {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  // For the second round, the first result must be a failure that no preparation could have avoided.
  const rollSeed = Array.from({ length: 500 }, (_, value) => value).find(value => deterministicPercent(value, JH_CHECK_ID, 1) >= 95);
  const state = new LifeState({ rollSeed });
  const events = bindJuniorHighExam(JH_ADMISSIONS_EVENTS, state);
  const director = new LifeEventDirector(events, state);
  if (attempt === 2) {
    state.record(JH_ADMISSIONS.application, 'academic');
    state.resolveCheck(admissionCheck(JH_COURSES[0], 1), 'academic');
    state.record(JH_ADMISSIONS.exam, 'mark');
  }
  state.record(attempt === 1 ? JH_ADMISSIONS.application : JH_ADMISSIONS.retryApplication, course);
  if (attempt === 2) state.record(JH_ADMISSIONS.retryPractice, 'conditions');
  director.begin(attempt === 1 ? JH_ADMISSIONS.exam : JH_ADMISSIONS.retryExam, { areaId });
  const pending = director.pending as PendingLifeChoice;
  const render = () => {
    const view = document.createElement('div') as unknown as HTMLElement;
    const choose = vi.fn((id: string) => director.choose(id));
    expect(renderJuniorHighExam(view, pending, choose)).toBe(true);
    return { view, choose };
  };
  return { director, pending, render, state };
}

const all = (view: HTMLElement) => Array.from(view.querySelectorAll<HTMLButtonElement>('button'));
const options = (view: HTMLElement) => all(view).filter(b => b.dataset.examOption !== undefined);
const next = (view: HTMLElement) => all(view).find(b => b.dataset.examNext !== undefined)!;

/** Answers each question with the option at `pick(index)` and walks through the review to the final confirmation. */
function answerAll(view: HTMLElement, attempt: 1 | 2, pick: (index: number) => number): void {
  JH_EXAM_QUESTIONS[attempt].forEach((_, index) => {
    options(view)[pick(index)].click();
    next(view).click();
  });
  btn(view, '提出に進む').click();
}

describe('junior high entrance exam with real questions', () => {
  it.each([1, 2] as const)('has short multiple-choice questions across the three subjects for attempt %s', attempt => {
    const questions = JH_EXAM_QUESTIONS[attempt];
    expect(questions.length).toBeGreaterThanOrEqual(3);
    expect(questions.length).toBeLessThanOrEqual(5);
    expect(new Set(questions.map(question => question.subject))).toEqual(new Set(['国語', '数学', '英語']));
    for (const question of questions) {
      expect(question.options.length).toBeGreaterThanOrEqual(2);
      expect(question.options[question.correct]).toBeDefined();
    }
    expect(jhExamCorrectCount(attempt, questions.map(question => question.correct))).toBe(questions.length);
    expect(jhExamCorrectCount(attempt, [])).toBe(0);
  });

  it.each([1, 2] as const)('seats the player, takes answers, reviews and submits once for attempt %s', attempt => {
    const { director, render } = open(attempt);
    const { view, choose } = render();
    expect(textOf(view)).toContain('問1／4');
    answerAll(view, attempt, index => JH_EXAM_QUESTIONS[attempt][index].correct);
    // The confirmation never reveals which answers were right.
    expect(textOf(view)).not.toMatch(/正解|不正解|正答|点/);
    expect(textOf(view)).toContain('提出すると、解答は変えられません');
    const submit = btn(view, '提出する');
    submit.click();
    submit.click();
    expect(choose).toHaveBeenCalledTimes(1);
    expect(choose).toHaveBeenCalledWith(jhExamSubmitId('academic', JH_EXAM_QUESTIONS[attempt].length));
    expect(director.state.checkResult(JH_CHECK_ID, attempt)).toBeDefined();
  });

  it('does not show right or wrong during the exam or in the result right after submitting', () => {
    const { director, render } = open();
    const { view } = render();
    options(view)[0].click();
    expect(textOf(view)).not.toMatch(/正解|おしい|解き方の例/);
    answerAll(view, 1, () => 0);
    btn(view, '提出する').click();
    const outcome = director.state.checkResult(JH_CHECK_ID);
    expect(outcome).toBeDefined();
    expect(jhExamSubmittedCorrect(outcome!.choiceId)).toBe(jhExamCorrectCount(1, JH_EXAM_QUESTIONS[1].map(() => 0)));
  });

  it('submits the number of correct answers, counting blanks as wrong', () => {
    const { render } = open();
    const { view, choose } = render();
    const [first] = JH_EXAM_QUESTIONS[1];
    options(view)[first.correct].click();
    for (let i = 0; i < JH_EXAM_QUESTIONS[1].length; i++) next(view).click();
    expect(btn(view, /問2/).textContent).toContain('未解答');
    btn(view, '提出に進む').click();
    expect(textOf(view)).toContain('未解答の問題が3問');
    btn(view, '提出する').click();
    expect(choose).toHaveBeenCalledWith(jhExamSubmitId('academic', 1));
  });

  it('keeps the answers when the panel is closed before submitting and resumes where it left off', () => {
    const { render, director } = open();
    const first = render();
    options(first.view)[JH_EXAM_QUESTIONS[1][0].correct].click();
    // Close without submitting, then open the same exam again.
    const resumed = render();
    for (let i = 0; i < JH_EXAM_QUESTIONS[1].length; i++) next(resumed.view).click();
    expect(btn(resumed.view, /問1/).textContent).toContain('解答済み');
    expect(director.state.checkResult(JH_CHECK_ID)).toBeUndefined();
  });

  it('keeps the old exam screen for a save whose result was decided at the application', () => {
    const { document } = shopDom();
    (globalThis as { document?: unknown }).document = document;
    const state = new LifeState();
    state.record(JH_ADMISSIONS.application, 'academic');
    state.resolveCheck({ id: JH_CHECK_ID, base: 'standard', success: { id: 'academic', label: 'a', result: ['x'] }, failure: { id: 'second-round', label: 'b', result: ['y'] } }, 'academic');
    const director = new LifeEventDirector(bindJuniorHighExam(JH_ADMISSIONS_EVENTS, state), state);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    const view = document.createElement('div') as unknown as HTMLElement;
    expect(renderJuniorHighExam(view, director.pending as PendingLifeChoice, id => director.choose(id))).toBe(true);
    expect(textOf(view)).toContain('問1を見る');
    expect(options(view)).toHaveLength(0);
  });
});
