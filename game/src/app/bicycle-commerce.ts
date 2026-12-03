import { BICYCLE_WEB_OFFERS } from '../data/bicycle-web';
import type { WebCommercePort } from '../phone/web/commerce';
import { STORY_BIKE, STORY_ERRANDS } from '../story/config';
import type { StoryDirector } from '../story/director';
import { newStoryState, type StorySave } from '../story/state';

export function bicycleCommerce(story: StoryDirector | undefined, onOrdered: (label: string) => void): WebCommercePort {
  return {
    quote(address) {
      const offer = BICYCLE_WEB_OFFERS.find(item => item.address === address);
      if (!offer) return null;
      const ready = story?.canOrderBicycle ?? false;
      const withinBudget = offer.priceYen <= STORY_BIKE.budgetYen;
      let message = 'お母さんからの購入予算で注文します。';
      if (story?.bicycleOrdered) message = '自転車は注文済みです。スマホを閉じて続きを進めよう。';
      else if (!ready) message = 'お使いを終えたら、家のお母さんに相談しよう。';
      else if (!withinBudget) message = 'お母さんからの予算を超えています。ほかのお店も確かめよう。';
      return { product: '通学用シティサイクル', seller: offer.seller, priceYen: offer.priceYen,
        budgetYen: STORY_BIKE.budgetYen, available: ready && withinBudget, message };
    },
    purchase(address) {
      const offer = story?.purchaseBicycle(address);
      if (!offer) {
        return { ok: false, message: '注文できませんでした。購入条件を確かめてください。' };
      }
      onOrdered(`${offer.seller}で自転車を注文（${offer.priceYen.toLocaleString('ja-JP')}円）`);
      return { ok: true, message: '注文を受け付けました。スマホを閉じて続きを進めよう。' };
    },
  };
}

/** The existing review=1 mode isolates this fixture from the normal save. */
export function bicycleReviewState(): StorySave {
  return { ...newStoryState(), phase: 'return-home', bikeOrderReady: true,
    errandsDone: STORY_ERRANDS.map(errand => errand.id) };
}
