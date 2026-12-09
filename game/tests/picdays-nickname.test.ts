import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { PICDAYS_DEFAULT_NICKNAME, parsePicDaysProfile, picDaysNickname } from '../src/phone/picdays-story';
import { registerGameAccount } from './helpers/game-account';

const createPhone = (saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved, clock: () => 0, epochClock: () => 1000 });
const base = { audience: 'public' as const, birthday: true, pet: false, school: false };

function signedIn(device: PhoneModel) {
  device.open(); expect(device.launch('store')).toBe(true);
  expect(device.installApp('picdays')).toBe(true); expect(device.launch('picdays')).toBe(true);
  expect(registerGameAccount(device, 'picdays', 'd'.repeat(64))).toBe(true);
}

describe('PicDays のニックネーム（#437）', () => {
  it('旧セーブ（ニックネームなし）は従来の名前「ひかり」で表示され、読み込みで失われない', () => {
    const legacy = parsePicDaysProfile(base);
    expect(legacy).toEqual(base);
    expect(picDaysNickname(legacy)).toBe(PICDAYS_DEFAULT_NICKNAME);
    expect(PICDAYS_DEFAULT_NICKNAME).toBe('ひかり');
  });

  it('付けたニックネームは保存して再開したあとも残り、あとから変更できる', () => {
    const device = createPhone(); signedIn(device);
    expect(device.savePicDaysProfile({ ...base, nickname: '  そら ' })).toBe(true);
    expect(device.installedAppState.picDaysProfile?.nickname).toBe('そら');
    const restored = createPhone(device.save());
    expect(restored.installedAppState.picDaysProfile?.nickname).toBe('そら');
    restored.open(); expect(restored.launch('picdays')).toBe(true);
    expect(restored.savePicDaysProfile({ ...base, nickname: 'うみ' })).toBe(true);
    expect(createPhone(restored.save()).installedAppState.picDaysProfile?.nickname).toBe('うみ');
  });

  it('空や長すぎる名前は保存されず、判定用の選択（profileChoice）は表示名に依存しない', () => {
    expect(parsePicDaysProfile({ ...base, nickname: '   ' })?.nickname).toBeUndefined();
    expect(parsePicDaysProfile({ ...base, nickname: 'あ'.repeat(25) })?.nickname).toBeUndefined();
    expect(parsePicDaysProfile({ ...base, nickname: 'あ'.repeat(24) })?.nickname).toBe('あ'.repeat(24));
    expect(parsePicDaysProfile({ ...base, nickname: 'そ\u202Eら\u200B' })?.nickname).toBe('そら');
    const a = createPhone(), b = createPhone(); signedIn(a); signedIn(b);
    a.savePicDaysProfile({ ...base, nickname: 'そら' }); b.savePicDaysProfile({ ...base, nickname: 'ひかり' });
    expect(a.picDaysProgress.profileChoice).toBe(b.picDaysProgress.profileChoice);
  });
});
