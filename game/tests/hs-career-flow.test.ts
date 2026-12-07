import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { validateLifeEvents } from '../src/events/life-events';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life';
import { PlayerAssets } from '../src/state/assets';
import { HS_CAREER, HS_CAREER_ALTERNATE, HS_CAREER_CHECK, HS_CAREER_PREPARE_AGAIN, HS_CAREER_RECOVERY,
  HS_CAREER_RETRY, HS_CAREER_REVIEW, highSchoolRoute } from '../src/story/experience/hs-career';
import { canChooseHighSchoolStudy, HS_CONSULTATION, HS_PRACTICE, HS_STUDY } from '../src/story/experience/hs-career-scenes';
import { bindHighSchoolCareerFlow, highSchoolApplicationCheck, highSchoolCareerFlowApplies,
  HS_CAREER_ALTERNATE_RESULT_IDS, HS_CAREER_ALTERNATE_SUBMITTED, HS_CAREER_ALTERNATIVES,
  HS_CAREER_EXAM_ID, HS_CAREER_FLOW, HS_CAREER_RESULT_IDS, HS_CAREER_RETRY_EXAM_ID,
  HS_CAREER_SUBMITTED, HS_CAREER_SURVEY_ID } from '../src/story/experience/hs-career-flow';
import { beginExperienceScene, findExperienceScene } from '../src/story/experience/registry';

const CAREER = { areaId: 'high-school-career-interior', interactionId: 'high-school-teacher' };
const PREPARATION = [HS_STUDY.event, HS_CONSULTATION.event, HS_PRACTICE.event];
const EVENTS = [...HS_CAREER_FLOW.events, ...PREPARATION];
const ROUTES = ['university', 'vocational', 'employment'] as const;

function seedWhere(matches: (first: number, retry: number) => boolean): number {
  const seed = Array.from({ length: 2_000 }, (_, value) => value).find(value =>
    matches(deterministicPercent(value, HS_CAREER_CHECK), deterministicPercent(value, HS_CAREER_CHECK, 2)));
  if (seed === undefined) throw new Error('Missing deterministic test seed');
  return seed;
}
function start(life: LifeState): LifeEventDirector {
  return new LifeEventDirector(bindHighSchoolCareerFlow(EVENTS, life), life);
}
function choose(director: LifeEventDirector, id: string, choice: string) {
  expect(director.meetsConditions(id)).toBe(true);
  expect(director.begin(id, CAREER)).toBeTruthy();
  const outcome = director.choose(choice);
  if (!outcome) throw new Error('Missing outcome: ' + id + '/' + choice);
  return outcome;
}
function exam(director: LifeEventDirector, choiceId: string, attempt: 1 | 2 = 1) {
  const id = attempt === 1 ? HS_CAREER_EXAM_ID : HS_CAREER_RETRY_EXAM_ID;
  const position = { stageId: 'high-school', stepId: id };
  const entry = findExperienceScene(HS_CAREER_FLOW.scenes, position, director.state,
    { type: 'interact', ...CAREER, eventKey: 'school.high.teacher' });
  expect(entry?.scene.choiceIds).toEqual([choiceId, 'prepare-later']);
  if (!entry) throw new Error('Missing examination scene');
  expect(beginExperienceScene(entry, position, director, new PlayerAssets(), CAREER).kind).toBe('started');
  expect(director.choose(choiceId === 'employment' ? 'vocational' : 'employment')).toBeNull();
  const outcome = director.choose(choiceId);
  if (!outcome) throw new Error('Missing examination outcome');
  return outcome;
}
function resultId(life: LifeState, attempt: 1 | 2 = 1): string {
  const ids = HS_CAREER_RESULT_IDS.filter(id => id.includes('.' + attempt + '.') && highSchoolCareerFlowApplies(id, life));
  expect(ids).toHaveLength(1);
  return ids[0];
}
function readResult(director: LifeEventDirector, attempt: 1 | 2 = 1) {
  const id = resultId(director.state, attempt);
  const position = { stageId: 'high-school', stepId: id };
  const signal = { type: 'interact' as const, eventKey: 'home.desk', areaId: 'home-family-2f', interactionId: 'home-desk' };
  const entry = findExperienceScene(HS_CAREER_FLOW.scenes, position, director.state, signal);
  expect(entry).toBeTruthy();
  if (!entry) throw new Error('Missing result scene');
  const opened = beginExperienceScene(entry, position, director, new PlayerAssets(), signal);
  if (opened.kind !== 'started') throw new Error('Could not read result');
  return { id, lines: opened.dialogue.lines };
}
function noRoute(life: LifeState) {
  expect(ROUTES.map(route => life.flag('hs.route.' + route))).toEqual([false, false, false]);
}

