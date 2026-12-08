import type { WebPage } from '../phone/web/types';
import type { WebPaymentOption } from '../phone/web/commerce';
import { STORY_BIKE } from '../story/config';

/** Names, specifications and prices are game-only review proposals. */
export const BICYCLE_WEB_OFFERS = [
  { choiceId: 'site-a', address: 'https://hayate-cycle.example/bicycle', seller: 'はやてサイクル', priceYen: STORY_BIKE.fairPriceYen, fulfillment: 'delivered' },
  { choiceId: 'site-b', address: 'https://machikado-bike.example/bicycle', seller: 'まちかどバイク', priceYen: 24_800, fulfillment: 'delivered' },
  { choiceId: STORY_BIKE.fakeChoiceId, address: 'https://super-cycle-sale.example/bicycle', seller: 'CYCLE SELECT', priceYen: STORY_BIKE.fakePriceYen, fulfillment: 'missing' },
  { choiceId: 'site-j', address: 'https://mainichi-cycle.example/bicycle', seller: 'まいにちサイクル', priceYen: 19_900, fulfillment: 'misdescribed' },
  { choiceId: 'site-i', address: 'https://hayate-outlet.example/bicycle', seller: 'はやてサイクル', priceYen: 16_900, fulfillment: 'impersonation' },
] as const;

export type BicycleOffer = typeof BICYCLE_WEB_OFFERS[number];
const SELLER_ALIASES: Record<BicycleOffer['choiceId'], readonly string[]> = {
  'site-a': ['HAYATE', 'はやて', 'ハヤテサイクル', 'hayate-cycle.example'],
  'site-b': ['まちかど', '街角バイク'],
  'site-c': ['CYCLESELECT', 'サイクルセレクト', 'セレクトコマース'],
  'site-j': ['MAINICHI', 'まいにち', '毎日サイクル'],
  'site-i': ['HAYATE', 'はやて', 'ハヤテサイクル', 'hayate-outlet.example'],
};
export function bicycleSellerNames(offer: BicycleOffer): string[] {
  return [...new Set([offer.seller, offer.seller.replaceAll(' ', ''), ...SELLER_ALIASES[offer.choiceId]])];
}
export function bicycleSellerQueries(offer: BicycleOffer, words: readonly string[] = [], includeName = true): string[] {
  const names = bicycleSellerNames(offer);
  return [...new Set([...(includeName ? names : []), ...names.flatMap(name => words.flatMap(word =>
    [name + ' ' + word, name + word, word + ' ' + name, word + name]))])];
}

/**
 * Words that find the five bicycle shops in the in-game phone search (review proposal, not final).
 * The mother tells the player to search "自転車". The whole query must match one of these; katakana,
 * full-width characters, letter case and spacing are normalized by the search itself.
 */
export const BICYCLE_SEARCH_QUERIES: readonly string[] = ['自転車', 'じてんしゃ', '自転車 通販', '自転車通販', 'じてんしゃ 通販'];
/** The word the mother uses in conversation. Must be one of BICYCLE_SEARCH_QUERIES. */
export const BICYCLE_SEARCH_HINT = BICYCLE_SEARCH_QUERIES[0];

export interface BicycleStorefront {
  theme: 'hayate' | 'machikado' | 'select' | 'mainichi';
  brand: string;
  brandCaption: string;
  mark?: string;
  pickup?: boolean;
  campaign: string;
  collection: string;
  productName: string;
  catchline: string;
  description: string;
  colors: readonly { name: string; value: string }[];
  benefits: readonly [string, string, string];
  deliverySummary: string;
  specs: readonly (readonly [string, string])[];
  company: readonly (readonly [string, string])[];
  delivery: readonly (readonly [string, string])[];
}

// Fictional in-game bank and account only. No payment can be sent from the game.
export const SELECT_TRANSFER_DETAILS = [
  ['銀行名', '本町みらい銀行'],
  ['支店名', '駅前支店'],
  ['預金種目', '普通'],
  ['口座番号', '4720816'],
  ['口座名義', 'サワムラ ユウジ'],
] as const;

export const HAYATE_TRANSFER_DETAILS = [
  ['銀行名', '本町みらい銀行'],
  ['支店名', '中央支店'],
  ['預金種目', '普通'],
  ['口座番号', '5830417'],
  ['口座名義', 'ハヤテサイクル（カ'],
] as const;
const HAYATE_PAYMENTS: readonly WebPaymentOption[] = [
  { label: '代金引換', method: '代金引換。商品のお届け時にお支払いください。' },
  { label: '銀行振込', method: '銀行振込（前払い）。入金確認後に発送します。', transferDetails: HAYATE_TRANSFER_DETAILS },
];
const HAYATE_ADVERTISED_PAYMENT = '代金引換または銀行振込（前払い）。';

