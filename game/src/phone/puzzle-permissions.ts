import type { MailTextInput } from './mail/types';

export const PUZZLE_PERMISSIONS_EVENT_ID = 'story.jh.app-permission';
export const PUZZLE_PERMISSIONS_NOTICE = {
  from: 'クラスパズル',
  fromAddress: 'notice@class-puzzle.example',
  subject: 'フレンド招待とランキングのお知らせ',
  body: 'クラスパズルのアプリ内で、追加機能が使う権限を確認できます。対戦だけなら権限の追加は必要ありません。',
} satisfies MailTextInput;

export type PuzzlePermissionChoice = 'allow' | 'deny';
export function isPuzzlePermissionChoice(value: unknown): value is PuzzlePermissionChoice {
  return value === 'allow' || value === 'deny';
}
