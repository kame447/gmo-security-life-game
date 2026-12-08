import type { WebPage } from '../phone/web/types';

export const LATER_CITY_CONTACT = 'https://honmachi-town.example/contact';
export const LATER_REFUND_CALL_MAIL = {
  id: 'later-refund-voicemail', from: '着信メモ', fromAddress: 'memo@phone.example',
  subject: '役場からの連絡という着信',
  body: '役場の担当者を名乗る相手から、医療費の払い戻しについて電話があった。氏名と住所を知っており、「期限は今日」「ATMの操作を電話で案内する」と話していた。',
} as const;

export const LATER_REFUND_WEB_PAGES = [{
  address: LATER_CITY_CONTACT,
  title: '本町役場の総合案内',
  site: '本町公式サイト',
  summary: '役場の代表窓口と担当課の案内。',
  keywords: ['役場', '市役所', '役所', '代表番号', '医療費', '還付', '払い戻し', '本町'],
  paragraphs: [
    '本町役場の代表窓口',
    '代表番号　ゲーム内受付 101',
    '医療費の手続きは、代表窓口から保険年金課へおつなぎします。',
    '受付　月〜金曜 8:30〜17:15',
    '還付金を受け取るために、電話でATMの操作をお願いすることはありません。電話の相手が指定した連絡先ではなく、この公式案内やお手元の通知書で窓口をご確認ください。',
  ],
  links: [],
}] satisfies readonly WebPage[];
