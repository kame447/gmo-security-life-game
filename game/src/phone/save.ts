import { parsePhoneDataSave, type PhoneDataSave } from './budget';
import { PHONE_BUDGET_PROTOTYPE, type PhoneBudgetConfig } from './budget-config';
import { parseChatSave } from './chat/codec';
import type { ChatSave } from './chat/types';
import { parseMailSave } from './mail/codec';
import { parseScreenPin, type ScreenPinSave } from './screen-pin';
import type { MailSave } from './mail/types';
import { parseInstalledApps, type InstalledAppsSave } from './installed-apps';
import { parseSoftwareUpdate, type SoftwareUpdateSave } from './software-update';

/** Shared DTO and codec; independent of phone content, navigation, UI and clocks. */
export interface PhoneSave {
  v: 1;
  owned: boolean;
  /** Only a fictional game token; absent in legacy saves. */
  screenPin?: ScreenPinSave;
  installedApps?: InstalledAppsSave;
  softwareUpdate?: SoftwareUpdateSave;
  dataBudget: PhoneDataSave;
  /** Legacy callers may omit it; ChatModel then initializes its default content. */
  chat?: ChatSave;
  /** Saves from before the mail app omit it; MailModel then starts from its default content. */
  mail?: MailSave;
}

export function parsePhoneSave(raw: unknown, initialOwned: boolean,
  config: Readonly<PhoneBudgetConfig> = PHONE_BUDGET_PROTOTYPE): PhoneSave {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const value = raw as Partial<PhoneSave>;
    if (value.v === 1 && typeof value.owned === 'boolean') {
      const screenPin = parseScreenPin(value.screenPin);
      const installedApps = parseInstalledApps(value.installedApps);
      const softwareUpdate = parseSoftwareUpdate(value.softwareUpdate);
      return { v: 1, owned: value.owned, ...(screenPin ? { screenPin } : {}), ...(installedApps?.installed.length ? { installedApps } : {}), dataBudget: parsePhoneDataSave(value.dataBudget, config),
        ...(softwareUpdate ? { softwareUpdate } : {}),
        ...(value.chat === undefined ? {} : { chat: parseChatSave(value.chat) }),
        ...(value.mail === undefined ? {} : { mail: parseMailSave(value.mail) }) };
    }
  }
  return { v: 1, owned: initialOwned, dataBudget: parsePhoneDataSave(undefined, config) };
}
