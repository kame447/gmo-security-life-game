import { describe, expect, it, vi } from 'vitest';
import { UNIV_JOBS } from '../src/data/univ-career-web';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life/checks';
import { MailModel } from '../src/phone/mail/model';
import { PlayerAssets } from '../src/state/assets';
import { StoryDirector, type StoryHost } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, findExperienceScene, installExperiencePlacements } from '../src/story/experience/registry';
import { UNIV_CAREER, nextUnivCareerEvent, univSelectionResultFlag, univSelectionStartedFlag } from '../src/story/experience/univ-career';
import { UNIV_INTERVIEW_KEY, UNIV_SELECTION_STEP_IDS, univInterviewId, univSelectionResultId } from '../src/story/experience/univ-career-flow';
import { UNIV_DAILY } from '../src/story/experience/univ-daily';
import { storyMapGoals } from '../src/story/map-goals';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld, findPath } from '../src/world';

type Route = 'university' | 'vocational';
type JobId = (typeof UNIV_JOBS)[number]['id'];
const careerArea = 'university-career-interior';
const signal = (eventKey: string, areaId = careerArea) => ({ type: 'interact' as const, areaId, eventKey, interactionId: eventKey });

function seed(first: boolean, second?: boolean): number {
  return Array.from({ length: 1_000 }, (_, i) => i).find(i =>
    (deterministicPercent(i, UNIV_CAREER.check, 1) < 45) === first &&
    (second === undefined || (deterministicPercent(i, UNIV_CAREER.check, 2) < 55) === second))!;
}

function initial(route: Route, rollSeed: number) {
  const life = new LifeState({ rollSeed });
  life.apply([{ kind: 'flag', flag: `hs.route.${route}` }]);
  life.record(UNIV_CAREER.briefing, null);
  const ids = STORY_EXPERIENCES.postSchool[route].steps.map(step => step.eventId);
  const save: StorySave = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
    phase: 'stage', stageIndex: 2, stepsDone: ids.slice(0, ids.indexOf(UNIV_CAREER.apply)) };
  return attach(save, life);
}

function attach(save: StorySave, life: LifeState) {
  let areaId = careerArea;
  // The career room follows the route: the vocational school has its own building.
  const stepArea = () => story.currentStep?.trigger.kind === 'place' ? story.currentStep.trigger.place.areaIds[0] : careerArea;
  const assets = new PlayerAssets({ moneyYen: 100_000, items: [] });
  const mail = new MailModel({ initialMessages: [], scheduled: [] });
  const said: string[][] = [];
  const host: StoryHost = {
    experienceAssets: assets, areaId: () => areaId, say: (_speaker, lines) => { said.push([...lines]); return true; },
    warp: () => true, setPhoneOwned: () => {}, changeMoney: amount => assets.changeMoney(amount).ok,
    money: () => assets.moneyYen, addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id),
    notice: () => {}, deliverMail: (id, message) => { mail.deliver({ ...message, links: [...(message.links ?? [])], id, atMs: 1 }); },
  };
  const director = new LifeEventDirector(storyExperienceEvents(life), life);
  const story = StoryDirector.resume(save, director);
  story.attach(host);
  return {
    story, director, life, mail, said, assets,
    talk(eventKey: string, targetArea = stepArea()) { areaId = targetArea; return story.onMapEvent(signal(eventKey, targetArea)); },
    choose(id: string) {
      const outcome = director.choose(id);
      expect(outcome).toBeTruthy();
      story.onLifeOutcome(outcome!);
      return outcome!;
    },
  };
}

type Run = ReturnType<typeof attach>;
function reload(run: Run): Run {
  return attach(parseStorySave(JSON.parse(JSON.stringify(run.story.save())), STORY_EXPERIENCES.layout)!,
    LifeState.from(JSON.parse(JSON.stringify(run.life.toJSON()))));
}

function apply(run: Run, job: JobId, attempt: 1 | 2 = 1) {
  expect(run.story.currentStep?.eventId).toBe(attempt === 1 ? UNIV_CAREER.apply : UNIV_CAREER.retry);
  expect(run.talk(attempt === 1 ? 'univ.career.application' : 'univ.career.senior')).toBeTruthy();
  const outcome = run.choose(`apply-${job}`);
  expect(outcome.lines.join(' ')).toContain('面接');
  expect(outcome.lines.join(' ')).not.toMatch(/採用の連絡|内定|見送|今回は採用/);
  expect(run.story.currentStep?.eventId).toBe(univInterviewId(attempt));
  return outcome.check!;
}

function interview(run: Run, attempt: 1 | 2 = 1, choice = 'experience') {
  expect(run.story.currentStep?.eventId).toBe(univInterviewId(attempt));
  expect(run.talk('univ.career.senior')).toBeUndefined();
  expect(run.talk(UNIV_INTERVIEW_KEY, 'university-interior')).toBeUndefined();
  expect(run.talk(UNIV_INTERVIEW_KEY)).toBeTruthy();
  expect(run.choose(choice).check).toBeUndefined();
}