describe('high school application, examination and result', () => {
  it('validates the new catalog and preserves the saved application choices and memories', () => {
    expect(validateLifeEvents(EVENTS)).toEqual([]);
    for (const old of [HS_CAREER, HS_CAREER_RECOVERY.find(event => event.id === HS_CAREER_RETRY)!]) {
      const updated = EVENTS.find(event => event.id === old.id)!;
      expect(updated.choices?.map(choice => ({ id: choice.id, score: choice.score, memory: choice.memory })))
        .toEqual(old.choices?.map(choice => ({ id: choice.id, score: choice.score, memory: choice.memory })));
      expect(updated.choices?.every(choice => !choice.check)).toBe(true);
    }
  });

  it.each(['university', 'vocational', 'employment', 'undecided'])('records the %s hope without applying or resolving a check', hope => {
    const life = new LifeState();
    choose(start(life), HS_CAREER_SURVEY_ID, hope);
    expect(life.chose(HS_CAREER_SURVEY_ID, hope)).toBe(true);
    expect(life.experienced(HS_CAREER_CHECK)).toBe(false);
    expect(life.flag(HS_CAREER_SUBMITTED[1])).toBe(false);
    expect(life.checkResult(HS_CAREER_CHECK)).toBeUndefined();
    noRoute(life);
  });

  it('can defer an application and continue with free preparation at zero money', () => {
    const life = new LifeState();
    const director = start(life);
    choose(director, HS_CAREER_SURVEY_ID, 'undecided');
    const before = life.toJSON();
    expect(choose(director, HS_CAREER_CHECK, 'prepare-later').deferred).toBe(true);
    expect(life.toJSON()).toEqual(before);
    const assets = new PlayerAssets({ items: [], moneyYen: 0 });
    expect(canChooseHighSchoolStudy(assets, 'use-book')).toBe(false);
    expect(canChooseHighSchoolStudy(assets, 'group')).toBe(true);
    expect(canChooseHighSchoolStudy(assets, 'ready')).toBe(true);
    choose(director, HS_STUDY.event.id, 'group');
    expect(choose(director, HS_CAREER_CHECK, 'employment').check).toBeUndefined();
    expect(life.flag(HS_CAREER_SUBMITTED[1])).toBe(true);
    expect(life.checkResult(HS_CAREER_CHECK)).toBeUndefined();
    noRoute(life);
  });

  it.each([['apply-info', 'university'], ['apply-econ', 'university'], ['apply-edu', 'university'],
    ['vocational', 'vocational'], ['employment', 'employment']] as const)(
    'resolves %s only at its examination and confirms %s only when its result is read', (choice, route) => {
      const life = new LifeState({ rollSeed: seedWhere(first => first < 10) });
      const director = start(life);
      choose(director, HS_CAREER_SURVEY_ID, 'undecided');
      choose(director, HS_CAREER_CHECK, choice);
      expect(life.checkResult(HS_CAREER_CHECK)).toBeUndefined();
      expect(highSchoolCareerFlowApplies(HS_CAREER_EXAM_ID, life)).toBe(true);
      const submitted = LifeState.from(life.toJSON());
      expect(submitted.chose(HS_CAREER_CHECK, choice)).toBe(true);
      expect(highSchoolCareerFlowApplies(HS_CAREER_EXAM_ID, submitted)).toBe(true);
      const outcome = exam(director, choice);
      expect(outcome.check).toMatchObject({ id: HS_CAREER_CHECK, attempt: 1, routeId: route, succeeded: true, choiceId: choice });
      expect(outcome.lines.join('')).not.toMatch(/合格|採用の連絡/);
      expect(highSchoolCareerFlowApplies(HS_CAREER_EXAM_ID, life)).toBe(false);
      noRoute(life);

      const before = life.toJSON();
      const loaded = LifeState.from(before);
      const replay = choose(start(loaded), HS_CAREER_EXAM_ID, choice);
      expect(replay.replayed).toBe(true);
      expect(loaded.toJSON()).toEqual(before);
      noRoute(loaded);

      const result = readResult(director);
      expect(result.id).toBe('story.hs.career-result.1.' + route);
      expect(result.lines.join('')).toContain(HS_CAREER.choices!.find(option => option.id === choice)!.label.split('｜')[0]);
      expect(highSchoolRoute(life)).toBe(route);
      expect(life.flag('hs.route.' + route)).toBe(true);
      expect(highSchoolRoute(LifeState.from(life.toJSON()))).toBe(route);
      expect(highSchoolCareerFlowApplies(HS_CAREER_REVIEW, life)).toBe(false);
    },
  );

  it.each([true, false])('keeps a second-round success=%s hidden until the second result, separately from the first failure', succeeds => {
    const life = new LifeState({ rollSeed: seedWhere((first, retry) => first > 85 && (succeeds ? retry < 10 : retry > 85)) });
    const director = start(life);
    choose(director, HS_CAREER_CHECK, 'apply-info');
    exam(director, 'apply-info');
    expect(life.checkResult(HS_CAREER_CHECK)?.succeeded).toBe(false);
    expect(highSchoolCareerFlowApplies(HS_CAREER_REVIEW, life)).toBe(false);
    readResult(director);
    expect(highSchoolCareerFlowApplies(HS_CAREER_REVIEW, life)).toBe(true);
    choose(director, HS_CAREER_REVIEW, 'second-round');
    choose(director, HS_CAREER_PREPARE_AGAIN, 'practice');
    const firstCheck = life.checkResult(HS_CAREER_CHECK);
    expect(choose(director, HS_CAREER_RETRY, 'employment').check).toBeUndefined();
    expect(life.checkResult(HS_CAREER_CHECK, 2)).toBeUndefined();
    exam(director, 'employment', 2);
    expect(life.checkResult(HS_CAREER_CHECK)).toEqual(firstCheck);
    expect(life.checkResult(HS_CAREER_CHECK, 2)).toMatchObject({ attempt: 2, succeeded: succeeds, choiceId: 'employment' });
    noRoute(life);
    expect(highSchoolCareerFlowApplies(HS_CAREER_ALTERNATE, life)).toBe(false);
    const loaded = LifeState.from(life.toJSON());
    expect(highSchoolCareerFlowApplies(HS_CAREER_RETRY_EXAM_ID, loaded)).toBe(false);
    expect(highSchoolCareerFlowApplies(HS_CAREER_ALTERNATE, loaded)).toBe(false);
    const shown = readResult(start(loaded), 2);
    expect(shown.id).toBe('story.hs.career-result.2.' + (succeeds ? 'employment' : 'pending'));
    expect(shown.lines.join('')).toContain('就職・地域の店で働く');
    expect(highSchoolCareerFlowApplies(HS_CAREER_ALTERNATE, loaded)).toBe(!succeeds);
    if (succeeds) expect(loaded.flag('hs.route.employment')).toBe(true);
    else {
      choose(start(loaded), HS_CAREER_ALTERNATE, 'vocational');
      expect(highSchoolRoute(loaded)).toBe('vocational');
    }
  });

  it.each([true, false])('keeps old immediate-check saves (success=%s) without inserting a new exam or result', succeeds => {
    const life = new LifeState({ rollSeed: seedWhere(first => succeeds ? first < 10 : first > 95) });
    const old = new LifeEventDirector([HS_CAREER, ...HS_CAREER_RECOVERY], life);
    choose(old, HS_CAREER_CHECK, 'employment');
    const loaded = LifeState.from(life.toJSON());
    expect(loaded.flag(HS_CAREER_SUBMITTED[1])).toBe(false);
    expect(highSchoolCareerFlowApplies(HS_CAREER_EXAM_ID, loaded)).toBe(false);
    expect(HS_CAREER_RESULT_IDS.some(id => highSchoolCareerFlowApplies(id, loaded))).toBe(false);
    expect(highSchoolCareerFlowApplies(HS_CAREER_REVIEW, loaded)).toBe(!succeeds);
    if (succeeds) expect(highSchoolRoute(loaded)).toBe('employment');
  });

  it('previews the same abilities and preparation without resolving or applying route effects', () => {
    const life = new LifeState();
    const check = highSchoolApplicationCheck('apply-econ')!;
    const before = life.toJSON();
    expect(check).toMatchObject({ id: HS_CAREER_CHECK, attempt: 1, reveal: 'later' });
    expect(check.success.effects).toBeUndefined();
    expect(check.failure.effects).toBeUndefined();
    expect(life.previewCheck(check)).toEqual(life.previewCheck(HS_CAREER.choices!.find(choice => choice.id === 'apply-econ')!.check!));
    expect(life.toJSON()).toEqual(before);
    expect(highSchoolApplicationCheck('prepare-later')).toBeUndefined();
  });

  it.each(HS_CAREER_ALTERNATIVES)('submits $route as an alternative, then confirms it only at home after restoring', candidate => {
    const life = new LifeState({ rollSeed: seedWhere(first => first > 95) });
    const director = start(life);
    choose(director, HS_CAREER_CHECK, 'apply-info');
    exam(director, 'apply-info');
    readResult(director);
    choose(director, HS_CAREER_REVIEW, 'alternate');
    const position = { stageId: 'high-school', stepId: HS_CAREER_ALTERNATE };
    const entry = findExperienceScene(HS_CAREER_FLOW.scenes, position, life,
      { type: 'interact', ...CAREER, eventKey: 'school.high.teacher' });
    expect(entry?.scene.choiceIds).toEqual([...HS_CAREER_ALTERNATIVES.map(item => item.choiceId), 'prepare-later']);
    expect(HS_CAREER_ALTERNATE_RESULT_IDS.some(id => highSchoolCareerFlowApplies(id, life))).toBe(false);
    const firstCheck = life.checkResult(HS_CAREER_CHECK);
    expect(beginExperienceScene(entry!, position, director, new PlayerAssets({ items: [], moneyYen: 0 }), CAREER).kind).toBe('started');
    expect(director.choose(candidate.route)).toBeNull();
    expect(director.choose(candidate.choiceId)?.check).toBeUndefined();
    expect(life.flag(HS_CAREER_ALTERNATE_SUBMITTED)).toBe(true);
    expect(life.checkResult(HS_CAREER_CHECK)).toEqual(firstCheck);
    noRoute(life);

    const loaded = LifeState.from(life.toJSON());
    const ids = HS_CAREER_ALTERNATE_RESULT_IDS.filter(id => highSchoolCareerFlowApplies(id, loaded));
    expect(ids).toEqual(['story.hs.career-alternate-result.' + candidate.route]);
    const home = { type: 'interact' as const, eventKey: 'home.desk', areaId: 'home-family-2f', interactionId: 'home-desk' };
    const resultPosition = { stageId: 'high-school', stepId: ids[0] };
    const resultScene = findExperienceScene(HS_CAREER_FLOW.scenes, resultPosition, loaded, home);
    const assets = new PlayerAssets({ items: [], moneyYen: 0 });
    expect(beginExperienceScene(resultScene!, resultPosition, start(loaded), assets, home).kind).toBe('started');
    expect(highSchoolRoute(loaded)).toBe(candidate.route);
    expect(loaded.flag('hs.route.' + candidate.route)).toBe(true);
    expect(assets.moneyYen).toBe(0);
    expect(loaded.checkResult(HS_CAREER_CHECK)).toEqual(firstCheck);
    expect(findExperienceScene(HS_CAREER_FLOW.scenes, resultPosition, loaded, home)).toBeUndefined();
    expect(highSchoolRoute(LifeState.from(loaded.toJSON()))).toBe(candidate.route);
  });

  it('does not add a second application or result to an already determined legacy alternative', () => {
    const life = new LifeState({ rollSeed: seedWhere(first => first > 95) });
    const legacy = new LifeEventDirector([HS_CAREER, ...HS_CAREER_RECOVERY], life);
    choose(legacy, HS_CAREER_CHECK, 'employment');
    choose(legacy, HS_CAREER_REVIEW, 'alternate');
    choose(legacy, HS_CAREER_ALTERNATE, 'vocational');
    const loaded = LifeState.from(life.toJSON());
    expect(highSchoolRoute(loaded)).toBe('vocational');
    expect(loaded.flag(HS_CAREER_ALTERNATE_SUBMITTED)).toBe(false);
    expect(HS_CAREER_ALTERNATE_RESULT_IDS.some(id => highSchoolCareerFlowApplies(id, loaded))).toBe(false);
    const current = EVENTS.find(event => event.id === HS_CAREER_ALTERNATE)!;
    const previous = HS_CAREER_RECOVERY.find(event => event.id === HS_CAREER_ALTERNATE)!;
    for (const option of previous.choices!) {
      expect(current.choices?.find(item => item.id === option.id)).toEqual(option);
    }
  });

  it('can leave alternative comparison before submitting without changing the saved state', () => {
    const life = new LifeState({ rollSeed: seedWhere(first => first > 95) });
    const director = start(life);
    choose(director, HS_CAREER_CHECK, 'employment');
    exam(director, 'employment');
    readResult(director);
    choose(director, HS_CAREER_REVIEW, 'alternate');
    const before = life.toJSON();
    expect(choose(director, HS_CAREER_ALTERNATE, 'prepare-later').deferred).toBe(true);
    expect(life.toJSON()).toEqual(before);
    expect(life.flag(HS_CAREER_ALTERNATE_SUBMITTED)).toBe(false);
    noRoute(life);
  });
});
