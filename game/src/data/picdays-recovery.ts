import type { MailTextInput } from '../phone/mail/types';
import type { WebPage } from '../phone/web/types';

export const PICDAYS_RECOVERY_EVENT_ID = 'story.univ.secret-question';
export const PICDAYS_RECOVERY_QUERY = 'PicDays 復旧';

export const PICDAYS_RECOVERY_NOTICE = {
  from: 'PicDays サポート',
  fromAddress: 'support@picdays.example',
  subject: 'パスワードが再設定されました',
  body: '「ペットの名前は？」という秘密の質問を使って、パスワードが再設定されました。ご自身で行っていない場合は、アカウントを第三者に使われている可能性があります。\nWeb で「PicDays 復旧」と検索すると、公式サポートで本人確認と復旧を申し込めます。',
} satisfies MailTextInput;

export const PICDAYS_RECOVERY_PAGE: WebPage = {
  address: 'https://picdays.example/support/recovery',
  title: 'PicDays 公式サポート | アカウントの復旧',
  site: 'PicDays 公式サポート',
  summary: '身に覚えのないパスワードの再設定があったときの窓口です。',
  keywords: ['PicDays', '復旧', 'サポート'],
  exactQueries: [PICDAYS_RECOVERY_QUERY],
  paragraphs: [
    'パスワードを再設定されてログインできないときは、ここから本人確認と復旧を申し込めます。',
    'ご自分のアカウントから心当たりのない連絡が送られている場合は、別の連絡手段で友達に知らせてください。',
  ],
  links: [],
};
