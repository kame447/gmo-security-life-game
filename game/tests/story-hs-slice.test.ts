import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { deterministicPercent } from '../src/life';
import { purchase } from '../src/shop/purchase';
import { PlayerAssets } from '../src/state/assets';
import { ITEM_DEFINITIONS, type ItemDefinition } from '../src/data/items';
import { HS_TRIP_ALBUM_SEEN_FLAG, HS_TRIP_ANSWERS, HS_TRIP_MESSAGE, type HighSchoolTripChoice } from '../src/data/hs-phone';
import { HS_CAREER, HS_CAREER_ALTERNATE, HS_CAREER_CHECK, HS_CAREER_PREPARE_AGAIN, HS_CAREER_RECOVERY, HS_CAREER_REVIEW, HS_CAREER_RETRY,
  HS_PREPARATION, highSchoolRoute, nextHighSchoolCareerEvent } from '../src/story/experience/hs-career';
import { canChooseHighSchoolStudy, HS_CONSULTATION, HS_CONSULTATION_ID, HS_REFERENCE_BOOK, HS_REFERENCE_OFFER,
  HS_STUDY, HS_STUDY_ID, HS_PRACTICE_ID, HS_PRACTICE } from '../src/story/experience/hs-career-scenes';
import { HS_FESTIVAL_PHOTO_ID, HS_LEAK_NOTICE_ID, HS_PHOTO_FOLLOWUP_ID, HS_TRIP_PHOTO_ID, deliverHighSchoolTripReply } from '../src/story/experience/hs-photo';
import { bindHighSchoolHistory, highSchoolBookFundingHint, deliverHighSchoolChat, highSchoolChatScene, highSchoolEvaluationEvents,
  HS_REGISTRATION } from '../src/story/experience/hs-registration';
import { experienceEventDefinitions, experienceWindowOpen, findExperienceScene } from '../src/story/experience/registry';
import { STORY_EVALUATION_EVENTS, storyExperienceEvents } from '../src/story/events';
import { STORY_STAGES } from '../src/story/config';
import { meetsCondition } from '../src/story/director';
import { experienceStepApplies, STORY_EXPERIENCES } from '../src/story/experience/integration';
import { HS_CAREER_EXAM_ID, HS_CAREER_RESULT_IDS, HS_CAREER_SURVEY_ID } from '../src/story/experience/hs-career-flow';
import { HS_SCHOOL_LIFE } from '../src/story/experience/hs-school-life';
import { HS_FLOW, HS_FLOW_REGISTRATION } from '../src/story/hs-flow';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { OPTIONAL_STORY_EVENTS } from '../src/story/optional';
import { evaluateLife, type StoryChoiceDef } from '../src/story/score';
import { festivalBoardPlan, HS_FESTIVAL_ID } from '../src/story/experience/hs-daily';
import { festivalPhotoChoice, profileChoice, type FestivalPhotoRegion } from '../src/ui/event-evidence';

const SCHOOL = { areaId: 'high-school-interior' };
const TRIP = { stageId: 'high-school', stepId: HS_TRIP_PHOTO_ID };
function seedWhere(matches: (first: number, retry: number) => boolean): number {
  const seed = Array.from({ length: 2_000 }, (_, index) => index).find(value =>
    matches(deterministicPercent(value, HS_CAREER_CHECK), deterministicPercent(value, HS_CAREER_CHECK, 2)));
  if (seed === undefined) throw new Error('Missing deterministic test seed');
  return seed;
}
function start(state: LifeState): LifeEventDirector {
  return new LifeEventDirector(storyExperienceEvents(state), state);
}
function startLegacyCareer(state: LifeState): LifeEventDirector {
  return new LifeEventDirector([HS_CAREER, ...HS_CAREER_RECOVERY, HS_STUDY.event, HS_CONSULTATION.event, HS_PRACTICE.event], state);
}
function choose(director: LifeEventDirector, eventId: string, choice: string) {
  expect(director.meetsConditions(eventId)).toBe(true);
  expect(director.begin(eventId, SCHOOL)).toBeTruthy();
  const outcome = director.choose(choice);
  if (!outcome) throw new Error(`Could not choose ${eventId}/${choice}`);
  return outcome;
}

