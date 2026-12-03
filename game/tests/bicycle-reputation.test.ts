import { describe, expect, it } from 'vitest';
import { BICYCLE_COMPARISON_ADDRESS, HAYATE_DIRECTORY_ADDRESS, bicycleComparison, bicycleReputation, reviewAddress, reputationSummary } from '../src/data/bicycle-reputation';
import { BICYCLE_WEB_OFFERS, bicycleStorefront, bicycleCheckout } from '../src/data/bicycle-web';
import { WEB_PROTOTYPE } from '../src/data/web-prototype';
import { searchPages } from '../src/phone/web/model';
import { STORY_EVENTS, STORY_EVALUATION_EVENTS } from '../src/story/events';
import { STORY_BIKE } from '../src/story/config';
import { evaluateLife } from '../src/story/score';

describe('bicycle reputation and price comparison', () => {
  it('compares four listed stores while all five purchase sites remain searchable', () => {
    const rows = bicycleComparison();
    expect(rows).toHaveLength(4);
    expect(rows.every(row => row.summary.count >= 35)).toBe(true);
    expect(rows.map(row => row.offer.priceYen)).toEqual(BICYCLE_WEB_OFFERS.filter(offer => offer.choiceId !== 'site-i').map(offer => offer.priceYen).sort((a,b) => a-b));
    for (const row of rows) {
      const data = bicycleReputation(row.reviews)!;
      expect(row.summary).toEqual(reputationSummary(data.entries));
      expect(Object.values(row.summary.ratings).reduce((a,b) => a+b,0)).toBe(row.summary.count);
    }
    expect(bicycleComparison('rating').map(row => row.summary.average)).toEqual(rows.map(row => row.summary.average).sort((a,b)=>b-a));
    expect(bicycleComparison('count').map(row => row.summary.count)).toEqual(rows.map(row => row.summary.count).sort((a,b)=>b-a));
    for (const query of ['自転車 価格比較','自転車比較','自転車 口コミ','買い物ノート']) {
      expect(searchPages(WEB_PROTOTYPE.pages, query).map(page => page.address)).toContain(BICYCLE_COMPARISON_ADDRESS);
    }
    expect(searchPages(WEB_PROTOTYPE.pages, '自転車')).toHaveLength(5);
  });
  it('uses store-name URL paths and keeps reviews and reports independent of guided links', () => {
    const names = ['hayate-cycle', 'machikado-bike', 'cycle-select', 'mainichi-cycle'];
    for (const [index, offer] of BICYCLE_WEB_OFFERS.entries()) {
      if (offer.choiceId === 'site-i') {
        expect(reviewAddress(offer)).toBeNull();
        continue;
      }
      const address = 'https://kuchikomi-note.example/shops/' + names[index];
      expect(reviewAddress(offer)).toBe(address);
      expect(WEB_PROTOTYPE.pages.find(page => page.address === address)?.links).toEqual([]);
      expect(WEB_PROTOTYPE.pages.find(page => page.address === 'https://ride-report.example/shops/' + names[index])?.links).toEqual([]);
    }
  });
  it('contains a full mixed rating distribution and distinguishes product complaints from misrepresentation', () => {
    const data = (id: string) => bicycleReputation(reviewAddress(BICYCLE_WEB_OFFERS.find(offer => offer.choiceId===id)!)!)!;
    const obvious = data('site-c'), hidden = data('site-j'), ordinary = data('site-a');
    expect(obvious.summary.average).toBeLessThan(2);
    expect(hidden.summary.count).toBe(40);
    expect(hidden.summary.ratings).toEqual({1:2,2:1,3:3,4:10,5:24});
    expect(hidden.summary.average).toBeCloseTo(4.325);
    expect(hidden.entries.slice(0,5).every(entry => entry.rating>=4)).toBe(true);
    expect(hidden.entries.filter(entry => entry.rating<=2).map(entry => entry.text).join()).toMatch(/使用跡.*返品/);
    expect(ordinary.entries.find(entry=>entry.rating===2)?.text).toContain('受け取れました');
    const product = bicycleStorefront(BICYCLE_WEB_OFFERS[3].address)!.profile;
    expect(product.description).toContain('新品');
    expect(product.specs.flat().join()).toContain('再整備済み');
    expect(product.delivery.flat().join()).toContain('交換対象外');
  });
  it('keeps the reviews tied to the registered URL and has an independent directory and differing checkout condition', () => {
    const real = BICYCLE_WEB_OFFERS[0], other = BICYCLE_WEB_OFFERS[4];
    expect(real.seller).toBe(other.seller);
    expect(real.address).not.toBe(other.address);
    expect(reviewAddress(other)).toBeNull();
    expect(bicycleReputation(reviewAddress(real)!)?.listing).toBe(real.address);
    for (const sort of ['price', 'rating', 'count'] as const) {
      expect(bicycleComparison(sort).map(row => row.offer.address)).not.toContain(other.address);
      expect(bicycleComparison(sort).filter(row => row.offer.seller === real.seller)).toHaveLength(1);
    }
    const genuine = bicycleReputation(reviewAddress(real)!)!;
    expect(genuine.summary.count).toBe(40);
    expect(genuine.summary.average).toBeGreaterThan(3.9);
    expect(genuine.summary.average).toBeLessThan(4.325);
    expect(genuine.entries.filter(entry => entry.text.includes('偽サイト'))).toHaveLength(1);
    const comparisonPage = WEB_PROTOTYPE.pages.find(page => page.address === BICYCLE_COMPARISON_ADDRESS)!;
    expect(comparisonPage.links).toHaveLength(4);
    expect(comparisonPage.summary).toContain('4店舗');
    const directory = WEB_PROTOTYPE.pages.find(page=>page.address===HAYATE_DIRECTORY_ADDRESS)!;
    expect(directory.links.some(link=>link.href===real.address)).toBe(true);
    expect(directory.links.some(link=>link.href===other.address)).toBe(false);
    expect(bicycleStorefront(real.address)?.profile.theme).toBe(bicycleStorefront(other.address)?.profile.theme);
    expect(bicycleStorefront(real.address)?.profile.productName).toBe(bicycleStorefront(other.address)?.profile.productName);
    expect(bicycleCheckout(other).payment).not.toBe(bicycleCheckout(other).advertisedPayment);
    expect(bicycleCheckout(real).advertisedPayment).toContain('銀行振込');
    expect(bicycleCheckout(real).payment).toContain('代金引換');
    expect(bicycleCheckout(real).paymentOptions?.map(option => option.label)).toEqual(['代金引換', '銀行振込']);
    expect(bicycleCheckout(other).paymentOptions).toBeUndefined();
  });
  it('offers one affordable normal purchase, one over-budget purchase and three different adverse outcomes, without changing old saved scores', () => {
    const choices = STORY_EVENTS.find(event=>event.id===STORY_BIKE.eventId)!.choices!;
    expect(choices.filter(choice=>choice.score?.damage).map(choice=>choice.id).sort()).toEqual(['site-c','site-i','site-j']);
    expect(BICYCLE_WEB_OFFERS.filter(offer=>offer.fulfillment==='delivered'&&offer.priceYen<=STORY_BIKE.budgetYen).map(offer=>offer.choiceId)).toEqual(['site-a']);
    expect(BICYCLE_WEB_OFFERS.filter(offer=>offer.priceYen>STORY_BIKE.budgetYen).map(offer=>offer.choiceId)).toEqual(['site-b']);
    expect(new Set(BICYCLE_WEB_OFFERS.filter(offer=>offer.fulfillment!=='delivered').map(offer=>offer.fulfillment)).size).toBe(3);
    expect(choices.some(choice=>['site-d','site-e','site-f','site-g','site-h'].includes(choice.id))).toBe(false);
    expect(evaluateLife({[STORY_BIKE.eventId]:'site-g'},40,STORY_EVALUATION_EVENTS).damages).toBe(1);
    expect(evaluateLife({[STORY_BIKE.eventId]:'site-h'},40,STORY_EVALUATION_EVENTS).judgments.safe).toBe(1);
  });
});
