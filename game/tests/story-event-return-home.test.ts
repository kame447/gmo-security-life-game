import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life';
import { canStand, positionAt } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { STORY_STAGES, STORY_PLACES } from '../src/story/config';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { JH_ADMISSIONS, JH_COURSES } from '../src/story/experience/jh-admissions';
import { JH_APPLICATION, JH_RETRY_APPLICATION, admissionCheck } from '../src/story/experience/jh-admissions-scenes';
import { HS_CAREER_CHECK, HS_CAREER_PREPARE_AGAIN, HS_CAREER_RETRY, HS_CAREER_REVIEW, HS_PREPARATION } from '../src/story/experience/hs-career';
import { highSchoolApplicationCheck, HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID, HS_CAREER_SUBMITTED } from '../src/story/experience/hs-career-flow';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld } from '../src/world';
import { INTERIOR_ENTRIES } from '../src/world/interiors';

function attach(save: StorySave, life: LifeState, areaId: string) {
  const modern = !!save.stepLayout;
  const events = new LifeEventDirector(modern ? storyExperienceEvents(life) : STORY_EVENTS, life);
  const story = StoryDirector.resume(save, events);
  const world = buildWorld();
  const game = new Game(world);
  const area = world.areas.get(areaId)!;
  const spawns = Array.from({length: area.width * area.height}, (_, i) => ({
    areaId, x: i % area.width, y: Math.floor(i / area.width), facing: 'up' as const,
  }));
  const spawn = spawns.find(s => { const p = positionAt(s); return canStand(area, p.x, p.y) && !area.portalAt.has(s.y * area.width + s.x); })!;
  expect(game.warp(spawn)).toBe(true);
  const presentations: StoryPresentation[] = [];
  const mailAreas: string[] = [];
  const mailIds: string[] = [];
  const spoken: { areaId: string; lines: readonly string[] }[] = [];
  const warp = vi.fn((point: Parameters<Game['warp']>[0]) => game.warp(point));
  const saveProgress = vi.fn();
  story.attach({
    experienceAssets: game.assets,
    present: clip => { presentations.push(clip); return true; },
    say: (_speaker, lines) => { spoken.push({areaId: game.player.areaId, lines}); return true; },
    warp, areaId: () => game.player.areaId,
    setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true,
    money: () => 0, itemCount: () => 0, notice: () => {},
    deliverMail: id => { mailAreas.push(game.player.areaId); mailIds.push(id); },
    saveProgress,
  });
  return { story, events, game, presentations, mailAreas, mailIds, spoken, warp, saveProgress };
}

const cases = [
  { event: JH_ADMISSIONS.exam, choice: 'mark', stage: 0, modern: true, title: '数日後' },
  { event: JH_ADMISSIONS.retryExam, choice: 'outline', stage: 0, modern: true, title: '数日後' },
  // 出願時には判定せず、試験の提出で判定する新しい流れ。
  { event: JH_ADMISSIONS.exam, choice: 'submit-academic-2', stage: 0, modern: true, title: '数日後', submitted: true },
  { event: JH_ADMISSIONS.retryExam, choice: 'submit-academic-2', stage: 0, modern: true, title: '数日後', submitted: true },
  { event: 'story.jh.exam', choice: 'skip', stage: 0, modern: false, title: '数日後' },
  { event: 'story.hs.trip', choice: 'plan', stage: 1, modern: true, title: '旅行3日目・帰宅' },
  { event: 'story.hs.trip', choice: 'follow', stage: 1, modern: false, title: '旅行3日目・帰宅' },
  { event: HS_CAREER_EXAM_ID, choice: 'employment', stage: 1, modern: true, title: '数日後' },
  { event: HS_CAREER_RETRY_EXAM_ID, choice: 'employment', stage: 1, modern: true, title: '数日後' },
] as readonly { event: string; choice: string; stage: number; modern: boolean; title: string; submitted?: true }[];