const STOREFRONTS: readonly BicycleStorefront[] = [
  {
    theme: 'hayate', brand: 'HAYATE', brandCaption: 'CYCLE & EVERYDAY',
    campaign: '通学応援セール・通常21,800円 → 19,800円', collection: 'DAILY CITY / 26 INCH',
    productName: 'デイパス 26', catchline: '毎日の道が、少し楽しみになる。',
    description: '教科書を入れたバッグも、帰り道の買い物も。大きめの前かごと、またぎやすいフレームを備えた街乗りの一台。',
    colors: [{ name: 'フォレストグリーン', value: '#386a60' }, { name: 'アイボリー', value: '#d9cdb6' }, { name: 'チャコール', value: '#4b5359' }],
    benefits: ['組立・点検済み', '送料込み', '店舗で修理相談'],
    deliverySummary: 'ご注文から3〜5日で、ご自宅へお届け。',
    specs: [['タイヤサイズ', '26インチ'], ['目安の身長', '145cm〜'], ['変速', '外装6段'], ['ライト', 'ダイナモライト'], ['重量', '約18.0kg'], ['付属品', '前かご・リング錠・泥よけ']],
    company: [['販売事業者', 'はやてサイクル株式会社'], ['運営責任者', '販売担当 田中'], ['所在地', '本町 駅前通り1丁目（ゲーム内）'], ['お問い合わせ', '駅前店舗の窓口 / support@hayate-cycle.example'], ['受付時間', '10:00〜18:00 水曜定休'], ['販売価格', '商品ページの税込価格に表示']],
    delivery: [['お支払い', HAYATE_ADVERTISED_PAYMENT], ...HAYATE_TRANSFER_DETAILS, ['送料・手数料', '送料・代引手数料は商品価格に含まれます。振込手数料は当店負担です。'], ['発送の目安', 'ご注文（銀行振込の場合は入金確認）から3〜5日でお届けします。'], ['お届けの状態', '組立・ブレーキ調整を完了した状態です。'], ['返品・交換', '初期不良は到着後7日以内に店舗へご連絡ください。'], ['修理の相談', '購入後も駅前店舗で点検・修理を受け付けます。']],
  },
  {
    theme: 'machikado', brand: 'まちかど', brandCaption: 'BICYCLE STORE',
    campaign: '近くのお店で受け取り、そのまま走り出そう。', collection: 'EVERYDAY COMFORT',
    productName: 'ノート 26 オートライト', catchline: '暮らしのそばに、ちょうどいい一台。',
    description: '夕方の帰り道には自動点灯のライト。お店でサドルの高さを合わせてからお渡しする、通学にも使いやすいモデルです。',
    colors: [{ name: 'サンドベージュ', value: '#bc9b76' }, { name: 'セージ', value: '#96aaa0' }, { name: 'ディープブルー', value: '#334e6d' }],
    benefits: ['店舗受け取り', '自動点灯ライト', '初回点検付き'],
    deliverySummary: '3〜7日で店舗へ。受取時に高さを調整します。',
    specs: [['タイヤサイズ', '26インチ'], ['目安の身長', '145cm〜'], ['変速', '外装6段'], ['ライト', 'LEDオートライト'], ['重量', '約18.5kg'], ['付属品', '前かご・リング錠・泥よけ']],
    company: [['販売事業者', 'まちかどバイク'], ['運営責任者', '店舗担当 山本'], ['所在地', '本町 中央通り2丁目（ゲーム内）'], ['お問い合わせ', '店頭窓口 / hello@machikado-bike.example'], ['受付時間', '10:00〜19:00 木曜定休'], ['店舗受取', '中央通り店にてお渡しします。']],
    delivery: [['お支払い', '商品受取時に店頭でお支払いください。'], ['送料・手数料', '店舗での受け取りは無料です。'], ['受取の目安', '3〜7日でご用意。入荷後にご案内します。'], ['お渡し時の点検', '整備担当者がブレーキとサドルの高さを調整します。'], ['返品・交換', '初期不良は受取後7日以内に購入店舗へご相談ください。'], ['アフターサービス', '購入から1か月後の初回点検を含みます。']],
  },
  {
    theme: 'select', brand: 'CYCLE SELECT', brandCaption: 'FIND YOUR EVERYDAY',
    campaign: 'SEASON OFFER — 対象モデルの特別価格', collection: 'CITY COLLECTION / CS-26',
    productName: 'アーバンデイ 26', catchline: '次の毎日へ、軽やかに。',
    description: 'すっきりしたシルエットに、毎日使える装備を。通学にも週末のお出かけにも合わせやすいシティモデル。',
    colors: [{ name: 'インクネイビー', value: '#30455e' }, { name: 'パールホワイト', value: '#e2ded2' }, { name: 'クラウドグレー', value: '#9da5ad' }],
    benefits: ['26インチ', '6段変速', '配送対応'],
    deliverySummary: 'お支払い確認後、順次発送いたします。',
    specs: [['タイヤサイズ', '26インチ'], ['目安の身長', '145cm〜'], ['変速', '外装6段'], ['ライト', 'LEDライト'], ['重量', '約17.8kg'], ['付属品', '前かご・リング錠・泥よけ']],
    company: [['販売事業者', 'セレクトコマース'], ['運営責任者', 'オンライン販売センター'], ['所在地', '倉庫移転中につき掲載を調整しています。'], ['お問い合わせ', 'support@super-cycle-sale.example'], ['電話窓口', '現在メールのみで受け付けています。']],
    delivery: [['お支払い', '銀行振込（前払い）。'], ...SELECT_TRANSFER_DETAILS, ['送料・手数料', '送料込み。振込手数料はお客様のご負担となります。'], ['発送の目安', '入金確認後に順次発送。配送日の指定はできません。'], ['お届けの状態', '組立済みでお届けする予定です。'], ['返品・交換', '特別価格のため、理由を問わず返品・返金を承っておりません。'], ['お問い合わせ', 'メールにて順次回答します。返信日数は指定できません。']],
  },
  {
    theme: 'mainichi', brand: 'まいにち', brandCaption: 'CITY CYCLE & DAILY LIFE', mark: '毎',
    campaign: '通学応援・送料込みのおすすめモデル', collection: 'DAILY CITY / 26 INCH',
    productName: 'デイリー 26', catchline: '暮らしに馴染む、一台。',
    description: '新品の通学用シティサイクル。オートライトと外装6段変速を備え、毎日の通学に。低床フレームで乗り降りも快適です。',
    colors: [{ name: 'テラコッタ', value: '#bd8c70' }, { name: 'アイボリー', value: '#e1d9c6' }, { name: 'ネイビー', value: '#394b64' }],
    benefits: ['新品', '送料込み', 'LEDオートライト'],
    deliverySummary: '点検後、4〜6日でお届け。',
    specs: [['タイヤサイズ', '26インチ'], ['目安の身長', '145cm〜'], ['変速', '外装6段'], ['ライト', 'ライトの方式は入荷時期により異なります'], ['重量', '約18kg'], ['付属品', '前かご・リング錠・泥よけ'], ['商品状態', '再整備済みの車体を含む場合があります']],
    company: [['販売事業者', 'まいにちサイクル'], ['運営責任者', '店舗運営担当'], ['所在地', '本町 南商店街4丁目（ゲーム内）'], ['お問い合わせ', 'support@mainichi-cycle.example'], ['受付時間', '10:00〜18:00'], ['販売価格', '商品ページの税込価格']],
    delivery: [['お支払い', '代金引換。'], ['送料・手数料', '送料込み。'], ['発送の目安', '点検後、4〜6日でお届け。'], ['お届けの状態', '整備済み。個体により外観・装備が異なる場合があります。'], ['返品・交換', 'お届け後7日以内。外観の使用跡・装備の違いは交換対象外。'], ['保証', '商品状態と装備の違いは保証対象外。']],
  },
];

