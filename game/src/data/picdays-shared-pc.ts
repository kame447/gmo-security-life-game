import type { MailTextInput } from '../phone/mail/types';
import type { WebPage } from '../phone/web/types';

export const PICDAYS_ACTIVITY_NOTICE = {
  from: 'ハル',
  fromAddress: 'haru@friends.example',
  subject: 'PicDays の投稿を見たよ',
  body: 'きのう、あなたの PicDays に知り合いをからかう投稿が出ていたよ。いつもの書き方と違ったけど、心当たりある？\nWeb で「PicDays アカウントの利用状況」と検索すると、公式サポートで投稿とログイン中の端末を確認できるよ。',
} satisfies MailTextInput;

export const PICDAYS_ACTIVITY_PAGE: WebPage = {
  address: 'https://picdays.example/support/activity',
  title: 'PicDays 公式サポート | アカウントの利用状況',
  site: 'PicDays 公式サポート',
  summary: '身に覚えのない投稿や、ログイン中の端末を確認する窓口です。',
  keywords: ['PicDays', 'アカウントの利用状況', 'ログイン中の端末'],
  exactQueries: ['PicDays アカウントの利用状況'],
  paragraphs: ['公開中の投稿とログインが残っている端末を確認できます。'],
  links: [],
};

export const PICDAYS_ACTIVITY_ACTIONS = ['remove-post', 'sign-out'] as const;
export type PicDaysActivityAction = typeof PICDAYS_ACTIVITY_ACTIONS[number];

export const PICDAYS_ACTIVITY_FLAGS = {
  'remove-post': 'univ.shared-pc.post-removed',
  'sign-out': 'univ.shared-pc.session-ended',
} satisfies Record<PicDaysActivityAction, string>;
