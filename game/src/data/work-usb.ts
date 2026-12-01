import type { ItemDefinition } from './items';

export const WORK_FOUND_USB = {
  id: 'work-found-usb',
  name: '拾ったUSBメモリ',
  description: '会議室のテーブルの下で見つけた、持ち主の分からないUSBメモリ。',
  category: 'important',
  maxQuantity: 1,
} as const satisfies ItemDefinition;
