import type { MailTextInput } from '../phone/mail/types';
import type { WebPage } from '../phone/web/types';

export const UNIV_CARD_SEARCH = 'こもれびカード';
export const UNIV_CARD_HOME = 'https://komorebi-card.example/notice';
export const UNIV_CARD_STATUS = 'https://komorebi-card.example/notice/card-use';
const STATEMENT_ADDRESS = 'https://komorebi-card.example/notice/statement';
const OTHER_ADDRESS = 'https://card-review.example/account';
const issuer = { from: 'こもれびカード', fromAddress: 'notice@komorebi-card.example' };

type EventMail = MailTextInput & { id: string };

export const UNIV_CARD_MAIL: readonly EventMail[] = [
  {
    ...issuer, id: 'story.univ.card-statement-notice',
    subject: 'ご利用明細のお知らせ',
    body: '今月のご利用明細がまとまりました。\nお支払い予定日は、いつもご利用の会員画面から確認できます。明細の見方は、下のご案内をご覧ください。',
    links: [{ label: 'こもれびカード　ご案内', href: STATEMENT_ADDRESS }],
  },
  {
    ...issuer, id: 'story.univ.card-use-notice', fromAddress: 'notice@card-review.example',
    subject: 'カードのご利用について',
    body: 'カードのご利用状況について、確認したいことがあります。お手元にカードをご用意のうえ、下のご案内をご覧ください。',
    links: [{ label: 'こもれびカード　ご案内', href: OTHER_ADDRESS }],
  },
];

export const UNIV_CARD_REVIEW_MAIL_ID = 'story.univ.card-use-notice';

export const UNIV_CARD_WEB_PAGES: readonly WebPage[] = [
  {
    address: UNIV_CARD_HOME, site: 'こもれびカード', title: 'こもれびカード　お知らせ',
    summary: '会員サイト、利用状況の確認、利用明細についての案内。',
    keywords: [UNIV_CARD_SEARCH, 'カード会社', '公式', '利用確認'],
    paragraphs: [
      'この案内は、こもれびカードの会員向けのお知らせです。',
      '自分のカードの状態や最新の利用は、入会時に登録した会員画面で確認できます。',
    ],
    links: [
      { label: 'カードの利用状況の確認方法', href: UNIV_CARD_STATUS },
      { label: 'ご利用明細の見方', href: STATEMENT_ADDRESS },
    ],
  },
  {
    address: UNIV_CARD_STATUS, site: 'こもれびカード', title: '利用状況の確認方法',
    summary: 'カードの利用制限や、覚えのない連絡の相談先。',
    keywords: [UNIV_CARD_SEARCH, '利用状況', 'カード会社', '問い合わせ'],
    paragraphs: [
      '会員画面に利用制限が出ていないときは、今できる手続きはありません。',
      '利用状況について連絡を受けたときは、いつもの会員画面を自分で開くか、カード裏面の窓口を利用してください。',
      '当社のお知らせは notice@komorebi-card.example からお送りします。メールは、その表示だけに頼らず、会員画面や窓口の案内と照合してください。',
    ],
    links: [{ label: 'お知らせに戻る', href: UNIV_CARD_HOME }],
  },
  {
    address: STATEMENT_ADDRESS, site: 'こもれびカード', title: 'ご利用明細の見方',
    summary: '支払日と明細の確かめ方。',
    keywords: [UNIV_CARD_SEARCH, '明細', '支払日'],
    paragraphs: ['最新の明細と支払日は会員画面の「ご利用明細」で確認できます。この案内ページに会員情報の入力欄はありません。'],
    links: [{ label: 'お知らせに戻る', href: UNIV_CARD_HOME }],
  },
  {
    address: OTHER_ADDRESS, site: 'こもれびカード', title: 'カードのご利用について',
    summary: 'カードのご利用状況の案内。',
    keywords: [], exactQueries: [],
    paragraphs: ['カードのご利用状況についてのご案内です。お手元にカードをご用意ください。'],
    links: [],
  },
];
