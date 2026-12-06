import { describe, expect, it } from 'vitest';
import { UNIV_CARD_MAIL, UNIV_CARD_REVIEW_MAIL_ID, UNIV_CARD_SEARCH, UNIV_CARD_STATUS } from '../src/data/univ-card-mail';
import { UNIV_JOBS, UNIV_RECRUITMENT_QUERY } from '../src/data/univ-career-web';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life/checks';
import { MailModel } from '../src/phone/mail/model';
import { WebModel } from '../src/phone/web/model';
import { PlayerAssets } from '../src/state/assets';
import { STORY_STAGES } from '../src/story/config';
import { meetsCondition, StoryDirector, type StoryHost } from '../src/story/director';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene, type ExperiencePosition } from '../src/story/experience/registry';
import { UNIV_CAREER, UNIV_COMPARISON_EFFECT, nextUnivCareerEvent } from '../src/story/experience/univ-career';
import { UNIV_DAILY, UNIV_CAFE_AREA, UNIV_CAFE_CUSTOMER_KEY, UNIV_CAFE_COUNTER_KEY, univLivingUsesNeighborHome } from '../src/story/experience/univ-daily';
import { activeUnivExperienceEvent, recordUnivWebVisit, UNIV_EXPERIENCE, UNIV_LEGACY_STEP_INSERTIONS, UNIV_RESPONSE_EPISODES, univStage } from '../src/story/experience/univ-registration';
import { UNIV_SECURITY, UNIV_SHARED_PC_EXIT, univSharedPcExitChoice } from '../src/story/experience/univ-security';
import { evaluateLife } from '../src/story/score';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave } from '../src/story/state';

const areaId = 'university-interior';
const position = (stepId: string): ExperiencePosition => ({ stageId: 'university', stepId });
const baseStage = STORY_STAGES.find(stage => stage.id === 'university')!;
const defs = experienceEventDefinitions(STORY_EVENTS, [UNIV_EXPERIENCE]);
const choicesFor = (eventId: string) => defs.find(event => event.id === eventId)?.choices ?? [];

function select(director: LifeEventDirector, id: string, choice: string) {
  expect(director.begin(id, { areaId })).toBeTruthy();
  const result = director.choose(choice);
  expect(result).toBeTruthy();
  return result!;
}

function runScene(director: LifeEventDirector, assets: PlayerAssets, stepId: string, eventKey: string) {
  const origin = { type: 'interact', areaId, eventKey, interactionId: eventKey } as const;
  const entry = findExperienceScene(UNIV_EXPERIENCE.scenes ?? [], position(stepId), director.state, origin);
  expect(entry).toBeTruthy();
  return beginExperienceScene(entry!, position(stepId), director, assets, origin);
}

