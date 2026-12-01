import type { WebPage } from '../phone/web/types';

export const LATER_GAME_BILLING = 'https://family-device.example/purchases';

export const LATER_GAME_PAGES = [{
  address: LATER_GAME_BILLING,
  title: 'ゲームの購入履歴',
  site: '端末の購入管理',
  summary: '最近の購入と、続けて使う購入設定を確認できます。',
  keywords: ['課金', '購入履歴', '購入管理', 'ゲーム'],
  paragraphs: [
    'ゲーム本体　0円',
    '追加キャンペーン　12,000円',
    '追加アイテム　18,000円',
    '今月の合計　30,000円',
  ],
  links: [],
}] satisfies readonly WebPage[];