describe('legacy high school career', () => {
  it.each([['apply-info', 'university'], ['vocational', 'vocational'], ['employment', 'employment']] as const)(
    'finalizes %s once and retains its route after reload', (option, route) => {
      const life = new LifeState({ rollSeed: seedWhere(first => first < 45) });
      const director = startLegacyCareer(life);
      const outcome = choose(director, HS_CAREER_CHECK, option);
      expect(outcome.check).toMatchObject({ attempt: 1, succeeded: true, routeId: route });
      const loaded = LifeState.from(life.toJSON());
      expect(highSchoolRoute(loaded)).toBe(route);
      expect(nextHighSchoolCareerEvent(loaded)).toBeUndefined();
      const replay = choose(startLegacyCareer(loaded), HS_CAREER_CHECK, option === 'employment' ? 'vocational' : 'employment');
      expect(replay).toMatchObject({ replayed: true, check: outcome.check, choice: { id: option } });
      expect(loaded.history).toHaveLength(1);
      expect(highSchoolRoute(loaded)).toBe(route);
    });

  it('keeps an undecided application open while preparation changes the preview', () => {
    const life = new LifeState({ rollSeed: 4 });
    const director = startLegacyCareer(life);
    const check = HS_CAREER.choices!.find(choice => choice.id === 'employment')!.check!;
    const initial = life.previewCheck(check);
    expect(choose(director, HS_CAREER_CHECK, 'prepare-later').deferred).toBe(true);
    expect(life.checkResult(HS_CAREER_CHECK)).toBeUndefined();
    expect(life.experienced(HS_CAREER_CHECK)).toBe(false);
    choose(director, HS_CONSULTATION.event.id, 'compare-routines');
    choose(director, HS_STUDY_ID, 'group');
    const prepared = life.previewCheck(check);
    expect(prepared.probability).toBeGreaterThan(initial.probability);
    expect(prepared.contributions).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'help', label: '担任と準備した内容', points: expect.any(Number) }),
      expect.objectContaining({ kind: 'preparation', label: 'アオイと話し方を練習', points: expect.any(Number) }),
    ]));
    expect(choose(director, HS_CAREER_CHECK, 'employment').check?.probability).toBe(prepared.probability);
  });

  it('can take another route immediately after failure, including after restoring the save', () => {
    const life = new LifeState({ rollSeed: seedWhere(first => first > 45) });
    expect(choose(startLegacyCareer(life), HS_CAREER_CHECK, 'employment').check?.succeeded).toBe(false);
    const loaded = LifeState.from(life.toJSON());
    expect(nextHighSchoolCareerEvent(loaded)).toBe(HS_CAREER_REVIEW);
    choose(startLegacyCareer(loaded), HS_CAREER_REVIEW, 'alternate');
    expect(nextHighSchoolCareerEvent(loaded)).toBe(HS_CAREER_ALTERNATE);
    choose(startLegacyCareer(loaded), HS_CAREER_ALTERNATE, 'vocational');
    expect(highSchoolRoute(loaded)).toBe('vocational');
    expect(nextHighSchoolCareerEvent(loaded)).toBeUndefined();
    expect(loaded.checkResult(HS_CAREER_CHECK, 2)).toBeUndefined();
  });

  it.each([true, false])('prepares before a second attempt and can still progress (second success %s)', succeeds => {
    const life = new LifeState({ rollSeed: seedWhere((first, retry) => first > 45 && (succeeds ? retry < 45 : retry > 70)) });
    const director = startLegacyCareer(life);
    expect(director.begin(HS_CAREER_RETRY, SCHOOL)).toBeNull();
    choose(director, HS_CAREER_CHECK, 'vocational');
    choose(director, HS_CAREER_REVIEW, 'second-round');
    expect(nextHighSchoolCareerEvent(life)).toBe(HS_CAREER_PREPARE_AGAIN);
    expect(director.begin(HS_CAREER_RETRY, SCHOOL)).toBeNull();
    choose(director, HS_CAREER_PREPARE_AGAIN, 'practice');
    expect(life.flag(HS_PREPARATION.retry)).toBe(true);
    expect(nextHighSchoolCareerEvent(life)).toBe(HS_CAREER_RETRY);
    const resumed = LifeState.from(life.toJSON());
    expect(choose(startLegacyCareer(resumed), HS_CAREER_RETRY, 'vocational').check).toMatchObject({ attempt: 2, succeeded: succeeds });
    if (!succeeds) {
      expect(nextHighSchoolCareerEvent(resumed)).toBe(HS_CAREER_ALTERNATE);
      choose(startLegacyCareer(resumed), HS_CAREER_ALTERNATE, 'vocational');
    }
    expect(highSchoolRoute(resumed)).toBe('vocational');
    expect(nextHighSchoolCareerEvent(resumed)).toBeUndefined();
  });

});

