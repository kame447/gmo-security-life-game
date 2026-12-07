import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { dialogReply } from '../src/events/dialog';
import { LifeState } from '../src/events/life-state';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import { LIFE_CHANGES_REGISTRATION } from '../src/story/experience/life-changes';
import { activeWorkExperienceEvent } from '../src/story/experience/work-followups';
import { bindWorkHistory, workEvaluationEvents } from '../src/story/experience/work-history';
import { WORK_PARTNER_GREETING } from '../src/story/experience/work-partner';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { activeExperiencePlacements, assertSavedStoryChoices, experienceEventDefinitions, installExperiencePlacements } from '../src/story/experience/registry';
import { evaluateLife, type StoryChoiceDef, type StoryEventDef } from '../src/story/score';
import { buildWorld, isSolidTile } from '../src/world';
import { characterProfile, hasAuthoredCharacter } from '../src/render/people/profiles';

const definitions = experienceEventDefinitions(STORY_EVENTS, [WORK_REGISTRATION]);
const text = (event: StoryEventDef) => dialogReply(event.speaker, event.intro).lines.join('\n');
const eventFor = (id: string, life: LifeState) => bindWorkHistory(definitions, life).find(event => event.id === id)!;

describe('work history and incident responses', () => {
  it.each([
    ['story.work.account-takeover', -300_000, undefined],
    ['story.work.invoice-aftermath', -500_000, -100_000],
  ] as const)('keeps the historical penalties while new %s responses use company procedures', (id, hiddenCost, reportedCost) => {
    const old = definitions.find(event => event.id === id)!;
    const catalog = workEvaluationEvents([old]);
    assertSavedStoryChoices([old], catalog);
    expect(catalog[0].choices?.find(choice => choice.id === 'hide')?.score?.moneyYen).toBe(hiddenCost);
    expect(catalog[0].choices?.find(choice => choice.id === 'report')?.score?.moneyYen).toBe(reportedCost);
    expect(workEvaluationEvents(catalog)[0].choices).toHaveLength(catalog[0].choices!.length);

    const life = new LifeState();
    const live = bindWorkHistory(catalog, life);
    const director = new LifeEventDirector(live, life);
    expect(director.begin(id, { areaId: 'office-interior' })).not.toBeNull();
    expect(director.pending?.event.choices?.map(choice => choice.id)).toEqual(['share', 'delay']);
    expect(director.choose('hide')).toBeNull();
    const outcome = director.choose('share')!;
    expect((outcome.choice as StoryChoiceDef).score?.moneyYen).toBeUndefined();
    expect(outcome.lines.join('')).not.toMatch(/減給|降格|始末書/);
    expect(life.chose(id, 'share')).toBe(true);
    const incident: Record<string, string> = id === 'story.work.invoice-aftermath' ? { 'story.work.invoice': 'pay' } : {};
    expect(evaluateLife({ ...incident, [id]: 'share' }, 420_000, workEvaluationEvents(definitions)))
      .toMatchObject({ moneyYen: 420_000, responses: 1 });
    expect(evaluateLife({ [id]: 'hide' }, 420_000, catalog)).toEqual(evaluateLife({ [id]: 'hide' }, 420_000, [old]));
  });

  it('reads company setup at scene time and never invents the same setup in a legacy save', () => {
    const life = new LifeState();
    const event = eventFor('story.work.account-takeover', life);
    expect(text(event)).not.toMatch(/配属時|中学|誕生日/);
    life.record('story.work.account-setup', 'reuse');
    expect(text(event)).toContain('配属時に、社内アカウントにも私用と同じ');
    expect(text(event)).toContain('原因は調査中');
    expect(text(event)).toContain('いま接続を止めて');
    expect(text(event)).not.toContain('報告会から数週間');
    life.record('story.work.project', 'records');
    expect(text(event)).toContain('配属1年目の報告会から数週間');

    const legacy = new LifeState();
    legacy.record('story.jh.first-account', 'reuse');
    legacy.record('story.hs.leak-notice', 'ignore');
    const past = text(eventFor('story.work.account-takeover', legacy));
    expect(past).toContain('流出の知らせのあとも変更していなかった');
    expect(past).not.toMatch(/配属時|誕生日|報告会から数週間/);
  });

  it.each(['university', 'vocational', 'employment'] as const)('does not diagnose the cause of bank fraud from past wifi use (%s)', route => {
    const previous = activeWorkExperienceEvent('story.work.bank-fraud', route)!;
    const current = bindWorkHistory([previous], new LifeState())[0];
    expect(text(current)).toContain('この通知だけでは原因は分からない');
    expect(current.choices?.map(choice => [choice.id, choice.score, choice.memory]))
      .toEqual(previous.choices?.map(choice => [choice.id, choice.score, choice.memory]));
    expect(current.choices).toHaveLength(2);
    expect(current.choices?.find(choice => choice.id.startsWith('report'))?.result.join('')).toContain('銀行窓口から取引の停止と調査');
  });

  it('uses an agreed payroll method instead of paying into the frozen account', () => {
    const life = new LifeState();
    const payday = storyExperienceEvents(life).find(event => event.id === 'story.work.payday')!;
    const score = payday.choices?.map(choice => [choice.id, choice.score, choice.memory]);
    life.record('story.work.account-sale', 'send');
    expect(text(payday)).toContain('人事と銀行へ給与の受け取り方を相談');
    for (const choice of payday.choices ?? []) {
      expect(choice.result.map(line => typeof line === 'string' ? line : line.text).join('')).toContain('凍結した口座への振込は止め');
    }
    expect(payday.choices?.map(choice => [choice.id, choice.score, choice.memory])).toEqual(score);
    life.record('story.work.account-frozen', 'explain');
    expect(text(payday)).toContain('口座の利用停止に合わせて');
  });

  it('stops banking transactions in both frozen-account responses without changing saved judgments', () => {
    const frozen = eventFor('story.work.account-frozen', new LifeState());
    for (const choice of frozen.choices ?? []) {
      const result = dialogReply(undefined, choice.result).lines.join('');
      expect(result).toContain('ネットバンキングを含め口座の利用を停止');
      expect(result).toContain('給与は人事へ正式な受け取り方法を相談');
    }
    expect(frozen.choices?.map(choice => [choice.id, choice.score, choice.memory]))
      .toEqual(definitions.find(event => event.id === frozen.id)!.choices?.map(choice => [choice.id, choice.score, choice.memory]));
  });

  it('does not send an old payroll-first save back to the evening of the first day', () => {
    const legacy = new LifeState();
    legacy.record('story.work.account-sale', 'check');
    const welcome = eventFor('story.work.welcome', legacy);
    expect(text(welcome)).toContain('少し慣れたころ');
    expect(text(welcome)).not.toContain('配属初日');
    legacy.record('story.work.onboarding', 'contacts');
    expect(welcome.intro).toEqual(definitions.find(event => event.id === welcome.id)!.intro);
  });
});

