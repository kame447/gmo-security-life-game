import { describe, expect, it } from 'vitest';
import { WEB_PROTOTYPE } from '../src/data/web-prototype';
import { JH_ADMISSIONS_WEB_PAGES } from '../src/data/jh-admissions-web';
import { JH_COURSE_GUIDE_ADDRESS } from '../src/story/experience/jh-admissions';
import { PHONE_BUDGET_PROTOTYPE } from '../src/phone/budget-config';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { matchRanges, normalizeSearchText, searchPages, WEB_LIMITS, WebModel } from '../src/phone/web/model';
import type { WebPage } from '../src/phone/web/types';

const page = (address: string, title: string, extra: Partial<WebPage> = {}): WebPage =>
  ({ address, title, summary: '', keywords: [], paragraphs: [], links: [], ...extra });

describe('in-game web search', () => {
  it('matches across hiragana, katakana, full-width and case', () => {
    expect(normalizeSearchText('トショカン')).toBe('としょかん');
    expect(normalizeSearchText('ﾄｼｮｶﾝ ＬＩＢＲＡＲＹ')).toBe('としょかん library');
    const titles = (query: string) => searchPages(WEB_PROTOTYPE.pages, query).map(item => item.title);
    expect(titles('としょかん')).toContain('まちの図書館');
    expect(titles('トショカン')).toEqual(titles('としょかん'));
    expect(titles('Library')).toContain('まちの図書館');
    expect(titles('ほんや')).toContain('えきまえ商店街');
    expect(titles('くもり かさ')).toContain('まちのてんき');
  });

  it('requires every word, ranks title hits first and keeps data order on ties', () => {
    const pages = [
      page('https://a.example/', 'あめの日', { paragraphs: ['かさ'] }),
      page('https://b.example/', 'てんき', { keywords: ['あめ'] }),
      page('https://c.example/', 'あめとかさ'),
      page('https://d.example/', 'ほか', { paragraphs: ['あめ'] }),
    ];
    expect(searchPages(pages, 'あめ').map(item => item.address))
      .toEqual(['https://a.example/', 'https://c.example/', 'https://b.example/', 'https://d.example/']);
    expect(searchPages(pages, 'あめ かさ').map(item => item.address)).toEqual(['https://c.example/', 'https://a.example/']);
    expect(searchPages(pages, '   ')).toEqual([]);
    expect(searchPages(pages, 'ない')).toEqual([]);
  });

  it('finds query words in the original text for bolding', () => {
    expect(matchRanges('今月のおはなし会のおしらせ', 'おはなし会')).toEqual([[3, 8]]);
    expect(matchRanges('トショカンと本', 'としょかん ほん 本')).toEqual([[0, 5], [6, 7]]);
    expect(matchRanges('ＡＢＣabc', 'abc')).toEqual([[0, 6]]);
    expect(matchRanges('あめあめ', 'あめ あ')).toEqual([[0, 4]]);
    expect(matchRanges('なにもない', 'そら')).toEqual([]);
    expect(matchRanges('😀ねこ', 'ねこ')).toEqual([[2, 4]]);
  });

  it('uses the site name, or the hostname when there is none', () => {
    const model = new WebModel({ pages: [page('https://a.example/x', 'ページ', { site: 'えーサイト' }), page('https://b.example/', 'ページ2')] });
    model.search('ページ');
    const view = model.view;
    expect(view.kind === 'results' && view.results.map(item => item.site)).toEqual(['えーサイト', 'b.example']);
  });

  it('caps the number of results', () => {
    const many = Array.from({ length: 30 }, (_, i) => page(`https://p${i}.example/`, `ページ${i}`));
    expect(searchPages(many, 'ページ')).toHaveLength(WEB_LIMITS.results);
  });

  it('finds one official school result and one independent school newsletter', () => {
    const pages = [...WEB_PROTOTYPE.pages, ...JH_ADMISSIONS_WEB_PAGES];
    const addresses = (query: string) => searchPages(pages, query).map(result => result.address);
    expect(addresses('隣町 高校')).toEqual([JH_COURSE_GUIDE_ADDRESS, 'https://school-voices.example/tonarimachi']);
    expect(addresses('隣町 高校 情報技術科')).toEqual(addresses('隣町 高校'));
    expect(addresses('プログラミング')).toEqual([JH_COURSE_GUIDE_ADDRESS]);
    expect(addresses('となりまちこうこう 出願')).toEqual([JH_COURSE_GUIDE_ADDRESS]);
  });

  it.each(['高校', '高校進学', '高校情報', '高校の情報', '隣町高校', '隣町高校の情報', '隣町　高校', 'こうこう', '志望校', '高校受験'])('finds the official guide for a natural school query: %s', query => {
    const web = new WebModel({ pages: [...WEB_PROTOTYPE.pages, ...JH_ADMISSIONS_WEB_PAGES] });
    expect(web.search(query)).toBe(true);
    const view = web.view;
    expect(view.kind === 'results' && view.results.map(page => page.address)).toContain(JH_COURSE_GUIDE_ADDRESS);
  });

  it('groups results before applying the limit and only within the same site', () => {
    const address = 'https://school.example/';
    const representative = page(address, '学校案内');
    const articles = Array.from({ length: 11 }, (_, i) => page(`${address}courses/${i}`, `授業${i}`, { searchRepresentative: address }));
    const independent = page('https://review.example/', '授業の感想', { searchRepresentative: address });
    expect(searchPages([representative, ...articles, independent], '授業')).toEqual([representative, independent]);
  });

  it('only keeps pages and links on reserved fictitious names', () => {
    const model = new WebModel({ pages: [
      page('https://www.google.com/', '本物'),
      page('https://ok.example/', 'よい', { links: [{ label: '本物へ', href: 'https://real.com/' }, { label: '架空へ', href: 'https://ok.example/next' }] }),
    ] });
    expect(model.search('本物')).toBe(true);
    expect(model.view).toMatchObject({ kind: 'results', results: [] });
    expect(model.open('https://ok.example/')).toBe(true);
    expect(model.view).toMatchObject({ kind: 'page', page: { links: [{ label: '架空へ' }] } });
    expect(model.open('javascript:alert(1)')).toBe(false);
    expect(model.open('https://www.google.com/')).toBe(false);
  });

  it('walks home, results, page and a missing page, and back again to the search box', () => {
    const model = new WebModel(WEB_PROTOTYPE);
    expect(model.view).toEqual({ kind: 'home' });
    expect(model.search('  ')).toBe(false);
    expect(model.search('しょうてんがい')).toBe(true);
    const results = model.view;
    expect(results).toMatchObject({ kind: 'results', query: 'しょうてんがい' });
    expect(model.open('https://ekimae-street.example/')).toBe(true);
    const street = model.view;
    expect(street).toMatchObject({ kind: 'page', page: { title: 'えきまえ商店街',
      links: expect.arrayContaining([{ label: 'お店の地図', href: 'https://ekimae-street.example/map' }]) } });
    expect(model.open('https://ekimae-street.example/map')).toBe(true);
    const directory = model.view;
    expect(directory).toMatchObject({ kind: 'page', page: { title: 'お店の地図' } });
    expect(model.open('https://ekimae-street.example/not-published')).toBe(true);
    expect(model.view).toEqual({ kind: 'page', address: 'https://ekimae-street.example/not-published', page: null });
    expect(model.back()).toBe(true); expect(model.view).toEqual(directory);
    expect(model.back()).toBe(true); expect(model.view).toEqual(street);
    expect(model.back()).toBe(true); expect(model.view).toEqual(results);
    expect(model.back()).toBe(true); expect(model.view).toEqual({ kind: 'home' });
    expect(model.back()).toBe(false);
  });

  it('keeps every provisional link on a reserved name and reachable', () => {
    const addresses = new Set(WEB_PROTOTYPE.pages.map(item => item.address));
    const links = WEB_PROTOTYPE.pages.flatMap(item => item.links.map(link => link.href));
    for (const href of [...addresses, ...links]) expect(new URL(href).hostname).toMatch(/\.example$/);
    expect(links.filter(href => !addresses.has(href))).toEqual([]);
  });
});

