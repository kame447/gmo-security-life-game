import { describe, expect, it } from 'vitest';
import { BICYCLE_COMPARISON_ADDRESS, bicycleComparison, bicycleReputation, reviewAddress, reputationSummary } from '../src/data/bicycle-reputation';
import { BICYCLE_WEB_OFFERS } from '../src/data/bicycle-web';
import { WEB_PROTOTYPE } from '../src/data/web-prototype';
import { searchPages } from '../src/phone/web/model';
import { STORY_EVENTS } from '../src/story/events';
import { STORY_BIKE } from '../src/story/config';

describe('bicycle reputation and price comparison', () => {
  it('has an accessible eight-shop comparison with consistent prices, ratings and review counts', () => {
    const rows = bicycleComparison();
    expect(rows).toHaveLength(8);
    expect(rows.map(row => row.offer.priceYen)).toEqual([...BICYCLE_WEB_OFFERS].map(offer => offer.priceYen).sort((a,b) => a-b));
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
    expect(searchPages(WEB_PROTOTYPE.pages, '自転車')).toHaveLength(8);
  });

  it('distinguishes obviously poor reviews, misleading high ratings and ordinary product complaints', () => {
    const data = (id: string) => bicycleReputation(reviewAddress(BICYCLE_WEB_OFFERS.find(offer => offer.choiceId===id)!))!;
    const obvious = data('site-c'), hidden = data('site-g'), ordinary = data('site-e');
    expect(obvious.summary.average).toBeLessThan(2);
    expect(obvious.entries[0].rating).toBe(1);
    expect(hidden.summary.average).toBeGreaterThan(4);
    expect(hidden.entries.slice(0,5).every(entry => entry.rating===5)).toBe(true);
    expect(hidden.entries.filter(entry => entry.rating<=2)).toHaveLength(2);
    expect(hidden.entries.filter(entry => entry.rating<=2).map(entry => entry.text).join()).toMatch(/届きません/);
    expect(ordinary.entries.find(entry=>entry.rating===2)?.text).toContain('商品は届きました');
    const choices = STORY_EVENTS.find(event=>event.id===STORY_BIKE.eventId)!.choices!;
    expect(choices.filter(choice=>choice.score?.damage).map(choice=>choice.id).sort()).toEqual(['site-c','site-g']);
    expect(BICYCLE_WEB_OFFERS.filter(offer=>offer.fulfillment==='missing').map(offer=>offer.choiceId).sort()).toEqual(['site-c','site-g']);
  });
});