function readResult(run: Run, job: JobId, succeeded: boolean, attempt: 1 | 2 = 1) {
  const id = univSelectionResultId(attempt, job, succeeded);
  expect(run.story.currentStep?.eventId).toBe(id);
  // 面接のあとは「数日後」の札で家へ帰ってから、結果のメールが届く。
  for (let i = 0; i < 3 && run.story.save().pendingHomeReturn; i++) run.story.tick(0, true);
  expect(run.story.save().pendingHomeReturn).toBeUndefined();
  run.story.tick(0, true);
  expect(run.mail.get(id)).toBeDefined();
  expect(run.mail.get(id)?.read).toBe(false);
  expect(run.life.flag(univSelectionResultFlag(attempt))).toBe(false);
  run.story.observeExperiencePhone({ type: 'mail', target: `${id}.unrelated` });
  run.story.tick(0, true);
  expect(run.story.currentStep?.eventId).toBe(id);
  run.story.observeExperiencePhone({ type: 'mail', target: id });
  run.story.tick(0, true);
  expect(run.life.flag(univSelectionResultFlag(attempt))).toBe(true);
  expect(run.life.experienced(id)).toBe(true);
  expect(run.story.currentStep?.eventId).not.toBe(id);
}

describe('the interview day (#290)', () => {
  it('darkens into the interview day at home in a suit, and a few days later at home', () => {
    const run = initial('university', seed(true));
    apply(run, 'it');
    const present = vi.fn((_: unknown) => true), warp = vi.fn(() => true);
    run.story.attach({ experienceAssets: run.assets, areaId: () => careerArea, say: () => true, warp, present, setPhoneOwned: () => {}, changeMoney: () => true,
      money: () => 0, addItem: () => true, itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    run.story.tick(0, true);
    expect(present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '面接の日' }));
    expect(warp).toHaveBeenCalledWith(run.story.homePoint);
    expect(run.story.lookStageId).toBe('work');
    const reloaded = reload(run);
    const again = vi.fn((_: unknown) => true);
    reloaded.story.attach({ areaId: () => careerArea, say: () => true, warp: () => true, present: again, setPhoneOwned: () => {},
      changeMoney: () => true, money: () => 0, addItem: () => true, itemCount: () => 0, notice: () => {}, deliverMail: () => {} });
    reloaded.story.tick(0, true);
    expect(again).not.toHaveBeenCalledWith(expect.objectContaining({ title: '面接の日' }));
    run.story.tick(0, true); // 札を閉じて、面接の場所へ向かう
    interview(run);
    expect(run.story.lookStageId).toBe('university');
    run.story.tick(0, true);
    expect(present).toHaveBeenCalledWith(expect.objectContaining({ kind: 'time', title: '数日後' }));
  });
});

