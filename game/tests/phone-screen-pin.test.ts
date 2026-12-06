import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { parsePhoneSave } from '../src/phone/save';
import { SCREEN_LOCK_IDLE_MS, encodeScreenPin, pinDisplay } from '../src/phone/screen-pin';

describe('fictional screen PIN lifecycle', () => {
  it('accepts any four-digit game PIN, preserves leading zeroes and supports old saves', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false });
    phone.setOwned(true, true); phone.open();
    const id = encodeScreenPin('0428')!;
    expect(encodeScreenPin('123')).toBeUndefined();
    expect(encodeScreenPin('12x4')).toBeUndefined();
    expect(pinDisplay(id)).toBe('0428');
    expect(phone.configureScreenPin(id)).toBe(true);
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: phone.save() });
    restored.open();
    expect(restored.unlockScreen(encodeScreenPin('0429'))).toBe(false);
    expect(restored.screenPinReminder()).toBe('0428');
    expect(restored.unlockScreen(encodeScreenPin('0428'))).toBe(true);
    const old = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: { ...phone.save(), screenPin: 'pin-0-0' } });
    old.open();
    expect(old.unlockScreen(encodeScreenPin('2715'))).toBe(true);
    expect(parsePhoneSave({ ...phone.save(), screenPin: 'pin-game-0428' }, true).screenPin).toBe(id);
  });

  it('offers setup only on acquisition, without generating a credential', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false });
    expect(phone.open()).toBe(false);
    expect(phone.configureScreenPin('pin-0-0')).toBe(false);
    phone.setOwned(true, true);
    expect(phone.screenPinStatus).toBe('setup');
    expect(phone.save().screenPin).toBe('setup');
    phone.open();
    expect(phone.configureScreenPin('1234')).toBe(false);
    expect(phone.configureScreenPin('pin-0-3')).toBe(false);
    expect(phone.configureScreenPin('pin-0-1')).toBe(true);
    expect(phone.screenPinStatus).toBe('configured');
    expect(phone.save().screenPin).toBe('pin-0-1');
    expect(phone.launch('web')).toBe(true);
  });

  it('locks on reload, rejects mismatched PINs and resumes ordinary phone use', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false });
    phone.setOwned(true, true); phone.open(); phone.configureScreenPin('pin-1-2');
    const saved = phone.save();
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved });
    expect(restored.screenPinStatus).toBe('locked');
    expect(restored.screenPinReminder()).toBeUndefined();
    restored.open();
    expect(restored.launch('web')).toBe(false);
    expect(restored.openNotification('sample')).toBe(false);
    expect(restored.unlockScreen('pin-0-0')).toBe(false);
    expect(restored.configureScreenPin('pin-0-0')).toBe(false);
    expect(restored.screenPinReminder()).toBe('4662');
    expect(restored.unlockScreen('pin-1-2')).toBe(true);
    expect(restored.launch('web')).toBe(true);
    expect(restored.save().screenPin).toBe(saved.screenPin);
  });

  it('does not demand a PIN every time the phone is briefly closed', () => {
    let now = 0;
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false, clock: () => now });
    phone.setOwned(true, true); phone.open(); phone.configureScreenPin('pin-2-0');
    phone.close(); now += SCREEN_LOCK_IDLE_MS - 1; phone.open();
    expect(phone.screenPinStatus).toBe('configured');
    phone.close(); now += SCREEN_LOCK_IDLE_MS; phone.open();
    expect(phone.screenPinStatus).toBe('locked');
    expect(phone.unlockScreen('pin-2-0')).toBe(true);
    expect(phone.lockScreen()).toBe(true);
    expect(phone.launch('messages')).toBe(false);
  });

  it('allows postponement and later setup without affecting legacy saves', () => {
    const legacy = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    const old = legacy.save();
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: old });
    restored.open();
    expect(restored.screenPinStatus).toBe('unavailable');
    expect(restored.launch('messages')).toBe(true);
    expect(restored.save().screenPin).toBeUndefined();
    restored.home(); expect(restored.configureScreenPin('pin-1-0')).toBe(true);
    expect(parsePhoneSave({ ...old, screenPin: '1234' }, true).screenPin).toBeUndefined();
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false });
    phone.setOwned(true, true); phone.open();
    expect(phone.deferScreenPin()).toBe(true);
    expect(phone.save().screenPin).toBe('deferred');
    expect(phone.configureScreenPin('pin-1-1')).toBe(true);
    expect(phone.configureScreenPin('pin-2-2')).toBe(true);
    expect(phone.save().screenPin).toBe('pin-2-2');
  });
});

describe('freely chosen PIN',()=>{
  it('preserves every four-digit number including leading zeros, without storing the literal number',()=>{
    const tokens=new Set<string>();
    for(let n=0;n<10000;n++){
      const digits=String(n).padStart(4,'0'), token=encodeScreenPin(digits)!;
      tokens.add(token);expect(pinDisplay(token)).toBe(digits);
    }
    expect(tokens.size).toBe(10000);
    expect(encodeScreenPin('123')).toBeUndefined();
    expect(encodeScreenPin('12345')).toBeUndefined();
    expect(encodeScreenPin('abcd')).toBeUndefined();
  });
  it('sets and changes PIN from settings and supports old IDs',()=>{
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    phone.open();phone.launch('settings');
    expect(phone.configureScreenPin(encodeScreenPin('0057'))).toBe(true);
    expect(phone.lockScreen()).toBe(true);
    expect(phone.unlockScreen(encodeScreenPin('0058'))).toBe(false);
    expect(phone.unlockScreen(encodeScreenPin('0057'))).toBe(true);
    phone.launch('settings');expect(phone.configureScreenPin(encodeScreenPin('7824'))).toBe(true);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    restored.open();expect(restored.unlockScreen(encodeScreenPin('7824'))).toBe(true);
    const old=new PhoneModel(PHONE_CONTENT,{initialOwned:true,saved:{...phone.save(),screenPin:'pin-1-2'}});
    old.open();expect(old.unlockScreen(encodeScreenPin('4662'))).toBe(true);
  });
});
