import { describe, expect, it } from 'vitest';
import { JH_ADMISSIONS_WEB_PAGES } from '../src/data/jh-admissions-web';
import { WEB_PROTOTYPE } from '../src/data/web-prototype';
import { LifeEventDirector } from '../src/events/director';
import { validateLifeEvents } from '../src/events/life-events';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { WebModel } from '../src/phone/web/model';
import { PlayerAssets } from '../src/state/assets';
import {
  JH_ADMISSIONS, JH_ADMISSIONS_NOTICE, JH_COURSES, JH_COURSE_SEARCH, jhCourseAddress,
} from '../src/story/experience/jh-admissions';
import {
  JH_ADMISSIONS_EVENTS, JH_APPLICATION, JH_ENROLLMENT, JH_EXAM, JH_ORIENTATION, JH_PREPARATION,
} from '../src/story/experience/jh-admissions-scenes';
import { applyExperienceHandoff, experiencePhoneSignal, matchesExperienceTrigger } from '../src/story/experience/scene';

describe('shared experience scene actions', () => {
  it('matches an interaction only at the area allowed by its trigger', () => {
    const trigger = { type: 'interact', eventKey: 'school.teacher', areaIds: ['classroom'] } as const;
    const signal = { type: 'interact', eventKey: 'school.teacher', areaId: 'classroom', interactionId: 'teacher' } as const;
    expect(matchesExperienceTrigger(trigger, signal)).toBe(true);
    expect(matchesExperienceTrigger(trigger, { ...signal, areaId: 'hall' })).toBe(false);
    expect(matchesExperienceTrigger(trigger, { ...signal, eventKey: 'school.classmate' })).toBe(false);
  });

  it('reads opened phone content and ignores inbox delivery, search and unknown pages', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.deliverMail({ id: 'experience.test', from: '図書館', fromAddress: 'desk@town-library.example', subject: '案内', body: '開館日のお知らせ', atMs: 1 });
    expect(experiencePhoneSignal(phone)).toBeUndefined();
    phone.open(); phone.launch('mail');
    expect(experiencePhoneSignal(phone)).toBeUndefined();
    expect(phone.openMail('experience.test')).toBe(true);
    expect(experiencePhoneSignal(phone)).toEqual({ type: 'mail', target: 'experience.test' });
    phone.home(); phone.launch('messages');
    const [thread] = phone.chatThreads;
    expect(phone.openChatThread(thread.id)).toBe(true);
    expect(experiencePhoneSignal(phone)).toEqual({ type: 'chat', target: thread.id });
    phone.home(); phone.launch('web'); phone.webSearch('図書館');
    expect(experiencePhoneSignal(phone)).toBeUndefined();
    expect(phone.webOpen('https://town-library.example/')).toBe(true);
    const signal = experiencePhoneSignal(phone);
    expect(signal).toBeDefined();
    expect(signal && matchesExperienceTrigger({ type: 'web', target: 'https://town-library.example/' }, signal)).toBe(true);
    expect(phone.webOpen('https://missing.example/')).toBe(true);
    expect(experiencePhoneSignal(phone)).toBeUndefined();
  });

  it('receives, shows and gives a real bag item, leaving assets unchanged when it is missing', () => {
    const assets = new PlayerAssets();
    const item = { itemId: 'notebook', unavailable: ['ノートがありません。'] };
    for (const kind of ['show', 'give'] as const) {
      expect(applyExperienceHandoff(assets, { kind, ...item })).toEqual({ ok: false, reason: 'insufficient-items' });
      expect(assets.quantity(item.itemId)).toBe(0);
    }
    expect(applyExperienceHandoff(assets, { kind: 'receive', ...item })).toEqual({ ok: true });
    expect(applyExperienceHandoff(assets, { kind: 'show', ...item })).toEqual({ ok: true });
    expect(assets.quantity(item.itemId)).toBe(1);
    expect(applyExperienceHandoff(assets, { kind: 'give', ...item })).toEqual({ ok: true });
    expect(assets.quantity(item.itemId)).toBe(0);
  });
});

