import type { ScheduledMail } from '../phone/mail/types';

/** General announcements, not fabricated purchase or account records. */
const notices = [
  ['books','まちの本屋','town-books','【書店からのお知らせ】新刊・話題の本フェア開催','児童書から話題の小説まで、特設コーナーをご用意しました。店頭でぜひご覧ください。','販売担当'],
  ['bakery','まちのパン屋','town-bakery','季節限定商品のご案内','季節の食材を使った新商品が登場しました。数量限定のため、売り切れの際はご了承ください。','店舗スタッフ'],
  ['rail','本町鉄道','honmachi-rail','駅構内の設備点検について','安全確保のため、駅構内の案内設備の定期点検を実施いたします。係員の案内に従ってご利用ください。','お客さまセンター'],
  ['cycle','はやてサイクル','hayate-cycle','自転車の点検・整備のご案内','タイヤやブレーキの定期点検をおすすめしております。お持ちの自転車についても店頭でご相談いただけます。','販売・整備担当'],
  ['library','まちの図書館','town-library','図書館だより：おすすめの本','暮らしや科学に関する書籍の展示コーナーを設けました。お近くにお越しの際はぜひご覧ください。','広報担当'],
  ['cafe','まちのカフェ','town-cafe','期間限定メニューのご案内','季節のドリンクと焼き菓子をご用意しました。詳しい内容は店頭のメニューをご覧ください。','店舗運営担当'],
  ['municipal','本町役場','honmachi','広報：家庭でできる防災対策','災害に備え、飲料水や非常食、懐中電灯を点検し、ご家族で避難場所をご確認ください。','広報課'],
  ['market','えきまえ商店街','ekimae-street','商店街のおすすめ店舗をご紹介','食品や生活用品など、通り沿いにはさまざまなお店がございます。お買い物の際にぜひお立ち寄りください。','振興組合'],
  ['pharmacy','まちの薬局','town-pharmacy','衛生用品のお取り扱いについて','手洗いや日頃の衛生管理に役立つ商品を取りそろえております。商品の詳細は店舗スタッフにお問い合わせください。','販売担当'],
  ['telecom','ライフモバイル','life-mobile','通信サービスのご利用案内','スマートフォンの通信量や設定の確認方法について、サービス窓口でご相談いただけます。','サポート窓口'],
  ['grocery','まちの青果店','town-market','今週のおすすめ：旬の野菜と果物','旬の野菜・果物を取りそろえております。入荷状況は天候により変わる場合がございます。','店舗担当'],
  ['convenience','まちのコンビニ','town-convenience','新商品入荷のお知らせ','飲料・軽食・日用品の新商品が順次入荷いたします。お近くの店舗でご確認ください。','商品担当'],
  ['weather','まちのてんき','town-weather','外出前の天気情報をご案内します','天気の急変に備えて、必要に応じて雨具をご用意ください。天気情報は出発前にご確認いただけます。','運営事務局'],
  ['ad','くらし情報編集部','kurashi-news','【広告】暮らしに役立つ商品特集','文具や収納用品など、身近なアイテムを特集しています。毎日の生活に役立つ情報をお届けします。','広告配信担当'],
  ['station-guide','本町鉄道','honmachi-rail','駅をご利用のお客さまへのお願い','ホームでは黄色い線の内側でお待ちください。混雑時には周囲のお客さまへのご配慮をお願いします。','お客さまセンター'],
  ['books-guide','まちの本屋','town-books','スタッフおすすめの書籍をご紹介','新しい分野の本に出会えるよう、スタッフおすすめの書籍を店頭で紹介しています。','販売担当'],
  ['market-guide','えきまえ商店街','ekimae-street','営業時間・定休日のご案内','店舗の営業時間や定休日は各店の掲示をご確認ください。皆さまのご来店をお待ちしております。','振興組合'],
  ['library-guide','まちの図書館','town-library','館内サービスのご案内','閲覧室や案内カウンターをご利用いただけます。開館時間や詳しい情報は図書館の案内をご確認ください。','利用案内担当'],
  ['community','本町役場','honmachi','広報：公共施設をご利用の皆さまへ','公共施設の利用時間・休館日は各施設の案内にてご確認ください。安全で快適な利用にご協力ください。','広報課'],
  ['safety','本町役場','honmachi','生活安全だより：不審な連絡にご注意ください','心当たりのない請求や、個人情報の入力を求める連絡にはご注意ください。困った場合は家族や公的な相談窓口にご相談ください。','生活安全課'],
] as const;

const general: ScheduledMail[] = notices.map(([id, from, domain, subject, body, team], index) => ({
  id: 'ambient-' + id, from, fromAddress: 'news@' + domain + '.example', subject,
  body: from + 'よりお知らせいたします。\n\n' + body + '\n\n────────────\n' + from + '　' + team,
  authentication: 'pass',
  delayMs: (125 + index * 55 + [0, 8, 15, 3][index % 4]) * 1000,
}));

// Offers do not imply that the player has a subscription, purchase or bank account.
const campaigns: ScheduledMail[] = [
  { id: 'ambient-points', from: 'えきまえ商店街', fromAddress: 'campaign@ekimae-street.example',
    subject: '週末限定｜お買い物キャンペーンのご案内',
    body: 'いつも駅前商店街をご利用いただきありがとうございます。\n\n週末は参加店舗でお買い物キャンペーンを開催いたします。対象商品や条件は店頭の案内をご確認ください。\n\n駅前商店街振興組合　販促事務局',
    authentication: 'pass', delayMs: 1_240_000 },
  { id: 'ambient-delivery-guide', from: '本町配送サービス', fromAddress: 'info@honmachi-delivery.example',
    subject: 'お荷物のお受け取りについてのご案内',
    body: '本町配送サービスよりお知らせいたします。\n\n配達日時を変更される場合は、お手元の送り状をご確認のうえ、正式な受付窓口をご利用ください。\n\n本町配送サービス お客さま窓口',
    authentication: 'pass', delayMs: 1_295_000 },
  { id: 'ambient-bank-guide', from: '本町みらい銀行', fromAddress: 'info@honmachi-bank.example',
    subject: '金融サービスのご利用に関するお知らせ',
    body: '本町みらい銀行より、一般のお客さま向けのご案内です。\n\n窓口の営業時間や手数料は店舗の掲示でご確認いただけます。口座をお持ちでない方もご覧いただけます。\n\n本町みらい銀行　広報部',
    authentication: 'pass', delayMs: 1_355_000 },
  { id: 'ambient-spam-coupon', from: 'くらし特典センター', fromAddress: 'offer@life-prize.invalid',
    subject: '特典のお知らせ｜本日限定のキャンペーン',
    body: 'お客さまへ\n\n期間限定の特典をご案内しております。応募内容をご確認ください。\n\nくらし特典センター',
    authentication: 'fail', links: [{ label: 'キャンペーンの詳細', href: 'https://life-prize.invalid/offer' }], delayMs: 350_000 },
  { id: 'ambient-spam-delivery', from: '本町配送サービス', fromAddress: 'notice@delivery-info.invalid',
    subject: 'お荷物のお届けに関するご確認',
    body: 'お客さまへ\n\n配送に関する確認事項がございます。以下のご案内をご確認ください。\n\n配送受付担当',
    authentication: 'fail', links: [{ label: '配送状況を確認する', href: 'https://delivery-info.invalid/status' }], delayMs: 740_000 },
];
export const AMBIENT_MAIL: ScheduledMail[] = [...general, ...campaigns];