describe('high school preparation', () => {
  it('allows leaving the first study conversation to buy a book without recording progress or rewards', () => {
    const life = new LifeState();
    const director = start(life);
    const before = life.toJSON();
    expect(choose(director, HS_STUDY_ID, 'prepare-book').deferred).toBe(true);
    expect(life.toJSON()).toEqual(before);
    const loaded = LifeState.from(life.toJSON());
    expect(loaded.experienced(HS_STUDY_ID)).toBe(false);
    expect(choose(start(loaded), HS_STUDY_ID, 'group').choice.id).toBe('group');
    expect(loaded.experienced(HS_STUDY_ID)).toBe(true);
  });

  it('can defer optional application preparation to buy the book without duplicating rewards', () => {
    const life = new LifeState();
    choose(start(life), HS_STUDY_ID, 'group');
    const before = life.toJSON();
    expect(HS_PRACTICE.event.showWallet).toBe(true);
    expect(choose(start(life), HS_PRACTICE_ID, 'prepare-book').deferred).toBe(true);
    expect(life.toJSON()).toEqual(before);
    const resumed = LifeState.from(life.toJSON());
    expect(resumed.experienced(HS_PRACTICE_ID)).toBe(false);
    expect(resumed.flag(HS_PREPARATION.group)).toBe(true);
    expect(resumed.checkResult(HS_CAREER_CHECK)).toBeUndefined();
    expect(choose(start(resumed), HS_PRACTICE_ID, 'use-book').choice.id).toBe('use-book');
    expect(resumed.flag(HS_PREPARATION.book)).toBe(true);
    expect(resumed.history.filter(entry => entry.eventId === HS_PRACTICE_ID)).toHaveLength(1);
  });

  it('guides players with insufficient funds to a one-time optional chore, including at the second application', () => {
    const life = new LifeState();
    const assets = new PlayerAssets({ items: [], moneyYen: 1_040 });
    const signal = { type: 'interact' as const, eventKey: 'home.mother', areaId: 'home-family-interior', interactionId: 'home-mother' };
    for (const stepId of [HS_STUDY_ID, HS_CAREER_CHECK, HS_CAREER_RETRY]) {
      expect(findExperienceScene(HS_FLOW_REGISTRATION.scenes ?? [], { stageId: 'high-school', stepId }, life, signal)?.scene.event.id)
        .toBe('story.optional.hs.chores');
    }
    expect(highSchoolBookFundingHint(assets, life)).toContain('3,000円');
    expect(highSchoolBookFundingHint(new PlayerAssets({ items: [], moneyYen: 2_000 }), life)).toBeUndefined();
    const skipped = new LifeState();
    choose(start(skipped), 'story.optional.hs.chores', 'skip');
    expect(highSchoolBookFundingHint(assets, skipped)).toBeUndefined();
    const outcome = choose(start(life), 'story.optional.hs.chores', 'help');
    expect((outcome.choice as StoryChoiceDef).score?.moneyYen).toBe(3_000);
    const resumed = LifeState.from(life.toJSON());
    expect(highSchoolBookFundingHint(assets, resumed)).toBeUndefined();
    expect(findExperienceScene(HS_FLOW_REGISTRATION.scenes ?? [], { stageId: 'high-school', stepId: HS_CAREER_RETRY }, resumed, signal)).toBeUndefined();
  });

  it('charges for the reference book through the normal purchase and never charges twice', () => {
    const items = ITEM_DEFINITIONS as ItemDefinition[];
    const fixtureItem = !items.some(item => item.id === HS_REFERENCE_BOOK.id);
    if (fixtureItem) items.push(HS_REFERENCE_BOOK);
    try {
      const assets = new PlayerAssets({ items: [], moneyYen: 2_100 });
      const short = new PlayerAssets({ items: [], moneyYen: 200 });
      expect(canChooseHighSchoolStudy(short, 'use-book')).toBe(false);
      expect(purchase(short, HS_REFERENCE_OFFER)).toEqual({ ok: false, reason: 'insufficient-funds' });
      expect(short.moneyYen).toBe(200);
      expect(canChooseHighSchoolStudy(short, 'group')).toBe(true);
      expect(purchase(assets, HS_REFERENCE_OFFER)).toMatchObject({ ok: true, balanceYen: 100, quantity: 1 });
      expect(canChooseHighSchoolStudy(assets, 'use-book')).toBe(true);
      const life = new LifeState();
      const outcome = choose(start(life), HS_STUDY_ID, 'use-book');
      expect(life.flag(HS_PREPARATION.book)).toBe(true);
      expect(outcome.choice).toMatchObject({ score: { growth: 1 } });
      expect((outcome.choice as StoryChoiceDef).score?.moneyYen).toBeUndefined();
      expect(new PlayerAssets(assets.snapshot()).quantity(HS_REFERENCE_BOOK.id)).toBe(1);
    } finally {
      if (fixtureItem) items.splice(items.indexOf(HS_REFERENCE_BOOK), 1);
    }
  });
});

