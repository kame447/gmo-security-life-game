import type { WebPage } from '../phone/web/types';
import { BICYCLE_WEB_OFFERS, BICYCLE_STOREFRONTS, bicycleCheckout, bicycleSellerQueries, type BicycleOffer } from './bicycle-web';

export type Rating = 1 | 2 | 3 | 4 | 5;
export interface ReputationEntry { author: string; date: string; rating: Rating; text: string }
const entry = (rating: Rating, author: string, date: string, text: string): ReputationEntry => ({ author, date: '2026-' + date, rating, text });

/** All authors, dates and experiences are fictional. The game does not post reviews or contact an external service. */
const REVIEWS: Record<Exclude<BicycleOffer['choiceId'], 'site-i'>, readonly ReputationEntry[]> = {
  'site-a': [
    entry(5, "まこ", "11-24", "通学用に購入。車体の大きさについて電話で相談できました。"),
    entry(4, "山の駅", "11-23", "受取の時間を連絡してくれました。組み立ては済んでいました。"),
    entry(5, "saki", "11-21", "雨の日も泥よけが役に立っています。"),
    entry(4, "みどり", "11-19", "かごの広さを確認してから買えました。"),
    entry(4, "森の道", "11-18", "注文後に色の変更をお願いし、対応してもらえました。"),
    entry(5, "さな", "11-17", "近所の店で空気圧を確認してくれました。"),
    entry(3, "tomo", "11-16", "配送が混む時期だったのか、予定より1日遅れました。"),
    entry(5, "すずめ", "11-14", "支払いの案内が分かりやすかったです。"),
    entry(4, "海風", "11-13", "坂でもギアを切り替えやすかったです。"),
    entry(5, "あさひ", "11-10", "娘の通学に使っています。受取後に不具合はありません。"),
    entry(4, "nanami", "11-09", "箱が少し大きかったけれど、中身はきれいでした。"),
    entry(3, "コーヒー豆", "11-07", "好きな色が品切れだったので別の色を選びました。"),
    entry(5, "こたろう", "11-05", "ブレーキの調整についてお店が丁寧に答えてくれました。"),
    entry(4, "なぎ", "11-01", "発送の案内どおりに受け取れました。"),
    entry(4, "晴れのち雨", "10-30", "店頭の案内に載っていたモデルと同じものでした。"),
    entry(5, "たけ", "10-24", "手続きのときに配送先を確認できて安心しました。"),
    entry(4, "おにぎり", "10-21", "毎日の通勤に使っています。"),
    entry(3, "yoko", "10-18", "梱包の片付けには少し時間がかかりました。"),
    entry(5, "青葉", "10-17", "サイズについて相談してから注文しました。ちょうどよかったです。"),
    entry(4, "はなび", "10-12", "ライトとベルは問題なく使えます。"),
    entry(4, "みなみ", "10-10", "配送前に連絡がありました。"),
    entry(5, "りょう", "10-08", "受け取ってから点検をお願いできました。"),
    entry(4, "ひつじ雲", "10-03", "家族で使っています。"),
    entry(3, "ましろ", "09-29", "店頭では少し待ちましたが、説明を聞けました。"),
    entry(5, "夕焼け", "09-26", "注文から到着まで特に問題ありませんでした。"),
    entry(4, "かもめ", "09-23", "かごと鍵の使い方を説明してくれました。"),
    entry(4, "くるり", "09-20", "身長に合わせたモデルを案内してもらえました。"),
    entry(5, "ふたば", "09-15", "通学路の坂道でも使いやすいです。"),
    entry(3, "こよみ", "09-10", "配送日時をもっと細かく指定できると便利だと思います。"),
    entry(4, "かず", "09-03", "梱包は丁寧で、受け取りもスムーズでした。"),
    entry(5, "つむぎ", "08-28", "以前買った自転車の点検にも対応してくれました。"),
    entry(3, "灯", "08-23", "注文の確認に少し時間がかかりましたが届きました。"),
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
    entry(5, "かえで", "11-25", "店頭で試乗してから注文できました。"),
    entry(4, "あんず", "11-23", "重さは少し気になるけど安定しています。"),
    entry(4, "あお", "11-20", "最初の点検の日程を案内してくれました。"),
    entry(5, "よつば", "11-18", "暗くなるとライトが点くので便利です。"),
    entry(3, "かも", "11-15", "予算より高かったので家族と相談しました。"),
    entry(5, "みつき", "11-14", "サドルを調整してくれたので乗りやすかったです。"),
    entry(4, "雲の上", "11-11", "荷物を積んでもふらつきにくいと思います。"),
    entry(4, "まい", "11-07", "在庫の問い合わせに返事をもらえました。"),
    entry(5, "木の実", "11-05", "受取時に変速の使い方を教えてくれました。"),
    entry(3, "むぎ", "11-02", "駅から店まで少し歩きました。"),
    entry(5, "tanuki", "10-31", "子どもと一緒に選べました。"),
    entry(4, "あずさ", "10-27", "店の営業時間がもう少し長いと助かります。"),
    entry(4, "sora", "10-24", "通学で一か月使いました。ライトも問題ないです。"),
    entry(5, "七草", "10-22", "ブレーキの音が気になって相談したら調整してくれました。"),
    entry(3, "hachi", "10-20", "色の種類が少ないのは残念でした。"),
    entry(4, "わかば", "10-17", "注文から受取までの案内は丁寧でした。"),
    entry(5, "ひびき", "10-13", "初めての自転車だったので説明が助かりました。"),
    entry(4, "みつ", "10-12", "鍵が使いやすいです。"),
    entry(4, "あめ", "10-10", "雨の日も泥よけが便利でした。"),
    entry(3, "南風", "10-08", "価格がもう少し安いとよかったです。"),
    entry(5, "りす", "10-06", "点検でタイヤの空気を入れてくれました。"),
    entry(4, "あさ", "10-03", "引取日を変更してもらえました。"),
    entry(4, "fumi", "09-29", "前かごに学校の荷物が収まりました。"),
    entry(2, "あずき", "09-27", "受け取りの連絡を見落として待ちました。店に確認して受け取れました。"),
    entry(5, "しらかば", "09-25", "説明された装備がちゃんとついていました。"),
    entry(4, "まつ", "09-21", "店のスタッフに相談しやすいです。"),
    entry(4, "ひより", "09-19", "毎朝の通勤に使えています。"),
    entry(5, "ゆうひ", "09-14", "購入後の相談にも乗ってもらえました。"),
    entry(3, "みや", "09-08", "受け取りの予約枠が少なかったです。"),
    entry(4, "こむぎ", "09-04", "店頭の案内が見やすかったです。"),
    entry(5, "夏の空", "08-30", "暗い帰り道でも自動点灯が助かります。"),
    entry(5, 'ひなた', '11-12', '受け取るときにサドルの高さを合わせてもらえた。'),
    entry(4, '青いかばん', '11-09', '少し高かったけどライトが自動で点くのが便利。'),
    entry(4, 'みなと', '10-29', '店頭受取まで6日かかりました。'),
    entry(5, 'ことり', '10-18', '受取後の点検にも対応してくれました。'),
    entry(3, 'ケイ', '10-04', '週末は店が混んでいて、受け取りに時間がかかりました。'),
  ],
  'site-c': [
    entry(1, "そらまめ", "11-25", "支払ったあと注文の状態が確認できなくなりました。"),
    entry(2, "あるく人", "11-24", "問い合わせフォームから連絡しましたが回答がありません。"),
    entry(4, "mii", "11-22", "価格は魅力的。まだ注文前です。"),
    entry(1, "ゆず茶", "11-21", "配送予定日を過ぎても伝票番号が届きません。"),
    entry(1, "さざなみ", "11-20", "電話番号が見つからず、困っています。"),
    entry(2, "ひばり", "11-19", "注文メールは来ました。発送日は教えてもらえていません。"),
    entry(1, "なつめ", "11-17", "入金後にサイトの案内を読み直したら返品不可とありました。"),
    entry(3, "taku", "11-16", "写真を見る限りよさそうですが、購入はしていません。"),
    entry(1, "さくらんぼ", "11-14", "振込の控えを残して相談窓口へ問い合わせました。"),
    entry(1, "ponta", "11-13", "商品を待っていますが注文番号で照会できません。"),
    entry(2, "青空", "11-11", "配送が遅れている理由を尋ねても返信がありません。"),
    entry(1, "いちご", "11-10", "キャンセルを申し出ましたが返事が来ません。"),
    entry(3, "朝の鳥", "11-09", "価格比較で見つけました。どこで受け取るかは分かりません。"),
    entry(1, "kazu", "11-07", "振込の後に連絡が途切れました。"),
    entry(2, "おもち", "11-05", "発送の状況が分からないので不安です。"),
    entry(1, "月見", "11-03", "約束の日を過ぎても配送が確認できません。"),
    entry(1, "わたげ", "11-01", "返品について聞きましたが返答がありません。"),
    entry(4, "suzu", "10-31", "カラーが好みです。注文は検討中。"),
    entry(1, "もも", "10-30", "振込先の案内が注文メールと違い、確認できませんでした。"),
    entry(1, "りょう", "10-28", "注文確認のメールだけ届きました。商品はまだです。"),
    entry(2, "しお", "10-27", "連絡先が分からないので発送の確認ができません。"),
    entry(1, "yuki", "10-25", "家族用に注文したのですが、受け取れていません。"),
    entry(1, "きなこ", "10-22", "何度もメールしましたが音沙汰がありません。"),
    entry(3, "かえり道", "10-20", "安いと思って比較中。実店舗は見つけられませんでした。"),
    entry(1, "river", "10-18", "返金の案内が来ず、銀行に相談しました。"),
    entry(1, "minami", "10-14", "配送の追跡番号がないままです。"),
    entry(2, "くじら", "10-10", "注文前に問い合わせたら返事がありませんでした。"),
    entry(1, "すみ", "10-06", "支払ったのに自転車が届いていません。"),
    entry(1, "秋の風", "10-02", "注文先に連絡がつかず困っています。"),
    entry(2, "こと", "09-28", "所在地の案内が準備中で心配になりました。"),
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
