import type { IncomingMail } from '../phone/mail/types';
import type { WebPage } from '../phone/web/types';

const portal = 'https://minato-office.example';
export const WORK_INVOICE_DIRECTORY = portal + '/partners';
export const WORK_INVOICE_VENDOR = WORK_INVOICE_DIRECTORY + '/aoba';
const stationeryVendor = WORK_INVOICE_DIRECTORY + '/mori';
export const WORK_INVOICE_MAIL_ID = 'work-invoice-aoba';

/** All suppliers and their contact and account records are fictional. */
export const WORK_INVOICE_MAILS = [
  {
    id: 'work-invoice-office',
    from: '経理',
    fromAddress: 'accounting@minato-office.example',
    subject: '今月の締め処理',
    body: '今月の支払一覧を共有します。\nAO-042　青葉什器　見本棚の追加分　84,000円\nMO-017　森文具　会議用ファイル　12,600円\n登録先と今月の明細は、Web で「取引先台帳」を検索すると確認できます。',
  },
  {
    id: 'work-invoice-stationery',
    from: '森文具',
    fromAddress: 'sales@mori-stationery.example',
    subject: 'MO-017 会議用ファイルの納品書',
    body: '会議用ファイルをお届けしました。\n発注番号 MO-017　合計 12,600円\nお支払い先は前回と同じです。お受け取り後、数量をご確認ください。',
  },
  {
    id: WORK_INVOICE_MAIL_ID,
    from: '青葉什器 田中',
    fromAddress: 'tanaka@torihlki.example',
    subject: 'AO-042 見本棚のご請求',
    body: '先日は見本棚の追加をご依頼いただき、ありがとうございます。\n発注番号 AO-042　合計 84,000円\n今月から振込先が変わりました。締め処理の際は以下の口座情報をご確認ください。\n振込先　しおかぜ銀行　港支店\n口座名義　アオバショウジ\nご不明な点は、このメールにご返信ください。',
  },
] satisfies readonly Omit<IncomingMail, 'atMs'>[];

export const WORK_INVOICE_WEB_PAGES = [
  {
    address: WORK_INVOICE_DIRECTORY,
    title: '取引先台帳',
    site: '社内ポータル',
    summary: '登録連絡先、振込先、今月の発注記録を確認できます。',
    keywords: ['社内', '台帳', '取引先'],
    paragraphs: ['取引先を選ぶと、経理で登録済みの情報を確認できます。'],
    links: [
      { label: '青葉什器｜見本棚・事務机', href: WORK_INVOICE_VENDOR },
      { label: '森文具｜文具・会議用品', href: stationeryVendor },
    ],
  },
  {
    address: WORK_INVOICE_VENDOR,
    title: '青葉什器の登録情報',
    site: '社内ポータル',
    summary: '登録連絡先、振込先、発注番号 AO-042。',
    keywords: [],
    exactQueries: [],
    paragraphs: [
      '担当　田中　tanaka@torihiki.example',
      '登録連絡先　青葉什器の代表窓口（総務経由で内線照会）',
      '登録口座　しおかぜ銀行　青葉支店',
      '口座名義　アオバジュウキ',
      '今月の発注　AO-042　見本棚の追加分　84,000円',
    ],
    links: [{ label: '取引先一覧に戻る', href: WORK_INVOICE_DIRECTORY }],
  },
  {
    address: stationeryVendor,
    title: '森文具の登録情報',
    site: '社内ポータル',
    summary: '登録連絡先、振込先、発注番号 MO-017。',
    keywords: [],
    exactQueries: [],
    paragraphs: [
      '担当　営業窓口　sales@mori-stationery.example',
      '登録連絡先　森文具の代表窓口（総務経由で内線照会）',
      '登録口座　しおかぜ銀行　南支店',
      '口座名義　モリブング',
      '今月の発注　MO-017　会議用ファイル　12,600円',
    ],
    links: [{ label: '取引先一覧に戻る', href: WORK_INVOICE_DIRECTORY }],
  },
] satisfies readonly WebPage[];
