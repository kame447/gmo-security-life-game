import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../src/core/appearance';
import { UNIV_JOBS } from '../src/data/univ-career-web';
import { LifeEventDirector } from '../src/events/director';
import { validateLifeEvents } from '../src/events/life-events';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life/checks';
import type { LifeCheckResult } from '../src/life/types';
import { storyCutscene } from '../src/scenes/library';
import { storyExperienceEvents, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { UNIV_CAREER } from '../src/story/experience/univ-career';
import type { ExperienceMail } from '../src/story/experience/registry';
import { acceptedWorkCareer, bindWorkCareerHistory, workCareerEvaluationEvents, workCareerMail } from '../src/story/experience/work-career-history';
import { WORK_FIRST_DAY, WORK_MISTAKE } from '../src/story/experience/work-followups';
import { evaluateLife, type StoryEventDef } from '../src/story/score';
import { createOfficeFloor, OFFICE_FLOORS } from '../src/world/office-tower';

const ordinaryEvents: StoryEventDef[] = [WORK_FIRST_DAY, WORK_MISTAKE.event];
const text = (lines: StoryEventDef['intro']) => lines.map(line => typeof line === 'string' ? line : line.text).join('\n');
const offer = (routeId: string, attempt = 1, succeeded = true): LifeCheckResult => ({
  id: UNIV_CAREER.check, attempt, routeId, succeeded,
  probability: 45, threshold: succeeded ? 0 : 99,
  choiceId: `apply-${succeeded ? routeId : 'it'}`,
});
const lifeWith = (...checks: LifeCheckResult[]) => new LifeState({ rollSeed: 1, checks });

describe('university job to working life', () => {
  it.each([
    ['it', 'まちのシステム工房', '予約画面'],
    ['local', 'みどり設備', '設備点検'],
    ['service', 'まちのひろば運営', '施設の受付'],
  ])('keeps the accepted %s employer through the first job, mistake and save', (id, employer, work) => {
    const life = lifeWith(offer(id));
    const definitions = storyExperienceEvents(life);
    const director = new LifeEventDirector(definitions, life);
    const intro = director.begin(WORK_FIRST_DAY.id, { areaId: 'office-interior' });
    expect(intro?.lines.join('\n')).toContain(employer);
    expect(intro?.lines.join('\n')).toContain(work);
    expect(director.pending?.event.choices?.map(choice => choice.id)).toEqual([`${id}-ask`, `${id}-self`]);
    const outcome = director.choose(`${id}-ask`)!;
    expect(outcome.choice).toMatchObject({ id: `${id}-ask`, score: WORK_FIRST_DAY.choices[0].score });
    expect(life.history.at(-1)).toEqual({ eventId: WORK_FIRST_DAY.id, choiceId: `${id}-ask` });

    const saved = JSON.parse(JSON.stringify(life.toJSON()));
    const restored = LifeState.from(saved);
    expect(acceptedWorkCareer(restored)?.employer).toBe(employer);
    const resumed = new LifeEventDirector(storyExperienceEvents(restored), restored);
    resumed.begin(WORK_MISTAKE.event.id, { areaId: 'office-interior' });
    expect(resumed.pending?.event.choices?.map(choice => choice.id)).toEqual([`${id}-report`, `${id}-hide`]);
    const corrected = resumed.choose(`${id}-report`)!;
    expect(corrected.lines.join('\n')).not.toContain('見積書');
    expect(corrected.choice).toMatchObject({ score: WORK_MISTAKE.event.choices[0].score });
    const evaluation = evaluateLife({ [WORK_FIRST_DAY.id]: `${id}-ask`, [WORK_MISTAKE.event.id]: `${id}-report` }, 0,
      STORY_EXPERIENCE_EVALUATION);
    expect(evaluation.dailyMemories.join('\n')).toContain(employer);
    expect(evaluation.dailyMemories.join('\n')).not.toContain('見積書');
    expect(evaluation.growth).toBe(2);
    expect(evaluation.ties).toBe(2);
  });

  it('uses the accepted second application rather than the unsuccessful first application', () => {
    const life = lifeWith(offer('unfilled', 1, false), offer('service', 2));
    const first = bindWorkCareerHistory(ordinaryEvents, life)[0];
    expect(text(first.intro)).toContain('まちのひろば運営');
    expect(text(first.intro)).not.toContain('まちのシステム工房');
    expect(first.choices?.map(choice => choice.id)).toEqual(['service-ask', 'service-self']);
  });

  it.each([
    [], [offer('unfilled', 1, false)], [offer('unfilled', 1, false), offer('unfilled', 2, false)], [offer('unknown-employer')],
  ])('keeps the ordinary job for an application without a known successful offer: %j', (...checks) => {
    const life = lifeWith(...checks);
    life.record(UNIV_CAREER.apply, 'apply-it');
    expect(acceptedWorkCareer(life)).toBeUndefined();
    const first = bindWorkCareerHistory(ordinaryEvents, life)[0];
    expect(first.intro).toEqual(WORK_FIRST_DAY.intro);
    expect(first.choices).toEqual(WORK_FIRST_DAY.choices);
  });

  it.each([
    [UNIV_CAREER.review, 'regional'], [UNIV_CAREER.retry, 'regional'],
    [UNIV_CAREER.alternative, 'regional'], [UNIV_CAREER.alternative, 'placement'],
  ])('connects the regional training to the ordinary office job after %s / %s', (eventId, choice) => {
    const life = lifeWith(offer('unfilled', 1, false));
    life.record(eventId, choice);
    const first = bindWorkCareerHistory(ordinaryEvents, life)[0];
    expect(text(first.intro)).toContain('窓口の案内');
    expect(text(first.intro)).toContain('注文の受付');
    expect(UNIV_JOBS.every(job => !text(first.intro).includes(job.employer))).toBe(true);
    expect(first.choices).toEqual(WORK_FIRST_DAY.choices);
  });

  it('reads an offer committed after the event catalog was constructed', () => {
    const seed = Array.from({ length: 100 }, (_, i) => i)
      .find(candidate => deterministicPercent(candidate, UNIV_CAREER.check) < 45)!;
    const life = new LifeState({ rollSeed: seed });
    const first = bindWorkCareerHistory(ordinaryEvents, life)[0];
    expect(first.choices).toEqual(WORK_FIRST_DAY.choices);
    const job = UNIV_JOBS.find(candidate => candidate.id === 'local')!;
    const result = life.resolveCheck({ id: UNIV_CAREER.check, base: 'standard', success: job.route,
      failure: { id: 'unfilled', label: '次の募集へ', result: ['次の募集を探す。'] } }, 'apply-local');
    expect(result.succeeded).toBe(true);
    expect(text(first.intro)).toContain('みどり設備');
    expect(first.choices?.map(choice => choice.id)).toEqual(['local-ask', 'local-self']);
  });

  it('retains every old choice and its evaluation instead of rewriting saved memories', () => {
    const evaluation = workCareerEvaluationEvents(ordinaryEvents);
    for (const original of ordinaryEvents) {
      const current = evaluation.find(event => event.id === original.id)!;
      for (const choice of original.choices ?? []) {
        expect(current.choices?.find(candidate => candidate.id === choice.id)).toBe(choice);
      }
    }
    const oldChoices = { [WORK_FIRST_DAY.id]: 'ask', [WORK_MISTAKE.event.id]: 'report' };
    expect(evaluateLife(oldChoices, 1_000, evaluation)).toEqual(evaluateLife(oldChoices, 1_000, ordinaryEvents));
    expect(workCareerEvaluationEvents(evaluation)).toEqual(evaluation);
    expect(validateLifeEvents(evaluation)).toEqual([]);
  });

  it('connects direct employment from the shop to its head office without changing earlier choices', () => {
    const life = new LifeState();
    life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
    const first = bindWorkCareerHistory(ordinaryEvents, life)[0];
    expect(text(first.intro)).toContain('地域の店');
    expect(text(first.intro)).toContain('数年');
    expect(text(first.intro)).toContain('運営会社の本部');
    expect(first.choices).toEqual(WORK_FIRST_DAY.choices);
    expect(life.checkResult(UNIV_CAREER.check)).toBeUndefined();
  });
});

// The ordered work timeline supplies these events in PR312. This contract also covers an independent registration.
const timeline = (suffix: string, ids: readonly string[]): StoryEventDef => ({
  id: `story.work.${suffix}`, trigger: { eventKey: `story.work.${suffix}` },
  title: '以前の担当', category: 'daily', speaker: '職場の先輩', intro: ['注文と見積書の仕事。'], prompt: 'どう進める？',
  choices: ids.map(id => ({ id, label: id, result: ['以前の結果。'], memory: `以前の思い出 ${id}`, score: { growth: 1 },
    effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '注文票と見積書を確認した' }] })),
});

