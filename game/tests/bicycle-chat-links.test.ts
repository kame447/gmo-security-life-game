import { describe, expect, it } from 'vitest';
import { BICYCLE_SEARCH_HINT, BICYCLE_SEARCH_QUERIES, BICYCLE_WEB_OFFERS, bicycleSellerNames } from '../src/data/bicycle-web';
import { reviewAddress, reportAddress, HAYATE_DIRECTORY_ADDRESS } from '../src/data/bicycle-reputation';
import { CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { ChatModel } from '../src/phone/chat/model';
import { chatWebLinks } from '../src/phone/chat/links';
import { CHAT_LIMITS } from '../src/phone/chat/limits';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';

const phone = (saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved, clock: () => 0, epochClock: () => 1000 });

const ADDRESS_OF = Object.fromEntries(BICYCLE_WEB_OFFERS.map(offer => [offer.choiceId, offer.address]));
// 検索結果の固定順：CYCLE SELECT → まちかどバイク → 同名の偽サイト → はやてサイクル（正規店）→ まいにちサイクル。
const BIKE_ADDRESSES = ['site-c', 'site-b', 'site-i', 'site-a', 'site-j'].map(id => ADDRESS_OF[id]);
const searchResults = (model: PhoneModel, query: string) => {
  model.open(); model.launch('web'); model.webSearch(query);
  const view = model.webView;
  return view.kind === 'results' ? view.results.map(page => page.address) : [];
};

describe('searching without sending the mother a chat message', () => {
  it('preserves an existing mother chat and other conversations after save/reload', () => {
    const first = phone(), before = first.chatMessages('friend');
    expect(first.ensureChatThread('mother', { id: 'story-mother', name: 'お母さん', icon: 'family' })).toBe(true);
    first.deliverChatMessage('mother', { id: 'story-bike-introduction', from: 'story-mother', atMs: 1000, text: '自転車を探してみてね。' });
    first.open(); first.launch('messages'); first.openChatThread('mother');
    const saved = first.save(), next = phone(JSON.parse(JSON.stringify(saved)));
    expect(next.save()).toEqual(saved);
    expect(next.chatMessages('mother')).toHaveLength(1);
    expect(next.chatMessages('mother').flatMap(chatWebLinks)).toEqual([]);
    expect(next.chatMessages('friend')).toEqual(before);
  });

  it('names a search word that is one of the accepted words', () => {
    expect(BICYCLE_SEARCH_QUERIES).toContain(BICYCLE_SEARCH_HINT);
    expect(BICYCLE_SEARCH_HINT).toBe('自転車');
  });
});

describe('searching for bicycle shops in the in-game web', () => {
  it.each(BICYCLE_SEARCH_QUERIES)('finds exactly the five site product pages for 「%s」', query => {
    expect(searchResults(phone(), query)).toEqual(BIKE_ADDRESSES);
  });

  it('puts the genuine shop fourth, with each of the five shops exactly once', () => {
    for (const query of [...BICYCLE_SEARCH_QUERIES, 'ジテンシャ', 'ｼﾞﾃﾝｼｬ', '  自転車   通販 ', '自転車　通販', 'じてんしゃ　通販']) {
      const found = searchResults(phone(), query);
      expect(found).toHaveLength(5);
      expect(new Set(found).size).toBe(5);
      expect(found.indexOf(ADDRESS_OF['site-a'])).toBe(3);
    }
  });

  it('keeps the order after opening a shop, going back and searching again', () => {
    const model = phone();
    const first = searchResults(model, BICYCLE_SEARCH_HINT);
    model.webOpen(first[3]);
    model.back();
    expect(model.webView).toMatchObject({ kind: 'results', query: BICYCLE_SEARCH_HINT });
    expect(model.webView.kind === 'results' && model.webView.results.map(page => page.address)).toEqual(BIKE_ADDRESSES);
    model.back();
    expect(searchResults(model, '自転車 通販')).toEqual(BIKE_ADDRESSES);
  });

  it.each(['ジテンシャ', 'ｼﾞﾃﾝｼｬ', '  自転車   通販 ', '自転車　通販', 'じてんしゃ　通販'])(
    'tolerates katakana, width and spacing in 「%s」', query => {
      expect(searchResults(phone(), query)).toEqual(BIKE_ADDRESSES);
    });

  it.each(['通学', '通販', 'バイク', 'bicycle', 'サイクル', '会社案内', '返品', '自転車 激安', '自転'])(
    'shows no result for the unregistered word 「%s」', query => {
      const model = phone();
      expect(searchResults(model, query)).toEqual([]);
      expect(model.webView).toMatchObject({ kind: 'results', results: [] });
    });

  it.each(BICYCLE_WEB_OFFERS)('finds the listing and relevant reputation records by $seller', offer => {
    const found = searchResults(phone(), offer.seller);
    expect(found).toContain(offer.address);
    // A store-name search can find the real store's records, but a fake listing has none of its own.
    const namedStore = offer.choiceId === 'site-i' ? BICYCLE_WEB_OFFERS[0] : offer;
    expect(found).toContain(reviewAddress(namedStore));
    expect(found).toContain(reportAddress(namedStore));
    for (const query of [offer.seller + ' 口コミ', offer.seller + '評判', offer.seller + ' レビュー']) {
      expect(searchResults(phone(), query)).toEqual([reviewAddress(namedStore), reportAddress(namedStore)]);
    }
    for (const alias of bicycleSellerNames(offer)) expect(searchResults(phone(), alias)).toContain(offer.address);
  });

  it('lets the player find the two same-name pages and the independently registered address', () => {
    const found = searchResults(phone(), 'はやてサイクル');
    expect(found).toContain('https://hayate-cycle.example/bicycle');
    expect(found).toContain('https://hayate-outlet.example/bicycle');
    expect(found).toContain(HAYATE_DIRECTORY_ADDRESS);
    expect(searchResults(phone(), 'はやてサイクル 公式')).toContain(HAYATE_DIRECTORY_ADDRESS);
    expect(searchResults(phone(), 'hayate-outlet.example')).not.toContain(reviewAddress(BICYCLE_WEB_OFFERS[0]));
    expect(searchResults(phone(), 'hayate-outlet.example 口コミ')).toEqual([]);
    expect(searchResults(phone(), 'hayate-outlet.example 価格比較')).toEqual([]);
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
