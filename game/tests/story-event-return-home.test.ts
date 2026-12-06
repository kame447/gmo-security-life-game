import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life';
import { canStand, positionAt } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { STORY_STAGES, STORY_PLACES } from '../src/story/config';
import { StoryDirector, type StoryPresentation } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { JH_ADMISSIONS } from '../src/story/experience/jh-admissions';
import { JH_APPLICATION, JH_RETRY_APPLICATION } from '../src/story/experience/jh-admissions-scenes';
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
    deliverMail: () => { mailAreas.push(game.player.areaId); },
    saveProgress,
  });
  return { story, events, game, presentations, mailAreas, spoken, warp, saveProgress };
}

const cases = [
  { event: JH_ADMISSIONS.exam, choice: 'mark', stage: 0, modern: true, title: '数日後' },
  { event: JH_ADMISSIONS.retryExam, choice: 'outline', stage: 0, modern: true, title: '数日後' },
  { event: 'story.jh.exam', choice: 'skip', stage: 0, modern: false, title: '数日後' },
  { event: 'story.hs.trip', choice: 'plan', stage: 1, modern: true, title: '3日後' },
  { event: 'story.hs.trip', choice: 'follow', stage: 1, modern: false, title: '3日後' },
] as const;

describe('home return after multi-day events', () => {
  it.each(cases)('returns home once after $event ($modern, $choice), also after reloading', ({ event, choice, stage, modern, title }) => {
    const layout = modern ? STORY_EXPERIENCES.layout : undefined;
    const steps = (layout?.stages ?? STORY_STAGES)[stage].steps;
    const index = steps.findIndex(step => step.eventId === event);
    expect(index).toBeGreaterThanOrEqual(0);
    const state: StorySave = {
      ...newStoryState(modern ? EXPERIENCE_STEP_LAYOUT : undefined, layout),
      phase: 'stage', stageIndex: stage, stepsDone: steps.slice(0, index).map(step => step.eventId),
    };
    const firstCheck = JH_APPLICATION.choices![0].check!;
    const seed = event === JH_ADMISSIONS.retryExam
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
      life.resolveCheck(application.choices![0].check!, 'academic');
      life.record(application.id, 'academic');
    }
    const areaId = stage === 0 ? STORY_PLACES.highSchool.areaIds[0] : STORY_PLACES.neighborStation.areaIds[0];
    const t = attach(state, life, areaId);
    expect(t.story.currentStep?.eventId).toBe(event);
    if (modern && stage === 0) {
      expect(t.story.onMapEvent({type:'interact', eventKey:'school.high.exam-seat', interactionId:'exam-seat', areaId})).toBeTruthy();
    } else {
      for (let i = 0; i < 6 && !t.events.pending; i++) t.story.tick(0, true);
    }
    expect(t.events.pending?.event.id).toBe(event);
    t.story.onLifeOutcome(t.events.choose(choice)!);
    const saved = t.story.save();
    expect(saved.pendingHomeReturn).toBe(event);
    expect(saved.stepsDone).toContain(event);
    t.story.tick(0, false); // answer/result dialogue is still open
    expect(t.warp).not.toHaveBeenCalled();

    const restored = parseStorySave(JSON.parse(JSON.stringify(saved)), layout)!;
    expect(restored.pendingHomeReturn).toBe(event);
    const resumed = attach(restored, LifeState.from(life.toJSON()), areaId);
    for (const run of [t, resumed]) {
      run.presentations.length = 0;
      run.mailAreas.length = 0;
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
      if (stage === 1) expect(run.spoken.at(-1)).toMatchObject({areaId: INTERIOR_ENTRIES.home.areaId});
      if (modern && stage === 0) expect(run.mailAreas).toContain(INTERIOR_ENTRIES.home.areaId);
      run.story.tick(0, true);
      expect(run.warp).toHaveBeenCalledTimes(1);
      expect(run.mailAreas.every(area => area === INTERIOR_ENTRIES.home.areaId)).toBe(true);
    }
  });

  it('ignores a malformed or uncompleted pending return without changing old saves', () => {
    const save = {...newStoryState(), phase: 'stage' as const};
    for (const pendingHomeReturn of ['story.hs.trip', 'story.jh.exam', 'unknown']) {
      expect(parseStorySave({...save, pendingHomeReturn})?.pendingHomeReturn).toBeUndefined();
    }
    expect(parseStorySave(save)).toEqual(save);
  });
});