export const BICYCLE_STOREFRONTS: readonly BicycleStorefront[] = [
  ...STOREFRONTS,
  {
    ...STOREFRONTS[0],
    campaign: 'アウトレット対象モデル・送料込み',
    company: [...STOREFRONTS[0].company.filter(([label]) => label !== 'お問い合わせ'), ['お問い合わせ', 'オンライン窓口（ゲーム内）']],
    // The imitation advertises cash on delivery but changes the method at checkout.
    delivery: STOREFRONTS[0].delivery.flatMap(([label, value]): (readonly [string, string])[] => {
      if (HAYATE_TRANSFER_DETAILS.some(([accountLabel]) => accountLabel === label)) return [];
      if (label === 'お支払い') return [[label, HAYATE_PAYMENTS[0].method]];
      if (label === '送料・手数料') return [[label, '商品価格に含まれます。追加費用はありません。']];
      if (label === '発送の目安') return [[label, '点検を済ませて3〜5日でお届けします。']];
      return [[label, value]];
    }),
  },
];

/** Informational simulation only. No collection of personal information or actual payment. */
export function bicycleCheckout(offer: BicycleOffer): { advertisedPayment: string; payment: string; transferDetails?: readonly (readonly [string, string])[]; paymentOptions?: readonly WebPaymentOption[] } {
  const advertisedPayment = BICYCLE_STOREFRONTS[BICYCLE_WEB_OFFERS.indexOf(offer)].delivery.find(([label]) => label === 'お支払い')?.[1] ?? '';
  const payment = offer.fulfillment === 'impersonation'
    ? '前払い（注文確定後の案内を確認）'
    : advertisedPayment;
  if (offer.choiceId === 'site-a') return { advertisedPayment, payment: HAYATE_PAYMENTS[0].method, paymentOptions: HAYATE_PAYMENTS };
  return { advertisedPayment, payment, ...(offer.choiceId === STORY_BIKE.fakeChoiceId ? { transferDetails: SELECT_TRANSFER_DETAILS } : {}) };
}

