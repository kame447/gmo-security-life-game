import { describe, expect, it } from 'vitest';
import { SHOP_CATALOGS } from '../src/data/shop-catalogs';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { purchase } from '../src/shop/purchase';
import { PlayerAssets } from '../src/state/assets';
import { STORY_PLACES } from '../src/story/config';
import { STORY_EVENTS } from '../src/story/events';
import {
  bindJuniorHighGiftInventory, deliverJuniorHighGiftThanks, finishJuniorHighGift, JH_GIFT_BOOK_ITEM, JH_GIFT_ID,
  JH_GIFT_PREPARE_ID, JH_AOI_MEET_ID, juniorHighGiftEvaluationEvents, juniorHighGiftKind, juniorHighGiftRegistration,
} from '../src/story/experience/jh-gift';
import { experienceStepApplies } from '../src/story/experience/integration';
import { newStoryState } from '../src/story/state';
import { evaluateLife } from '../src/story/score';

const registration = juniorHighGiftRegistration(STORY_PLACES.juniorHigh);
const bookstore = SHOP_CATALOGS.find(shop => shop.id === 'bookstore')!;
const offer = bookstore.offers.find(item => item.itemId === JH_GIFT_BOOK_ITEM)!;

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
  it('requires a conversation at school rather than a bookstore arrival', () => {
    expect(registration.steps.map(step => step.eventId)).toEqual([JH_GIFT_PREPARE_ID, JH_GIFT_ID]);
    expect(registration.scenes.filter(s => s.mode === 'required').map(s => s.scene.trigger)).toEqual([
      { type: 'interact', areaIds: STORY_PLACES.juniorHigh.areaIds, eventKey: 'school.classmate' },
      { type: 'interact', areaIds: STORY_PLACES.juniorHigh.areaIds, eventKey: 'school.classmate' },
    ]);
  });

  it('offers acquaintance or a skip to an unmet classmate, and gift plans only after an earlier meeting', () => {
    const life = LifeState.fresh();
    const events = new LifeEventDirector(bindJuniorHighGiftInventory(registration.events, () => 0, life), life);
    events.begin(JH_GIFT_PREPARE_ID, { areaId: STORY_PLACES.juniorHigh.areaIds[0] });
    expect(events.pending?.event.choices?.map(c => c.id)).toEqual(['chat', 'skip']);
    expect(events.choose('plan-gift')).toBeNull();
    events.cancel();
    events.begin(JH_AOI_MEET_ID, { areaId: STORY_PLACES.juniorHigh.areaIds[0] });
    expect(life.relationship('school.junior-high.classmate').level).toBe('met');
    events.begin(JH_GIFT_PREPARE_ID, { areaId: STORY_PLACES.juniorHigh.areaIds[0] });
    expect(events.pending?.event.choices?.map(c => c.id)).toEqual(['plan-gift', 'skip']);
    expect(events.choose('plan-gift')).not.toBeNull();
    expect(life.relationship('school.junior-high.classmate').level).toBe('familiar');
  });

  it.each(['chat', 'skip'])('continues the main story without any birthday gift after %s, including reload', choice => {
    const life = LifeState.fresh();
    const story = newStoryState();
    story.choices[JH_GIFT_PREPARE_ID] = choice;
    const resumed = JSON.parse(JSON.stringify(story));
    expect(experienceStepApplies(JH_GIFT_ID, resumed, life, () => true)).toBe(false);
    expect(experienceStepApplies('story.jh.os-update', resumed, life, () => true)).toBe(true);
    expect(experienceStepApplies(JH_GIFT_ID, newStoryState(), life, () => true)).toBe(true);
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
});