describe('web in the phone', () => {
  it('opens the original library address after v1 save restoration without persisting web history', () => {
    let now = 0;
    const clocks = { clock: () => now, epochClock: () => 1 };
    const legacy = { v: 1, owned: true, dataBudget: { v: 1, capacityMb: 5000, remainingMb: 120 } };
    const phone = new PhoneModel(PHONE_CONTENT, { ...clocks, initialOwned: false, saved: legacy });
    expect(phone.save()).toEqual(legacy);
    expect(phone.mails.map(mail => mail.id)).toEqual(['welcome']);
    now = 30_000;
    expect(phone.open()).toBe(true);
    const restored = new PhoneModel(PHONE_CONTENT, { ...clocks, initialOwned: false, saved: phone.save() });
    const eventAddress = 'https://town-library.example/events';
    const visitAddress = 'https://town-library.example/visit';
    restored.open(); restored.launch('mail');
    expect(restored.openMail('library-1')).toBe(true);
    expect(restored.currentMail?.links).toEqual([{ label: 'おはなし会のくわしい案内', href: eventAddress }]);
    const saved = restored.save();
    expect(restored.openMailLink(visitAddress)).toBe(false);
    expect(restored.openMailLink(eventAddress)).toBe(true);
    expect(restored.webView).toMatchObject({ kind: 'page', address: eventAddress, page: { title: 'おはなし会のくわしい案内' } });
    expect(restored.webOpen(visitAddress)).toBe(true);
    expect(restored.save()).toEqual(saved);
    restored.back();
    expect(restored.webView).toMatchObject({ kind: 'page', address: eventAddress });
    restored.back();
    expect(restored.currentMail).toMatchObject({ id: 'library-1', read: true });
    expect(restored.webView).toEqual({ kind: 'home' });
    expect(restored.save()).toEqual(saved);
  });

  it('searches and opens pages only inside the open web app, and resets when the app is left', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    expect(phone.webSearch('としょかん')).toBe(false);
    phone.open(); phone.launch('messages');
    expect(phone.webSearch('としょかん')).toBe(false);
    phone.home(); phone.launch('web');
    expect(phone.webSearch('としょかん')).toBe(true);
    expect(phone.webOpen('https://town-library.example/')).toBe(true);
    expect(phone.webView).toMatchObject({ kind: 'page', page: { title: 'まちの図書館' } });
    phone.back(); expect(phone.webView.kind).toBe('results');
    phone.back(); expect(phone.webView.kind).toBe('home');
    expect(phone.currentApp?.id).toBe('web');
    phone.webSearch('てんき'); phone.home(); phone.launch('web');
    expect(phone.webView).toEqual({ kind: 'home' });
    phone.back(); expect(phone.currentApp).toBeNull();
  });

  it('refuses search and links without data, like opening the web app', () => {
    let now = 0;
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, clock: () => now, epochClock: () => 1,
      environment: { areaId: 'town-main', areaKind: 'outdoor', paused: false, visible: true },
      budgetConfig: { ...PHONE_BUDGET_PROTOTYPE, capacityMb: 10, consumptionMbPerSecond: 1, largeGapUsage: 'consume', exhaustion: 'block-network' } });
    phone.open(); phone.launch('web');
    expect(phone.webSearch('としょかん')).toBe(true);
    now = 60_000; phone.tick();
    expect(phone.networkAllowed).toBe(false);
    expect(phone.webSearch('てんき')).toBe(false);
    expect(phone.webOpen('https://town-library.example/')).toBe(false);
    expect(phone.webView).toMatchObject({ kind: 'results', query: 'としょかん' });
  });
});