describe('home return after multi-day events', () => {
  it.each(cases)('returns home once after $event ($modern, $choice), also after reloading', ({ event, choice, stage, modern, title, submitted }) => {
    const layout = modern ? STORY_EXPERIENCES.layout : undefined;
    const steps = (layout?.stages ?? STORY_STAGES)[stage].steps;
    const index = steps.findIndex(step => step.eventId === event);
    expect(index).toBeGreaterThanOrEqual(0);
    const state: StorySave = {
      ...newStoryState(modern ? EXPERIENCE_STEP_LAYOUT : undefined, layout),
      phase: 'stage', stageIndex: stage, stepsDone: steps.slice(0, index).map(step => step.eventId),
    };
    const highSchoolExam = event === HS_CAREER_EXAM_ID || event === HS_CAREER_RETRY_EXAM_ID;
    const retry = event === JH_ADMISSIONS.retryExam || event === HS_CAREER_RETRY_EXAM_ID;
    const firstCheck = highSchoolExam ? highSchoolApplicationCheck('employment')! : admissionCheck(JH_COURSES[0], 1);
    const seed = retry
      ? Array.from({length: 2000}, (_, i) => i).find(i =>
        deterministicPercent(i, firstCheck.id) > new LifeState({rollSeed:i}).previewCheck(firstCheck).probability)!
      : 15;
    const life = new LifeState({ rollSeed: seed });
    if (event === JH_ADMISSIONS.retryExam) {
      expect(life.resolveCheck(firstCheck, 'academic').succeeded).toBe(false);
      life.record(JH_ADMISSIONS.application, 'academic');
    }
    if (event === JH_ADMISSIONS.exam || event === JH_ADMISSIONS.retryExam) {
      const application = event === JH_ADMISSIONS.exam ? JH_APPLICATION : JH_RETRY_APPLICATION;
      if (!submitted) life.resolveCheck(admissionCheck(JH_COURSES[0], event === JH_ADMISSIONS.exam ? 1 : 2), 'academic');
      life.record(application.id, 'academic');
    }
    if (highSchoolExam) {
      life.record(HS_CAREER_CHECK, 'employment');
      state.choices[HS_CAREER_CHECK] = 'employment';
      life.apply([{ kind: 'flag', flag: HS_CAREER_SUBMITTED[1] }]);
      if (event === HS_CAREER_RETRY_EXAM_ID) {
        expect(life.resolveCheck(firstCheck, 'employment').succeeded).toBe(false);
        life.record(HS_CAREER_EXAM_ID, 'employment');
        life.record('story.hs.career-result.1.pending', null);
        life.record(HS_CAREER_REVIEW, 'second-round');
        life.record(HS_CAREER_PREPARE_AGAIN, 'practice');
        life.record(HS_CAREER_RETRY, 'employment');
        state.choices[HS_CAREER_REVIEW] = 'second-round';
        state.choices[HS_CAREER_RETRY] = 'employment';
        life.apply([{ kind: 'flag', flag: HS_CAREER_SUBMITTED[2] }, { kind: 'flag', flag: HS_PREPARATION.retry }]);
      }
      expect(life.checkResult(HS_CAREER_CHECK, event === HS_CAREER_RETRY_EXAM_ID ? 2 : 1)).toBeUndefined();
    }
    const areaId = highSchoolExam ? 'high-school-career-interior'
      : stage === 0 ? STORY_PLACES.highSchool.areaIds[0] : STORY_PLACES.neighborStation.areaIds[0];
    const t = attach(state, life, areaId);
    expect(t.story.currentStep?.eventId).toBe(event);
    if (highSchoolExam) {
      expect(t.story.onMapEvent({ type: 'interact', eventKey: 'school.high.teacher', interactionId: 'high-school-teacher', areaId })).toBeTruthy();
    } else if (modern && stage === 0) {
      expect(t.story.onMapEvent({type:'interact', eventKey:'school.high.exam-seat', interactionId:'exam-seat', areaId})).toBeTruthy();
    } else {
      for (let i = 0; i < 6 && !t.events.pending; i++) t.story.tick(0, true);
    }
    expect(t.events.pending?.event.id).toBe(event);
    t.story.onLifeOutcome(t.events.choose(choice)!);
    if (highSchoolExam) {
      expect(life.checkResult(HS_CAREER_CHECK, event === HS_CAREER_RETRY_EXAM_ID ? 2 : 1)).toBeTruthy();
      expect(['university', 'vocational', 'employment'].some(route => life.flag('hs.route.' + route))).toBe(false);
      expect(t.mailIds.some(id => id.startsWith('story.hs.career-result.'))).toBe(false);
    }
    const saved = t.story.save();
    expect(saved.pendingHomeReturn).toBe(event);
    expect(saved.stepsDone).toContain(event);
    t.story.tick(0, false); // answer/result dialogue is still open
    expect(t.warp).not.toHaveBeenCalled();
    if (highSchoolExam) expect(t.mailIds.some(id => id.startsWith('story.hs.career-result.'))).toBe(false);

    const restored = parseStorySave(JSON.parse(JSON.stringify(saved)), layout)!;
    expect(restored.pendingHomeReturn).toBe(event);
    const resumed = attach(restored, LifeState.from(life.toJSON()), areaId);
    for (const run of [t, resumed]) {
      run.presentations.length = 0;
      run.mailAreas.length = 0;
      run.mailIds.length = 0;
      // 修学旅行は、始まるときの札（修学旅行の朝）でも進み具合を保存する。ここでは家へ帰る分だけを数える。
      run.saveProgress.mockClear();
      run.story.tick(0, true);
      expect(run.presentations).toEqual([expect.objectContaining({kind:'time', title})]);
      expect(run.game.player.areaId).toBe(areaId);
      expect(run.mailAreas).toEqual([]);
      run.story.tick(0, false); // the time card is still open
      expect(run.warp).not.toHaveBeenCalled();
      run.story.tick(0, true); // close the card
      expect(run.game.player).toEqual(positionAt(INTERIOR_ENTRIES.home));
      expect(run.warp).toHaveBeenCalledExactlyOnceWith(INTERIOR_ENTRIES.home);
      expect(run.saveProgress).toHaveBeenCalledTimes(1);
      expect(run.story.save().pendingHomeReturn).toBeUndefined();
      if (event === 'story.hs.trip') expect(run.spoken.at(-1)).toMatchObject({areaId: INTERIOR_ENTRIES.home.areaId});
      if ((modern && stage === 0) || highSchoolExam) expect(run.mailAreas).toContain(INTERIOR_ENTRIES.home.areaId);
      if (highSchoolExam) {
        const attempt = event === HS_CAREER_RETRY_EXAM_ID ? 2 : 1;
        const result = run.events.state.checkResult(HS_CAREER_CHECK, attempt)!;
        expect(run.mailIds).toContain('story.hs.career-result.' + attempt + '.' + result.routeId + '.notice');
        expect(['university', 'vocational', 'employment'].some(route => run.events.state.flag('hs.route.' + route))).toBe(false);
        expect(run.events.state.history.filter(entry => entry.eventId === event)).toHaveLength(1);
      }
      run.story.tick(0, true);
      expect(run.warp).toHaveBeenCalledTimes(1);
      expect(run.mailAreas.every(area => area === INTERIOR_ENTRIES.home.areaId)).toBe(true);
      if (highSchoolExam) {
        const attempt = event === HS_CAREER_RETRY_EXAM_ID ? 2 : 1;
        const result = run.events.state.checkResult(HS_CAREER_CHECK, attempt)!;
        expect(run.events.state.experienced('story.hs.career-result.' + attempt + '.' + result.routeId)).toBe(false);
      }
    }
  });

  it('ignores a malformed or uncompleted pending return without changing old saves', () => {
    const save = {...newStoryState(), phase: 'stage' as const};
    for (const pendingHomeReturn of ['story.hs.trip', 'story.jh.exam', HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID, 'unknown']) {
      expect(parseStorySave({...save, pendingHomeReturn})?.pendingHomeReturn).toBeUndefined();
    }
    expect(parseStorySave(save)).toEqual(save);
  });
});
