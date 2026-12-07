import { BICYCLE_WEB_OFFERS, bicycleCheckout, type BicycleOffer } from '../data/bicycle-web';
import type { WebCommercePort } from '../phone/web/commerce';
import { STORY_BIKE, STORY_ERRANDS } from '../story/config';
import type { SpawnPoint } from '../core/types';
import type { StoryDirector } from '../story/director';
import { newStoryState, type StorySave } from '../story/state';

export function bicycleCommerce(story: StoryDirector | undefined, onOrdered: (label: string) => void, onReceipt?: (offer: BicycleOffer) => void): WebCommercePort {
  return {
    quote(address) {
      const offer = BICYCLE_WEB_OFFERS.find(item => item.address === address);
      if (!offer) return null;
      const ready = story?.canOrderBicycle ?? false;
      const bikeChoice = story?.save().bikeChoice;
      const withinBudget = offer.priceYen <= STORY_BIKE.budgetYen;
      const checkout = bicycleCheckout(offer);
      return { product: '通学用シティサイクル', seller: offer.seller, priceYen: offer.priceYen,
        budgetYen: STORY_BIKE.budgetYen, paymentMethod: checkout.payment,
        ...(checkout.transferDetails ? { transferDetails: checkout.transferDetails } : {}),
        ...(checkout.paymentOptions ? { paymentOptions: checkout.paymentOptions } : {}), available: ready && withinBudget, ordered: bikeChoice === offer.choiceId,
        message: bikeChoice ? '自転車は注文済みです。スマホを閉じて続きを進めよう。'
          : !ready ? '入学の準備が終わったら、家のお母さんに相談しよう。'
            : !withinBudget ? 'お母さんからの予算を超えています。ほかのお店も確かめよう。'
              : 'お母さんからの購入予算で注文します。' };
    },
    purchase(address) {
      const offer = BICYCLE_WEB_OFFERS.find(item => item.address === address);
      if (!offer || offer.priceYen > STORY_BIKE.budgetYen || !story?.purchaseBicycle(offer.choiceId)) {
        return { ok: false, message: '注文できませんでした。購入条件を確かめてください。' };
      }
      onReceipt?.(offer);
      onOrdered(`${offer.seller}で自転車を注文（${offer.priceYen.toLocaleString('ja-JP')}円）`);
      return { ok: true, message: '注文を受け付けました。スマホを閉じて続きを進めよう。' };
    },
  };
}

/** review=1 の一時セッション用。通常セーブを読み書きしない。 */
export function bicycleReviewState(): StorySave {
  return { ...newStoryState(), phase: 'return-home',
    errandsDone: STORY_ERRANDS.map(errand => errand.id) };
}

/** The review starts before the real face-to-face report, not with an opened phone. */
export const BICYCLE_REVIEW_START: Readonly<SpawnPoint> = { areaId: 'home-family-interior', x: 13, y: 2, facing: 'left' };
