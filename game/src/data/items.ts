import { HS_REFERENCE_BOOK } from '../story/experience/hs-career-scenes';
import { WORK_FOUND_USB } from './work-usb';
import { CAFETERIA_ITEMS } from './office-cafeteria';
import { STATION_FARES, TICKET_STATION_NAMES } from '../travel/fares';

export type ItemCategory = 'normal' | 'important';

export interface ItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: ItemCategory;
  readonly maxQuantity: number;
}

export const TRANSIT_IC_CARD_ID = 'transit-ic-card';
export const EXAM_TICKET_ITEM_ID = 'exam-ticket';

/** Review samples, classifications and limits remain provisional. Clothing is ownership only. */
export const ITEM_DEFINITIONS: readonly ItemDefinition[] = [
  { id: 'notebook', name: 'ノート', description: '書き留めたいことを残せる、無地のノート。', category: 'normal', maxQuantity: 99 },
  { id: 'pencil', name: 'えんぴつ', description: 'よく削られた、木のえんぴつ。', category: 'normal', maxQuantity: 99 },
  { id: 'bottled-water', name: '水', description: '持ち歩ける、ボトル入りの水。', category: 'normal', maxQuantity: 20 },
  { id: 'small-snack', name: 'おかし', description: '小さな袋に入った、ひと口サイズのおかし。', category: 'normal', maxQuantity: 20 },
  { id: 'hand-towel', name: 'ハンカチ', description: 'きれいにたたんだ、やわらかいハンカチ。', category: 'normal', maxQuantity: 20 },
  { id: 'bread', name: 'パン', description: 'こんがり焼けた、小さな丸パン。', category: 'normal', maxQuantity: 20 },
  { id: 'shirt', name: 'シャツ', description: '白い半袖のシャツ。', category: 'normal', maxQuantity: 10 },
  { id: 'umbrella', name: 'かさ', description: '持ち手の曲がった、折りたたみのかさ。', category: 'normal', maxQuantity: 10 },
  { id: 'key', name: '鍵', description: '小さな金属の鍵。', category: 'important', maxQuantity: 1 },
  { id: 'card', name: 'カード', description: '番号が印字されたカード。', category: 'important', maxQuantity: 1 },
  { id: TRANSIT_IC_CARD_ID, name: '交通系ICカード', description: '駅の券売機でチャージして、改札で使えるカード。', category: 'important', maxQuantity: 1 },
  { id: EXAM_TICKET_ITEM_ID, name: '受験票', description: 'みなと高校の入試で使う。受験番号が書かれている。', category: 'important', maxQuantity: 1 },
  { id: 'apple', name: 'りんご', description: '八百屋に並ぶ、赤くてみずみずしいりんご。', category: 'normal', maxQuantity: 20 },
  { id: 'carrot', name: 'にんじん', description: '料理に使える、鮮やかな色のにんじん。', category: 'normal', maxQuantity: 20 },
  { id: 'paperback-book', name: '文庫本', description: '持ち歩きやすい文庫本。休み時間にも読める。', category: 'normal', maxQuantity: 10 },
  HS_REFERENCE_BOOK,
  { id: 'juice-drink', name: '果汁ジュース', description: '果物の風味がする、小さなボトルのジュース。', category: 'normal', maxQuantity: 20 },
  { id: 'sandwich-bread', name: 'サンドイッチ', description: 'パン屋で作った、具の入ったサンドイッチ。', category: 'normal', maxQuantity: 20 },
  { id: 'coffee-drink', name: 'コーヒー', description: '持ち帰り用のカップに入ったコーヒー。', category: 'normal', maxQuantity: 20 },
  { id: 'tea-drink', name: '紅茶', description: '香りのよい、持ち帰り用の紅茶。', category: 'normal', maxQuantity: 20 },
  { id: 'bandage', name: '絆創膏', description: '小さなけがのために持ち歩く絆創膏。', category: 'normal', maxQuantity: 20 },
  { id: 'mask', name: 'マスク', description: '個包装の使い捨てマスク。', category: 'normal', maxQuantity: 20 },
  WORK_FOUND_USB,
  ...CAFETERIA_ITEMS,
  ...STATION_FARES.map(({ itemId, originId, destinationId }): ItemDefinition => ({
    id: itemId, name: '切符', description: `${TICKET_STATION_NAMES[originId]}から${TICKET_STATION_NAMES[destinationId]}への片道切符。`,
    category: 'important', maxQuantity: 1,
  })),
];

export function getItemDefinition(id: string): ItemDefinition | undefined {
  return ITEM_DEFINITIONS.find(item => item.id === id);
}
