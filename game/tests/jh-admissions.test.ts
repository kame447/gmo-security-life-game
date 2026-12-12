import { describe, expect, it } from 'vitest';
import { LocalSaveStore, SAVE_KEY } from '../src/app/local-save';
import { createJhAdmissionsReviewSave, isJhAdmissionsReview } from '../src/app/jh-admissions-review';
import { EXAM_TICKET_ITEM_ID } from '../src/data/items';
import { JH_ADMISSIONS_GUIDE_ADDRESS, JH_ADMISSIONS_WEB_PAGES, JH_SCHOOL_ACCESS } from '../src/data/jh-admissions-web';
import { WEB_PROTOTYPE } from '../src/data/web-prototype';
import { LifeEventDirector } from '../src/events/director';
import { validateLifeEvents } from '../src/events/life-events';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent, type AbilityId } from '../src/life';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { WebModel } from '../src/phone/web/model';
import { PlayerAssets } from '../src/state/assets';
import { Game } from '../src/session/game';
import {
  JH_ADMISSIONS, JH_ADMISSIONS_NOTICE, JH_APPLICATION_ADDRESS, JH_CHECK_ID, JH_COURSES, JH_COURSE_GUIDE_ADDRESS, JH_COURSE_SEARCH, JH_GUIDE_READ_FLAG, JH_HIGH_SCHOOL_TEACHER_ID,
  jhAdmissionResultNotice, jhCourseAddress, jhEnrolledCourse, jhEnrollmentFlag, jhRevealedAdmission,
} from '../src/story/experience/jh-admissions';
import {
  JH_ADMISSIONS_EVENTS, JH_ADMISSIONS_OPERATIONS, JH_APPLICATION, JH_EXAM, JH_NEXT_OPPORTUNITY, JH_ORIENTATION, JH_PREPARATION,
  JH_RETRY_APPLICATION, JH_RETRY_EXAM, JH_RETRY_PRACTICE, admissionCheck, jhAlternativeEnrollment, jhExamSubmitId,
} from '../src/story/experience/jh-admissions-scenes';
import { bindJuniorHighExam, type JhExamEvent } from '../src/story/experience/jh-exam';
import { JH_EXAM_QUESTIONS } from '../src/story/experience/jh-exam-questions';
import { applyExperienceHandoff, experiencePhoneSignal, matchesExperienceTrigger } from '../src/story/experience/scene';
import { findExperienceScene, beginExperienceScene, activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { jhAdmissionsRegistration } from '../src/story/experience/jh-registration';
import { juniorHighClassroomActors } from '../src/story/jh-classrooms';
import { STORY_PLACES } from '../src/story/config';
import { STORY_EVENTS, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { evaluateLife } from '../src/story/score';
import { parseStorySave } from '../src/story/state';
import { lifeCheckProbabilityLabel } from '../src/ui/life-check-preview';
import { buildWorld, findPath } from '../src/world';
import { positionAt } from '../src/map/explorer';
import { NEIGHBOR_STATION_ACCESS } from '../src/world/towns/neighbor';
import { SCHOOL_CLASSROOM } from '../src/world/school-layout';

describe('admissions review fixtures', () => {
  it.each([['jh-admissions-pass', true], ['jh-admissions-retry', false]] as const)(
    'opens %s before the application with a fixed roll seed', (id, expectedPass) => {
      const world = buildWorld();
      const save = createJhAdmissionsReviewSave(world, id);
      expect(save.areaId).toBe('school-classroom-3-1');
      installExperiencePlacements(world, juniorHighClassroomActors([JH_ADMISSIONS.application]));
      const game = new Game(world, { save });
      expect(game.facingInteraction()?.eventKey).toBe('school.classmate');
      expect(game.phone.isOwned).toBe(true);
      expect(game.assets.quantity(EXAM_TICKET_ITEM_ID)).toBe(0);
      const story = parseStorySave(save.story);
      expect(story).toMatchObject({ phase: 'stage', stageIndex: 0, choices: {} });
      expect(story?.stepsDone).toContain('story.jh.os-update');
      expect(story?.stepsDone).not.toContain(JH_ADMISSIONS.legacyCareer);
      const life = LifeState.from(save.life);
      expect(life.checkResult(JH_CHECK_ID)).toBeUndefined();
      const primary = life.resolveCheck(admissionCheck(JH_COURSES[0], 1));
      expect(primary.succeeded).toBe(expectedPass);
      if (!expectedPass) expect(life.resolveCheck(admissionCheck(JH_COURSES[0], 2)).succeeded).toBe(true);
      expect(isJhAdmissionsReview(id)).toBe(true);
      expect(isJhAdmissionsReview('junior-high')).toBe(false);
    },
  );
});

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
    expect(web.view).toMatchObject({ kind: 'page', page: { title: 'みなと高校 3コースの比較' } });
    expect(web.back()).toBe(true);
    expect(web.search(JH_COURSE_SEARCH)).toBe(true);
    const results = web.view;
    expect(results.kind).toBe('results');
    if (results.kind !== 'results') throw new Error('Expected web search results');
    expect(results.results.map(page => page.address)).toEqual([guide.href, 'https://school-voices.example/tonarimachi']);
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
    expect(official.page.paragraphs.join('\n')).toContain(JH_SCHOOL_ACCESS);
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

describe('admissions feedback: teacher-led flow', () => {
  it('keeps the general success-rate label for other life checks', () => {
    expect(lifeCheckProbabilityLabel(JH_CHECK_ID)).toBe('合格見込み');
    expect(lifeCheckProbabilityLabel('story.univ.job-hunt')).toBe('成功率');
  });

  it('opens course comparisons for natural searches without an online application', () => {
    const web = new WebModel({ pages: JH_ADMISSIONS_WEB_PAGES });
    for (const query of ['みなと高校', '隣町高校', 'となりまち高校', 'となりまちこうこう', '普通科', '情報技術科', '総合実務科']) {
      expect(web.search(query)).toBe(true);
      const result = web.view;
      expect(result.kind === 'results' && result.results.length, query).toBeGreaterThan(0);
    }
    expect(web.open(JH_COURSE_GUIDE_ADDRESS)).toBe(true);
    expect(web.view).toMatchObject({ kind: 'page', page: {
      paragraphs: expect.arrayContaining([JH_SCHOOL_ACCESS]),
      links: expect.arrayContaining([{ label: '入試案内', href: JH_ADMISSIONS_GUIDE_ADDRESS }]),
    } });
    expect(JH_ADMISSIONS_WEB_PAGES.every(page => page.links.every(link => link.href !== JH_APPLICATION_ADDRESS))).toBe(true);
    expect(web.open(JH_APPLICATION_ADDRESS)).toBe(true); // old saved link remains informational
    expect(web.view.kind === 'page' && web.view.page?.paragraphs.join('')).toContain('このページから出願はできません');
  });

  it('starts a consultation, optionally practices, and only commits when the teacher choice is confirmed', () => {
    const registration = jhAdmissionsRegistration(STORY_PLACES);
    const life = new LifeEventDirector(registration.events);
    const bag = new PlayerAssets();
    const position = { stageId: 'junior-high', stepId: JH_ADMISSIONS.application };
    const actor = { type: 'interact', areaId: STORY_PLACES.juniorHigh.areaIds[0], eventKey: 'school.teacher', interactionId: 'teacher' } as const;
    const find = () => findExperienceScene(registration.scenes, position, life.state, actor)!;
    expect(find().scene.event.id).toBe(JH_ADMISSIONS.orientation);
    expect(findExperienceScene(registration.scenes, position, life.state, { type: 'web', target: JH_COURSE_GUIDE_ADDRESS })).toBeUndefined();
    expect(findExperienceScene(registration.scenes, position, life.state, { ...actor, eventKey: 'school.admissions.practice' })).toBeUndefined();
    expect(findExperienceScene(registration.scenes, position, life.state, { type: 'web', target: JH_APPLICATION_ADDRESS })).toBeUndefined();
    expect(findExperienceScene(registration.scenes, position, life.state, { type: 'web', target: JH_ADMISSIONS_GUIDE_ADDRESS })).toBeUndefined();
    expect(beginExperienceScene(find(), position, life, bag, actor).kind).toBe('started');
    expect(findExperienceScene(registration.scenes, position, life.state, { type: 'web', target: JH_COURSE_GUIDE_ADDRESS })?.scene.event.id).toBe('story.jh.admissions.guide-read');
    expect(find().scene.event.id).toBe(JH_ADMISSIONS.application);
    expect(beginExperienceScene(find(), position, life, bag, actor).kind).toBe('started');
    expect(life.choose('prepare-more')?.deferred).toBe(true);
    expect(life.state.checkResult(JH_CHECK_ID)).toBeUndefined();
    expect(life.state.experienced(JH_ADMISSIONS.application)).toBe(false);
    const practice = { ...actor, eventKey: 'school.admissions.practice' } as const;
    const entry = findExperienceScene(registration.scenes, position, life.state, practice)!;
    expect(entry.scene.event.id).toBe('story.jh.admissions.ask-teacher');
    expect(beginExperienceScene(entry, position, life, bag, practice).kind).toBe('started');
    expect(life.choose('evidence')?.choice.id).toBe('evidence');
    expect(beginExperienceScene(find(), position, life, bag, actor).kind).toBe('started');
    expect(life.choose('academic')?.choice.id).toBe('academic');
    expect(life.state.checkResult(JH_CHECK_ID)).toBeUndefined();
    expect(life.state.chose(JH_ADMISSIONS.application, 'academic')).toBe(true);
  });

  it.each([JH_ADMISSIONS.exam, JH_ADMISSIONS.retryExam])('places the exam seat on clear floor at %s', stepId => {
    const registration = jhAdmissionsRegistration(STORY_PLACES);
    const world = buildWorld(), state = new LifeState();
    const position = { stageId: 'junior-high', stepId };
    const placement = activeExperiencePlacements(registration.placements, position, state).find(item => item.interaction?.eventKey === 'school.high.exam-seat')!;
    const area = world.areas.get(placement.areaId)!;
    // 机と横にある椅子を調べられ、座る位置に人物や机が重ならないこと。
    const { x, y } = SCHOOL_CLASSROOM.examSeat;
    const interaction = placement.interaction!;
    expect(x).toBeGreaterThanOrEqual(interaction.x);
    expect(x).toBeLessThan(interaction.x + (interaction.w ?? 1));
    expect(y).toBeGreaterThanOrEqual(interaction.y);
    expect(y).toBeLessThan(interaction.y + (interaction.h ?? 1));
    expect(area.solid[y * area.width + x]).toBe(0);
    expect(area.interactionAt.has(y * area.width + x)).toBe(false);
    expect(area.portalAt.has(y * area.width + x)).toBe(false);
    expect(area.objects.some(object => object.solid && x >= object.x && x < object.x + object.w && y >= object.y && y < object.y + object.h)).toBe(false);
    const teacher = area.interactions.find(item => item.eventKey === 'school.high.teacher')!;
    const approaches = [{ x: teacher.x + 1, y: teacher.y }, { x: teacher.x, y: teacher.y + 1 }, { x: teacher.x - 1, y: teacher.y }];
    expect(approaches.some(start => findPath(area, start, { x, y }) !== null)).toBe(true);
    const restore = installExperiencePlacements(world, [placement]);
    expect(world.areas.get(placement.areaId)?.interactionAt.get(y * area.width + x)?.eventKey).toBe('school.high.exam-seat');
    restore();
    expect(world.areas.get(placement.areaId)).toBe(area);
  });
});

describe('junior-high admissions scene definitions', () => {
  it('defines daily scenes with matching course IDs and a separate event for the new exam', () => {
    expect(validateLifeEvents(JH_ADMISSIONS_EVENTS)).toEqual([]);
    expect(JH_ADMISSIONS_EVENTS.every(event => event.category === 'daily')).toBe(true);
    const courseIds = JH_COURSES.map(course => course.id);
    expect(JH_APPLICATION.choices?.filter(choice => !choice.defer).map(choice => choice.id)).toEqual(courseIds);
    expect(JH_RETRY_APPLICATION.choices?.filter(choice => !choice.defer).map(choice => choice.id)).toEqual(courseIds);
    expect(JH_APPLICATION.choices?.some(choice => choice.check)).toBe(false);
    expect(JH_RETRY_APPLICATION.choices?.some(choice => choice.check)).toBe(false);
    // 出願画面の合格見込みは試験前の見込みとして表示するだけで、判定は付けない（合否は試験の提出で確定する）。
    for (const [entry, attempt] of [[JH_APPLICATION, 1], [JH_RETRY_APPLICATION, 2]] as const) {
      const applied = entry.choices!.filter(choice => !choice.defer);
      expect(applied.map(choice => choice.estimate?.attempt)).toEqual(applied.map(() => attempt));
      expect(entry.choices!.find(choice => choice.defer)?.estimate).toBeUndefined();
    }
    for (const course of JH_COURSES) {
      const alternatives = jhAlternativeEnrollment(course.id).choices;
      expect(alternatives?.map(choice => choice.id)).toEqual(courseIds.filter(id => id !== course.id));
      expect(alternatives?.every(choice => choice.score === undefined)).toBe(true);
    }
    expect(JH_EXAM.id).not.toBe(JH_ADMISSIONS.legacyExam);
    expect(JH_EXAM.choices?.filter(choice => !choice.id.startsWith('submit-')).map(choice => choice.id)).toEqual(['mark', 'draw']);
    expect(JH_ORIENTATION.intro.join('\n')).not.toContain(JH_ADMISSIONS_NOTICE.body);
  });

  it.each(JH_PREPARATION)('can play $event.title and retain the shared memory', ({ event, personId, memoryId, choiceIds }) => {
    const director = new LifeEventDirector(JH_ADMISSIONS_EVENTS);
    director.begin(event.id, { areaId: 'review', choiceIds });
    const choice = event.choices.find(choice => choice.id === (choiceIds?.[0] ?? event.choices[0].id))!;
    const outcome = director.choose(choice.id);
    expect(outcome?.lines.slice(0, choice.result.length)).toEqual(choice.result.map(line => typeof line === 'string' ? line : line.text));
    if (event.id === 'story.jh.admissions.study-together') {
      expect(outcome?.sources?.map(source => source?.voice)).toEqual(['character', 'narration']);
    }
    expect(director.state.chose(event.id, choice.id)).toBe(true);
    expect(director.state.relationship(personId).memories).toContainEqual({ id: memoryId, label: event.title });
  });

  it.each([['evidence', 'study', 'creativity'], ['diagram', 'creativity', 'study']] as const)(
    'introduces the printed problem before the teacher, explains the answer, and awards %s once',
    (choiceId, ability, otherAbility) => {
      const registration = jhAdmissionsRegistration(STORY_PLACES);
      const life = new LifeEventDirector(registration.events);
      const assets = new PlayerAssets();
      const position = { stageId: 'junior-high', stepId: JH_ADMISSIONS.application };
      const signal = { type: 'interact', areaId: STORY_PLACES.juniorHigh.areaIds[0], interactionId: 'jh-admissions-practice', eventKey: 'school.admissions.practice' } as const;
      life.state.record(JH_ADMISSIONS.orientation, null);
      const entry = findExperienceScene(registration.scenes, position, life.state, signal)!;
      const before = life.state.toJSON();
      const initialAbility = life.state.ability(ability);
      const initialOtherAbility = life.state.ability(otherAbility);
      expect(entry.scene.event.intro).toMatchObject([
        { voice: 'narration', text: expect.stringContaining('プリント') },
        { voice: 'narration', text: expect.stringContaining('4月が80人、5月が100人') },
      ]);
      expect(JSON.stringify(entry.scene.event)).not.toContain('"voice":"character"');
      expect(entry.scene.event.prompt).toContain('4月80人、5月100人');
      expect(beginExperienceScene(entry, position, life, assets, signal).kind).toBe('started');
      expect(life.choose('leave')?.deferred).toBe(true);
      expect(life.state.toJSON()).toEqual(before);
      expect(findExperienceScene(registration.scenes, position, life.state, signal)).toBe(entry);
      expect(beginExperienceScene(entry, position, life, assets, signal).kind).toBe('started');
      const outcome = life.choose(choiceId)!;
      expect(outcome.lines.join('')).toContain('25％');
      expect(outcome.sources?.map(source => source?.voice)).toEqual(['narration', 'inner']);
      expect(life.state.ability(ability)).toBeGreaterThan(initialAbility);
      expect(life.state.ability(otherAbility)).toBe(initialOtherAbility);
      expect(life.state.experienced(entry.scene.event.id)).toBe(true);
      expect(findExperienceScene(registration.scenes, position, life.state, signal)).toBeUndefined();
      expect(life.state.previewCheck(admissionCheck(JH_COURSES[0], 1)).contributions
        .find(row => row.kind === 'help' && row.label === '教卓の入試対策プリント')?.points).toBeGreaterThan(0);
      const teacher = { ...signal, eventKey: 'school.teacher', interactionId: 'teacher' };
      expect(findExperienceScene(registration.scenes, position, life.state, teacher)?.scene.event.id).toBe(JH_ADMISSIONS.application);
    },
  );

  it('allows leaving the optional family consultation without changing progress or awarding preparation', () => {
    const registration = jhAdmissionsRegistration(STORY_PLACES);
    const life = new LifeEventDirector(registration.events);
    const assets = new PlayerAssets();
    life.state.record(JH_ADMISSIONS.orientation, null);
    const position = { stageId: 'junior-high', stepId: JH_ADMISSIONS.application };
    const signal = { type: 'interact', areaId: 'home-family-interior', interactionId: 'home-mother', eventKey: 'home.mother' } as const;
    const before = life.state.toJSON();
    const entry = findExperienceScene(registration.scenes, position, life.state, signal)!;
    expect(entry.mode).toBe('preparation');
    expect(beginExperienceScene(entry, position, life, assets, signal).kind).toBe('started');
    expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(['course-fit', 'after-graduation', 'school-life', 'leave']);
    expect(life.choose('leave')?.deferred).toBe(true);
    expect(life.state.toJSON()).toEqual(before);
    expect(findExperienceScene(registration.scenes, position, life.state, signal)).toBe(entry);
    expect(findExperienceScene(registration.scenes, { ...position, stepId: JH_ADMISSIONS.reception }, life.state, signal)).toBeUndefined();
  });

  it('keeps the old route choice and its help contribution when a completed consultation is restored', () => {
    const registration = jhAdmissionsRegistration(STORY_PLACES);
    const eventId = 'story.jh.admissions.ask-mother';
    const beforeSave = new LifeState();
    beforeSave.record(eventId, 'route');
    beforeSave.apply([{ kind: 'relationship', personId: 'family.mother', gain: 'small',
      memory: { id: 'jh.exam.family', label: '母と受験の日を確認' }, reason: '母と受験の日を確認' }]);
    const restored = LifeState.from(beforeSave.toJSON());
    const position = { stageId: 'junior-high', stepId: JH_ADMISSIONS.application };
    const signal = { type: 'interact', areaId: 'home-family-interior', interactionId: 'home-mother', eventKey: 'home.mother' } as const;
    expect(restored.chose(eventId, 'route')).toBe(true);
    expect(findExperienceScene(registration.scenes, position, restored, signal)).toBeUndefined();
    const preview = restored.previewCheck(admissionCheck(JH_COURSES[0], 1));
    const help = preview.contributions.find(row => row.kind === 'help' && row.label === '母と志望コースの相談');
    expect(help?.points).toBeGreaterThan(0);
    expect(evaluateLife({ [eventId]: 'route' }, 0, STORY_EXPERIENCE_EVALUATION).dailyMemories)
      .toContain('母と、駅から受験会場までの道を地図で確かめた。');
  });

  it.each(['course-fit', 'after-graduation', 'school-life'] as const)(
    'asks the mother about the course before applying and counts %s as exam help',
    choiceId => {
      const eventId = 'story.jh.admissions.ask-mother';
      const event = JH_PREPARATION.find(entry => entry.event.id === eventId)!.event;
      expect(event.intro?.join('')).toContain('気になっているところはある');
      expect(event.intro?.join('')).not.toMatch(/当日|受験の日/);
      const director = new LifeEventDirector(JH_ADMISSIONS_EVENTS);
      director.begin(eventId, { areaId: 'review', choiceIds: ['course-fit', 'after-graduation', 'school-life', 'leave'] });
      const outcome = director.choose(choiceId)!;
      expect(outcome.lines.join('')).not.toMatch(/受験当日|電車が止まっ|受付係/);
      expect(director.state.chose(eventId, choiceId)).toBe(true);
      expect(director.state.relationship('family.mother').memories).toContainEqual({ id: 'jh.exam.family', label: event.title });
      const help = director.state.previewCheck(admissionCheck(JH_COURSES[0], 1))
        .contributions.find(row => row.kind === 'help' && row.label === event.title);
      expect(help?.points).toBeGreaterThan(0);
      expect(evaluateLife({ [eventId]: choiceId }, 0, STORY_EXPERIENCE_EVALUATION).dailyMemories)
        .toContain(event.choices.find(choice => choice.id === choiceId)!.memory);
    },
  );

  it.each([
    ['travel-help', '受験の日に電車が止まったらどうするか、母に相談した。'],
    ['question', '母と、受付で名前を伝えたり質問したりする練習をした。'],
  ])('keeps the earlier exam-day consultation %s readable for existing saves', (oldId, memory) => {
    const eventId = 'story.jh.admissions.ask-mother';
    const saved = new LifeState();
    saved.record(eventId, oldId);
    saved.apply([{ kind: 'relationship', personId: 'family.mother', gain: 'small',
      memory: { id: 'jh.exam.family', label: '母と受験の日を確認' }, reason: '母と受験の日を確認' }]);
    const restored = LifeState.from(saved.toJSON());
    expect(restored.chose(eventId, oldId)).toBe(true);
    expect(restored.previewCheck(admissionCheck(JH_COURSES[0], 1)).contributions
      .find(row => row.kind === 'help' && row.label === '母と志望コースの相談')?.points).toBeGreaterThan(0);
    expect(evaluateLife({ [eventId]: oldId }, 0, STORY_EXPERIENCE_EVALUATION).dailyMemories).toContain(memory);
  });

  it('receives the registered ticket, restores it from saved assets, and shows it without consuming it', () => {
    const director = new LifeEventDirector(JH_ADMISSIONS_EVENTS);
    const areaId = 'high-school-interior';
    const [, , pickup, reception] = JH_ADMISSIONS_OPERATIONS;
    const assets = new PlayerAssets();
    expect(applyExperienceHandoff(assets, pickup.handoff)).toEqual({ ok: true });
    expect(director.begin(JH_ADMISSIONS.ticket, { areaId })?.lines.join('\n')).toContain('こちらが受験票です');
    const restored = new PlayerAssets(assets.snapshot());
    expect(restored.quantity(EXAM_TICKET_ITEM_ID)).toBe(1);
    expect(applyExperienceHandoff(restored, reception.handoff)).toEqual({ ok: true });
    expect(restored.quantity(EXAM_TICKET_ITEM_ID)).toBe(1);
    expect(director.begin(JH_ADMISSIONS.reception, { areaId })?.lines.join('\n')).toContain('受験票を確認しました');
    // The candidate takes the numbered seat before the proctor starts the exam.
    expect(director.begin(JH_ADMISSIONS.exam, { areaId })?.lines.slice(0, 2)).toEqual(['（受験票と同じ番号の席に座り、筆記用具を机に並べた。）', '始めてください。']);
    expect(director.pending?.event.id).toBe(JH_ADMISSIONS.exam);
  });

  it.each(['skip', 'stuck'])('keeps the score and reflection for the original exam choice %s', examChoice => {
    const registration = jhAdmissionsRegistration(STORY_PLACES);
    const registered = [...new Map([...STORY_EVENTS, ...registration.events].map(event => [event.id, event])).values()];
    const choices = { [JH_ADMISSIONS.legacyExam]: examChoice };
    expect(validateLifeEvents(registered)).toEqual([]);
    expect(evaluateLife(choices, 1000, registered)).toEqual(evaluateLife(choices, 1000, STORY_EVENTS));
    expect(evaluateLife(choices, 1000, registered).daily.growth).toBe(examChoice === 'skip' ? 5 : 0);
  });

  it('places each course meeting on a walkable route from the station to the same high school', () => {
    const registration = jhAdmissionsRegistration(STORY_PLACES);
    const { start } = registration.firstCommute;
    expect(start).toEqual(NEIGHBOR_STATION_ACCESS.townFront);
    const world = buildWorld(), names = new Set<string>();
    for (const course of JH_COURSES) {
      const state = new LifeState(), stepId = `story.hs.arrival.${course.id}.meet`;
      state.apply([{ kind: 'flag', flag: jhEnrollmentFlag(course.id) }]);
      const meetings = activeExperiencePlacements(registration.placements, { stageId: 'high-school', stepId }, state);
      expect(meetings.map(placement => placement.interaction?.id)).toEqual([stepId]);
      const interaction = meetings[0].interaction!;
      names.add(interaction.name);
      const restore = installExperiencePlacements(world, meetings);
      try {
        const town = world.areas.get(start.areaId)!;
        const schoolPortal = town.def.portals.find(portal => portal.facilityId === STORY_PLACES.highSchool.facilityId)!;
        const entry = { x: schoolPortal.from.x, y: schoolPortal.from.y + 1 };
        const game = new Game(world);
        // 同級生はぶつかる設定なので（#290）、話しかける位置（真下のマス）を通って駅から高校へ行けることを確かめる。
        expect(interaction.solid).toBe(true);
        const approach = { x: interaction.x, y: interaction.y + 1 };
        expect(findPath(town, start, approach)).not.toBeNull();
        expect(findPath(town, approach, entry)).not.toBeNull();
        game.player = positionAt({ areaId: start.areaId, ...approach, facing: 'up' });
        expect(game.facingInteraction()?.id).toBe(interaction.id);
      } finally { restore(); }
    }
    // どのコースも、中学からの友達アオイが同じ駅前で待つ。
    expect([...names]).toEqual(['アオイ']);
  });
});

describe('admissions decisions with the common check API', () => {
  const areaId = 'high-school-interior';
  const retryCorrect = JH_EXAM_QUESTIONS[2].length;
  const total = JH_EXAM_QUESTIONS[1].length;

  /** The failing seed is for no correct answers, so the application alone never commits a result. */
  function seeded(succeeds: boolean, correct = 0): LifeEventDirector {
    const preview = new LifeState().previewCheck(admissionCheck(JH_COURSES[0], 1, { label: '入試の解答', correct, total }));
    const seed = Array.from({ length: 100 }, (_, value) => value)
      .find(value => (deterministicPercent(value, JH_CHECK_ID, 1) < preview.probability) === succeeds);
    expect(seed).toBeDefined();
    const state = new LifeState({ rollSeed: seed });
    return new LifeEventDirector(bindJuniorHighExam(JH_ADMISSIONS_EVENTS, state), state);
  }
  function apply(director: LifeEventDirector, course = 'academic'): void {
    director.begin(JH_ADMISSIONS.application, { areaId });
    director.choose(course);
  }

  it('returns to preparation without recording an application, rolling, or applying effects', () => {
    const director = seeded(true);
    const before = director.state.toJSON();
    director.begin(JH_ADMISSIONS.application, { areaId });
    expect(director.choose('prepare-more')).toMatchObject({ deferred: true });
    expect(director.pending).toBeNull();
    expect(director.state.toJSON()).toEqual(before);
    expect(director.state.experienced(JH_ADMISSIONS.application)).toBe(false);
    expect(director.begin(JH_ADMISSIONS.application, { areaId })).toBeTruthy();
  });

  it('does not roll at the application; the exam submission commits the result', () => {
    const director = seeded(true);
    apply(director);
    expect(director.state.checkResult(JH_CHECK_ID)).toBeUndefined();
    expect(director.state.experienced(JH_ADMISSIONS.application)).toBe(true);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    expect((director.pending?.event as JhExamEvent).examCourse).toBe('academic');
    const result = director.choose(jhExamSubmitId('academic', 0));
    expect(result?.check).toMatchObject({ id: JH_CHECK_ID, attempt: 1, succeeded: true, routeId: 'academic' });
    expect(result?.lines.join('\n')).not.toMatch(/不?正解|正答|点数|合格し|不合格/);
    expect(jhAdmissionResultNotice(jhRevealedAdmission(director.state)!)?.body).toContain('普通科に合格');
    expect(jhEnrolledCourse(director.state, {})?.id).toBe('academic');
    expect(director.state.meets(JH_NEXT_OPPORTUNITY.when)).toBe(false);
  });

  it.each(JH_COURSES.map(course => course.id))('builds the %s exam check from the application course', courseId => {
    const director = seeded(true);
    apply(director, courseId);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    const course = JH_COURSES.find(candidate => candidate.id === courseId)!;
    expect((director.pending?.event as JhExamEvent).examCourse).toBe(courseId);
    const choices = director.pending!.event.choices!.filter(choice => choice.id.startsWith(`submit-${courseId}-`));
    expect(choices).toHaveLength(total + 1);
    expect(choices[0].check).toMatchObject({ abilities: course.abilities, success: { id: courseId } });
  });

  it('adds the number of correct answers without ever subtracting, and never guarantees a pass', () => {
    const state = new LifeState();
    state.apply([{ kind: 'ability', ability: 'study', gain: 'large', reason: 'x' }]);
    const previews = Array.from({ length: total + 1 }, (_, correct) =>
      state.previewCheck(admissionCheck(JH_COURSES[0], 1, { label: '入試の解答', correct, total })));
    const atApplication = state.previewCheck(admissionCheck(JH_COURSES[0], 1));
    expect(previews[0].probability).toBe(atApplication.probability);
    expect(previews[0].contributions).toEqual(expect.arrayContaining([...atApplication.contributions]));
    for (let correct = 1; correct <= total; correct++) {
      expect(previews[correct].probability).toBeGreaterThanOrEqual(previews[correct - 1].probability);
    }
    expect(previews[total].contributions).toContainEqual(expect.objectContaining({ label: `入試の解答（${total}/${total}）`, points: 16 }));
    const strong = new LifeState({ abilities: { study: 30, communication: 30 } });
    strong.apply([{ kind: 'flag', flag: JH_GUIDE_READ_FLAG }]);
    expect(strong.previewCheck(admissionCheck(JH_COURSES[0], 1, { label: '入試の解答', correct: total, total })).probability).toBe(95);
  });

  it('can pass with no correct answers when the ability and preparation are enough', () => {
    const state = new LifeState({ abilities: { study: 20, communication: 10 } });
    state.apply([{ kind: 'flag', flag: JH_GUIDE_READ_FLAG }]);
    const probability = state.previewCheck(admissionCheck(JH_COURSES[0], 1, { label: '入試の解答', correct: 0, total })).probability;
    expect(probability).toBeGreaterThan(50);
    expect(probability).toBeLessThan(95);
  });

  it('changes the outcome with the correct answers for the same life', () => {
    const preview = (correct: number) => new LifeState().previewCheck(admissionCheck(JH_COURSES[0], 1, { label: '入試の解答', correct, total })).probability;
    const seed = Array.from({ length: 100 }, (_, value) => value)
      .find(value => deterministicPercent(value, JH_CHECK_ID, 1) >= preview(0) && deterministicPercent(value, JH_CHECK_ID, 1) < preview(total))!;
    expect(seed).toBeDefined();
    const outcome = (correct: number) => {
      const state = new LifeState({ rollSeed: seed });
      const director = new LifeEventDirector(bindJuniorHighExam(JH_ADMISSIONS_EVENTS, state), state);
      apply(director);
      director.begin(JH_ADMISSIONS.exam, { areaId });
      return director.choose(jhExamSubmitId('academic', correct))!.check!.succeeded;
    };
    expect(outcome(0)).toBe(false);
    expect(outcome(total)).toBe(true);
  });

  it('keeps the submitted result when the exam is reopened or the save is reloaded', () => {
    const director = seeded(false);
    apply(director);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    const initial = director.choose(jhExamSubmitId('academic', 0))?.check;
    expect(initial?.succeeded).toBe(false);
    const state = LifeState.from(director.state.toJSON());
    const reloaded = new LifeEventDirector(bindJuniorHighExam(JH_ADMISSIONS_EVENTS, state), state);
    expect(reloaded.state.checkResult(JH_CHECK_ID)).toEqual(initial);
    // The exam shown after submission is the old one, which cannot roll again.
    reloaded.begin(JH_ADMISSIONS.exam, { areaId });
    expect((reloaded.pending?.event as JhExamEvent).examCourse).toBeUndefined();
    expect(reloaded.choose('mark')?.check).toBeUndefined();
    expect(reloaded.state.checkResult(JH_CHECK_ID)).toEqual(initial);
  });

  it('refuses to replace a committed result even through a second submit choice', () => {
    const director = seeded(false);
    apply(director);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    const initial = director.choose(jhExamSubmitId('academic', 0))?.check;
    director.state.record(JH_ADMISSIONS.exam, null);
    const again = director.state.resolveCheck(admissionCheck(JH_COURSES[0], 1, { label: '入試の解答', correct: total, total }));
    expect(again).toEqual(initial);
  });

  it('keeps a result already decided at the application as it was and offers the old exam', () => {
    const state = new LifeState({ rollSeed: 3 });
    state.record(JH_ADMISSIONS.application, 'academic');
    const old = state.resolveCheck(admissionCheck(JH_COURSES[0], 1), 'academic');
    const director = new LifeEventDirector(bindJuniorHighExam(JH_ADMISSIONS_EVENTS, state), state);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    expect((director.pending?.event as JhExamEvent).examCourse).toBeUndefined();
    expect(JSON.stringify(director.pending?.event.intro)).toContain('解き方がすぐに思いつかない');
    director.choose('draw');
    expect(director.state.experienced(JH_ADMISSIONS.exam)).toBe(true);
    expect(director.state.checkResult(JH_CHECK_ID)).toEqual(old);
    expect(jhRevealedAdmission(director.state)).toEqual(old);
  });

  it('shows the failed result and still lets a different course be chosen', () => {
    const director = seeded(false);
    apply(director);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    director.choose(jhExamSubmitId('academic', 0));
    expect(jhAdmissionResultNotice(jhRevealedAdmission(director.state)!)?.body).toContain('別のコース');
    expect(director.state.meets(JH_NEXT_OPPORTUNITY.when)).toBe(true);
    director.begin(JH_ADMISSIONS.nextOpportunity, { areaId });
    director.choose('alternate');
    expect(director.state.meets(JH_RETRY_PRACTICE.when)).toBe(false);
    const alternate = jhAlternativeEnrollment('academic');
    director.begin(alternate.id, { areaId });
    expect(director.choose('technical')?.lines.join('\n')).toContain('情報技術科へ通う');
    expect(jhEnrolledCourse(director.state, { [alternate.id]: 'technical' })?.id).toBe('technical');
  });

  it('requires a new preparation scene for the second round, whose exam commits attempt 2', () => {
    const director = seeded(false);
    apply(director);
    director.begin(JH_ADMISSIONS.exam, { areaId });
    const initial = director.choose(jhExamSubmitId('academic', 0))?.check;
    director.begin(JH_ADMISSIONS.nextOpportunity, { areaId });
    director.choose('retry');
    expect(director.state.meets(JH_RETRY_APPLICATION.when)).toBe(false);
    director.begin(JH_ADMISSIONS.retryPractice, { areaId });
    director.choose('conditions');
    expect(director.state.meets(JH_RETRY_APPLICATION.when)).toBe(true);
    expect(director.state.relationship(JH_HIGH_SCHOOL_TEACHER_ID).memories).toContainEqual(
      expect.objectContaining({ id: 'jh.exam.retry-practice' }),
    );
    director.begin(JH_ADMISSIONS.retryApplication, { areaId });
    director.choose('technical');
    expect(director.state.checkResult(JH_CHECK_ID, 2)).toBeUndefined();
    expect(director.state.meets(JH_RETRY_EXAM.when)).toBe(true);
    director.begin(JH_ADMISSIONS.retryExam, { areaId });
    expect((director.pending?.event as JhExamEvent).examCourse).toBe('technical');
    const retryPreview = director.state.previewCheck(director.pending!.event.choices!.find(choice => choice.id === jhExamSubmitId('technical', 0))!.check!);
    expect(retryPreview.contributions).toContainEqual(expect.objectContaining({ kind: 'preparation', label: '二次募集のために見直した' }));
    const retry = director.choose(jhExamSubmitId('technical', retryCorrect))?.check;
    expect(retry).toMatchObject({ id: JH_CHECK_ID, attempt: 2, probability: expect.any(Number) });
    expect(director.state.checkResult(JH_CHECK_ID, 1)).toEqual(initial);
    expect(jhRevealedAdmission(director.state)).toEqual(retry);
  });

  it.each<[AbilityId, string]>([['study', 'academic'], ['creativity', 'technical'], ['fitness', 'applied']])(
    'can favour %s preparation in %s without a fixed best course', (ability, strongest) => {
      const state = new LifeState({ abilities: { [ability]: 6 } });
      state.apply([{ kind: 'flag', flag: JH_GUIDE_READ_FLAG }]);
      const ranked = JH_COURSES.map(course => ({ id: course.id, ...state.previewCheck(admissionCheck(course, 1, { label: '入試の解答', correct: 2, total })) }))
        .sort((a, b) => b.probability - a.probability);
      expect(ranked[0].id).toBe(strongest);
      expect(ranked[0].probability).toBeGreaterThan(ranked[1].probability);
      expect(ranked[0].contributions).toContainEqual(expect.objectContaining({ kind: 'preparation', label: '学校案内を確認' }));
    },
  );

  it.each(['skip', 'stuck'])('does not generate an admissions result for an old high-school save with %s', examChoice => {
    const legacyStory = {
      v: 2, phase: 'stage', stageIndex: 1, errandsDone: ['school'], bikeChoice: 'site-a',
      stepsDone: ['story.hs.entrance'], stepElapsed: 0,
      choices: { 'story.jh.career': 'academic', 'story.jh.exam': examChoice },
    };
    const raw = JSON.stringify({ v: 1, variantId: 'childhood', areaId: 'high-school-interior',
      x: 152, y: 200, facing: 'up', assets: { moneyYen: 2480, items: [] }, story: legacyStory });
    const entries = new Map([[SAVE_KEY, raw]]);
    const store = new LocalSaveStore(SAVE_KEY, () => ({
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => { entries.set(key, value); },
      removeItem: key => { entries.delete(key); },
    }), () => 1, () => 815);
    const inspected = store.inspect(buildWorld());
    if (inspected.kind !== 'valid') throw new Error(`Expected valid legacy save, got ${inspected.kind}`);
    const migrated = store.migrateLife(inspected);
    expect(migrated.failure).toBeUndefined();
    expect(migrated.data.assets?.moneyYen).toBe(2480);
    expect(migrated.data.life).toMatchObject({ progress: { rollSeed: 815 } });
    const story = parseStorySave(migrated.data.story);
    expect(story).toMatchObject({ stageIndex: 1, stepsDone: ['story.hs.entrance'] });
    const life = LifeState.from(migrated.data.life);
    expect(jhRevealedAdmission(life)).toBeUndefined();
    expect(jhEnrolledCourse(life, story!.choices)).toBeUndefined();
    expect(life.checkResult(JH_CHECK_ID)).toBeUndefined();
  });
});
