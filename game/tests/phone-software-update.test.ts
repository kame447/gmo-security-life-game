import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { PHONE_BUDGET_PROTOTYPE } from '../src/phone/budget-config';
import { SOFTWARE_UPDATE_MAIL_ID, SOFTWARE_UPDATE_NOTICE, SOFTWARE_UPDATE_SCREEN } from '../src/phone/software-update';

const updateMail = { ...SOFTWARE_UPDATE_NOTICE, id: SOFTWARE_UPDATE_MAIL_ID, atMs: 1_000 };

describe('software update', () => {
  it('separates receiving, reading, checking, deferring and installing across a reload', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.open(); phone.launch('settings'); phone.navigate(SOFTWARE_UPDATE_SCREEN);
    expect(phone.installSoftwareUpdate()).toBe(false);
    expect(phone.save().softwareUpdate).toBeUndefined();
    phone.close();
    expect(phone.deliverMail(updateMail).ok).toBe(true);
    expect(phone.deliverMail(updateMail).ok).toBe(false);
    expect(phone.mails.filter(mail => mail.id === updateMail.id)).toHaveLength(1);
    expect(phone.softwareUpdate).toEqual({ status: 'available', checked: false });
    expect(phone.mails.find(mail => mail.id === updateMail.id)?.read).toBe(false);
    phone.open(); phone.launch('mail'); phone.openMail(updateMail.id);
    expect(phone.currentMail?.read).toBe(true);
    expect(phone.softwareUpdate).toEqual({ status: 'available', checked: false });
    expect(phone.installSoftwareUpdate()).toBe(false);
    phone.launch('settings'); phone.navigate(SOFTWARE_UPDATE_SCREEN);
    expect(phone.softwareUpdate).toEqual({ status: 'available', checked: true });
    expect(phone.deferSoftwareUpdate()).toBe(true);
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: phone.save() });
    expect(restored.softwareUpdate).toEqual({ status: 'deferred', checked: true });
    expect(restored.mails.find(mail => mail.id === updateMail.id)?.read).toBe(true);
    restored.open(); restored.launch('settings'); restored.navigate(SOFTWARE_UPDATE_SCREEN);
    expect(restored.installSoftwareUpdate()).toBe(true);
    expect(restored.installSoftwareUpdate()).toBe(false);
    expect(restored.deferSoftwareUpdate()).toBe(false);
    expect(new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: restored.save() }).softwareUpdate)
      .toEqual({ status: 'installed', checked: true });
  });

  it('keeps legacy phone acquisition and installs independent of the update', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false });
    phone.restoreLegacySoftwareUpdate('immediate');
    expect(phone.save().softwareUpdate).toBeUndefined();
    phone.setOwned(true, true);
    expect(phone.screenPinStatus).toBe('setup');
    expect(phone.save().softwareUpdate).toBeUndefined();
    phone.open(); phone.deferScreenPin(); phone.launch('store'); phone.installApp('picdays');
    phone.restoreLegacySoftwareUpdate('later');
    expect(phone.softwareUpdate).toEqual({ status: 'deferred', checked: true });
    phone.restoreLegacySoftwareUpdate('now');
    expect(phone.softwareUpdate).toEqual({ status: 'deferred', checked: true });
    expect(phone.installedAppState.installed).toEqual(['picdays']);
    expect(phone.mails.some(mail => mail.id === updateMail.id)).toBe(false);
  });

  it.each(['now', 'immediate'])('maps the legacy %s choice to installed', choice => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.restoreLegacySoftwareUpdate(choice);
    expect(phone.softwareUpdate).toEqual({ status: 'installed', checked: true });
  });

  it('leaves the update available if communication is blocked and allows a retry', () => {
    const budgetConfig = { ...PHONE_BUDGET_PROTOTYPE, exhaustion: 'block-network' as const };
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, budgetConfig,
      saved: { v: 1, owned: true, dataBudget: { v: 1, remainingMb: 0 } } });
    expect(phone.deliverMail(updateMail).ok).toBe(true);
    phone.open(); phone.launch('settings'); phone.navigate(SOFTWARE_UPDATE_SCREEN);
    expect(phone.installSoftwareUpdate()).toBe(false);
    expect(phone.softwareUpdate).toEqual({ status: 'available', checked: true });
    phone.replenishData(1);
    expect(phone.installSoftwareUpdate()).toBe(true);
  });
});
