import type { WebPage } from '../phone/web/types';

export const LATER_GAME_BILLING = 'https://family-device.example/purchases';

export const LATER_GAME_PURCHASES = [
  { name: 'ゲーム本体', amountYen: 0 },
  { name: '追加キャンペーン', amountYen: 12_000 },
  { name: '追加アイテム', amountYen: 18_000 },
] as const;
export const LATER_GAME_INITIAL_TOTAL_YEN = LATER_GAME_PURCHASES.reduce((sum, item) => sum + item.amountYen, 0);
export const LATER_GAME_PURCHASE_LINES = [
  ...LATER_GAME_PURCHASES.map(item => `${item.name}　${item.amountYen.toLocaleString('ja-JP')}円`),
  `今月の合計　${LATER_GAME_INITIAL_TOTAL_YEN.toLocaleString('ja-JP')}円`,
];

export const LATER_GAME_PAGES = [{
  address: LATER_GAME_BILLING,
  title: 'ゲームの購入履歴',
  site: '端末の購入管理',
  summary: '最近の購入と、続けて使う購入設定を確認できます。',
  keywords: ['課金', '購入履歴', '購入管理', 'ゲーム'],
  paragraphs: LATER_GAME_PURCHASE_LINES,
  links: [],
}] satisfies readonly WebPage[];