describe('post-school experience', () => {
  it('requires taking the order to the actual cafe clerk before agreeing to a shift', () => {
    const life = new LifeState();
    const find = (step: string, eventKey: string, areaId = UNIV_CAFE_AREA) =>
      findExperienceScene(UNIV_EXPERIENCE.scenes ?? [], position(step), life,
        { type: 'interact', areaId, eventKey, interactionId: eventKey });
    expect(find(UNIV_DAILY.cafeOrder, UNIV_CAFE_CUSTOMER_KEY)?.scene.event.id).toBe(UNIV_DAILY.cafeOrder);
    expect(find(UNIV_DAILY.partTime, UNIV_CAFE_COUNTER_KEY)).toBeUndefined();
    life.record(UNIV_DAILY.cafeOrder, 'tea');
    expect(find(UNIV_DAILY.partTime, UNIV_CAFE_CUSTOMER_KEY)).toBeUndefined();
    expect(find(UNIV_DAILY.partTime, UNIV_CAFE_COUNTER_KEY, 'shop-cafe-interior')).toBeUndefined();
    expect(find(UNIV_DAILY.partTime, UNIV_CAFE_COUNTER_KEY)?.scene.event.id).toBe(UNIV_DAILY.partTime);
  });

  it('lets a working player decline the shift and still visit the café for optional Wi-Fi after reload', () => {
    const life = new LifeState();
    life.apply([{ kind: 'flag', flag: 'hs.route.employment' }]);
    life.record(UNIV_DAILY.cafeOrder, 'tea');
    const work = univStage(baseStage, 'employment');
    const cafeIndex = work.steps.findIndex(step => step.eventId === UNIV_DAILY.partTime);
    const savedStory = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
      phase: 'stage' as const, stageIndex: 2, stepsDone: work.steps.slice(0, cafeIndex).map(step => step.eventId) };
    const assets = new PlayerAssets({ moneyYen: 180_000, items: [] });
    const host: StoryHost = {
      experienceAssets: assets, say: () => true, warp: () => true, areaId: () => UNIV_CAFE_AREA,
      setPhoneOwned: () => {}, changeMoney: delta => assets.changeMoney(delta).ok, money: () => assets.moneyYen,
      addItem: id => assets.addItem(id, 1).ok, itemCount: id => assets.quantity(id), notice: () => {}, deliverMail: () => {},
    };
    const clerk = { type: 'interact', areaId: UNIV_CAFE_AREA, interactionId: 'clerk', eventKey: UNIV_CAFE_COUNTER_KEY } as const;
    const director = new LifeEventDirector(storyExperienceEvents(life), life);
    const story = StoryDirector.resume(savedStory, director);
    story.attach(host);
    const evaluation = story.evaluate();
    const progress = life.toJSON().progress;
    expect(story.onMapEvent(clerk)?.lines).toBeTruthy();
    const declined = director.choose('decline')!;
    expect(declined).toMatchObject({ choice: { id: 'decline' } });
    story.onLifeOutcome(declined);
    expect(story.currentStep?.eventId).toBe(UNIV_SECURITY.captcha);
    expect(story.evaluate()).toEqual(evaluation);
    expect(life.toJSON().progress).toEqual(progress);

    const restoredLife = LifeState.from(life.toJSON());
    const restoredDirector = new LifeEventDirector(storyExperienceEvents(restoredLife), restoredLife);
    const restoredStory = StoryDirector.resume(parseStorySave(story.save(), STORY_EXPERIENCES.layout)!, restoredDirector);
    restoredStory.attach(host);
    expect(restoredStory.currentStep?.eventId).toBe(UNIV_SECURITY.captcha);
    expect(restoredStory.choices[UNIV_DAILY.partTime]).toBe('decline');
    expect(restoredStory.onMapEvent(clerk)).toBeUndefined();
    const menu = { ...clerk, interactionId: 'menu', eventKey: 'shopping.cafe.menu-board' };
    expect(restoredStory.onMapEvent({ ...menu, areaId: 'shop-cafe-interior' })).toBeUndefined();
    expect(restoredStory.onMapEvent(menu)?.lines).toBeTruthy();
    expect(restoredDirector.pending?.event.id).toBe(UNIV_SECURITY.wifi);
  });

  it('keeps the student schedules and the existing employment choices and rewards', () => {
    for (const route of ['university', 'vocational'] as const) {
      const choices = activeUnivExperienceEvent(UNIV_DAILY.partTime, route)?.choices;
      expect(choices?.map(choice => [choice.id, choice.score])).toEqual([
        ['many', { moneyYen: 200_000 }], ['few', { moneyYen: 80_000, ties: 1 }],
      ]);
    }
    const employed = activeUnivExperienceEvent(UNIV_DAILY.partTime, 'employment')!;
    expect(employed.choices?.map(choice => [choice.id, choice.score])).toEqual([
      ['help-often', { growth: 1 }], ['help-sometimes', { ties: 1 }], ['decline', undefined],
    ]);
    for (const choice of employed.choices?.filter(choice => choice.id !== 'decline') ?? []) {
      expect(choice.effects).toContainEqual(expect.objectContaining({ kind: 'relationship', gain: 'small' }));
    }
  });

  it('uses the existing Web search and gives each business its own work, schedule and orientation page', () => {
    const web = new WebModel({ pages: [...UNIV_EXPERIENCE.webPages!] });
    expect(web.search(UNIV_RECRUITMENT_QUERY)).toBe(true);
    const results = web.view;
    if (results.kind !== 'results') throw new Error('Expected search results');
    expect(results.results.map(page => page.address)).toEqual(expect.arrayContaining(UNIV_JOBS.map(job => job.address)));
    for (const job of UNIV_JOBS) {
      web.open(job.address);
      const company = web.view;
      if (company.kind !== 'page' || !company.page) throw new Error('Expected a business page');
      expect(company.page.paragraphs.join(' ')).toContain(job.schedule);
      web.open(company.page.links[0].href);
      const orientation = web.view;
      if (orientation.kind !== 'page' || !orientation.page) throw new Error('Expected an orientation page');
      expect(orientation.page.paragraphs).toContain(job.training);
      expect(web.back()).toBe(true);
      expect(web.back()).toBe(true);
    }
  });

  it('gives comparison credit for two distinct pages, only in the preparation window', () => {
    const life = new LifeState();
    const before = position(UNIV_DAILY.living);
    const current = position(UNIV_CAREER.apply);
    const [first, second] = UNIV_JOBS;
    expect(recordUnivWebVisit(first.address, before, life)).toBe(false);
    expect(recordUnivWebVisit(first.address, current, life)).toBe(true);
    expect(recordUnivWebVisit(first.address, current, life)).toBe(false);
    expect(life.flag(UNIV_COMPARISON_EFFECT.flag)).toBe(false);
    expect(recordUnivWebVisit(second.address, current, life)).toBe(true);
    expect(life.flag(UNIV_COMPARISON_EFFECT.flag)).toBe(true);
    expect(LifeState.from(life.toJSON()).flag(UNIV_COMPARISON_EFFECT.flag)).toBe(true);
  });

  it('hands over the registered notebook once, then takes it to see the teacher', () => {
    const director = new LifeEventDirector(defs);
    const assets = new PlayerAssets();
    expect(runScene(director, assets, UNIV_CAREER.briefing, 'univ.career.senior')).toMatchObject({ kind: 'started', awaitsChoice: false });
    expect(runScene(director, assets, UNIV_CAREER.apply, 'school.university.teacher')).toMatchObject({ kind: 'handoff-blocked' });
    expect(director.state.experienced(UNIV_CAREER.consult)).toBe(false);
    expect(runScene(director, assets, UNIV_CAREER.apply, 'univ.career.notes')).toMatchObject({ kind: 'started' });
    expect(runScene(director, assets, UNIV_CAREER.apply, 'school.university.teacher')).toMatchObject({ kind: 'started' });
    expect(assets.quantity('notebook')).toBe(1);
    expect(director.state.ability('study')).toBeGreaterThan(0);
    expect(director.state.relationship(UNIV_CAREER.senior).memories.some(memory => memory.id === UNIV_CAREER.memory)).toBe(true);
  });

  it('shows equal base rates and returns to preparation without completing an application', () => {
    const director = new LifeEventDirector(defs);
    director.state.record(UNIV_CAREER.briefing, null);
    const active = activeUnivExperienceEvent(UNIV_CAREER.apply, 'university')!;
    const checks = active.choices!.flatMap(choice => choice.check ?? []);
    expect(checks).toHaveLength(3);
    expect(new Set(checks.map(check => director.state.previewCheck(check).probability)).size).toBe(1);
    expect(select(director, UNIV_CAREER.apply, 'prepare').deferred).toBe(true);
    expect(director.state.experienced(UNIV_CAREER.apply)).toBe(false);
    expect(director.state.checkResult(UNIV_CAREER.check)).toBeUndefined();
    expect(director.state.relationship(UNIV_CAREER.senior).points).toBe(0);
  });

  it('uses one stored draw per application and only permits the second opportunity after review', () => {
    const seed = Array.from({ length: 100 }, (_, i) => i).find(i =>
      deterministicPercent(i, UNIV_CAREER.check) >= 45 && deterministicPercent(i, UNIV_CAREER.check, 2) >= 55)!;
    const life = new LifeState({ rollSeed: seed });
    life.record(UNIV_CAREER.briefing, null);
    const director = new LifeEventDirector(defs, life);
    const before = life.toJSON();
    const first = select(director, UNIV_CAREER.apply, 'apply-it');
    expect(first.check).toMatchObject({ attempt: 1, succeeded: false, choiceId: 'apply-it' });
    expect(nextUnivCareerEvent(life)).toBe(UNIV_CAREER.review);
    expect(director.available(UNIV_CAREER.retry)).toBeUndefined();
    const restoredBefore = new LifeEventDirector(defs, LifeState.from(before));
    expect(select(restoredBefore, UNIV_CAREER.apply, 'apply-it').check).toEqual(first.check);
    const restored = new LifeEventDirector(defs, LifeState.from(life.toJSON()));
    expect(select(restored, UNIV_CAREER.apply, 'apply-local').check).toEqual(first.check);
    select(director, UNIV_CAREER.review, 'retry');
    expect(nextUnivCareerEvent(life)).toBe(UNIV_CAREER.retry);
    const second = select(director, UNIV_CAREER.retry, 'apply-service');
    expect(second.check).toMatchObject({ attempt: 2, succeeded: false, choiceId: 'apply-service' });
    expect(nextUnivCareerEvent(life)).toBe(UNIV_CAREER.alternative);
    expect(select(director, UNIV_CAREER.alternative, 'regional').check).toBeUndefined();
    expect(nextUnivCareerEvent(life)).toBeUndefined();
  });

  it('lets employed players stay at their current job even after preparing a second application', () => {
    const seed = Array.from({ length: 100 }, (_, i) => i).find(i => deterministicPercent(i, UNIV_CAREER.check) >= 45)!;
    const life = new LifeState({ rollSeed: seed });
    life.apply([{ kind: 'flag', flag: 'hs.route.employment', value: true }]);
    life.record(UNIV_CAREER.briefing, null);
    const director = new LifeEventDirector(storyExperienceEvents(life), life);
    const first = select(director, UNIV_CAREER.apply, 'apply-local').check;
    expect(first?.succeeded).toBe(false);
    select(director, UNIV_CAREER.review, 'retry');
    expect(nextUnivCareerEvent(life)).toBe(UNIV_CAREER.retry);
    const restoredLife = LifeState.from(life.toJSON());
    const restored = new LifeEventDirector(storyExperienceEvents(restoredLife), restoredLife);
    expect(select(restored, UNIV_CAREER.retry, 'stay').check).toBeUndefined();
    expect(restoredLife.checkResult(UNIV_CAREER.check, 1)).toEqual(first);
    expect(restoredLife.checkResult(UNIV_CAREER.check, 2)).toBeUndefined();
    expect(restoredLife.chose(UNIV_CAREER.retry, 'stay')).toBe(true);
    expect(nextUnivCareerEvent(restoredLife)).toBeUndefined();
    for (const route of ['university', 'vocational'] as const) {
      expect(activeUnivExperienceEvent(UNIV_CAREER.retry, route)?.choices?.some(choice => choice.id === 'stay')).toBe(false);
    }
  });

  it('keeps an immediate regional route available without a second draw', () => {
    const seed = Array.from({ length: 100 }, (_, i) => i).find(i => deterministicPercent(i, UNIV_CAREER.check) >= 45)!;
    const life = new LifeState({ rollSeed: seed });
    life.record(UNIV_CAREER.briefing, null);
    const director = new LifeEventDirector(defs, life);
    select(director, UNIV_CAREER.apply, 'apply-local');
    select(director, UNIV_CAREER.review, 'regional');
    expect(nextUnivCareerEvent(life)).toBeUndefined();
    expect(life.checkResult(UNIV_CAREER.check, 2)).toBeUndefined();
  });

  it('shows both ordinary and review mail and finds the independently searched official instructions', () => {
    const phoneMail = new MailModel({ initialMessages: [], scheduled: [] });
    for (const [atMs, mail] of UNIV_CARD_MAIL.entries()) expect(phoneMail.deliver({ ...mail, atMs }).ok).toBe(true);
    expect(phoneMail.list()).toHaveLength(2);
    expect(phoneMail.list().map(mail => mail.from)).toEqual(['こもれびカード', 'こもれびカード']);
    expect(phoneMail.list().map(mail => mail.links[0].label)).toEqual(['こもれびカード　ご案内', 'こもれびカード　ご案内']);
    const reviewed = phoneMail.get(UNIV_CARD_REVIEW_MAIL_ID)!;
    const web = new WebModel({ pages: [...UNIV_EXPERIENCE.webPages!] });
    web.search(UNIV_CARD_SEARCH);
    expect(web.view).toMatchObject({ kind: 'results' });
    if (web.view.kind !== 'results') throw new Error('Expected search results');
    expect(web.view.results.some(page => page.address === reviewed.links[0].href)).toBe(false);
    expect(web.view.results.some(page => page.address === UNIV_CARD_STATUS)).toBe(true);
    const def = defs.find(event => event.id === UNIV_SECURITY.phishing)!;
    expect(def.intro.join('')).not.toContain('.example');
    expect(def.choices?.find(choice => choice.id === 'official')?.score?.judgment).toBe('safe');
    expect(def.choices?.find(choice => choice.id === 'link')?.score).toMatchObject({ damage: true, moneyYen: -50_000 });
    expect(def.choices?.some(choice => choice.check || choice.effects?.length)).toBe(false);
  });

  it('keeps the stage ID, step order, separate employment income and old entry points', () => {
    const campus = univStage(baseStage, 'university');
    const vocational = univStage(baseStage, 'vocational');
    const work = univStage(baseStage, 'employment');
    expect([campus, vocational, work].map(stage => stage.id)).toEqual(['university', 'university', 'university']);
    expect([campus.name, vocational.name, work.name]).toEqual(['大学生', '専門学校生', '新社会人']);
    expect(univStage(campus, 'university').steps).toEqual(campus.steps);
    expect(univStage(campus, 'employment').steps).toEqual(work.steps);
    const originalIds = new Set(baseStage.steps.map(step => step.eventId));
    expect(campus.steps.filter(step => originalIds.has(step.eventId)).map(step => step.eventId))
      .toEqual(baseStage.steps.map(step => step.eventId).filter(id => id !== UNIV_SECURITY.wifi));
    expect(work.steps.find(step => step.eventId === UNIV_DAILY.entrance)?.trigger).toMatchObject({ place: { facilityId: 'office' } });
    expect(activeUnivExperienceEvent(UNIV_DAILY.entrance, 'employment')?.choices?.every(choice => choice.score?.moneyYen === 180_000)).toBe(true);
    expect(activeUnivExperienceEvent(UNIV_DAILY.entrance, 'vocational')?.title).toContain('実習');
    expect(activeUnivExperienceEvent(UNIV_CAREER.apply, 'employment')?.choices?.some(choice => choice.id === 'stay' && !choice.check)).toBe(true);
    const registeredSteps = campus.steps.map(step => step.eventId);
    for (const { beforeEventId, stepIds } of UNIV_LEGACY_STEP_INSERTIONS) {
      const index = registeredSteps.indexOf(beforeEventId);
      expect(registeredSteps.slice(index - stepIds.length, index)).toEqual(stepIds);
    }
  });

  it('uses the active route title and speaker even when the route changes after initialization', () => {
    const life = new LifeState({ rollSeed: 1 });
    const event = storyExperienceEvents(life).find(entry => entry.id === UNIV_DAILY.entrance)!;
    expect(event.title).toBe('大学の新生活');
    expect(event.speaker).toBe('進路の先輩');
    life.apply([{ kind: 'flag', flag: 'hs.route.employment', value: true }]);
    expect(event.title).toBe('初めての担当仕事');
    expect(event.speaker).toBe('職場の先輩');
    expect(event.choices?.map(choice => choice.id)).toEqual(['read-together', 'checklist']);
    life.apply([{ kind: 'flag', flag: 'hs.route.employment', value: false }, { kind: 'flag', flag: 'hs.route.vocational', value: true }]);
    expect(event.title).toContain('実習');
    expect(event.speaker).toBe('実習の先生');
  });

  it('preserves response branches and makes café Wi-Fi an optional experience', () => {
    const stage = univStage(baseStage, 'university');
    for (const [decision, response] of UNIV_RESPONSE_EPISODES) {
      const index = stage.steps.findIndex(step => step.eventId === decision);
      expect(stage.steps[index + 1]).toMatchObject({ eventId: response, trigger: { kind: 'anywhere', afterSeconds: 0 } });
    }
    const wifi = UNIV_EXPERIENCE.scenes?.find(entry => entry.scene.event.id === UNIV_SECURITY.wifi)!;
    expect(wifi.mode).toBe('preparation');
    expect(wifi.at.when).toEqual([{ kind: 'experienced', eventId: UNIV_DAILY.partTime }]);
    expect(stage.steps.every(step => step.eventId !== UNIV_SECURITY.wifi)).toBe(true);
  });

  it.each([
    { mail: true, sns: true, id: UNIV_SHARED_PC_EXIT.bothLeft, judgment: 'risky' },
    { mail: true, sns: false, id: UNIV_SHARED_PC_EXIT.mailLeft, judgment: 'risky' },
    { mail: false, sns: true, id: UNIV_SHARED_PC_EXIT.snsLeft, judgment: 'risky' },
    { mail: false, sns: false, id: UNIV_SHARED_PC_EXIT.bothSignedOut, judgment: 'safe' },
  ])('records $id and only opens the SNS aftermath while SNS is signed in', ({ mail, sns, id, judgment }) => {
    const choiceId = univSharedPcExitChoice(mail, sns);
    expect(choiceId).toBe(id);
    const stage = univStage(baseStage, 'employment');
    const when = stage.steps.find(step => step.eventId === UNIV_SECURITY.sharedPcAftermath)?.when;
    const history = { [UNIV_SECURITY.sharedPc]: choiceId };
    expect(when && meetsCondition(when, history)).toBe(sns);
    const active = activeUnivExperienceEvent(UNIV_SECURITY.sharedPc, 'employment');
    expect(active?.choices?.map(choice => choice.id)).not.toContain('leave');
    expect(active?.choices?.find(choice => choice.id === choiceId)?.score?.judgment).toBe(judgment);
    const evaluation = evaluateLife(history, 0, defs);
    expect(evaluation.securityMemories).toHaveLength(1);
    expect(evaluation.securityMemories[0]).toContain('共用パソコン');
    expect(evaluation.securityMemories[0]).not.toContain('大学');
  });

  it('preserves the SNS aftermath when resuming a legacy leave choice', () => {
    const stage = univStage(baseStage, 'university');
    const when = stage.steps.find(step => step.eventId === UNIV_SECURITY.sharedPcAftermath)?.when;
    expect(when && meetsCondition(when, { [UNIV_SECURITY.sharedPc]: 'leave' })).toBe(true);
    expect(when && meetsCondition(when, { [UNIV_SECURITY.sharedPc]: 'logout' })).toBe(false);
  });

  it.each([
    ['university', 'alone', '大学で一人暮らしを始め、自分で暮らす大変さを知った。'],
    ['vocational', 'move-for-school', '専門学校に通うため、隣町で一人暮らしを始めた。'],
    ['employment', 'move-for-work', '就職を機に、隣町で一人暮らしを始めた。'],
  ] as const)('records the %s housing choice and keeps it eligible for the apartment', (route, move, memory) => {
    const active = activeUnivExperienceEvent(UNIV_DAILY.living, route);
    expect(active?.choices?.map(choice => choice.id)).toEqual([move, 'home']);
    const result = select(new LifeEventDirector(defs), UNIV_DAILY.living, move);
    expect(result.choice).toMatchObject({ score: { growth: 2, moneyYen: -150_000 }, memory });
    expect(evaluateLife({ [UNIV_DAILY.living]: move }, 0, defs).dailyMemories).toEqual([memory]);
    expect(univLivingUsesNeighborHome(result.choice.id)).toBe(true);
    expect(univLivingUsesNeighborHome('home')).toBe(false);
    expect(univLivingUsesNeighborHome(undefined)).toBe(false);
  });

  it.each([
    { name: 'safe', atRisk: false, scenes: [8, 3], episodes: [6, 3] },
    { name: 'multiple incidents with three daily activities', atRisk: true, scenes: [11, 8], episodes: [9, 5] },
  ])('counts the played $name route and preserves each response in history', ({ atRisk, scenes, episodes }) => {
    const seed = Array.from({ length: 100 }, (_, i) => i).find(i => deterministicPercent(i, UNIV_CAREER.check) < 45)!;
    const life = new LifeState({ rollSeed: seed });
    const director = new LifeEventDirector(defs, life);
    const selected: Record<string, string> = atRisk ?
      { 'story.hs.sns-profile': 'all', 'story.hs.trip-photo': 'leave' } : {};
    const action: Record<string, string> = {
      [UNIV_DAILY.living]: 'home', [UNIV_DAILY.entrance]: 'circle', [UNIV_DAILY.cafeOrder]: 'tea',
      [UNIV_DAILY.partTime]: 'few', [UNIV_DAILY.thesis]: 'deep',
      [UNIV_SECURITY.sharedPc]: atRisk ? UNIV_SHARED_PC_EXIT.bothLeft : UNIV_SHARED_PC_EXIT.bothSignedOut,
      [UNIV_SECURITY.sharedPcAftermath]: 'fix',
      [UNIV_SECURITY.captcha]: atRisk ? 'follow' : 'close', [UNIV_SECURITY.pcInfected]: 'ask',
      [UNIV_SECURITY.phishing]: atRisk ? 'link' : 'official', [UNIV_SECURITY.cardFraud]: 'call',
      'story.univ.footprint': 'delete', 'story.univ.secret-question': 'recover',
      [UNIV_CAREER.apply]: 'apply-it', 'story.univ.confession': 'date',
    };
    for (const step of univStage(baseStage, 'university').steps) {
      const event = defs.find(item => item.id === step.eventId)!;
      if ((step.when && !meetsCondition(step.when, selected)) || !life.meets(event.when)) continue;
      if (event.choices?.length) {
        const choice = action[event.id];
        select(director, event.id, choice);
        selected[event.id] = choice;
      } else {
        expect(director.begin(event.id, { areaId })).toBeTruthy();
      }
      if (atRisk && event.id === UNIV_CAREER.briefing) {
        select(director, 'story.optional.univ.question', 'compare');
        select(director, 'story.optional.univ.project', 'coordinate');
        select(director, 'story.optional.univ.circle', 'welcome');
      }
    }
    const played = life.history.flatMap(({ eventId }) => {
      const found = defs.find(event => event.id === eventId);
      return found ? [found] : [];
    });
    const daily = played.filter(event => event.category === 'daily').length;
    const security = played.filter(event => event.category === 'security').length;
    expect([daily, security]).toEqual(scenes);
    const relatedResponses = UNIV_RESPONSE_EPISODES.filter(([trigger, response]) => life.experienced(trigger) && life.experienced(response)).length;
    expect([daily - 2, security - relatedResponses]).toEqual(episodes);
  });

  it('re-evaluates every legacy choice with the original exact score and memories', () => {
    for (const event of STORY_EVENTS.filter(item => item.id.startsWith('story.univ.'))) {
      for (const old of event.choices ?? []) {
        const registered = choicesFor(event.id).find(choice => choice.id === old.id);
        expect(registered, `${event.id}/${old.id}`).toBeDefined();
        expect(registered?.score, event.id).toEqual(old.score);
        expect(registered?.memory, event.id).toEqual(old.memory);
        const saved = { [event.id]: old.id };
        expect(evaluateLife(saved, 100_000, defs)).toEqual(evaluateLife(saved, 100_000, STORY_EVENTS));
      }
    }
    expect(evaluateLife({ [UNIV_CAREER.apply]: 'it', [UNIV_DAILY.living]: 'alone' }, 35_000, defs))
      .toMatchObject({ growth: 3, dailyMemories: ['隣町のIT企業に就職した。', '大学で一人暮らしを始め、自分で暮らす大変さを知った。'] });
  });
});
