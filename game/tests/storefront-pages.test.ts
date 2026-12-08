import { describe, expect, it } from 'vitest';
import { BICYCLE_STOREFRONTS, BICYCLE_WEB_OFFERS, BICYCLE_WEB_PAGES, SELECT_TRANSFER_DETAILS, HAYATE_TRANSFER_DETAILS, bicycleCheckout, bicycleStorefront } from '../src/data/bicycle-web';
import { WEB_PROTOTYPE } from '../src/data/web-prototype';
import { WebModel, searchPages } from '../src/phone/web/model';

describe('local storefront navigation and purchase information', () => {
  it('keeps the three existing identities and adds two offers, with no purchase route on an information page', () => {
    expect(BICYCLE_WEB_OFFERS.slice(0, 3).map(offer => offer.priceYen)).toEqual([19800, 24800, 12800]);
    expect(BICYCLE_WEB_OFFERS.slice(0, 3).map(offer => offer.choiceId)).toEqual(['site-a', 'site-b', 'site-c']);
    expect(BICYCLE_WEB_OFFERS).toHaveLength(5);
    expect(new Set(BICYCLE_WEB_OFFERS.map(offer => offer.choiceId)).size).toBe(5);
    for (const offer of BICYCLE_WEB_OFFERS) {
      expect(bicycleStorefront(offer.address)?.section).toBe('product');
      expect(bicycleStorefront(new URL('/company', offer.address).href)?.section).toBe('company');
      expect(bicycleStorefront(new URL('/delivery', offer.address).href)?.section).toBe('delivery');
      expect(bicycleStorefront(new URL('/unlisted', offer.address).href)).toBeNull();
      expect(bicycleStorefront(`${offer.address}?other=1`)).toBeNull();
    }
    expect(bicycleStorefront('https://hayate-cycle.example.attacker.test/bicycle')).toBeNull();
  });

  it('exposes readable seller, payment, delivery and returns information for every candidate', () => {
    expect(BICYCLE_STOREFRONTS).toHaveLength(5);
    expect(new Set(BICYCLE_STOREFRONTS.map(profile => profile.theme)).size).toBe(4);
    for (const profile of BICYCLE_STOREFRONTS) {
      expect(profile.company.map(row => row[0])).toContain('販売事業者');
      expect(profile.company.map(row => row[0])).toContain('所在地');
      expect(profile.company.map(row => row[0])).toContain('お問い合わせ');
      expect(profile.delivery.map(row => row[0])).toContain('お支払い');
      expect(profile.delivery.map(row => row[0])).toContain('返品・交換');
      expect(profile.specs.map(row => row[0])).toContain('目安の身長');
      expect(profile.colors.every(color => /^#[0-9a-f]{6}$/i.test(color.value))).toBe(true);
    }
    const select = BICYCLE_STOREFRONTS[2];
    const details = Object.fromEntries(SELECT_TRANSFER_DETAILS);
    expect(select.company.flat().join(' ')).not.toContain('個人名義');
    expect(Object.fromEntries(select.delivery)).toMatchObject(details);
    expect(details['口座番号']).toMatch(/^\d{7}$/);
    expect(details['口座名義']).not.toBe(Object.fromEntries(select.company)['販売事業者']);
    expect(bicycleCheckout(BICYCLE_WEB_OFFERS[2]).transferDetails).toEqual(SELECT_TRANSFER_DETAILS);
    for (const offer of BICYCLE_WEB_OFFERS.filter(offer => offer.choiceId !== 'site-c')) {
      expect(bicycleCheckout(offer).transferDetails).toBeUndefined();
    }
    const hayate = BICYCLE_STOREFRONTS[0];
    expect(Object.fromEntries(hayate.company)['販売事業者']).toBe('はやてサイクル株式会社');
    expect(Object.fromEntries(hayate.delivery)).toMatchObject(Object.fromEntries(HAYATE_TRANSFER_DETAILS));
    expect(Object.fromEntries(HAYATE_TRANSFER_DETAILS)['口座名義']).toBe('ハヤテサイクル（カ');
    expect(Object.fromEntries(HAYATE_TRANSFER_DETAILS)['口座番号']).not.toBe(details['口座番号']);
    const options = bicycleCheckout(BICYCLE_WEB_OFFERS[0]).paymentOptions!;
    expect(options.map(option => option.label)).toEqual(['代金引換', '銀行振込']);
    expect(options[0].transferDetails).toBeUndefined();
    expect(options[1].transferDetails).toEqual(HAYATE_TRANSFER_DETAILS);
    for (const offer of BICYCLE_WEB_OFFERS.slice(1)) expect(bicycleCheckout(offer).paymentOptions).toBeUndefined();
    expect(Object.fromEntries(BICYCLE_STOREFRONTS[4].delivery)['口座名義']).toBeUndefined();
    expect(BICYCLE_STOREFRONTS[2].delivery.flat().join(' ')).toContain('返品・返金');
    const productText = BICYCLE_WEB_PAGES.filter(page => page.address.endsWith('/bicycle'))
      .flatMap(page => [page.title, page.summary, ...page.paragraphs]).join(' ');
    expect(productText).not.toMatch(/偽サイト|詐欺サイト|正解|安全なサイト|危険なサイト/);
  });

  it('keeps search focused on the five candidate products and every internal link reachable', () => {
    // 固定順：CYCLE SELECT → まちかどバイク → 同名の偽サイト → はやてサイクル（正規店）→ まいにちサイクル。
    const address = (choiceId: string) => BICYCLE_WEB_OFFERS.find(offer => offer.choiceId === choiceId)!.address;
    expect(searchPages(WEB_PROTOTYPE.pages, '自転車').map(page => page.address))
      .toEqual(['site-c', 'site-b', 'site-i', 'site-a', 'site-j'].map(address));
    const pages = new Set(WEB_PROTOTYPE.pages.map(page => page.address));
    for (const page of WEB_PROTOTYPE.pages) for (const item of page.links) {
      expect(pages.has(item.href), `${page.address} -> ${item.href}`).toBe(true);
      expect(new URL(item.href).hostname).toMatch(/\.example$/);
    }
  });

  it('restores the exact product after inspecting seller and delivery pages', () => {
    for (const offer of BICYCLE_WEB_OFFERS) {
      const model = new WebModel(WEB_PROTOTYPE);
      model.open(offer.address);
      model.open(new URL('/company', offer.address).href);
      model.open(new URL('/delivery', offer.address).href);
      expect(model.view).toMatchObject({ kind: 'page', page: { address: new URL('/delivery', offer.address).href } });
      model.back(); model.back();
      expect(model.view).toMatchObject({ kind: 'page', page: { address: offer.address } });
    }
  });

  it('provides a complete route from a mailed event to venue information and back', () => {
    const model = new WebModel(WEB_PROTOTYPE);
    model.open('https://town-library.example/events');
    const event = model.view;
    expect(event.kind === 'page' && event.page?.paragraphs.join('')).toMatch(/参加は無料/);
    model.open('https://town-library.example/visit');
    expect(model.view).toMatchObject({ kind: 'page', page: { title: '開館時間・館内案内' } });
    model.back(); expect(model.view).toEqual(event);
  });
});