describe('high school photo and history compatibility', () => {
  it('does not invent an earlier SNS account exchange', () => {
    const life = new LifeState();
    const director = start(life);
    expect(life.history).toHaveLength(0);
    const initial = director.begin('story.hs.sns-profile', SCHOOL);
    const invitation = initial?.lines.join('');
    expect(invitation).toContain('アカウントができたら');
    expect(invitation).toContain('「友達」');
    expect(invitation).toContain('アオイ');
    expect(invitation).toContain('aoi_notes');
    expect(invitation).toContain('私を探してね');
    expect(life.history).toHaveLength(0);
    const outcome = director.choose('minimal');
    expect(outcome?.lines.join('')).toContain('アカウント名を伝えられる');
    expect(life.chose('story.hs.sns-profile', 'minimal')).toBe(true);
    expect((outcome?.choice as StoryChoiceDef).score?.judgment).toBe('safe');
  });
  it.each([
    { past: 'reuse', intro: '通販で使っていたパスワード', choiceId: 'change', result: '同じものを使ったサービスも' },
    { past: 'unique', intro: '専用のパスワードを作って保存した', choiceId: 'change-affected', result: '別のパスワードを使っていたサービスはそのままにした' },
    { past: undefined, intro: 'どんなパスワードを使ったかな', choiceId: 'change-affected', result: 'ほかのサービスで同じものを使っていないか確認した' },
  ])('uses the saved password practice in the leak notice ($past)', ({ past, intro, choiceId, result }) => {
    const life = new LifeState();
    const director = start(life);
    if (past) life.record('story.jh.first-account', past);
    const initial = director.begin(HS_LEAK_NOTICE_ID, SCHOOL);
    expect(initial?.lines.join('')).toContain(intro);
    expect(director.pending?.event.choices?.map(choice => choice.id)).toEqual(['ignore', choiceId]);
    expect(director.choose(choiceId)?.lines.join('')).toContain(result);
    expect(life.chose(HS_LEAK_NOTICE_ID, choiceId)).toBe(true);
  });

  it.each([
    { choiceId: 'compare-routines', result: '時間割を並べた', memory: '高校で、大学・専門学校・就職の一日を担任と比べた。' },
    { choiceId: 'bring-questions', result: '質問を一緒に書き足した', memory: 'アオイと考えた進路の質問を持って、担任と話した。' },
  ])('reflects the consultation the player actually chose ($choiceId)', ({ choiceId, result, memory }) => {
    const life = new LifeState();
    expect(choose(start(life), HS_CONSULTATION_ID, choiceId).lines.join('')).toContain(result);
    const choices = Object.fromEntries(life.history.map(entry => [entry.eventId, entry.choiceId!]));
    expect(evaluateLife(choices, 0, highSchoolEvaluationEvents(HS_REGISTRATION.events)).dailyMemories).toEqual([memory]);
  });

  it('registers a followup notice only in the exposed-photo response window', () => {
    const notice = HS_REGISTRATION.mail.find(entry => entry.id === 'story.hs.photo-followup.notice')!;
    const step = HS_REGISTRATION.steps.find(entry => entry.eventId === 'story.hs.photo-followup')!;
    const life = new LifeState();
    expect(step.when).toEqual({ eventId: HS_FESTIVAL_PHOTO_ID, choiceIds: ['public', 'public-partial'] });
    expect(experienceWindowOpen(notice.at, { stageId: 'high-school', stepId: HS_FESTIVAL_PHOTO_ID }, life)).toBe(false);
    expect(experienceWindowOpen(notice.at, { stageId: 'high-school', stepId: 'story.hs.study' }, life)).toBe(false);
    expect(experienceWindowOpen(notice.at, { stageId: 'high-school', stepId: 'story.hs.photo-followup' }, life)).toBe(true);
    expect(notice.body).toContain('PicDaysのアプリから確認');
    expect(notice.body).not.toContain('今度会えない');
    const photo = HS_REGISTRATION.events.find(event => event.id === HS_FESTIVAL_PHOTO_ID)!;
    for (const id of ['public', 'public-partial']) {
      const choice = photo.choices!.find(choice => choice.id === id)!;
      expect(choice.result.join('')).toContain('公開範囲は全体');
      expect(choice.score).toMatchObject({ judgment: 'risky' });
      expect(choice.score?.damage).toBeUndefined();
    }
  });

  it('keeps exposure as a choice and counts one harm only after the later response', () => {
    const legacy = STORY_STAGES.find(stage => stage.id === 'high-school')!.steps.map(step => step.eventId);
    expect(legacy.indexOf(HS_STUDY_ID)).toBeGreaterThan(legacy.indexOf(HS_FESTIVAL_PHOTO_ID));
    expect(legacy.indexOf(HS_PHOTO_FOLLOWUP_ID)).toBeGreaterThan(legacy.indexOf(HS_STUDY_ID));
    const modern = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'high-school')!.steps.map(step => step.eventId);
    expect(modern.indexOf(HS_PHOTO_FOLLOWUP_ID)).toBeGreaterThan(modern.indexOf(HS_FESTIVAL_PHOTO_ID));
    expect(modern.indexOf(HS_CAREER_SURVEY_ID)).toBeGreaterThan(modern.indexOf(HS_PHOTO_FOLLOWUP_ID));
    expect(modern.indexOf(HS_STUDY_ID)).toBeGreaterThan(modern.indexOf(HS_CAREER_SURVEY_ID));
    for (const [events, exposed] of [
      [HS_REGISTRATION.events, ['public', 'public-partial']],
      [STORY_EVALUATION_EVENTS, ['public']],
    ] as const) {
      for (const choiceId of exposed) {
        const published = { [HS_FESTIVAL_PHOTO_ID]: choiceId };
        expect(evaluateLife(published, 0, events)).toMatchObject({ damages: 0, judgments: { risky: 1 } });
        expect(evaluateLife({ ...published, [HS_PHOTO_FOLLOWUP_ID]: 'consult' }, 0, events)).toMatchObject({ damages: 1, responses: 1 });
        expect(evaluateLife({ ...published, [HS_PHOTO_FOLLOWUP_ID]: 'ignore' }, 0, events)).toMatchObject({ damages: 1, responses: 0 });
      }
    }
    for (const choiceId of ['friends', 'friends-visible', 'public-covered']) {
      const followup = HS_REGISTRATION.steps.find(step => step.eventId === HS_PHOTO_FOLLOWUP_ID)!;
      expect(meetsCondition(followup.when!, { [HS_FESTIVAL_PHOTO_ID]: choiceId })).toBe(false);
      expect(evaluateLife({ [HS_FESTIVAL_PHOTO_ID]: choiceId }, 0, HS_REGISTRATION.events).damages).toBe(0);
    }
  });

  it('records the visible regions and the audience independently', () => {
    const none = new Set<FestivalPhotoRegion>();
    const some = new Set<FestivalPhotoRegion>(['name-tag']);
    const both = new Set<FestivalPhotoRegion>(['name-tag', 'gate-sign']);
    expect([none, some, both].map(regions => festivalPhotoChoice('public', regions))).toEqual(['public', 'public-partial', 'public-covered']);
    expect([none, some, both].map(regions => festivalPhotoChoice('friends', regions))).toEqual(['friends-visible', 'friends-visible', 'friends']);
    expect(profileChoice('public', { birthday: false, pet: true, school: false })).toBe('public-pet');
    expect(profileChoice('friends', { birthday: false, pet: false, school: false })).toBe('minimal');
  });

  it('links either public pet-name choice to the later account recovery', () => {
    for (const stages of [STORY_STAGES, STORY_EXPERIENCES.layout.stages]) {
      const when = stages.find(stage => stage.id === 'university')!.steps.find(step => step.eventId === 'story.univ.secret-question')!.when!;
      const choice = (id: string) => meetsCondition(when, { 'story.hs.sns-profile': id });
      expect(['all', 'public-pet'].map(choice)).toEqual([true, true]);
      expect(['public-basic', 'friends-extra', 'minimal'].map(choice)).toEqual([false, false, false]);
    }
  });

  it('keeps the legacy trip-photo branch and offers the modern festival photo on either trip route', () => {
    const legacy = STORY_STAGES.find(stage => stage.id === 'high-school')!.steps;
    const oldPhoto = legacy.find(step => step.eventId === HS_FESTIVAL_PHOTO_ID)!;
    expect(meetsCondition(oldPhoto.when!, { [HS_TRIP_PHOTO_ID]: 'ask' })).toBe(true);
    expect(meetsCondition(oldPhoto.when!, { [HS_TRIP_PHOTO_ID]: 'leave' })).toBe(false);
    expect(legacy.findIndex(step => step.eventId === HS_PHOTO_FOLLOWUP_ID))
      .toBeGreaterThan(legacy.findIndex(step => step.eventId === HS_STUDY_ID));
    const modern = STORY_EXPERIENCES.layout.stages.find(stage => stage.id === 'high-school')!.steps;
    expect(modern.find(step => step.eventId === HS_FESTIVAL_PHOTO_ID)?.when).toBeUndefined();
    expect(modern.findIndex(step => step.eventId === HS_PHOTO_FOLLOWUP_ID))
      .toBeLessThan(modern.findIndex(step => step.eventId === HS_CAREER_SURVEY_ID));
  });

  it.each(['ask', 'leave', 'limit'] as const)('keeps %s in the old saved friend thread, without a sample reply', choice => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, epochClock: () => 2_000 });
    const savedBefore = phone.chatMessages('friend');
    deliverHighSchoolChat(TRIP, phone, 1_000);
    deliverHighSchoolChat(TRIP, phone, 1_001);
    expect(phone.chatMessages('friend').slice(0, -1)).toEqual(savedBefore);
    expect(phone.chatMessages('friend').filter(message => message.id === 'hs-trip-photo')).toHaveLength(1);
    expect(phone.chatThreads.find(thread => thread.id === 'friend')?.contact.name).toBe('ハル');
    const life = new LifeState();
    const director = start(life);
    const commit = (id: HighSchoolTripChoice) => {
      choose(director, HS_TRIP_PHOTO_ID, id);
      deliverHighSchoolTripReply(phone, id, 3_000);
    };
    const scene = highSchoolChatScene('friend', TRIP, life, commit);
    phone.open(); phone.launch('messages'); phone.openChatThread('friend');
    const sent = phone.sendChat(HS_TRIP_ANSWERS[choice].outgoing, { defaultReply: false });
    if (!sent.ok) throw new Error(sent.reason);
    scene?.onSent?.(sent.message);
    expect(life.chose(HS_TRIP_PHOTO_ID, choice)).toBe(true);
    expect(phone.save().chat?.threads.find(thread => thread.id === 'friend')?.pending).toEqual([]);
    const loaded = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved: phone.save() });
    expect(loaded.chatMessages('friend').at(-1)?.text).toBe(HS_TRIP_ANSWERS[choice].reply);
    expect(loaded.chatThreads.find(thread => thread.id === 'friend')?.unreadCount).toBe(0);
    expect(highSchoolChatScene('friend', TRIP, life, () => {})?.replies).toBeUndefined();
  });

  it('offers only an ordinary reply until the PicDays album is opened, and attaches no spoiler photo', () => {
    const life = new LifeState();
    start(life);
    const before = highSchoolChatScene('friend', TRIP, life, () => {});
    expect(before?.attachments).toBeUndefined();
    expect(before?.replies?.map(reply => reply.text)).toEqual([HS_TRIP_ANSWERS.leave.outgoing]);
    expect(HS_TRIP_MESSAGE.text).not.toMatch(/寝|消灯|誰でも/);
    life.apply([{ kind: 'flag', flag: HS_TRIP_ALBUM_SEEN_FLAG, value: true }]);
    expect(highSchoolChatScene('friend', TRIP, life, () => {})?.replies?.map(reply => reply.text))
      .toEqual([HS_TRIP_ANSWERS.leave.outgoing, HS_TRIP_ANSWERS.ask.outgoing, HS_TRIP_ANSWERS.limit.outgoing]);
  });

  it('offers the offline conversation regardless of life abilities or relationships', () => {
    const step = HS_FLOW_REGISTRATION.steps!.find(item => item.eventId === TRIP.stepId)!;
    if (step.trigger.kind !== 'place') throw new Error('The offline photo response needs a school destination');
    const entry = findExperienceScene(HS_FLOW_REGISTRATION.scenes ?? [], TRIP, new LifeState(),
      { type: 'interact', areaId: step.trigger.place.areaIds[0], interactionId: 'high-school-clubmate', eventKey: 'school.high.club' });
    expect(entry?.scene.event.choices?.map(choice => choice.id)).toEqual(['leave', 'ask', 'limit']);
    for (const event of HS_REGISTRATION.events.filter(def => def.category === 'security')) {
      expect(event.when).toBeUndefined();
      expect(event.choices?.every(choice => !choice.check && !choice.effects)).toBe(true);
    }
  });

  it('preserves baseline evaluation and choices from an older high school save', () => {
    const base = [...STORY_EVALUATION_EVENTS, ...OPTIONAL_STORY_EVENTS.map(optional => optional.event)];
    const updated = highSchoolEvaluationEvents(experienceEventDefinitions(base, [HS_FLOW_REGISTRATION]));
    for (const old of base.filter(event => event.id.startsWith('story.hs.') || event.id.startsWith('story.optional.hs.'))) {
      for (const choice of old.choices ?? []) {
        const now = updated.find(event => event.id === old.id)?.choices?.find(item => item.id === choice.id);
        expect({ id: now?.id, score: now?.score, memory: now?.memory }, `${old.id}/${choice.id}`)
          .toEqual({ id: choice.id, score: choice.score, memory: choice.memory });
      }
    }
    const oldChoices = { [HS_CAREER_CHECK]: 'econ', [HS_STUDY_ID]: 'book', [HS_FESTIVAL_PHOTO_ID]: 'public',
      [HS_PHOTO_FOLLOWUP_ID]: 'ignore', [HS_TRIP_PHOTO_ID]: 'leave' };
    const oldLife = LifeState.from({ v: 1, stats: {}, flags: {}, history:
      Object.entries(oldChoices).map(([eventId, choiceId]) => ({ eventId, choiceId })) });
    const report = evaluateLife(oldChoices, 3_000, updated);
    expect(report).toEqual(evaluateLife(oldChoices, 3_000, base));
    expect(report).toMatchObject({ growth: 3, damages: 1, dailyMemories: ['大学では経済を学んだ。'] });
    expect(highSchoolRoute(oldLife)).toBe('university');
    expect(nextHighSchoolCareerEvent(oldLife)).toBeUndefined();
  });
});

