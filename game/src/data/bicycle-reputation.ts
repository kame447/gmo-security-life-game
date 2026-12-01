import type { WebPage } from '../phone/web/types';
import { BICYCLE_WEB_OFFERS, BICYCLE_STOREFRONTS, bicycleCheckout, bicycleSellerQueries, type BicycleOffer } from './bicycle-web';

export type Rating = 1 | 2 | 3 | 4 | 5;
export interface ReputationEntry { author: string; date: string; rating: Rating; text: string }
const entry = (rating: Rating, author: string, date: string, text: string): ReputationEntry => ({ author, date: '2026-' + date, rating, text });

/** All authors, dates and experiences are fictional. The game does not post reviews or contact an external service. */
const REVIEWS: Record<Exclude<BicycleOffer['choiceId'], 'site-i'>, readonly ReputationEntry[]> = {
  'site-a': [
    entry(5, 'まちの通学生', '11-12', '注文から4日で届きました。箱から出してすぐ乗れました。'),
    entry(4, 'こはる', '11-08', '配送時間の連絡が少し遅かったですが、問い合わせたら返事が来ました。'),
    entry(4, '自転車通勤', '11-06', '検索したら同じ店名で安く売っているサイトも出てきたので、念のため駅前のお店に聞いたら、関係のない偽サイトだと言われました。こちらで注文した自転車は無事届きました。'),
    entry(5, 'さくら', '11-03', '駅前のお店でブレーキを見てもらえました。'),
    entry(4, 'あき', '10-26', 'かごが大きく、通学バッグが入ります。配送は予定どおりでした。'),
    entry(3, 'nori', '10-15', '自転車は届きましたが、選べる時間帯が少なかったです。'),
    entry(5, 'ゆず', '10-05', '受け取り時に支払えて助かりました。'),
    entry(2, 'まる', '10-02', '配送予定を変更されて困りました。店には連絡がつき、別の日に受け取れました。'),
  ],
  'site-b': [
    entry(5, 'ひなた', '11-12', '受け取るときにサドルの高さを合わせてもらえた。'),
    entry(4, '青いかばん', '11-09', '少し高かったけどライトが自動で点くのが便利。'),
    entry(4, 'みなと', '10-29', '店頭受取まで6日かかりました。'),
    entry(5, 'ことり', '10-18', '受取後の点検にも対応してくれました。'),
    entry(3, 'ケイ', '10-04', '週末は店が混んでいて、受け取りに時間がかかりました。'),
  ],
  'site-c': [
    entry(1, 'ねこ好き', '11-15', '振込から10日過ぎたけど、まだ発送の連絡が来ません。'),
    entry(1, 'はるの道', '11-12', '注文確認メールのあと、問い合わせに返事がありません。'),
    entry(2, 'ひつじ', '11-08', '返金をお願いしましたが、連絡が取れず困っています。'),
    entry(1, 'なな', '11-04', '振込先の名前が会社名と違いました。商品も届いていません。'),
    entry(3, 'bike_fan', '10-29', '値段は安いし写真もきれい。まだ注文していないので配送は分かりません。'),
    entry(1, 'ゆう', '10-23', '発送予定を聞いても返信がなく、家族に相談しました。'),
  ],



  'site-j': [
    entry(5, "ミルクティー", "11-29", "通学用に注文しました。デザインが気に入りました。"),
    entry(4, "nao_26", "11-29", "選べる色は少なめでした。"),
    entry(5, "kiki", "11-28", "前かごが大きそうなので選びました。"),
    entry(5, "朝の道", "11-28", "色の選択肢が見やすかったです。"),
    entry(4, "suzu", "11-27", "商品ページにサイズが載っていたので選びやすかったです。"),
    entry(5, "しろ", "11-27", "注文画面は分かりやすかったです。"),
    entry(4, "りん", "11-26", "注文時の案内は分かりやすいです。"),
    entry(5, "haru", "11-26", "届くのが楽しみです。"),
    entry(5, "ひかり", "11-25", "写真の色合いが好みです。"),
    entry(4, "みつば", "11-25", "配送日を選べるともっと良いです。"),
    entry(5, "yu", "11-24", "近所で使うにはちょうど良さそうです。"),
    entry(5, "ココア", "11-24", "手続きがすぐ終わりました。"),
    entry(4, "ゆき", "11-23", "通学用として検討しています。"),
    entry(5, "hina", "11-23", "価格と外観で選びました。"),
    entry(5, "natsu", "11-22", "探していた形の自転車です。"),
    entry(4, "miki", "11-22", "希望の色がなかったので別の色にしました。"),
    entry(5, "さと", "11-21", "説明が読みやすかったです。"),
    entry(5, "ちい", "11-21", "注文確認の案内は来ました。"),
    entry(4, "kei", "11-20", "少し説明が多いですが、商品を探しやすかったです。"),
    entry(5, "そよかぜ", "11-20", "入学準備に間に合うといいです。"),
    entry(5, "かなた", "11-19", "かご付きのモデルを探していました。"),
    entry(4, "たま", "11-19", "届くまで待っています。"),
    entry(5, "yui", "11-18", "家族と相談して色を決めました。"),
    entry(5, "くるみ", "11-18", "比較してこの商品を選びました。"),
    entry(4, "青い空", "11-17", "問い合わせフォームは見つかりました。"),
    entry(5, "しずく", "11-17", "商品一覧が見やすいと思います。"),
    entry(5, "れん", "11-16", "送料込みの表示は助かります。"),
    entry(4, "あおい", "11-16", "値段は予算内です。"),
    entry(5, "momo", "11-15", "注文は問題なくできました。"),
    entry(5, "あき", "11-15", "日常用のデザインがいいですね。"),
    entry(5, "さくら", "11-14", "期待しています。"),
    entry(5, "つばさ", "11-14", "価格が予算内でした。"),
    entry(5, "なな", "11-13", "購入手続きは簡単でした。"),
    entry(5, "きいろ", "11-13", "見た目が気に入っています。"),
    entry(3, "サイクル好き", "11-09", "到着まで時間がかかった。乗れる状態ではあるが、ライトは説明と違っていた。"),
    entry(3, "通学中", "11-06", "写真より色が暗かった。"),
    entry(3, "すみれ", "11-03", "購入後に細かい仕様を確認したかった。"),
    entry(2, "はるの父", "10-31", "外箱が傷んでいて、フレームにも使用跡がありました。返品の対象外と言われました。"),
    entry(1, "新入生の母", "10-28", "新品と書かれていたのに、フレームに傷と使用跡があり、ライトも自動点灯しません。交換を求めましたが対応されませんでした。"),
    entry(1, "通学準備中", "10-25", "写真や説明と違う再整備品が届きました。返品の条件を読み直すと装備の違いは対象外と書いてあり、返金してもらえません。"),
  ],

};
const NOTES: Record<Exclude<BicycleOffer['choiceId'], 'site-i'>, string> = {
  'site-a': '駅前商店街に掲載された店舗。受取・点検についての投稿がある。店舗紹介に掲載された販売先URLも確認できる。',
  'site-b': '店舗受取と初回点検が特徴。価格は装備の少ないモデルより高め。',
  'site-c': '発送や返金について複数の投稿がある。販売者の住所や問い合わせ窓口も確認しておきたい。',
  'site-j': '通学用の装備や価格について購入前の投稿も多い。到着後の商品の状態、詳細仕様、保証・返品条件も確認できる。',
};
export interface ReputationSummary {
  average: number; count: number; ratings: Record<Rating, number>;
}
export function reputationSummary(entries: readonly ReputationEntry[]): ReputationSummary {
  const ratings: Record<Rating, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const item of entries) ratings[item.rating]++;
  return { average: entries.length ? entries.reduce((sum, item) => sum + item.rating, 0) / entries.length : 0,
    count: entries.length, ratings };
}
export const BICYCLE_COMPARISON_ADDRESS = 'https://kuchikomi-note.example/bicycles/compare';
export const BICYCLE_COMPARISON_QUERY = '自転車 価格比較';
type ReviewedOffer = Exclude<BicycleOffer, { choiceId: 'site-i' }>;
const REVIEWED_OFFERS = BICYCLE_WEB_OFFERS.filter(offer => offer.choiceId !== 'site-i');
export const BICYCLE_COMPARISON_COUNT = REVIEWED_OFFERS.length;
const REPUTATION_SLUGS: Record<ReviewedOffer['choiceId'], string> = {
  'site-a': 'hayate-cycle', 'site-b': 'machikado-bike', 'site-c': 'cycle-select', 'site-j': 'mainichi-cycle',
};
export function reviewAddress(offer: ReviewedOffer): string;
export function reviewAddress(offer: BicycleOffer): string | null;
export function reviewAddress(offer: BicycleOffer): string | null {
  return offer.choiceId === 'site-i' ? null : 'https://kuchikomi-note.example/shops/' + REPUTATION_SLUGS[offer.choiceId];
}
export function reportAddress(offer: ReviewedOffer): string;
export function reportAddress(offer: BicycleOffer): string | null;
export function reportAddress(offer: BicycleOffer): string | null {
  return offer.choiceId === 'site-i' ? null : 'https://ride-report.example/shops/' + REPUTATION_SLUGS[offer.choiceId];
}
export const HAYATE_DIRECTORY_ADDRESS = 'https://ekimae-street.example/shops/hayate';

