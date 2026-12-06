import { describe, expect, it, vi } from 'vitest';
import { BICYCLE_CHAT_CONTACT, BICYCLE_CHAT_THREAD, deliverBicycleCandidates } from '../src/app/bicycle-messages';
import { BICYCLE_SEARCH_HINT, BICYCLE_SEARCH_QUERIES, BICYCLE_WEB_OFFERS } from '../src/data/bicycle-web';
import { CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { ChatModel } from '../src/phone/chat/model';
import { chatWebLinks } from '../src/phone/chat/links';
import { CHAT_LIMITS } from '../src/phone/chat/limits';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { bicycleCommerce, bicycleReviewState } from '../src/app/bicycle-commerce';
import { LifeEventDirector } from '../src/events/director';
import { PHONE_BUDGET_PROTOTYPE } from '../src/phone/budget-config';
import { PlayerAssets } from '../src/state/assets';
import { STORY_BIKE } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { parseStorySave } from '../src/story/state';

function setup(ready = true) {
  const assets = new PlayerAssets({ moneyYen: 40, items: [] });
  const life = new LifeEventDirector(STORY_EVENTS);
  const state = bicycleReviewState();
  if (!ready) delete state.bikeOrderReady;
  const story = StoryDirector.resume(state, life);
  const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, clock: () => 0, epochClock: () => 1 });
  const mail = vi.fn(), candidates = vi.fn(() => deliverBicycleCandidates(phone, 1));
  story.attach({ deliverBicycleCandidates: candidates, say: () => false, warp: () => true, areaId: () => 'home-family-interior',
    setPhoneOwned: () => {}, changeMoney: amount => assets.changeMoney(amount).ok,
    addItem: id => assets.addItem(id, 1).ok, money: () => assets.moneyYen, itemCount: id => assets.quantity(id),
    notice: () => {}, deliverMail: mail });
  const ordered = vi.fn();
  const commerce = bicycleCommerce(story, ordered);
  phone.setWebCommerce(commerce);
  return { assets, life, story, commerce, ordered, mail, candidates, phone };
}

const phone = (saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved, clock: () => 0, epochClock: () => 1000 });

const BIKE_ADDRESSES = BICYCLE_WEB_OFFERS.map(offer => offer.address);
const searchResults = (model: PhoneModel, query: string) => {
  model.open(); model.launch('web'); model.webSearch(query);
  const view = model.webView;
  return view.kind === 'results' ? view.results.map(page => page.address) : [];
};

describe('mother recommends searching instead of sending URLs', () => {
  it('adds one named conversation with the search word and no URL, without replacing earlier history', () => {
    const model = phone();
    const before = model.chatMessages('friend');
    deliverBicycleCandidates(model, 1000);
    expect(model.chatThreads.find(item => item.id === BICYCLE_CHAT_THREAD)?.contact.name).toBe('お母さん');
    const messages = model.chatMessages(BICYCLE_CHAT_THREAD);
    expect(messages).toHaveLength(1);
    expect(messages[0].text).toContain(`「${BICYCLE_SEARCH_HINT}」`);
    expect(messages[0].text).not.toMatch(/https?:|\.example|はやて|まちかど|CYCLE/);
    expect(messages.flatMap(chatWebLinks)).toEqual([]);
    expect(messages.every(message => message.from === BICYCLE_CHAT_CONTACT)).toBe(true);
    expect(model.chatMessages('friend')).toEqual(before);
    expect(model.mails.some(mail => mail.id === 'story.bike-shopping')).toBe(false);
  });

  it('keeps the message and read state after save/reload without duplicate delivery', () => {
    const first = phone(); deliverBicycleCandidates(first, 1000);
    first.open(); first.launch('messages'); first.openChatThread(BICYCLE_CHAT_THREAD);
    const saved = first.save();
    const next = phone(JSON.parse(JSON.stringify(saved))); deliverBicycleCandidates(next, 2000);
    expect(next.save()).toEqual(saved);
    expect(next.chatMessages(BICYCLE_CHAT_THREAD)).toHaveLength(1);
  });

  it('names a search word that is one of the accepted words', () => {
    expect(BICYCLE_SEARCH_QUERIES).toContain(BICYCLE_SEARCH_HINT);
    expect(BICYCLE_SEARCH_HINT).toBe('自転車');
  });
});

