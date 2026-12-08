import { describe, expect, it } from 'vitest';
import { SHOP_CATALOGS } from '../src/data/shop-catalogs';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { purchase } from '../src/shop/purchase';
import { PlayerAssets } from '../src/state/assets';
import { STORY_PLACES } from '../src/story/config';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';
import {
  bindJuniorHighGiftInventory, deliverJuniorHighGiftThanks, finishJuniorHighGift, JH_GIFT_BOOK_ITEM, JH_GIFT_ID,
  JH_GIFT_PREPARE_ID, JH_AOI_MEET_ID, juniorHighGiftEvaluationEvents, juniorHighGiftKind, juniorHighGiftRegistration,
} from '../src/story/experience/jh-gift';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { EXPERIENCE_STEP_LAYOUT, newStoryState, parseStorySave, type StorySave } from '../src/story/state';
import { StoryDirector } from '../src/story/director';
import { dialogLineSource } from '../src/events/dialog';
import { evaluateLife } from '../src/story/score';

const registration = juniorHighGiftRegistration();
const bookstore = SHOP_CATALOGS.find(shop => shop.id === 'bookstore')!;
const offer = bookstore.offers.find(item => item.itemId === JH_GIFT_BOOK_ITEM)!;
const classmate = { type: 'interact' as const, areaId: STORY_PLACES.juniorHigh.areaIds[0], interactionId: 'school-classmate', eventKey: 'school.classmate' };
const lunch = 'story.optional.jh.lunch';
const beforeBirthday = ['story.jh.entrance', 'story.jh.club', 'story.jh.first-account', 'story.jh.app-permission'];

function runningStory(life: LifeState, patch: Partial<StorySave> = {}) {
  const layout = STORY_EXPERIENCES.layout;
  const saved = parseStorySave({ ...newStoryState(EXPERIENCE_STEP_LAYOUT, layout), phase: 'stage',
    stepsDone: beforeBirthday, stepElapsed: 7, ...patch }, layout)!;
  const director = new LifeEventDirector(storyExperienceEvents(life), life);
  const story = StoryDirector.resume(saved, director);
  const talk = () => story.onMapEvent(classmate);
  const choose = (choice: string) => {
    const outcome = director.choose(choice);
    expect(outcome).toBeTruthy();
    story.onLifeOutcome(outcome!);
    return outcome!;
  };
  return { story, director, talk, choose };
}

function setup(assets: PlayerAssets) {
  const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
  const life = LifeState.fresh();
  const events = new LifeEventDirector(bindJuniorHighGiftInventory(registration.events, () => assets.quantity(JH_GIFT_BOOK_ITEM)), life);
  const open = () => events.begin(JH_GIFT_ID, { areaId: STORY_PLACES.juniorHigh.areaIds[0] });
  const finish = (id: string) => {
    const outcome = events.choose(id)!;
    const kind = finishJuniorHighGift(assets, outcome);
    if (kind) deliverJuniorHighGiftThanks(phone, kind, 100);
    return kind;
  };
  return { phone, life, events, open, finish };
}