describe('junior-high admissions web content', () => {
  it('reaches all three courses from the email and from search in the existing browser', () => {
    const web = new WebModel({ pages: [...WEB_PROTOTYPE.pages, ...JH_ADMISSIONS_WEB_PAGES] });
    const [guide] = JH_ADMISSIONS_NOTICE.links;
    expect(web.open(guide.href)).toBe(true);
    expect(web.view).toMatchObject({ kind: 'page', page: { title: '隣町高校 3コースの比較' } });
    expect(web.back()).toBe(true);
    expect(web.search(JH_COURSE_SEARCH)).toBe(true);
    const results = web.view;
    expect(results.kind).toBe('results');
    if (results.kind !== 'results') throw new Error('Expected web search results');
    expect(results.results.map(page => page.address)).toEqual(expect.arrayContaining([
      guide.href, ...JH_COURSES.map(course => jhCourseAddress(course.id)),
    ]));
    expect(web.open(guide.href)).toBe(true);
    const comparison = web.view;
    expect(comparison.kind === 'page' && comparison.page?.links.map(link => link.href)).toEqual(expect.arrayContaining(
      JH_COURSES.map(course => jhCourseAddress(course.id)),
    ));
  });

  it.each(JH_COURSES)('links $name to student voices and back to the guide', course => {
    const web = new WebModel({ pages: JH_ADMISSIONS_WEB_PAGES });
    expect(web.open(jhCourseAddress(course.id))).toBe(true);
    const official = web.view;
    if (official.kind !== 'page' || !official.page) throw new Error('Expected a course page');
    expect(official.page.paragraphs.join('\n')).toContain(course.commute);
    expect(official.page.paragraphs.join('\n')).toContain(course.examFocus);
    expect(web.open(official.page.links[0].href)).toBe(true);
    const voices = web.view;
    if (voices.kind !== 'page' || !voices.page) throw new Error('Expected a student voice page');
    expect(voices.page.site).toBe('まちの学校だより');
    expect(voices.page.paragraphs).toEqual(course.voices.map(voice => `${voice.name}　「${voice.comment}」`));
    expect(voices.page.links.map(link => link.href)).toContain(official.page.address);
    expect(web.back()).toBe(true);
    expect(web.view).toEqual(official);
  });
});

describe('junior-high admissions scene definitions', () => {
  it('defines daily scenes with matching course IDs and keeps existing exam choices readable', () => {
    expect(validateLifeEvents(JH_ADMISSIONS_EVENTS)).toEqual([]);
    expect(JH_ADMISSIONS_EVENTS.every(event => event.category === 'daily')).toBe(true);
    const courseIds = JH_COURSES.map(course => course.id);
    expect(JH_APPLICATION.choices?.map(choice => choice.id)).toEqual(courseIds);
    expect(JH_ENROLLMENT.choices?.map(choice => choice.id)).toEqual(courseIds);
    expect(JH_EXAM.id).toBe('story.jh.exam');
    expect(JH_EXAM.choices?.map(choice => choice.id)).toEqual(['skip', 'stuck']);
    expect(JH_ORIENTATION.intro.join('\n')).not.toContain(JH_ADMISSIONS_NOTICE.body);
  });

  it.each(JH_PREPARATION)('can play $event.title using the ordinary choice director', ({ event }) => {
    const director = new LifeEventDirector(JH_ADMISSIONS_EVENTS);
    director.begin(event.id, { areaId: 'review' });
    const choice = event.choices[0];
    expect(director.choose(choice.id)?.lines).toEqual(choice.result);
    expect(director.state.chose(event.id, choice.id)).toBe(true);
  });

  it('provides a handoff and a separate reception scene before the exam', () => {
    const director = new LifeEventDirector(JH_ADMISSIONS_EVENTS);
    const areaId = 'high-school-interior';
    expect(director.begin(JH_ADMISSIONS.ticket, { areaId })?.lines.join('\n')).toContain('こちらが受験票です');
    expect(director.begin(JH_ADMISSIONS.reception, { areaId })?.lines.join('\n')).toContain('受験票を確認しました');
    expect(director.begin(JH_ADMISSIONS.exam, { areaId })?.lines[0]).toBe('始めてください。');
    expect(director.pending?.event.id).toBe(JH_ADMISSIONS.exam);
  });
});