describe('the same relationship and home across stages', () => {
  it('continues the prior relationship after three years in the team', () => {
    const lines = text(WORK_PARTNER_GREETING.event);
    expect(lines).toContain('配属されて3年');
    expect(lines).toContain('以前から付き合っている');
    expect(lines).not.toContain('社会人になってから二人で会うように');
  });

  it.each([
    ['home', '実家'], ['alone', 'アパート'], ['move-for-school', 'アパート'], ['move-for-work', 'アパート'],
  ])('uses the saved %s home after the marriage preparations', (choice, expectedHome) => {
    const life = new LifeState();
    const event = eventFor('story.work.newlife', life);
    life.record('story.univ.living', choice);
    expect(text(event)).toContain(expectedHome);
    expect(text(event)).toContain('数か月');
    expect(text(event)).toContain('決めた');
    if (choice === 'home') expect(text(event)).toContain('アオイと両親');
    expect(event.choices).toEqual(definitions.find(old => old.id === event.id)?.choices);
  });

  it.each(['work', 'later'])('keeps a dating partner available without turning them into a spouse (%s)', stageId => {
    const life = new LifeState();
    life.record('story.work.partner', 'career');
    life.record('story.univ.living', 'home');
    const placements = activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements, { stageId, stepId: 'story.work.job-offer' }, life);
    expect(placements.some(placement => placement.interaction?.id === 'later-partner' && placement.areaId.includes('home'))).toBe(false);
    const aoi = placements.find(placement => placement.interaction?.id === 'later-partner')!;
    expect(aoi.areaId).toBe('neighbor-shop-cafe-interior');
    expect(aoi.interaction!.lines.join('')).toContain('次に会う日');
    expect(hasAuthoredCharacter('aoi-seated', aoi.interaction!.id)).toBe(true);
    expect(characterProfile('aoi-seated', { actorId: aoi.interaction!.id, stage: 'work' }).identity).toBe('aoi');
    const world = buildWorld();
    installExperiencePlacements(world, placements);
    const cafe = world.areas.get(aoi.areaId)!;
    expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
      !isSolidTile(cafe, aoi.interaction!.x + dx, aoi.interaction!.y + dy))).toBe(true);
  });

  it('leaves the active café decision with one Aoi even while its chosen response is saved', () => {
    const life = new LifeState();
    life.record('story.work.partner', 'career');
    const world = buildWorld();
    const placements = [...WORK_REGISTRATION.placements, ...LIFE_CHANGES_REGISTRATION.placements];
    installExperiencePlacements(world, activeExperiencePlacements(placements, { stageId: 'work', stepId: 'story.work.partner' }, life));
    const aoi = world.areas.get('neighbor-shop-cafe-interior')!.interactions.filter(actor => actor.name === 'アオイ');
    expect(aoi.map(actor => actor.id)).toEqual(['work-partner-aoi']);
  });

  it('recalls career notes only when they were actually made, including later in the same session', () => {
    const life = new LifeState();
    const event = eventFor('story.work.job-offer', life);
    expect(text(event)).not.toMatch(/一緒に書いた進路のメモ|前にこの町で仕事の話をした/);
    life.apply([{ kind: 'relationship', personId: 'school.university.senior',
      memory: { id: 'post-school.career-notes', label: '進路のメモ' }, reason: '仕事の条件を一緒に比べた' }]);
    expect(text(event)).toContain('一緒に書いた進路のメモ');
  });

  it.each(['move', 'stay'])('reviews the chosen workplace after three months instead of repeating onboarding (%s)', choice => {
    const life = new LifeState();
    const review = storyExperienceEvents(life).find(event => event.id === 'story.work.next-team')!;
    life.record('story.work.job-offer', choice);
    expect(text(review)).toContain('3か月');
    expect(text(review)).toContain(choice === 'move' ? '3階' : '2階');
    expect(text(review)).not.toMatch(/ようこそ|初日|入館証/);
    expect(review.choices?.map(item => item.id)).toEqual(['people', 'skills']);
  });

  it.each([
    ['marry', '家事の分担と家計について、アオイと話し合って', '別々の暮らし'],
    ['career', '別々の暮らしを続けながら会う時間', '家事の分担'],
    [undefined, '仕事内容、給与、勤務時間と家での予定', 'アオイ'],
  ] as const)('carries the current relationship into the career review (%s)', (choice, expected, absent) => {
    const life = new LifeState();
    const review = storyExperienceEvents(life).find(event => event.id === 'story.work.career-review')!;
    const choices = review.choices;
    if (choice) life.record('story.work.partner', choice);
    expect(text(review)).toContain(expected);
    expect(text(review)).not.toContain(absent);
    expect(review.choices).toEqual(choices);
  });

  it('recognizes the submitted account records and leaves a concrete recovery path for missing records', () => {
    const life = new LifeState();
    life.record('story.work.account-sale', 'send');
    const home = eventFor('story.later.home', life);
    life.record('story.work.account-frozen', 'explain');
    expect(text(home)).toContain('提出した記録');
    const denied = eventFor('story.later.home-loan-denied', new LifeState());
    expect(text(denied)).toContain('記録を提出して確認を進めることはできる');
    for (const choice of denied.choices ?? []) expect(choice.result.join('')).toContain('記録');
    expect(denied.choices?.map(choice => [choice.id, choice.score, choice.memory]))
      .toEqual(definitions.find(old => old.id === denied.id)?.choices?.map(choice => [choice.id, choice.score, choice.memory]));
  });
});