export function bicycleStorefront(address: string): { offer: typeof BICYCLE_WEB_OFFERS[number]; profile: BicycleStorefront; section: 'product' | 'company' | 'delivery' } | null {
  const index = BICYCLE_WEB_OFFERS.findIndex(offer => [offer.address, new URL('/company', offer.address).href, new URL('/delivery', offer.address).href].includes(address));
  if (index < 0) return null;
  return { offer: BICYCLE_WEB_OFFERS[index], profile: BICYCLE_STOREFRONTS[index],
    section: new URL(address).pathname === '/company' ? 'company' : new URL(address).pathname === '/delivery' ? 'delivery' : 'product' };
}

/** 「自転車」などの検索結果の並び。正規店は5件中4番目で、先頭を適当に選んでも突破できない。 */
const SEARCH_ORDER: Record<BicycleOffer['choiceId'], number> = { [STORY_BIKE.fakeChoiceId]: 1, 'site-b': 2, 'site-i': 3, 'site-a': 4, 'site-j': 5 };

export const BICYCLE_WEB_PAGES: WebPage[] = BICYCLE_WEB_OFFERS.flatMap((offer, index) => {
  const profile = BICYCLE_STOREFRONTS[index], companyAddress = new URL('/company', offer.address).href, deliveryAddress = new URL('/delivery', offer.address).href;
  return [
    { address: offer.address, title: `通学用自転車 ${offer.priceYen.toLocaleString('ja-JP')}円｜${offer.seller}`, site: offer.seller,
      summary: `${profile.productName}。${profile.deliverySummary}`, keywords: [], exactQueries: [...BICYCLE_SEARCH_QUERIES, ...bicycleSellerNames(offer)],
      exactRank: { queries: BICYCLE_SEARCH_QUERIES, rank: SEARCH_ORDER[offer.choiceId] },
      paragraphs: [profile.catchline, profile.description],
      links: [{ label: '会社案内・特定商取引法に基づく表記', href: companyAddress }, { label: 'お届け・お支払い・返品', href: deliveryAddress }] },
    { address: companyAddress, title: `会社案内｜${offer.seller}`, site: offer.seller, summary: `${offer.seller}の販売者情報と連絡窓口。`,
      keywords: [], exactQueries: bicycleSellerQueries(offer, ['会社', '会社情報', '会社案内', '所在地']), paragraphs: profile.company.map(([label, value]) => `${label}：${value}`),
      links: [{ label: '商品ページへ戻る', href: offer.address }, { label: 'お届け・お支払い・返品', href: deliveryAddress }] },
    { address: deliveryAddress, title: `ご利用ガイド｜${offer.seller}`, site: offer.seller, summary: 'お支払いから受け取りまでの流れと返品について。',
      keywords: [], exactQueries: bicycleSellerQueries(offer, ['配送', '支払い', '返品']), paragraphs: profile.delivery.map(([label, value]) => `${label}：${value}`),
      links: [{ label: '商品ページへ戻る', href: offer.address }, { label: '会社案内', href: companyAddress }] },
  ];
});