it.each(UNIV_JOBS)('adapts the full daily work timeline for $employer while keeping old saved outcomes', career => {
  const originals = [timeline('onboarding', ['contacts', 'manual']), timeline('first-assignment', ['checklist', 'ask-client']),
    timeline('project', ['schedule', 'records']), timeline('mentor', ['together', 'guide'])];
  const life = lifeWith(offer(career.id));
  const live = bindWorkCareerHistory(originals, life);
  const catalog = workCareerEvaluationEvents(originals);
  const choices: Record<string, string> = {};
  const director = new LifeEventDirector(live, life);
  for (const event of live) {
    const original = originals.find(definition => definition.id === event.id)!;
    expect(event.choices).toHaveLength(2);
    expect(event.choices?.map(choice => choice.id)).toEqual(original.choices!.map(choice => `${career.id}-${choice.id}`));
    expect(text(event.intro)).not.toContain('見積書');
    director.begin(event.id, { areaId: 'office-interior' });
    const choice = event.choices![0];
    choices[event.id] = choice.id;
    const outcome = director.choose(choice.id)!;
    expect(outcome.lines.join('\n')).not.toContain('見積書');
    expect(outcome.changes?.every(change => !change.reason.includes('見積書'))).toBe(true);
  }
  const evaluation = evaluateLife(choices, 0, catalog);
  expect(evaluation.growth).toBe(4);
  expect(evaluation.dailyMemories).toHaveLength(4);
  expect(evaluation.dailyMemories.every(memory => memory.includes(career.employer))).toBe(true);
  const restored = LifeState.from(life.toJSON());
  expect(acceptedWorkCareer(restored)?.id).toBe(career.id);
  expect(restored.history).toEqual(life.history);
  expect(validateLifeEvents(catalog)).toEqual([]);
});

