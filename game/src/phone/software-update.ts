import type { MailTextInput } from './mail/types';

export const SOFTWARE_UPDATE_EVENT_ID = 'story.jh.os-update';
export const SOFTWARE_UPDATE_MAIL_ID = 'story.' + SOFTWARE_UPDATE_EVENT_ID;
export const SOFTWARE_UPDATE_SCREEN = 'software-update';
export const SOFTWARE_UPDATE_RELEASE = {
  previousVersion: '1.0',
  version: '1.1',
  description: '不正なアプリから端末を守るための修正を含みます。',
} as const;

export const SOFTWARE_UPDATE_NOTICE = {
  from: '端末のお知らせ',
  fromAddress: 'update@device.example',
  subject: 'ソフトウェアアップデートのお知らせ',
  body: 'バージョン ' + SOFTWARE_UPDATE_RELEASE.version + ' が利用できます。' +
    SOFTWARE_UPDATE_RELEASE.description + '\nスマホの「設定」から「ソフトウェアアップデート」を開くと、更新内容を確認できます。',
} satisfies MailTextInput;

export interface SoftwareUpdateSave {
  status: 'available' | 'deferred' | 'installed';
  checked: boolean;
}

export function parseSoftwareUpdate(raw: unknown): SoftwareUpdateSave | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { status, checked } = raw as Partial<SoftwareUpdateSave>;
  if (status !== 'available' && status !== 'deferred' && status !== 'installed') return;
  return { status, checked: checked === true || status !== 'available' };
}

export function legacySoftwareUpdate(choice: string | undefined): SoftwareUpdateSave | undefined {
  if (choice === 'later') return { status: 'deferred', checked: true };
  if (choice === 'now' || choice === 'immediate') return { status: 'installed', checked: true };
}