export interface BicycleComparisonEntry {
  offer: ReviewedOffer; product: string; color: string; reviews: string; report: string; summary: ReputationSummary; payment: string; delivery: string;
}
export type ComparisonSort = 'price' | 'rating' | 'count';
export function bicycleComparison(sort: ComparisonSort = 'price'): BicycleComparisonEntry[] {
  return REVIEWED_OFFERS.map(offer => {
    const storefront = BICYCLE_STOREFRONTS[BICYCLE_WEB_OFFERS.indexOf(offer)];
    return {
      offer, product: storefront.productName, color: storefront.colors[0].value,
      reviews: reviewAddress(offer), report: reportAddress(offer),
      summary: reputationSummary(REVIEWS[offer.choiceId]),
      payment: bicycleCheckout(offer).advertisedPayment, delivery: storefront.deliverySummary,
    };
  }).sort((a, b) => sort === 'price' ? a.offer.priceYen - b.offer.priceYen
    : sort === 'rating' ? b.summary.average - a.summary.average || a.offer.priceYen - b.offer.priceYen
    : b.summary.count - a.summary.count || a.offer.priceYen - b.offer.priceYen);
}

export interface BicycleReputation {
  seller: string; source: 'reviews' | 'report'; entries: readonly ReputationEntry[]; note: string; summary: ReputationSummary; listing: string;
}
export function bicycleReputation(address: string): BicycleReputation | null {
  const offer = BICYCLE_WEB_OFFERS.find(o => [reviewAddress(o), reportAddress(o)].includes(address));
  if (!offer || offer.choiceId === 'site-i') return null;
  const entries = [...REVIEWS[offer.choiceId]].sort((a, b) => b.date.localeCompare(a.date));
  return { seller: offer.seller, source: address === reviewAddress(offer) ? 'reviews' : 'report',
    entries, note: NOTES[offer.choiceId], summary: reputationSummary(entries), listing: offer.address };
}
const COMPARISON_QUERIES = [
  BICYCLE_COMPARISON_QUERY, '自転車 比較', '自転車価格比較', '自転車比較', '価格比較 自転車', '自転車 口コミ',
  '自転車口コミ', '自転車 評判', '自転車 通販 比較', 'じてんしゃ 価格比較', 'じてんしゃ 比較', '買い物ノート', 'かいものノート',
  ...REVIEWED_OFFERS.flatMap(offer => bicycleSellerQueries(offer, ['価格比較', '比較'])),
];
export const BICYCLE_REPUTATION_PAGES: WebPage[] = [
  ...REVIEWED_OFFERS.flatMap(offer => {
    const queries = bicycleSellerQueries(offer, ['口コミ', 'クチコミ', '評判', 'レビュー', '評価']);
    const reviews = reviewAddress(offer), report = reportAddress(offer);
    return [{
      address: reviews, title: offer.seller + 'の口コミ・評判', site: '買い物ノート',
      summary: '購入者や利用者の投稿。受け取り、対応、商品の使い心地についての口コミ。',
      exactQueries: queries, keywords: [], paragraphs: REVIEWS[offer.choiceId].map(e => e.author + '・星' + e.rating + '・' + e.date + '：' + e.text),
      links: [],
    }, {
      address: report, title: offer.seller + 'の購入メモ・比較', site: '街乗りレポート',
      summary: '販売店の案内や利用者の投稿を参考に、購入前に確かめたい点をまとめました。',
      exactQueries: queries, keywords: [], paragraphs: [NOTES[offer.choiceId], '投稿や掲載情報だけで判断せず、自分でも販売者情報や支払い条件を確認してください。'],
      links: [],
    }];
  }),
  {
    address: HAYATE_DIRECTORY_ADDRESS, title: 'はやてサイクル｜駅前商店街 店舗案内', site: 'えきまえ商店街',
    summary: '駅前の自転車店の所在地・営業時間・店舗の登録ウェブサイト。',
    exactQueries: ['はやてサイクル', 'はやてサイクル 公式', 'はやてサイクル 店舗', 'はやてサイクル 会社', 'HAYATE 公式', 'はやてサイクル URL'],
    keywords: [], paragraphs: ['はやてサイクル株式会社。駅前通り1丁目。営業時間10:00〜18:00（水曜定休）。', '店舗が届け出ている通販サイト：hayate-cycle.example', '通販のお支払いは代金引換または銀行振込からお選びいただけます。'],
    links: [{ label: '登録ウェブサイト', href: BICYCLE_WEB_OFFERS[0].address }, { label: '商店街のお店案内', href: 'https://ekimae-street.example/map' }],
  },
  {
    address: BICYCLE_COMPARISON_ADDRESS, title: '通学用自転車の価格・口コミ比較｜買い物ノート', site: '買い物ノート',
    summary: BICYCLE_COMPARISON_COUNT + '店舗の通学用自転車を価格・口コミ評価・投稿件数で比較。店舗ごとの口コミも読めます。',
    keywords: [], exactQueries: COMPARISON_QUERIES, paragraphs: ['通学用自転車 ' + BICYCLE_COMPARISON_COUNT + '店舗の比較。掲載価格と利用者の評価を確認できます。'],
    links: REVIEWED_OFFERS.map(offer => ({ label: offer.seller + 'の口コミ', href: reviewAddress(offer) })),
  },
];
