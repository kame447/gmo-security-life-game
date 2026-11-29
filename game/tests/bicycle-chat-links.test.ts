import { describe, expect, it } from 'vitest';
import { BICYCLE_CHAT_CONTACT, BICYCLE_CHAT_THREAD, deliverBicycleCandidates } from '../src/app/bicycle-messages';
import { BICYCLE_SEARCH_HINT, BICYCLE_SEARCH_QUERIES, BICYCLE_WEB_OFFERS } from '../src/data/bicycle-web';
import { CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { ChatModel } from '../src/phone/chat/model';
import { chatWebLinks } from '../src/phone/chat/links';
import { CHAT_LIMITS } from '../src/phone/chat/limits';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';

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