describe('legacy high school event balance', () => {
  it.each([
    { risky: false, registered: true, optional: ['story.optional.hs.study', 'story.optional.hs.chores'], expected: { daily: 9, security: 4 } },
    // A player who left the trip photo up does not also get the festival photo (and its follow-up) in the same stage.
    { risky: true, registered: true, optional: ['story.optional.hs.study', 'story.optional.hs.chores'], expected: { daily: 11, security: 5 } },
    { risky: false, registered: false, optional: ['story.optional.hs.study', 'story.optional.hs.chores'], expected: { daily: 9, security: 3 } },
    { risky: true, registered: false, optional: ['story.optional.hs.study', 'story.optional.hs.chores'], expected: { daily: 11, security: 4 } },
  ])('records a representative route (risky=$risky, old registration=$registered)', ({ risky, registered, optional, expected }) => {
    const base = [...STORY_EVALUATION_EVENTS, ...OPTIONAL_STORY_EVENTS.map(item => item.event)];
    const events = experienceEventDefinitions(base, [HS_REGISTRATION]);
    const life = new LifeState({ rollSeed: seedWhere(first => risky ? first > 85 : first < 45) });
    const director = new LifeEventDirector(bindHighSchoolHistory(events, life), life);
    const choices: Record<string, string> = { 'story.jh.club': 'sports',
      'story.jh.first-account': registered ? 'unique' : 'guest-skip',
      'story.jh.app-permission': risky ? 'allow' : 'deny', 'story.jh.os-update': risky ? 'later' : 'now' };
    const stage = STORY_STAGES.find(item => item.id === 'high-school')!;
    const updatedSteps = new Map(HS_REGISTRATION.steps.map(step => [step.eventId, step]));
    const steps = stage.steps.filter(step => !HS_CAREER_RECOVERY_IDS.includes(step.eventId) && step.eventId !== 'story.hs.festival-materials')
      .flatMap(step => step.eventId === 'story.hs.festival'
        ? [updatedSteps.get(step.eventId) ?? step, updatedSteps.get('story.hs.festival-materials')!]
        : [updatedSteps.get(step.eventId) ?? step]);

    choose(director, optional[0], 'compare-routines');
    choose(director, optional[1], 'help');
    for (const step of steps) {
      if (step.when && !meetsCondition(step.when, choices)) continue;
      const event = events.find(item => item.id === step.eventId)!;
      if (!event.choices?.length) {
        expect(director.begin(step.eventId, SCHOOL)).toBeTruthy();
        continue;
      }
      const id = ({
        'story.hs.sns-profile': risky ? 'all' : 'minimal',
        'story.hs.trip-photo': risky ? 'leave' : 'ask',
        'story.hs.leak-notice': risky ? 'ignore' : 'change-affected',
        'story.hs.photo': risky ? 'public' : 'friends',
        'story.hs.study': 'group',
        'story.hs.career': 'employment',
        'story.hs.festival-materials': 'stock',
      } as Record<string, string>)[event.id] ?? event.choices[0].id;
      choices[event.id] = choose(director, event.id, id).choice.id;
    }
    if (risky) {
      choose(director, HS_CAREER_REVIEW, 'alternate');
      choose(director, HS_CAREER_ALTERNATE, 'vocational');
    }
    const counts = { daily: 0, security: 0 };
    for (const entry of life.history) counts[events.find(event => event.id === entry.eventId)!.category]++;
    expect(counts).toEqual(expected);
  });
});

