import type { WebPage } from '../phone/web/types';
import { STORY_BIKE } from '../story/config';

/** Names, specifications and prices are game-only review proposals. */
export const BICYCLE_WEB_OFFERS = [
  { choiceId: 'site-a', address: 'https://hayate-cycle.example/bicycle', seller: 'はやてサイクル', priceYen: STORY_BIKE.fairPriceYen, fulfillment: 'delivered' },
  { choiceId: 'site-b', address: 'https://machikado-bike.example/bicycle', seller: 'まちかどバイク', priceYen: 24_800, fulfillment: 'delivered' },
  { choiceId: STORY_BIKE.fakeChoiceId, address: 'https://super-cycle-sale.example/bicycle', seller: 'CYCLE SELECT', priceYen: STORY_BIKE.fakePriceYen, fulfillment: 'missing' },
  { choiceId: 'site-d', address: 'https://midori-wheel.example/bicycle', seller: 'みどり輪店', priceYen: 18_800, fulfillment: 'delivered' },
  { choiceId: 'site-e', address: 'https://riverside-cycle.example/bicycle', seller: 'リバーサイド自転車', priceYen: 16_900, fulfillment: 'delivered' },
  { choiceId: 'site-f', address: 'https://north-pedal.example/bicycle', seller: 'NORTH PEDAL', priceYen: 21_800, fulfillment: 'delivered' },
  { choiceId: 'site-g', address: 'https://mainichi-cycle.example/bicycle', seller: 'まいにちサイクル', priceYen: 19_500, fulfillment: 'missing' },
  { choiceId: 'site-h', address: 'https://sora-bike.example/bicycle', seller: 'SORA BIKE', priceYen: 15_800, fulfillment: 'delivered' },
] as const;

