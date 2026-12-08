import type { Contact } from '../phone/chat/types';
import type { WebPage } from '../phone/web/types';
import type { StoryNotice } from '../story/config';

export const HS_CAREER_MAIL = {
  from: '高校の担任',
  fromAddress: 'career@minato-high.example',
  subject: '放課後の進路希望調査',
  body: '卒業後の希望を聞きます。大学で好きな分野を学ぶ、専門学校で実習する、就職して働く。気になるものを比べてみてください。\n\n希望調査は3年1組の教室、準備は2階特別教室棟の図書室、面談は1階特別教室棟の進路相談室で行います。アオイとの練習や相談には、図書室へ来てください。参考書の購入は任意です。',
} satisfies StoryNotice;

export const HS_TRIP_THREAD = 'friend';
export const HS_TRIP_CONTACT: Contact = { id: 'review-friend', name: 'ハル', icon: 'friend' };
export const HS_AOI_THREAD = 'aoi';
export const HS_AOI_CONTACT: Contact = { id: 'school.junior-high.classmate', name: 'アオイ', icon: 'friend' };
/** 旅行の翌日の普段の連絡。写真の中身は書かず、PicDays のアルバムで本人が気づく（2026-12-08 の利用者の指摘：先に寝顔のことを言うのはネタバレ）。 */
export const HS_TRIP_MESSAGE = { id: 'hs-trip-photo', text: '修学旅行楽しかったね！ 写真いっぱい撮ったから、PicDaysにまとめたよ〜' } as const;
/** ask と limit は、PicDays でアルバムを見たあとにだけ返信候補に出る（hs-registration.ts の highSchoolChatScene）。 */
export const HS_TRIP_ANSWERS = {
  ask: {
    outgoing: 'アルバムの、私が寝てる写真は消してもらえる？ 載せる前に聞いてほしかったな。',
    reply: '確認せずに撮って載せて、ごめん。寝顔の写真をアルバムから消したよ。記念写真の了承だけで、ほかの撮影や投稿もいいと思い込んでいた。次は撮る前と載せる前に、それぞれ聞くね。',
  },
  limit: {
    outgoing: '寝てる写真、全員じゃなくて友達だけに見えるようにしてもらえる？',
    reply: 'わかった、アルバムを友達だけに見える設定にしたよ。ごめんね。',
  },
  leave: {
    outgoing: '写真ありがとう！ 旅行、また行きたいね。',
    reply: 'うん。今度は駅で見たあのお店にも寄りたいな。',
  },
} as const;
/** PicDays でハルの修学旅行アルバムを開いたら立てる。トークの返信候補が増える。 */
export const HS_TRIP_ALBUM_SEEN_FLAG = 'hs.trip-album.seen';
export type HighSchoolTripChoice = keyof typeof HS_TRIP_ANSWERS;

export const HS_LEAK_MAIL = {
  from: 'ゲームステーション運営',
  fromAddress: 'no-reply@gamestation.example',
  subject: 'サービスをご利用のみなさまへ',
  body: 'サービスの利用者情報に関するお知らせを更新しました。ゲームステーションのアプリまたは公式サイトの「お知らせ」から内容をご確認ください。',
} satisfies StoryNotice;

export const HS_LEAK_WEB_PAGE: WebPage = {
  address: 'https://gamestation.example/notices/account',
  title: 'アカウントについてのお知らせ',
  site: 'ゲームステーション',
  summary: 'ゲームステーション公式のお知らせと対応状況。',
  keywords: ['ゲームステーション', '公式', 'お知らせ'],
  paragraphs: [
    '利用者情報を保管するサーバーに不正アクセスがありました。一部のアカウントで、メールアドレスとパスワードが流出した可能性があります。',
    'ゲームステーションは、アプリの設定を開き、アカウントのパスワードを変更するよう案内しています。',
  ],
  links: [],
};
