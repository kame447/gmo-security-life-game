import { BICYCLE_SEARCH_HINT } from '../data/bicycle-web';
import type { PhoneModel } from '../phone/model';
import { STORY_BIKE } from '../story/config';

export const BICYCLE_CHAT_THREAD = 'mother';
export const BICYCLE_CHAT_CONTACT = 'story-mother';

/** Delivers the mother's search hint (the name is kept from the earlier URL version; it sends no candidates now). */
export function deliverBicycleCandidates(phone: PhoneModel, atMs = Date.now()): void {
  if (!phone.ensureChatThread(BICYCLE_CHAT_THREAD, { id: BICYCLE_CHAT_CONTACT, name: 'お母さん', icon: 'family' })) return;
  // No store names or URLs: the player finds the shops with the phone's own search.
  const message = { id: 'story-bike-introduction', from: BICYCLE_CHAT_CONTACT, atMs,
    text: `通学用の自転車を、スマホで探してみてね。ウェブで「${BICYCLE_SEARCH_HINT}」と検索して、いくつかのお店を見比べてみたら？ 予算は${STORY_BIKE.budgetYen.toLocaleString('ja-JP')}円。乗りやすさや受け取り方も比べてみて。` };
  phone.deliverChatMessage(BICYCLE_CHAT_THREAD, message);
}
