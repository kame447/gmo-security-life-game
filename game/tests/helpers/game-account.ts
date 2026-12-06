import type { PhoneModel } from '../../src/phone/model';
import type { StoreAppId } from '../../src/phone/installed-apps';
import { GAME_MAIL_ADDRESS } from '../../src/phone/account-auth';

export function latestAppCode(phone: PhoneModel, id: StoreAppId, subject: string): string {
  const mail = phone.mails.find(item => item.fromAddress === 'security@'+id+'.example' && item.subject === subject);
  return mail?.body.match(/認証コード：([0-9]{6})/)?.[1] ?? '';
}

export function registerGameAccount(phone: PhoneModel, id: StoreAppId, token: string): boolean {
  return phone.startAppRegistration(id, token, GAME_MAIL_ADDRESS) === 'code-sent' &&
    phone.verifyAppRegistrationCode(id, latestAppCode(phone, id, 'アカウント登録認証コード')) === 'verified';
}
