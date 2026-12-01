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
import { STORY_EVENTS } from '../src/story/events';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene, type ExperiencePosition } from '../src/story/experience/registry';
import { UNIV_CAREER, UNIV_COMPARISON_EFFECT, nextUnivCareerEvent } from '../src/story/experience/univ-career';
import { UNIV_DAILY } from '../src/story/experience/univ-daily';
import { activeUnivExperienceEvent, recordUnivWebVisit, UNIV_EXPERIENCE, UNIV_RESPONSE_EPISODES, univStage } from '../src/story/experience/univ-registration';
import { UNIV_SECURITY } from '../src/story/experience/univ-security';
import { evaluateLife } from '../src/story/score';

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
  it('uses the existing Web search and gives each business its own work, schedule and orientation page', () => {
    const web = new WebModel({ pages: [...UNIV_EXPERIENCE.webPages!] });
    expect(web.search(UNIV_RECRUITMENT_QUERY)).toBe(true);
    expect(web.view.kind).toBe('results');
    if (web.view.kind !== 'results') throw new Error('Expected search results');
    expect(web.view.results.map(page => page.address)).toEqual(expect.arrayContaining(UNIV_JOBS.map(job => job.address)));
    for (const job of UNIV_JOBS) {
      web.open(job.address);
      if (web.view.kind !== 'page' || !web.view.page) throw new Error('Expected a business page');
      expect(web.view.page.paragraphs.join(' ')).toContain(job.schedule);
      web.open(web.view.page.links[0].href);
      if (web.view.kind !== 'page' || !web.view.page) throw new Error('Expected an orientation page');
      expect(web.view.page.paragraphs).toContain(job.training);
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
    const originalIds = new Set(baseStage.steps.map(step => step.eventId));
    expect(campus.steps.filter(step => originalIds.has(step.eventId)).map(step => step.eventId))
      .toEqual(baseStage.steps.map(step => step.eventId).filter(id => id !== UNIV_SECURITY.wifi));
    expect(work.steps.find(step => step.eventId === UNIV_DAILY.entrance)?.trigger).toMatchObject({ place: { facilityId: 'office' } });
    expect(activeUnivExperienceEvent(UNIV_DAILY.entrance, 'employment')?.choices?.every(choice => choice.score?.moneyYen === 180_000)).toBe(true);
    expect(activeUnivExperienceEvent(UNIV_DAILY.entrance, 'vocational')?.title).toContain('実習');
    expect(activeUnivExperienceEvent(UNIV_CAREER.apply, 'employment')?.choices?.some(choice => choice.id === 'stay' && !choice.check)).toBe(true);
    expect(univStage(baseStage, 'university', [UNIV_DAILY.partTime, UNIV_CAREER.apply]).steps.map(step => step.eventId))
      .not.toContain(UNIV_DAILY.cafeOrder);
    expect(univStage(baseStage, 'university', [UNIV_DAILY.partTime, UNIV_CAREER.apply]).steps.map(step => step.eventId))
      .not.toContain(UNIV_CAREER.briefing);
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
