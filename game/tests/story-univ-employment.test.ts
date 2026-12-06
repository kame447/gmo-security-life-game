import { expect, it } from 'vitest';
import { shopCatalog } from '../src/data/shop-catalogs';
import { voluntaryCostYen } from '../src/story/score';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector, type StoryHost } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { STORY_EXPERIENCES, experienceStepApplies } from '../src/story/experience/integration';
import { findExperienceScene } from '../src/story/experience/registry';
import { UNIV_SECURITY } from '../src/story/experience/univ-security';
import { STORY_STAGES } from '../src/story/config';
import { UNIV_CAREER } from '../src/story/experience/univ-career';
import { UNIV_DAILY, UNIV_CAFE_AREA } from '../src/story/experience/univ-daily';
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

const routeSteps = univStage(baseStage, 'employment').steps.map(step => step.eventId);
function employmentCheckpoint(eventId: string, life: LifeState) {
  life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
  return { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage' as const, stageIndex: 2, stepsDone: routeSteps.slice(0, routeSteps.indexOf(eventId)) };
}

function attachStory(saved: StorySave, life: LifeState, areaId: string) {
  const assets = new PlayerAssets({ moneyYen: 180_000, items: [] });
  const host: StoryHost = {
    experienceAssets: assets, say: () => true, warp: () => true, areaId: () => areaId,
    setPhoneOwned: () => {}, changeMoney: delta => assets.changeMoney(delta).ok, money: () => assets.moneyYen,
    addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id), notice: () => {}, deliverMail: () => {},
  };
  const director = new LifeEventDirector(storyExperienceEvents(life), life);
  const story = StoryDirector.resume(saved, director);
  story.attach(host);
  return { story, director, assets };
}

it.each([
  [UNIV_EMPLOYMENT.mentor, 'office-interior', 'office.mentor', 'notes'],
  [UNIV_EMPLOYMENT.payday, 'home-family-interior', 'home.mother', 'save'],
  [UNIV_EMPLOYMENT.payday, 'home-family-interior', 'home.mother', 'gift'],
])('requires the actual interaction and preserves the completed route step across reload: %s', (id, areaId, eventKey, choice) => {
  const life = new LifeState();
  const saved = employmentCheckpoint(id, life);
  const { story, director, assets } = attachStory(saved, life, areaId);
  expect(story.currentStep?.eventId).toBe(id);
  story.tick(1, true);
  expect(director.pending).toBeFalsy();
  expect(story.onMapEvent({ type: 'interact', areaId, interactionId: 'unrelated', eventKey: 'unrelated' })).toBeUndefined();
  expect(story.onMapEvent({ type: 'interact', areaId, interactionId: eventKey, eventKey })?.lines).toBeTruthy();
  const result = director.choose(choice);
  expect(result).toBeTruthy();
  story.onLifeOutcome(result!);
  const cost = choice === 'gift' ? 4 * shopCatalog('bakery')!.offers.find(offer => offer.itemId === 'bread')!.priceYen : 0;
  expect(assets.moneyYen).toBe(180_000 - cost);
  story.onLifeOutcome(result!);
  expect(assets.moneyYen).toBe(180_000 - cost);
  const parsed = parseStorySave(story.save(), STORY_EXPERIENCES.layout)!;
  expect(parsed.stepsDone).toContain(id);
  expect(parsed.choices[id]).toBe(choice);
  const resumedLife = LifeState.from(life.toJSON());
  const resumed = attachStory(parsed, resumedLife, areaId);
  expect(resumed.story.currentStep?.eventId).not.toBe(id);
  expect(resumedLife.experienced(id)).toBe(true);
  expect(resumed.story.choices[id]).toBe(choice);
});

it('preserves the legacy cafe choice and optional Wi-Fi without replaying the replacement', () => {
  const life = new LifeState();
  const saved = employmentCheckpoint(UNIV_EMPLOYMENT.mentor, life);
  saved.stepsDone.push(UNIV_DAILY.partTime);
  saved.choices[UNIV_DAILY.partTime] = 'decline';
  life.record(UNIV_DAILY.partTime, 'decline');
  const parsed = parseStorySave(saved, STORY_EXPERIENCES.layout)!;
  const restoredLife = LifeState.from(life.toJSON());
  const { story, director } = attachStory(parsed, restoredLife, UNIV_CAFE_AREA);
  expect(story.currentStep?.eventId).toBe(UNIV_SECURITY.captcha);
  expect(story.choices[UNIV_DAILY.partTime]).toBe('decline');
  expect(restoredLife.experienced(UNIV_EMPLOYMENT.mentor)).toBe(false);
  const menu = { type: 'interact', areaId: UNIV_CAFE_AREA, interactionId: 'menu', eventKey: 'shopping.cafe.menu-board' } as const;
  expect(story.onMapEvent({ ...menu, areaId: 'shop-cafe-interior' })).toBeUndefined();
  expect(story.onMapEvent(menu)?.lines).toBeTruthy();
  expect(director.pending?.event.id).toBe(UNIV_SECURITY.wifi);
});

it('opens the optional Wi-Fi scene after the new mentor step without making the cafe job mandatory', () => {
  const life = new LifeState();
  life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
  const signal = { type: 'interact', areaId: UNIV_CAFE_AREA, interactionId: 'menu', eventKey: 'shopping.cafe.menu-board' } as const;
  const position = { stageId: 'university', stepId: UNIV_SECURITY.captcha };
  expect(findExperienceScene(UNIV_EXPERIENCE.scenes!, position, life, signal)).toBeUndefined();
  life.record(UNIV_EMPLOYMENT.mentor, 'notes');
  expect(findExperienceScene(UNIV_EXPERIENCE.scenes!, position, life, signal)?.scene.event.id).toBe(UNIV_SECURITY.wifi);
});

it('does not grant another payday to an older employment save that already chose a job', () => {
  const life = new LifeState();
  const saved = employmentCheckpoint(UNIV_EMPLOYMENT.payday, life);
  saved.stepsDone.push(UNIV_CAREER.apply);
  saved.choices[UNIV_CAREER.apply] = 'it';
  life.record(UNIV_CAREER.apply, 'it');
  const parsed = parseStorySave(saved, STORY_EXPERIENCES.layout)!;
  expect(experienceStepApplies(UNIV_EMPLOYMENT.payday, parsed, life, () => true)).toBe(false);
  expect(parsed.choices[UNIV_CAREER.apply]).toBe('it');
  expect(parsed.stepsDone).not.toContain(UNIV_EMPLOYMENT.payday);
});

it('does not create extra salary when budgeting and uses the existing bakery price for the optional gift', () => {
  const event = UNIV_EMPLOYMENT_EVENTS.find(event => event.id === UNIV_EMPLOYMENT.payday)!;
  const save = event.choices!.find(choice => choice.id === 'save')!;
  const gift = event.choices!.find(choice => choice.id === 'gift')!;
  expect(save.score).toEqual({ growth: 1 });
  expect(gift.score?.ties).toBe(2);
  expect(voluntaryCostYen(save)).toBe(0);
  expect(voluntaryCostYen(gift)).toBe(600);
  expect(gift.label).toContain('600円');
});