describe('searching for bicycle shops in the in-game web', () => {
  it.each(BICYCLE_SEARCH_QUERIES)('finds exactly the three shop product pages for 「%s」', query => {
    expect(searchResults(phone(), query)).toEqual(BIKE_ADDRESSES);
  });

  it.each(['ジテンシャ', 'ｼﾞﾃﾝｼｬ', '  自転車   通販 ', '自転車　通販', 'じてんしゃ　通販'])(
    'tolerates katakana, width and spacing in 「%s」', query => {
      expect(searchResults(phone(), query)).toEqual(BIKE_ADDRESSES);
    });

  it.each(['通学', '通販', 'バイク', 'bicycle', 'サイクル', '会社案内', '返品', '自転車 激安', 'hayate', 'はやてサイクル', '自転'])(
    'shows no result for the unregistered word 「%s」', query => {
      const model = phone();
      expect(searchResults(model, query)).toEqual([]);
      expect(model.webView).toMatchObject({ kind: 'results', results: [] });
    });

  it('keeps the other sample pages searchable', () => {
    expect(searchResults(phone(), '図書館')).toContain('https://town-library.example/');
  });

  it('opens a found shop, its subpages and returns to the results and the search box', () => {
    const model = phone(), offer = BICYCLE_WEB_OFFERS[0];
    searchResults(model, BICYCLE_SEARCH_HINT);
    expect(model.webOpen(offer.address)).toBe(true);
    expect(model.webView).toMatchObject({ kind: 'page', address: offer.address });
    model.webOpen(new URL('/company', offer.address).href);
    model.back(); expect(model.webView).toMatchObject({ kind: 'page', address: offer.address });
    model.back(); expect(model.webView).toMatchObject({ kind: 'results', query: BICYCLE_SEARCH_HINT });
    model.back(); expect(model.webView.kind).toBe('home');
  });

  it('still opens a shop page given by an in-game link (mail), as before', () => {
    const model = phone(), offer = BICYCLE_WEB_OFFERS[0];
    model.open(); model.launch('web');
    expect(model.webOpen(offer.address)).toBe(true);
    expect(model.webView).toMatchObject({ kind: 'page', address: offer.address });
  });

  it('does not replace existing contacts or silently evict history when the catalog is full', () => {
    const chat = new ChatModel(CHAT_PROTOTYPE), before = chat.save();
    expect(chat.ensureThread('friend', { id: 'someone-else', name: '別人', icon: 'person' })).toBe(false);
    expect(chat.save()).toEqual(before);
    for (let index = chat.listThreads().length; index < CHAT_LIMITS.threads; index++) {
      expect(chat.ensureThread(`extra-${index}`, { id: `contact-${index}`, name: '連絡先', icon: 'person' })).toBe(true);
    }
    const full = chat.save();
    expect(chat.ensureThread('mother', { id: 'story-mother', name: 'お母さん', icon: 'family' })).toBe(false);
    expect(chat.save()).toEqual(full);
  });
});

