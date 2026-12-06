import type { MailTextInput } from './mail/types';

export const PUZZLE_PERMISSIONS_EVENT_ID = 'story.jh.app-permission';
export const PUZZLE_PERMISSIONS_NOTICE = {
  from: 'クラスパズル',
  fromAddress: 'notice@class-puzzle.example',
  subject: 'フレンド招待とランキングのお知らせ',
  body: 'クラスパズルのアプリ内で、追加機能が使う権限を確認できます。対戦だけなら権限の追加は必要ありません。',
} satisfies MailTextInput;

export const CONTACT_SPAM_EVENT_ID = 'story.hs.contact-spam';
export const CONTACT_SPAM_REVOKED = 'settings-revoked';
export const CONTACT_SPAM_UNANSWERED = 'unanswered';
export const CONTACT_SPAM_NOTICE = {
  from: '中学からの友達',
  fromAddress: 'classmate@friends.example',
  subject: 'あなたの番号から当選SMS',
  body: '当選のSMS、送ってくれた？ あなたの番号が表示されてたけど、あやしいからリンクは開いてないよ。\n前に入れたクラスパズルが、連絡先とSMSの許可を求めてたのを思い出した。クラスパズルの「設定」から「追加機能の権限」を開くと、今の設定を確かめられるよ。',
} satisfies MailTextInput;

export type PuzzlePermissionChoice = 'allow' | 'deny';
export function isPuzzlePermissionChoice(value: unknown): value is PuzzlePermissionChoice {
  return value === 'allow' || value === 'deny';
}
