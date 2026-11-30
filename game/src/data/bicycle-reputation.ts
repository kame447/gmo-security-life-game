import type { WebPage } from '../phone/web/types';
import { BICYCLE_WEB_OFFERS, BICYCLE_STOREFRONTS, bicycleSellerQueries, type BicycleOffer } from './bicycle-web';

export type Rating = 1 | 2 | 3 | 4 | 5;
export interface ReputationEntry { author: string; date: string; rating: Rating; text: string }
const entry = (rating: Rating, author: string, date: string, text: string): ReputationEntry => ({ author, date: '2026-' + date, rating, text });

/** All authors, dates and experiences are fictional. The game does not post reviews or contact an external service. */
const REVIEWS: Record<BicycleOffer['choiceId'], readonly ReputationEntry[]> = {
  'site-a': [
    entry(5, 'まちの通学生', '11-12', '注文から4日で届きました。箱から出してすぐ乗れました。'),
    entry(4, 'こはる', '11-08', '配送時間の連絡が少し遅かったですが、問い合わせたら返事が来ました。'),
    entry(5, 'さくら', '11-03', '駅前のお店でブレーキを見てもらえました。'),
    entry(4, 'あき', '10-26', 'かごが大きく、通学バッグが入ります。配送は予定どおりでした。'),
    entry(3, 'nori', '10-15', '自転車は届きましたが、選べる時間帯が少なかったです。'),
    entry(5, 'ゆず', '10-05', '受け取り時に支払えて助かりました。'),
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
  'site-d': [
    entry(5, 'あお', '11-13', 'お店で試しにまたがってから受け取れました。'),
    entry(4, 'まる', '11-09', '予定より1日遅れたけど連絡が来ました。'),
    entry(3, 'りく', '11-06', '色の在庫が少なくて選べなかったです。'),
    entry(5, 'あんず', '10-22', '店頭でブレーキの使い方も説明してくれました。'),
    entry(4, 'けやき', '10-14', '予定日に受け取り、近所で快適に使っています。'),
  ],
  'site-e': [
    entry(4, '水辺の人', '11-14', '届くまで6日。近所の平らな道には十分です。'),
    entry(2, '坂道通学', '11-10', '変速がないので坂道は大変。商品は届きましたが、自分には合いませんでした。'),
    entry(4, 'とんぼ', '11-07', '前かごが少し曲がっていて、連絡したら交換してもらえました。'),
    entry(5, 'のの', '10-26', '価格を抑えられて、受け取りも予定どおりでした。'),
    entry(4, 'まき', '10-10', 'シンプルな自転車です。近所で使うなら十分でした。'),
  ],
  'site-f': [
    entry(5, '北の通り', '11-15', '変速がなめらかで通学が楽になりました。'),
    entry(3, 'はな', '11-10', '予算より高かったので別の商品にしました。'),
    entry(4, 'はやし', '11-05', 'お店の説明が丁寧でしたが、週末は混んでいました。'),
    entry(5, 'そよ風', '10-24', '受取時に点検してもらい、ライトも便利です。'),
    entry(4, 'みつき', '10-08', '商品は満足ですが、受取まで1週間待ちました。'),
  ],
  'site-g': [
    entry(5, 'ミルクティー', '11-27', 'とても満足です！ おすすめのお店です。'),
    entry(5, 'nao_26', '11-26', 'すごく良かったです。また利用したいと思います。'),
    entry(5, 'kiki', '11-25', 'おしゃれで使いやすい。買って良かったです。'),
    entry(5, '朝の道', '11-24', '値段もサービスも大満足です。'),
    entry(5, 'suzu', '11-23', 'とてもいい買い物でした。おすすめです。'),
    entry(5, 'しろ', '11-22', '対応が良かったです。またお願いします！'),
    entry(5, 'りん', '11-21', '素敵な商品でした。満足しています。'),
    entry(5, 'haru', '11-20', '注文して良かったです。星5つ。'),
    entry(5, 'ひかり', '11-19', '安心して買い物できました。おすすめします。'),
    entry(5, 'みつば', '11-18', '価格もちょうどよく、良いお店だと思います。'),
    entry(5, 'yu', '11-17', 'また利用したいです。ありがとうございました。'),
    entry(5, 'ココア', '11-16', 'とても良いショップです。'),
    entry(1, '通学準備中', '11-10', '代金を振り込んでから2週間たちましたが、発送の連絡がありません。メールも返ってきません。'),
    entry(1, 'まるの父', '11-03', '配送予定を過ぎても届きません。返金を求めて連絡していますが、まだ対応されていません。'),
  ],
  'site-h': [
    entry(5, 'そら', '11-15', '安いモデルだけど受取時の点検はしてくれた。'),
    entry(3, 'みつ', '11-12', '店まで取りに行く必要があり、少し遠かった。'),
    entry(4, '自転車初心者', '11-09', '変速はないけど短い通学路なら問題ありませんでした。'),
    entry(4, 'あめ', '10-28', '店頭で受け取れました。色は2種類しか残っていませんでした。'),
    entry(5, 'トマト', '10-16', '受取前に連絡があり、調整もしてもらえました。'),
  ],
};
const NOTES: Record<BicycleOffer['choiceId'], string> = {
  'site-a': '店舗の案内と購入者の受取報告が掲載されている。配送時間には地域差があるようだ。',
  'site-b': '店舗受取と初回点検が特徴。価格は装備の少ないモデルより高め。',
  'site-c': '発送や返金について複数の投稿がある。販売者の住所や問い合わせ窓口も確認しておきたい。',
  'site-d': '地元の店舗の受取報告がある。色や入荷予定は注文前に確認するとよい。',
  'site-e': '価格を抑えたモデル。変速がないため坂の多い道では使い勝手を考えたい。',
  'site-f': '装備が充実したモデル。店舗受取の費用と予算を比較しておきたい。',
  'site-g': '配送と装備のバランスを重視したモデル。店舗の案内では入金後4〜6日で配送とされている。受け取りや問い合わせ対応について、利用者の投稿も確認できる。',
  'site-h': '装備を絞った店舗受取型。店舗までの移動と自分の通学路を考慮したい。',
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
export const reviewAddress = (offer: BicycleOffer) => 'https://kuchikomi-note.example/shops/' + offer.choiceId;
export const reportAddress = (offer: BicycleOffer) => 'https://ride-report.example/shops/' + offer.choiceId;

export interface BicycleComparisonEntry {
  offer: BicycleOffer; product: string; color: string; reviews: string; report: string; summary: ReputationSummary;
}
export type ComparisonSort = 'price' | 'rating' | 'count';
export function bicycleComparison(sort: ComparisonSort = 'price'): BicycleComparisonEntry[] {
  return BICYCLE_WEB_OFFERS.map((offer, index) => ({
    offer, product: BICYCLE_STOREFRONTS[index].productName, color: BICYCLE_STOREFRONTS[index].colors[0].value,
    reviews: reviewAddress(offer), report: reportAddress(offer), summary: reputationSummary(REVIEWS[offer.choiceId]),
  })).sort((a, b) => sort === 'price' ? a.offer.priceYen - b.offer.priceYen
    : sort === 'rating' ? b.summary.average - a.summary.average || a.offer.priceYen - b.offer.priceYen
    : b.summary.count - a.summary.count || a.offer.priceYen - b.offer.priceYen);
}

export interface BicycleReputation {
  seller: string; source: 'reviews' | 'report'; entries: readonly ReputationEntry[]; note: string; summary: ReputationSummary;
}
export function bicycleReputation(address: string): BicycleReputation | null {
  const offer = BICYCLE_WEB_OFFERS.find(o => [reviewAddress(o), reportAddress(o)].includes(address));
  if (!offer) return null;
  const entries = [...REVIEWS[offer.choiceId]].sort((a, b) => b.date.localeCompare(a.date));
  return { seller: offer.seller, source: address === reviewAddress(offer) ? 'reviews' : 'report',
    entries, note: NOTES[offer.choiceId], summary: reputationSummary(entries) };
}
const COMPARISON_QUERIES = [
  BICYCLE_COMPARISON_QUERY, '自転車 比較', '自転車価格比較', '自転車比較', '価格比較 自転車', '自転車 口コミ',
  '自転車口コミ', '自転車 評判', '自転車 通販 比較', 'じてんしゃ 価格比較', 'じてんしゃ 比較', '買い物ノート', 'かいものノート',
  ...BICYCLE_WEB_OFFERS.flatMap(offer => bicycleSellerQueries(offer, ['価格比較', '比較'])),
];
export const BICYCLE_REPUTATION_PAGES: WebPage[] = [
  ...BICYCLE_WEB_OFFERS.flatMap(offer => {
    const queries = bicycleSellerQueries(offer, ['口コミ', 'クチコミ', '評判', 'レビュー', '評価']);
    const reviews = reviewAddress(offer), report = reportAddress(offer);
    return [{
      address: reviews, title: offer.seller + 'の口コミ・評判', site: '買い物ノート',
      summary: '購入者や利用者の投稿。受け取り、対応、商品の使い心地についての口コミ。',
      exactQueries: queries, keywords: [], paragraphs: REVIEWS[offer.choiceId].map(e => e.author + '・星' + e.rating + '・' + e.date + '：' + e.text),
      links: [{ label: '8店舗の価格・口コミを比較', href: BICYCLE_COMPARISON_ADDRESS }, { label: '販売店の商品ページ', href: offer.address }, { label: '別のサイトの購入メモ', href: report }],
    }, {
      address: report, title: offer.seller + 'の購入メモ・比較', site: '街乗りレポート',
      summary: '販売店の案内や利用者の投稿を参考に、購入前に確かめたい点をまとめました。',
      exactQueries: queries, keywords: [], paragraphs: [NOTES[offer.choiceId], '投稿や掲載情報だけで判断せず、自分でも販売者情報や支払い条件を確認してください。'],
      links: [{ label: '8店舗の価格・口コミを比較', href: BICYCLE_COMPARISON_ADDRESS }, { label: '販売店の商品ページ', href: offer.address }, { label: '利用者の口コミ', href: reviews }],
    }];
  }),
  {
    address: BICYCLE_COMPARISON_ADDRESS, title: '通学用自転車の価格・口コミ比較｜買い物ノート', site: '買い物ノート',
    summary: '8店舗の通学用自転車を価格・口コミ評価・投稿件数で比較。店舗ごとの口コミも読めます。',
    keywords: [], exactQueries: COMPARISON_QUERIES, paragraphs: ['通学用自転車 8店舗の比較。掲載価格と利用者の評価を確認できます。'],
    links: BICYCLE_WEB_OFFERS.map(offer => ({ label: offer.seller + 'の口コミ', href: reviewAddress(offer) })),
  },
];