it('shows the first attendance once and a new assignment at the later working stage', () => {
  const first = storyCutscene('first-workday', DEFAULT_APPEARANCE, 'university');
  const assigned = storyCutscene('first-workday', DEFAULT_APPEARANCE, 'work');
  expect(first.title).toBe('初出勤');
  expect(assigned.title).toBe('新しい担当へ');
  expect(assigned.shots).toHaveLength(3);
  expect(assigned.shots.map(shot => shot.caption).join('\n')).not.toContain('初出勤');
  expect(assigned.shots.map(shot => shot.caption)).not.toEqual(first.shots.map(shot => shot.caption));
});

it('identifies the separate third-floor company consistently at reception, on the directory and in the floor name', () => {
  const lobby = createOfficeFloor(1, { x: 0, y: 0 });
  const floor = createOfficeFloor(3, { x: 0, y: 0 });
  const name = OFFICE_FLOORS[2].name;
  expect(name).toContain('別会社');
  expect(floor.name).toContain(name);
  expect(lobby.interactions.find(actor => actor.id === 'office-lobby-directory')?.lines).toContain(`3F：${name}`);
  expect(lobby.interactions.find(actor => actor.id === 'office-receptionist')?.lines.join('\n')).toContain('3階は別会社');
  expect(floor.interactions.find(actor => actor.id === 'office-floor-3-staff')?.lines.join('\n')).toContain('2階の会社とは別');
});

it('keeps job notifications suitable for every career without changing delivery or other mail', () => {
  const mail: ExperienceMail = { id: 'story.work.first-assignment.notice', from: '職場の先輩',
    fromAddress: 'team@company.example', subject: '配属2週間・初めての見積書', body: '2階で一緒に話しましょう。',
    at: { stageId: 'work', stepIds: ['story.work.first-assignment'] } };
  const adapted = workCareerMail(mail);
  expect(adapted).toEqual({ ...mail, subject: '配属2週間・初めての担当仕事' });
  expect(adapted.at).toBe(mail.at);
  expect(mail.subject).toBe('配属2週間・初めての見積書');

  const mistake = { ...mail, id: 'mistake.notice', subject: '配属2か月・見積書の訂正',
    at: { stageId: 'work', stepIds: ['story.work.mistake'] } };
  expect(workCareerMail(mistake)).toEqual({ ...mistake, subject: '担当業務のミス' });
  const neutralMistake = { ...mistake, subject: '担当資料の確認' };
  expect(workCareerMail(neutralMistake)).toBe(neutralMistake);
  const unrelated = { ...mail, at: { stageId: 'work', stepIds: ['story.work.invoice'] } };
  expect(workCareerMail(unrelated)).toBe(unrelated);
  const otherStage = { ...mail, at: { stageId: 'university', stepIds: ['story.work.first-assignment'] } };
  expect(workCareerMail(otherStage)).toBe(otherStage);
});