describe('junior high birthday', () => {
  it('keeps birthday preparation and the gift out of the required story steps', () => {
    const steps = STORY_EXPERIENCES.layout.stages.flatMap(stage => stage.steps.map(step => step.eventId));
    expect(steps).not.toContain(JH_GIFT_PREPARE_ID);
    expect(steps).not.toContain(JH_GIFT_ID);
  });

  it('offers the birthday through real lunch conversation after club day and preserves the active story timer', () => {
    const life = LifeState.fresh();
    const game = runningStory(life);
    expect(game.story.currentStep?.eventId).toBe('story.jh.os-update');
    game.director.begin(JH_AOI_MEET_ID, classmate);
    expect(life.relationship('school.junior-high.classmate').level).toBe('met');
    game.talk();
    expect(game.director.pending?.event.id).toBe(lunch);
    game.choose('listen');
    expect(life.relationship('school.junior-high.classmate').level).toBe('familiar');
    const early = runningStory(life, { stepsDone: ['story.jh.entrance'], choices: { [lunch]: 'listen' } });
    expect(early.talk()).toBeUndefined();
    expect(early.director.pending).toBeNull();
    expect(game.story.onMapEvent({ ...classmate, areaId: STORY_PLACES.bookstore.areaIds[0] })).toBeUndefined();
    game.talk();
    expect(game.director.pending?.event.id).toBe(JH_GIFT_PREPARE_ID);
    expect(game.director.pending?.event.speaker).toBe('アオイ');
    const plan = game.choose('plan-gift');
    const dialogue = { speaker: 'アオイ', lines: plan.lines, sources: plan.sources, index: 0 };
    expect(dialogLineSource(dialogue)).toEqual({ voice: 'inner', speaker: '自分' });
    expect(game.story.save().stepElapsed).toBe(7);
    // 知った当日には誕生日にならない。ほかの出来事を挟んでから当日になる。
    const sameDay = runningStory(LifeState.from(life.toJSON()), game.story.save());
    expect(sameDay.talk()).toBeUndefined();
    expect(sameDay.director.pending).toBeNull();
    life.record('story.optional.jh.study', 'ask');
    const resumed = runningStory(LifeState.from(life.toJSON()), game.story.save());
    resumed.talk();
    expect(resumed.director.pending?.event.id).toBe(JH_GIFT_ID);
    resumed.choose('keep-looking');
    resumed.talk();
    expect(resumed.choose('give-handmade-card').sources?.map(source => source?.voice)).toEqual(['narration', 'character']);
    const completed = runningStory(LifeState.from(resumed.director.state.toJSON()), resumed.story.save());
    expect(completed.talk()).toBeUndefined();
    expect(completed.director.pending).toBeNull();
    expect(completed.story.currentStep?.eventId).toBe('story.jh.os-update');
  });

  it.each([undefined, 'chat', 'skip', 'card'])('continues without requiring an old birthday (%s)', choice => {
    const life = LifeState.fresh();
    const choices: Record<string, string> = choice === 'card' ? { [JH_GIFT_ID]: choice } : choice ? { [JH_GIFT_PREPARE_ID]: choice } : {};
    const old = runningStory(life, { stepLayout: undefined, choices, stepsDone: choice === 'card' ? [...beforeBirthday, JH_GIFT_ID] : beforeBirthday });
    expect(old.story.currentStep?.eventId).toBe('story.jh.os-update');
    expect(old.story.choices).toEqual(choices);
    if (choice === 'skip' || choice === 'card') {
      life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: '一緒に過ごした' }]);
      const resumed = runningStory(LifeState.from(life.toJSON()), { ...old.story.save(), choices: { ...choices, [lunch]: 'listen' } });
      expect(resumed.talk()).toBeUndefined();
      expect(resumed.director.pending).toBeNull();
    }
    const highSchool = runningStory(life, { stepLayout: undefined, stageIndex: 1, stepsDone: [], choices });
    expect(highSchool.story.currentStep?.eventId).toBe('story.hs.entrance');
    expect(highSchool.talk()).toBeUndefined();
  });

  it('allows a free greeting without consuming a book or creating a gift thank-you', () => {
    const assets = new PlayerAssets({ moneyYen: 0, items: [{ itemId: JH_GIFT_BOOK_ITEM, quantity: 1 }] });
    const { phone, open, finish, life } = setup(assets);
    open();
    expect(finish('congratulate')).toBeUndefined();
    expect(assets.quantity(JH_GIFT_BOOK_ITEM)).toBe(1);
    expect(assets.moneyYen).toBe(0);
    expect(phone.chatMessages('aoi')).toEqual([]);
    expect(life.chose(JH_GIFT_ID, 'congratulate')).toBe(true);
  });

  it('charges once at the real shop and hands over one book after reloading the bag', () => {
    const bought = new PlayerAssets({ moneyYen: offer.priceYen * 2, items: [] });
    expect(purchase(bought, offer, 2).ok).toBe(true);
    const assets = new PlayerAssets(bought.snapshot());
    const { phone, life, open, finish } = setup(assets);
    open();
    expect(finish('give-paperback')).toBe('book');
    expect(assets.quantity(JH_GIFT_BOOK_ITEM)).toBe(1);
    expect(assets.moneyYen).toBe(0);
    expect(life.chose(JH_GIFT_ID, 'give-paperback')).toBe(true);
    deliverJuniorHighGiftThanks(phone, 'book', 101);
    expect(phone.chatMessages('aoi')).toEqual([
      expect.objectContaining({ id: 'jh-birthday-thanks', from: 'school.junior-high.classmate', text: expect.stringContaining('文庫本ありがとう') }),
    ]);
  });

  it('lets a player with no money prepare a card and preserves state when returning to the shop', () => {
    const assets = new PlayerAssets({ moneyYen: 0, items: [] });
    const { phone, life, events, open, finish } = setup(assets);
    expect(purchase(assets, offer)).toEqual({ ok: false, reason: 'insufficient-funds' });
    open();
    expect(events.choose('give-paperback')).toBeNull();
    expect(finish('keep-looking')).toBeUndefined();
    expect(life.experienced(JH_GIFT_ID)).toBe(false);
    expect(phone.chatMessages('aoi')).toEqual([]);
    open();
    expect(finish('give-handmade-card')).toBe('card');
    expect(assets.snapshot()).toEqual({ moneyYen: 0, items: [] });
    expect(life.chose(JH_GIFT_ID, 'give-handmade-card')).toBe(true);
    expect(phone.chatMessages('aoi')[0]?.text).toContain('カードありがとう');
  });

  it.each([['book', 'give-paperback'], ['card', 'give-handmade-card']] as const)(
    'preserves the original %s score and memory and recognizes both saved choices at the reunion', (oldId, newId) => {
      const evaluation = juniorHighGiftEvaluationEvents(registration.events, STORY_EVENTS);
      const oldChoice = STORY_EVENTS.find(event => event.id === JH_GIFT_ID)?.choices?.find(choice => choice.id === oldId);
      expect(evaluation.find(event => event.id === JH_GIFT_ID)?.choices?.find(choice => choice.id === oldId)).toBe(oldChoice);
      const saved = { [JH_GIFT_ID]: oldId };
      expect(evaluateLife(saved, 500, evaluation)).toEqual(evaluateLife(saved, 500, STORY_EVENTS));
      expect(juniorHighGiftKind(oldId)).toBe(oldId);
      expect(juniorHighGiftKind(newId)).toBe(oldId);
    });

  it('gives words alone the same relationship growth and score as a gift, with no purchase', () => {
    const points = (id: string, items: { itemId: string; quantity: number }[]) => {
      const assets = new PlayerAssets({ moneyYen: 0, items });
      const { life, finish, open } = setup(assets);
      open();
      finish(id);
      return { points: life.relationship('school.junior-high.classmate').points, money: assets.moneyYen };
    };
    const words = points('congratulate', []);
    expect(words.points).toBeGreaterThan(0);
    expect(words).toEqual(points('give-handmade-card', []));
    expect(words).toEqual(points('give-paperback', [{ itemId: JH_GIFT_BOOK_ITEM, quantity: 1 }]));
    const evaluation = juniorHighGiftEvaluationEvents(registration.events, STORY_EVENTS);
    const scored = (id: string) => ({ ...evaluateLife({ [JH_GIFT_ID]: id }, 500, evaluation), dailyMemories: [] });
    expect(scored('congratulate')).toEqual(scored('give-handmade-card'));
  });

  it('does not make Aoi announce her own birthday or ask for a gift', () => {
    const lines = registration.events.flatMap(event => [...(event.intro ?? []), ...(event.choices ?? []).flatMap(c => c.result ?? [])])
      .map(line => typeof line === 'string' ? line : line.text);
    expect(lines.join('')).not.toMatch(/私の誕生日|誕生日なんだ。|何を渡/);
    const prepare = registration.events.find(event => event.id === JH_GIFT_PREPARE_ID)!;
    expect(prepare.intro?.join('')).not.toContain('誕生日なんだ');
  });

  it('lets an old save that already chose plan-gift in story choices reach the birthday', () => {
    const life = LifeState.fresh();
    life.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'large', reason: '一緒に過ごした' }]);
    const old = runningStory(life, { choices: { [JH_GIFT_PREPARE_ID]: 'plan-gift', [lunch]: 'listen' } });
    old.talk();
    expect(old.director.pending?.event.id).toBe(JH_GIFT_ID);
    expect(old.choose('congratulate').choice.id).toBe('congratulate');
  });
});