export type BicycleOffer = typeof BICYCLE_WEB_OFFERS[number];
const SELLER_ALIASES: Record<BicycleOffer['choiceId'], readonly string[]> = {
  'site-a': ['HAYATE', 'はやて', 'ハヤテサイクル'],
  'site-b': ['まちかど', '街角バイク'],
  'site-c': ['CYCLESELECT', 'サイクルセレクト', 'セレクトコマース'],
  'site-d': ['MIDORI RIDE', 'みどり輪店', 'みどり'],
  'site-e': ['RIVERSIDE', 'リバーサイド', 'リバーサイドサイクル'],
  'site-f': ['NORTHPEDAL', 'ノースペダル'],
  'site-g': ['MAINICHI', 'まいにち', '毎日サイクル'],
  'site-h': ['SORABIKE', 'ソラバイク', 'そらバイク'],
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
 * Words that find the eight bicycle shops in the in-game phone search (review proposal, not final).
 * The mother tells the player to search "自転車". The whole query must match one of these; katakana,
 * full-width characters, letter case and spacing are normalized by the search itself.
 */
export const BICYCLE_SEARCH_QUERIES: readonly string[] = ['自転車', 'じてんしゃ', '自転車 通販', '自転車通販', 'じてんしゃ 通販'];
/** The word the mother uses in conversation. Must be one of BICYCLE_SEARCH_QUERIES. */
export const BICYCLE_SEARCH_HINT = BICYCLE_SEARCH_QUERIES[0];

export interface BicycleStorefront {
  theme: 'hayate' | 'machikado' | 'select' | 'midori' | 'riverside' | 'north' | 'mainichi' | 'sora';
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

type ExtraStore = {
  theme: BicycleStorefront['theme']; brand: string; mark: string; product: string; catchline: string;
  description: string; color: string; address: string; seller: string; payment: string;
  arrival: string; returns: string; light: string; gears: string; pickup?: boolean; host: string;
};
function extraStore(d: ExtraStore): BicycleStorefront {
  return {
    theme: d.theme, brand: d.brand, mark: d.mark, pickup: d.pickup,
    brandCaption: 'CITY CYCLE & DAILY LIFE', campaign: d.pickup ? '店頭で試着・受け取りできます。' : '通学用モデルを全国へお届け。',
    collection: 'CITY BIKE / 26 INCH', productName: d.product, catchline: d.catchline,
    description: d.description, colors: [{ name: '標準カラー', value: d.color }, { name: 'アイボリー', value: '#e1d9c6' }, { name: 'ネイビー', value: '#394b64' }],
    benefits: [d.pickup ? '店舗受け取り' : '送料込み', d.light, d.gears],
    deliverySummary: d.arrival,
    specs: [['タイヤサイズ', '26インチ'], ['目安の身長', '145cm〜'], ['変速', d.gears], ['ライト', d.light], ['重量', '約18kg'], ['付属品', '前かご・リング錠・泥よけ']],
    company: [['販売事業者', d.seller], ['運営責任者', '店舗運営担当'], ['所在地', d.address], ['お問い合わせ', '店舗窓口・support@' + d.host], ['受付時間', '10:00〜18:00'], ['販売価格', '商品ページの税込価格']],
    delivery: [['お支払い', d.payment], ['送料・手数料', d.pickup ? '店頭受取は無料。' : '送料込み。'], ['発送・受取の目安', d.arrival], ['お届けの状態', '点検・整備済み。'], ['返品・交換', d.returns], ['お問い合わせ', '販売店へご相談ください。']],
  };
}
export const BICYCLE_STOREFRONTS: readonly BicycleStorefront[] = [
  {
    theme: 'hayate', brand: 'HAYATE', brandCaption: 'CYCLE & EVERYDAY',
    campaign: '組立・点検を済ませて、ご自宅まで。', collection: 'DAILY CITY / 26 INCH',
    productName: 'デイパス 26', catchline: '毎日の道が、少し楽しみになる。',
    description: '教科書を入れたバッグも、帰り道の買い物も。大きめの前かごと、またぎやすいフレームを備えた街乗りの一台。',
    colors: [{ name: 'フォレストグリーン', value: '#386a60' }, { name: 'アイボリー', value: '#d9cdb6' }, { name: 'チャコール', value: '#4b5359' }],
    benefits: ['組立・点検済み', '送料込み', '店舗で修理相談'],
    deliverySummary: 'ご注文から3〜5日で、ご自宅へお届け。',
    specs: [['タイヤサイズ', '26インチ'], ['目安の身長', '145cm〜'], ['変速', '外装6段'], ['ライト', 'ダイナモライト'], ['重量', '約18.0kg'], ['付属品', '前かご・リング錠・泥よけ']],
    company: [['販売事業者', 'はやてサイクル株式会社'], ['運営責任者', '販売担当 田中'], ['所在地', '本町 駅前通り1丁目（ゲーム内）'], ['お問い合わせ', '駅前店舗の窓口 / support@hayate-cycle.example'], ['受付時間', '10:00〜18:00 水曜定休'], ['販売価格', '商品ページの税込価格に表示']],
    delivery: [['お支払い', '代金引換。商品のお届け時にお支払いください。'], ['送料・手数料', '商品価格に含まれます。追加費用はありません。'], ['発送の目安', '点検を済ませて3〜5日でお届けします。'], ['お届けの状態', '組立・ブレーキ調整を完了した状態です。'], ['返品・交換', '初期不良は到着後7日以内に店舗へご連絡ください。'], ['修理の相談', '購入後も駅前店舗で点検・修理を受け付けます。']],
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
    company: [['販売事業者', 'セレクトコマース'], ['運営責任者', 'オンライン販売センター'], ['所在地', '倉庫移転中につき掲載を調整しています。'], ['お問い合わせ', 'support@super-cycle-sale.example'], ['電話窓口', '現在メールのみで受け付けています。'], ['振込先の名義', '個人名義の口座をご注文後にメールでご案内します。']],
    delivery: [['お支払い', '銀行振込。注文後のメールに記載する口座へお支払いください。'], ['送料・手数料', '送料込み。振込手数料はお客様のご負担となります。'], ['発送の目安', '入金確認後に順次発送。配送日の指定はできません。'], ['お届けの状態', '組立済みでお届けする予定です。'], ['返品・交換', '特別価格のため、理由を問わず返品・返金を承っておりません。'], ['お問い合わせ', 'メールにて順次回答します。返信日数は指定できません。']],
  },
  extraStore({ theme: 'midori', host: 'midori-wheel.example', brand: 'MIDORI RIDE', mark: '緑', product: 'グリーンロード 26', catchline: '毎日の通学に、ちょうどいい。',
    description: '大きめのかごとシンプルなフレーム。お店で受け取り、サドルの高さを調整できます。', color: '#568049',
    seller: 'みどり輪店', address: '本町 緑通り3丁目（ゲーム内）', payment: '店頭で受取時に現金払い。', arrival: '在庫確認後、3〜4日で店頭受取。', returns: '初期不良は受取後7日以内。', light: 'LEDライト', gears: '外装6段', pickup: true }),
  extraStore({ theme: 'riverside', host: 'riverside-cycle.example', brand: 'RIVERSIDE', mark: 'R', product: 'リバー 26', catchline: '川沿いの道も、軽やかに。',
    description: '平坦な街の通学に向いた、変速なしのシンプルな自転車。', color: '#507eaa',
    seller: 'リバーサイド自転車', address: '隣町 川岸通り2丁目（ゲーム内）', payment: '代金引換。受取時に支払い。', arrival: '5〜7日でご自宅へ配送。', returns: '初期不良は到着後7日以内に連絡。', light: 'ダイナモライト', gears: '変速なし' }),
  extraStore({ theme: 'north', host: 'north-pedal.example', brand: 'NORTH PEDAL', mark: 'NP', product: 'ノースシティ 26', catchline: '長く乗れる、安心の装備。',
    description: '内装3段変速とオートライトを装備。通学と休日のサイクリングに。', color: '#344f72',
    seller: 'ノースペダル販売', address: '隣町 北通り5丁目（ゲーム内）', payment: '店頭で受取時に支払い。', arrival: '1週間以内に店頭で受け取り。', returns: '初期不良は受取後14日以内。', light: 'LEDオートライト', gears: '内装3段', pickup: true }),
  extraStore({ theme: 'mainichi', host: 'mainichi-cycle.example', brand: 'まいにち', mark: '毎', product: 'デイリー 26', catchline: '暮らしに馴染む、一台。',
    description: '低床フレームで乗り降りしやすく、通学バッグが入る前かご付き。', color: '#bd8c70',
    seller: 'まいにちサイクル', address: '本町 南商店街4丁目（ゲーム内）', payment: '銀行振込。注文確認後に案内する販売事業者名義の口座へお支払いください。', arrival: '入金確認・点検後、4〜6日でお届け。', returns: '初期不良は到着後7日以内。', light: 'LEDライト', gears: '外装6段' }),
  extraStore({ theme: 'sora', host: 'sora-bike.example', brand: 'SORA BIKE', mark: 'S', product: 'そらシティ 26', catchline: '身近な移動を、気軽に。',
    description: '装備を絞った入門モデル。変速機はありませんが、普段の通学に使えます。', color: '#95a7bd',
    seller: 'ソラバイク販売', address: '隣町 東通り1丁目（ゲーム内）', payment: '店頭で受取時に現金払い。', arrival: '2〜5日で店頭受取。', returns: '初期不良は受取後7日以内。', light: 'ダイナモライト', gears: '変速なし', pickup: true }),
];

export function bicycleStorefront(address: string): { offer: typeof BICYCLE_WEB_OFFERS[number]; profile: BicycleStorefront; section: 'product' | 'company' | 'delivery' } | null {
  const index = BICYCLE_WEB_OFFERS.findIndex(offer => [offer.address, new URL('/company', offer.address).href, new URL('/delivery', offer.address).href].includes(address));
  if (index < 0) return null;
  return { offer: BICYCLE_WEB_OFFERS[index], profile: BICYCLE_STOREFRONTS[index],
    section: new URL(address).pathname === '/company' ? 'company' : new URL(address).pathname === '/delivery' ? 'delivery' : 'product' };
}

export const BICYCLE_WEB_PAGES: WebPage[] = BICYCLE_WEB_OFFERS.flatMap((offer, index) => {
  const profile = BICYCLE_STOREFRONTS[index], companyAddress = new URL('/company', offer.address).href, deliveryAddress = new URL('/delivery', offer.address).href;
  return [
    { address: offer.address, title: `通学用自転車 ${offer.priceYen.toLocaleString('ja-JP')}円｜${offer.seller}`, site: offer.seller,
      summary: `${profile.productName}。${profile.deliverySummary}`, keywords: [], exactQueries: [...BICYCLE_SEARCH_QUERIES, ...bicycleSellerNames(offer)],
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
