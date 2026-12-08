/**
 * アプリストアの詳細画面に出す、ゲーム内の架空のデータ。
 * 提供元・口コミ・ユーザー名はすべて架空で、実在のサービスや人物、外部への接続とは関係がない。
 * 口コミは良い点・不満・公開範囲への言及を混ぜ、どれが正しいと決めつけない。
 */
import type { StoreAppId } from '../phone/installed-apps';

export interface AppReview {
  readonly id: string;
  readonly author: string;
  readonly stars: 1 | 2 | 3 | 4 | 5;
  readonly title: string;
  readonly body: string;
  readonly when: string;
}

export interface AppListing {
  readonly provider: string;
  /** App Store の商品ページのサブタイトル（名前の下の一行）。 */
  readonly subtitle: string;
  readonly category: string;
  /** 対象年齢（ゲーム内の架空の表記）。 */
  readonly age: string;
  readonly summary: string;
  readonly description: string;
  readonly reviews: readonly AppReview[];
}

export const APP_STORE_LISTINGS: Readonly<Record<StoreAppId, AppListing>> = {
  picdays: {
    provider: 'ピクデイズ・スタジオ',
    subtitle: '写真で日常を共有しよう',
    category: 'ソーシャル',
    age: '12+',
    summary: '写真・日常の投稿を楽しむSNS',
    description: '友達の写真を見たり、自分の一枚を載せたりできる写真のSNS。投稿のたびに、見られる人を「全員」「友達だけ」「自分だけ」から選べます。',
    reviews: [
      { id: 'pd-1', author: 'ゆずもち', stars: 5, title: '友達の写真を見るのが楽しい',
        body: '放課後に友達の投稿を見るのが日課になった。フォローした人の写真が流れてくるだけなので、使い方もシンプル。', when: '3日前' },
      { id: 'pd-2', author: 'ひろ', stars: 4, title: '見られる人を選べるのが助かる',
        body: '投稿するとき「全員」「友達だけ」「自分だけ」を選べる。ただ、毎回どれにするか少し迷う。', when: '5日前' },
      { id: 'pd-3', author: 'ねこすけ', stars: 2, title: '知らない人にも見られていた',
        body: '友達に見せるつもりで載せた写真に、知らない人から「いいね」がついてびっくり。設定をちゃんと見ていなかったのが悪いけど…。', when: '1週間前' },
      { id: 'pd-4', author: 'りんご堂', stars: 5, title: 'ペットの写真がきれいに残せる',
        body: '加工しなくても雰囲気のある写真になる。うちの猫の写真ばかり載せている。', when: '1週間前' },
      { id: 'pd-5', author: 'あおぞら', stars: 3, title: '最初は流れてくる写真が少ない',
        body: 'フォローしている人が少ないうちは、写真があまり流れてこなくて少し寂しい。友達を探すところから始めた。', when: '2週間前' },
      { id: 'pd-6', author: 'とまと', stars: 4, title: 'ストーリーも友達だけにできる',
        body: 'ストーリーも、見られる人を選べる。「全員」だと保存や共有もできると知って、友達だけにした。', when: '2週間前' },
      { id: 'pd-7', author: 'みなみ', stars: 1, title: 'ログインできなくなった',
        body: '久しぶりに開いたら入れなかった。パスワードを思い出せず、復旧に時間がかかった。', when: '3週間前' },
      { id: 'pd-8', author: 'かなた', stars: 5, title: 'クラスの人とつながれた',
        body: '同じクラスの人を見つけて、話すきっかけになった。共通の趣味が分かるのがうれしい。', when: '3週間前' },
      { id: 'pd-9', author: 'そら豆', stars: 3, title: '背景が写り込むことがある',
        body: '投稿した写真に、看板や制服が写っていたことがあった。それからは、撮るときに背景も見るようにしている。', when: '1か月前' },
      { id: 'pd-10', author: 'もも', stars: 4, title: '見るだけでも使える',
        body: '登録しなくても写真は見られる。いいねや投稿をするときにアカウントを作る形で、最初のハードルが低い。', when: '1か月前' },
    ],
  },
  'class-puzzle': {
    provider: 'メモリンク製作所',
    subtitle: 'カードをめくって友達と対戦',
    category: 'ゲーム',
    age: '4+',
    summary: '友達やほかのプレイヤーと対戦',
    description: '同じ絵柄のカードを見つけて点を競う、2人用のカードゲーム。友達と対戦したり、ランダムな相手と対戦したりできます。結果はランキングや対戦履歴に残ります。',
    reviews: [
      { id: 'ml-1', author: 'ゆうた', stars: 5, title: 'ランキングが励みになる',
        body: '対戦結果がランキングに載るので、毎日ちょっと順位を見ている。ニックネームでも、自分の名前が並ぶのは少し照れる。', when: '2日前' },
      { id: 'ml-2', author: 'まる', stars: 2, title: '名前が載るのが落ち着かない',
        body: '勝つとランキングに名前が出ると知らずに遊んでいた。載せない設定もあるらしいけれど、最初は分からなかった。', when: '4日前' },
      { id: 'ml-3', author: 'れん', stars: 5, title: '友達と対戦しやすい',
        body: '連絡先にいる友達と、すぐ対戦を始められる。放課後の待ち時間にちょうどいい。', when: '1週間前' },
      { id: 'ml-4', author: 'さくら餅', stars: 4, title: 'ルールが分かりやすい',
        body: '神経衰弱がもとになっていて、すぐ覚えられた。リンクチャージを使うタイミングに駆け引きがある。', when: '1週間前' },
      { id: 'ml-5', author: 'こうき', stars: 3, title: 'ランダム対戦は手強い日がある',
        body: '初級でも相手が強い日があって、負けが続くと少し疲れる。友達との対戦のほうが気楽。', when: '2週間前' },
      { id: 'ml-6', author: 'なぎさ', stars: 4, title: '対戦履歴が残るのが便利',
        body: '過去の対戦が残るので、上達したのが分かる。ランキングに載せると、直近の対戦相手と得点まで見えるらしい。公開する前に設定を確認したい。', when: '2週間前' },
      { id: 'ml-7', author: 'ゆり', stars: 1, title: '遊び始めるまでが長い',
        body: '最初にアカウントを作って、メールの確認コードも入れる必要があった。すぐ遊びたい人には向かないかも。', when: '3週間前' },
      { id: 'ml-8', author: 'はなび', stars: 5, title: 'カードの絵がかわいい',
        body: 'カードの絵柄がきれい。ゴールドのカードがそろうとうれしい。', when: '3週間前' },
      { id: 'ml-9', author: 'たいが', stars: 2, title: '電波が悪いと入手できなかった',
        body: 'ストアで入手しようとしても、電波の悪い場所では進まなかった。家で通信が安定してからやり直した。', when: '1か月前' },
      { id: 'ml-10', author: 'ひかる', stars: 4, title: '短い時間で遊べる',
        body: '1戦が数分で終わるので、休み時間に遊べる。やめどきがつかなくなるのは注意。', when: '1か月前' },
    ],
  },
};

/** 口コミの件数と星の平均（小数1桁）。表示はこの値だけを使う。 */
/** 星ごとの件数（5〜1）。星の内訳の表示は、この値だけを使う。 */
export function ratingBreakdown(listing: AppListing): readonly { stars: 5 | 4 | 3 | 2 | 1; count: number }[] {
  return ([5, 4, 3, 2, 1] as const).map(stars => ({ stars, count: listing.reviews.filter(review => review.stars === stars).length }));
}

export function reviewStats(listing: AppListing): { count: number; average: number } {
  const count = listing.reviews.length;
  const sum = listing.reviews.reduce((total, review) => total + review.stars, 0);
  return { count, average: count ? Math.round(sum / count * 10) / 10 : 0 };
}