describe('modern high school event balance', () => {
  it.each([
    { risky: false, registered: true, expected: { daily: 19, security: 4 } },
    { risky: true, registered: true, expected: { daily: 22, security: 7 } },
    { risky: false, registered: false, expected: { daily: 19, security: 3 } },
    { risky: true, registered: false, expected: { daily: 22, security: 6 } },
  ])('records the actual new sequence (risky=$risky, old registration=$registered)', ({ risky, registered, expected }) => {
    const life = new LifeState({ rollSeed: seedWhere(first => risky ? first > 85 : first < 45) });
    const events = storyExperienceEvents(life);
    const director = new LifeEventDirector(events, life);
    const state = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout),
      phase: 'stage' as const, stageIndex: 1, choices: { 'story.jh.club': 'sports',
        'story.jh.first-account': registered ? 'unique' : 'guest-skip',
        'story.jh.app-permission': risky ? 'allow' : 'deny', 'story.jh.os-update': risky ? 'later' : 'now' } as Record<string, string> };
    choose(director, HS_CONSULTATION_ID, 'compare-routines');
    choose(director, 'story.optional.hs.chores', 'help');
    for (const step of STORY_EXPERIENCES.layout.stages[1].steps) {
      if (step.when && !meetsCondition(step.when, state.choices)) continue;
      if (!experienceStepApplies(step.eventId, state, life, id => director.meetsConditions(id))) continue;
      const event = events.find(item => item.id === step.eventId)!;
      expect(event, step.eventId).toBeTruthy();
      if (!event.choices?.length) expect(director.begin(event.id, SCHOOL)).toBeTruthy();
      else {
        const choice = ({
          [HS_SCHOOL_LIFE.activity]: 'badminton', [HS_SCHOOL_LIFE.badminton]: 'prepare-practice', [HS_SCHOOL_LIFE.lesson]: 'solve',
          [HS_FESTIVAL_ID]: 'cafe-plan',
          [HS_SCHOOL_LIFE.festivalDay]: 'role', [HS_CAREER_SURVEY_ID]: 'undecided',
          'story.hs.sns-profile': risky ? 'all' : 'minimal', [HS_TRIP_PHOTO_ID]: risky ? 'leave' : 'ask',
          [HS_LEAK_NOTICE_ID]: risky ? 'ignore' : 'change-affected', [HS_FESTIVAL_PHOTO_ID]: risky ? 'public' : 'friends',
          [HS_STUDY_ID]: 'group', [HS_CAREER_CHECK]: 'employment', [HS_CAREER_EXAM_ID]: 'employment',
          [HS_CAREER_REVIEW]: 'alternate', [HS_CAREER_ALTERNATE]: 'apply-vocational', 'story.hs.festival-materials': 'stock',
        } as Record<string, string>)[event.id] ?? event.choices[0].id;
        state.choices[event.id] = choose(director, event.id, choice).choice.id;
      }
      state.stepsDone.push(step.eventId);
    }
    expect(life.experienced(HS_FLOW.farewell)).toBe(true);
    expect(life.experienced(HS_FESTIVAL_PHOTO_ID)).toBe(true);
    expect(HS_CAREER_RESULT_IDS.filter(id => life.experienced(id))).toHaveLength(risky ? 2 : 1);
    expect(life.checkResult(HS_CAREER_CHECK)?.succeeded).toBe(!risky);
    expect(highSchoolRoute(life)).toBe(risky ? 'vocational' : 'employment');
    const counts = { daily: 0, security: 0 };
    for (const entry of life.history) counts[events.find(event => event.id === entry.eventId)!.category]++;
    expect(counts).toEqual(expected);
  });
});

const HS_CAREER_RECOVERY_IDS = [HS_CAREER_REVIEW, HS_CAREER_PREPARE_AGAIN, HS_CAREER_RETRY, HS_CAREER_ALTERNATE];

describe('culture festival board', () => {
  it.each([['cafe', 'クラス喫茶店'], ['play', 'クラス劇']] as const)('uses the recorded %s plan without changing history', (id, title) => {
    const life = new LifeState({ abilities: { creativity: 2 } });
    life.record(HS_FESTIVAL_ID, id);
    const before = life.toJSON();
    expect(festivalBoardPlan(life)).toEqual({ title, prepared: false });
    expect(life.toJSON()).toEqual(before);
    expect(festivalBoardPlan(LifeState.from(before))).toEqual({ title, prepared: false });
  });
  it('uses accumulated creativity for the initial design and supports a legacy save with no plan', () => {
    const life = new LifeState({ abilities: { creativity: 3 } });
    expect(festivalBoardPlan(life)).toEqual({ title: '文化祭の出し物', prepared: true });
  });
});
