import { expect, it } from 'vitest';
import { STORY_STAGES } from '../src/story/config';
import { UNIV_CAREER } from '../src/story/experience/univ-career';
import { UNIV_DAILY } from '../src/story/experience/univ-daily';
import { UNIV_EMPLOYMENT, UNIV_EMPLOYMENT_EVENTS } from '../src/story/experience/univ-employment';
import { UNIV_EXPERIENCE, univStage } from '../src/story/experience/univ-registration';

const baseStage = STORY_STAGES.find(stage => stage.id === 'university')!;
const careerSteps = [UNIV_CAREER.briefing, UNIV_CAREER.apply, UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative];

it('replaces the café shift and job hunting with workplace scenes only for players who started work after high school', () => {
  const work = univStage(baseStage, 'employment').steps;
  const ids = work.map(step => step.eventId);
  expect(ids).not.toContain(UNIV_DAILY.cafeOrder);
  expect(ids).not.toContain(UNIV_DAILY.partTime);
  for (const id of careerSteps) expect(ids, id).not.toContain(id);
  expect(work.find(step => step.eventId === UNIV_EMPLOYMENT.mentor)?.trigger).toMatchObject({ kind: 'place', place: { facilityId: 'office' } });
  expect(work.find(step => step.eventId === UNIV_EMPLOYMENT.payday)?.trigger).toMatchObject({ kind: 'place', place: { facilityId: 'home-family' } });
  // 職場の場面は、カフェの手伝いがあった位置（共用パソコンのあと）、給料は就職活動があった位置。
  expect(ids.indexOf(UNIV_EMPLOYMENT.mentor)).toBeLessThan(ids.indexOf(UNIV_EMPLOYMENT.payday));
  // 大学生・専門学校生はこれまでどおり。
  for (const route of ['university', 'vocational'] as const) {
    const student = univStage(baseStage, route).steps.map(step => step.eventId);
    expect(student).toContain(UNIV_DAILY.partTime);
    for (const id of careerSteps) expect(student, `${route} ${id}`).toContain(id);
    expect(student).not.toContain(UNIV_EMPLOYMENT.mentor);
    expect(student).not.toContain(UNIV_EMPLOYMENT.payday);
  }
  for (const event of UNIV_EMPLOYMENT_EVENTS) {
    expect(UNIV_EXPERIENCE.events).toContain(event);
    expect(event.choices?.length).toBeGreaterThanOrEqual(2);
  }
});