describe('bicycle orders in the phone', () => {
  it('requires reporting back to the mother, and preserves the unlocked order after reload', () => {
    const t = setup(false);
    expect(parseStorySave(t.story.save())).not.toHaveProperty('bikeOrderReady');
    expect(t.commerce.purchase(BICYCLE_WEB_OFFERS[0].address).ok).toBe(false);
    t.story.onMapEvent({ type: 'interact', areaId: 'home-family-interior', interactionId: 'mother', eventKey: 'home.mother' });
    expect(t.story.canOrderBicycle).toBe(true);
    expect(t.life.pending).toBeNull();
    expect(t.candidates).toHaveBeenCalledTimes(1);
    expect(t.phone.chatMessages(BICYCLE_CHAT_THREAD)).toHaveLength(1);
    expect(t.mail).not.toHaveBeenCalled();
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
    expect(StoryDirector.resume(saved, t.life).canOrderBicycle).toBe(true);
    expect(t.assets.moneyYen).toBe(40);
  });

  it('rejects the expensive site without changing assets or completing the story', () => {
    const t = setup();
    expect(t.commerce.quote(BICYCLE_WEB_OFFERS[1].address)).toMatchObject({ available: false, priceYen: 24800, budgetYen: 20000 });
    expect(t.commerce.purchase(BICYCLE_WEB_OFFERS[1].address).ok).toBe(false);
    expect(t.story.canOrderBicycle).toBe(true);
    expect(t.assets.moneyYen).toBe(40);
    expect(t.ordered).not.toHaveBeenCalled();
  });

  it.each([BICYCLE_WEB_OFFERS[0], BICYCLE_WEB_OFFERS[2]])(
    'confirms one order at $seller, advances to arrival and does not score the purchase',
    offer => {
      const t = setup();
      const judgments = t.story.evaluate().judgments;
      t.phone.open(); t.phone.launch('web'); t.phone.webOpen(offer.address);
      expect(t.phone.webPurchase(BICYCLE_WEB_OFFERS[1].address).ok).toBe(false);
      expect(t.phone.webPurchase(offer.address).ok).toBe(true);
      expect(t.phone.webPurchase(offer.address).ok).toBe(false);
      expect(t.assets.moneyYen).toBe(40 + STORY_BIKE.budgetYen - offer.priceYen);
      expect(t.story.save()).toMatchObject({ bikeChoice: offer.choiceId, choices: {} });
      expect(t.life.pending).toBeNull();
      expect(t.life.state.experienced(STORY_BIKE.eventId)).toBe(false);
      expect(t.story.evaluate().judgments).toEqual(judgments);
      expect(t.ordered).toHaveBeenCalledTimes(1);
      expect(t.story.canRide).toBe(false);
      t.phone.close();
      t.story.tick(0, true);
      expect(t.story.canRide).toBe(true);
    },
  );

  it('resumes a saved order without settling the price again', () => {
    const t = setup();
    const offer = BICYCLE_WEB_OFFERS[0];
    expect(t.commerce.purchase(offer.address).ok).toBe(true);
    const saved = parseStorySave(JSON.parse(JSON.stringify(t.story.save())))!;
    const next = StoryDirector.resume(saved, t.life);
    const changeMoney = vi.fn(() => true);
    next.attach({ deliverBicycleCandidates: t.candidates, say: () => false, warp: () => true,
      areaId: () => 'home-family-interior', setPhoneOwned: () => {}, changeMoney,
      addItem: () => true, money: () => t.assets.moneyYen, itemCount: () => 0, notice: () => {}, deliverMail: t.mail });
    expect(next.purchaseBicycle(offer.address)).toBeNull();
    next.tick(0, true);
    expect(next.canRide).toBe(true);
    expect(changeMoney).not.toHaveBeenCalled();
  });

  it('refuses checkout when network allowance runs out after opening the product', () => {
    let time = 0;
    const t = setup();
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, clock: () => time, epochClock: () => 1,
      environment: { areaId: 'town-main', areaKind: 'outdoor', paused: false, visible: true },
      budgetConfig: { ...PHONE_BUDGET_PROTOTYPE, capacityMb: 1, consumptionMbPerSecond: 1,
        largeGapUsage: 'consume', exhaustion: 'block-network' } });
    phone.setWebCommerce(t.commerce);
    phone.open(); phone.launch('web'); phone.webOpen(BICYCLE_WEB_OFFERS[0].address);
    time = 2000;
    expect(phone.webPurchase(BICYCLE_WEB_OFFERS[0].address)).toEqual({ ok: false, message: '通信残量がありません。' });
    expect(t.story.canOrderBicycle).toBe(true);
    expect(t.assets.moneyYen).toBe(40);
  });
});

describe('mail links to the in-game web', () => {
  it('opens only a link in the current mail and returns through page history to that same mail', () => {
    const t = setup(), address = 'https://town-library.example/events';
    t.phone.deliverMail({ id: 'web-link', from: 'まちの図書館', subject: 'おはなし会', body: '詳しい案内が読めます。', atMs: 1,
      links: [{ label: '案内を見る', href: address }, { label: '外部', href: 'https://example.com/' }] });
    t.phone.open(); t.phone.launch('mail'); t.phone.openMail('web-link');
    const saved = t.phone.save();
    expect(t.phone.openMailLink(BICYCLE_WEB_OFFERS[2].address)).toBe(false);
    expect(t.phone.openMailLink('https://example.com/')).toBe(false);
    expect(t.phone.openMailLink(address)).toBe(true);
    expect(t.phone.currentApp?.id).toBe('web');
    t.phone.webOpen('https://town-library.example/visit');
    t.phone.back();
    expect(t.phone.webView).toMatchObject({ kind: 'page', address });
    t.phone.back();
    expect(t.phone.currentMail?.id).toBe('web-link');
    expect(t.phone.save()).toEqual(saved);
    t.phone.back();
    expect(t.phone.currentApp?.id).toBe('mail');
    expect(t.phone.currentMail).toBeNull();
  });

  it('does not carry a previous mail return target into a later fresh web session', () => {
    const t = setup();
    t.phone.deliverMail({ id: 'web-link', from: '母', subject: '店', body: 'リンク', atMs: 1,
      links: [{ label: 'お店', href: BICYCLE_WEB_OFFERS[0].address }] });
    t.phone.open(); t.phone.launch('mail'); t.phone.openMail('web-link'); t.phone.openMailLink(BICYCLE_WEB_OFFERS[0].address);
    t.phone.home(); t.phone.launch('web'); t.phone.webOpen(BICYCLE_WEB_OFFERS[0].address); t.phone.back();
    expect(t.phone.currentApp?.id).toBe('web');
    expect(t.phone.webView.kind).toBe('home');
  });
});