describe('university applications, interviews and result mail', () => {
  it.each(['university', 'vocational'] as const)('keeps each employer and waits for interview and opened result mail (%s)', route => {
    for (const job of UNIV_JOBS) {
      let run = initial(route, seed(true));
      const check = apply(run, job.id);
      expect(check).toMatchObject({ succeeded: true, routeId: job.id, choiceId: `apply-${job.id}` });
      run.story.tick(0, true);
      expect(run.mail.list()).toHaveLength(0);
      expect(nextUnivCareerEvent(run.life)).toBeUndefined();
      run = reload(run);
      expect(run.life.checkResult(UNIV_CAREER.check)).toEqual(check);
      interview(run);
      expect(run.life.checkResult(UNIV_CAREER.check)).toEqual(check);
      run = reload(run);
      readResult(run, job.id, true);
      expect(run.said.flat().join(' ')).toContain(job.employer);
      expect(run.said.flat().join(' ')).toContain(job.route.result[1]);
      expect(run.story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
      const done = reload(run);
      expect(done.story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
      expect(done.life.checkResult(UNIV_CAREER.check)).toEqual(check);
      expect(done.assets.moneyYen).toBe(100_000);
    }
  });

  it('keeps both attempts fixed through reloads and offers recovery only after opening each result', () => {
    let run = initial('university', seed(false, false));
    const first = apply(run, 'it');
    expect(nextUnivCareerEvent(run.life)).toBeUndefined();
    interview(run);
    expect(nextUnivCareerEvent(run.life)).toBeUndefined();
    readResult(run, 'it', false);
    expect(nextUnivCareerEvent(run.life)).toBe(UNIV_CAREER.review);
    expect(run.talk('univ.career.senior')).toBeTruthy();
    run.choose('retry');
    const second = apply(run, 'service', 2);
    expect(second).toMatchObject({ succeeded: false, attempt: 2, choiceId: 'apply-service' });
    run = reload(run);
    expect(run.life.checkResult(UNIV_CAREER.check)).toEqual(first);
    expect(run.life.checkResult(UNIV_CAREER.check, 2)).toEqual(second);
    interview(run, 2, 'teamwork');
    expect(nextUnivCareerEvent(run.life)).toBeUndefined();
    readResult(run, 'service', false, 2);
    expect(run.story.currentStep?.eventId).toBe(UNIV_CAREER.alternative);
    expect(run.talk('univ.career.senior')).toBeTruthy();
    run.choose('regional');
    expect(run.story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
    expect(run.life.checkResult(UNIV_CAREER.check)).toEqual(first);
    expect(run.life.checkResult(UNIV_CAREER.check, 2)).toEqual(second);
  });

  it('shows the second successful employer and does not reroll after the interview answer', () => {
    const run = initial('vocational', seed(false, true));
    apply(run, 'it'); interview(run); readResult(run, 'it', false);
    run.talk('univ.career.senior'); run.choose('retry');
    const second = apply(run, 'local', 2);
    expect(second).toMatchObject({ succeeded: true, routeId: 'local' });
    interview(run, 2, 'teamwork'); readResult(run, 'local', true, 2);
    expect(run.life.checkResult(UNIV_CAREER.check, 2)).toEqual(second);
    expect(run.story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
    expect(run.said.flat().join(' ')).toContain('みどり設備から採用');
  });

  it('leaves preparation untouched and lets the regional route finish without a second interview', () => {
    const run = initial('university', seed(false));
    run.talk('univ.career.application');
    expect(run.choose('prepare').deferred).toBe(true);
    expect(run.story.currentStep?.eventId).toBe(UNIV_CAREER.apply);
    expect(run.life.flag(univSelectionStartedFlag(1))).toBe(false);
    expect(run.life.checkResult(UNIV_CAREER.check)).toBeUndefined();
    apply(run, 'service'); interview(run); readResult(run, 'service', false);
    run.talk('univ.career.senior'); run.choose('regional');
    expect(run.story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
    expect(run.life.checkResult(UNIV_CAREER.check, 2)).toBeUndefined();
    expect(run.life.flag(univSelectionStartedFlag(2))).toBe(false);
  });

  it.each([true, false])('does not insert an interview into a previously completed application (success=%s)', succeeded => {
    const run = initial('university', seed(succeeded));
    const check = apply(run, 'it');
    const savedLife = run.life.toJSON();
    delete savedLife.flags[univSelectionStartedFlag(1)];
    const oldSave = run.story.save();
    oldSave.stepRevision = 4;
    const restored = attach(parseStorySave(oldSave, STORY_EXPERIENCES.layout)!, LifeState.from(savedLife));
    expect(restored.story.currentStep?.eventId).toBe(succeeded ? UNIV_DAILY.thesis : UNIV_CAREER.review);
    expect(restored.life.checkResult(UNIV_CAREER.check)).toEqual(check);
    expect(restored.story.choices[UNIV_CAREER.apply]).toBe('apply-it');
    expect(restored.life.experienced(univInterviewId(1))).toBe(false);
  });

  it('keeps an old second result and old legacy job choices without new selection scenes', () => {
    const run = initial('university', seed(false, true));
    apply(run, 'it'); interview(run); readResult(run, 'it', false);
    run.talk('univ.career.senior'); run.choose('retry'); apply(run, 'service', 2);
    const data = run.life.toJSON();
    delete data.flags[univSelectionStartedFlag(1)];
    delete data.flags[univSelectionStartedFlag(2)];
    const restored = attach(parseStorySave(run.story.save(), STORY_EXPERIENCES.layout)!, LifeState.from(data));
    expect(restored.story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
    expect(restored.life.checkResult(UNIV_CAREER.check, 2)?.routeId).toBe('service');

    const legacy = initial('university', seed(true));
    const save = legacy.story.save();
    save.stepsDone.push(UNIV_CAREER.apply);
    save.choices[UNIV_CAREER.apply] = 'it';
    legacy.life.record(UNIV_CAREER.apply, 'it');
    expect(attach(save, legacy.life).story.currentStep?.eventId).toBe(UNIV_DAILY.thesis);
  });

  it('places a reachable interview actor and excludes all selection steps from direct employment', () => {
    const run = initial('university', seed(true));
    apply(run, 'it');
    const world = buildWorld();
    const restore = installExperiencePlacements(world,
      activeExperiencePlacements(STORY_EXPERIENCES.placements, run.story.experiencePosition, run.life));
    const area = world.areas.get(careerArea)!;
    const actor = area.interactions.find(entry => entry.eventKey === UNIV_INTERVIEW_KEY)!;
    expect(actor.kind).toBe('npc');
    const entrance = [...world.areas.values()].flatMap(source => source.def.portals).find(portal => portal.to.areaId === careerArea)!;
    expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
      findPath(area, entrance.to, { x: actor.x + dx, y: actor.y + dy }) !== null)).toBe(true);
    expect(storyMapGoals(run.story, run.life)?.targets).toEqual([{ id: 'university', eventKey: UNIV_INTERVIEW_KEY }]);
    expect(findExperienceScene(STORY_EXPERIENCES.scenes, run.story.experiencePosition, run.life, signal(UNIV_INTERVIEW_KEY))?.scene.event.id)
      .toBe(univInterviewId(1));
    restore();
    expect(STORY_EXPERIENCES.postSchool.employment.steps.some(step => UNIV_SELECTION_STEP_IDS.has(step.eventId))).toBe(false);
  });
});
