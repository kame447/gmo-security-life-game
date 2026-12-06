import { registerGameAccount } from './helpers/game-account';
import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';

const TOKEN = 'd'.repeat(64);

function picDays(): PhoneModel {
  const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
  phone.open(); phone.launch('store'); phone.installApp('picdays'); phone.launch('picdays');
  return phone;
}

describe('PicDays：いいね・フォロー・投稿はアカウントを作ってから', () => {
  it('lets a guest browse but not like, follow, post or add a story', () => {
    const phone = picDays();
    expect(phone.appHasAccount('picdays')).toBe(false);
    expect(phone.socialFeed.length).toBeGreaterThan(0);
    expect(phone.likeSocialPost('town-park')).toBe(false);
    expect(phone.followSocialAuthor('town-park')).toBe(false);
    expect(phone.publishDefaultSocialPost('park')).toBe(false);
    expect(phone.publishSocialStory('sky')).toBe(false);
    expect(phone.installedAppState.likes).toEqual([]);
    expect(phone.installedAppState.following).toEqual([]);
    expect(phone.installedAppState.posts).toEqual([]);
  });

  it('allows them right after creating an account in the app settings', () => {
    const phone = picDays();
    phone.navigate('preferences');
    expect(registerGameAccount(phone, 'picdays', TOKEN)).toBe(true);
    phone.launch('picdays');
    expect(phone.likeSocialPost('town-park')).toBe(true);
    expect(phone.followSocialAuthor('town-park')).toBe(true);
    expect(phone.publishDefaultSocialPost('park')).toBe(true);
    expect(phone.publishSocialStory('sky')).toBe(true);
  });

  it('keeps what a guest saved before this rule and still needs an account to change it', () => {
    const phone = picDays();
    const saved = phone.save();
    saved.installedApps = { ...saved.installedApps!, likes: ['town-park'], following: ['town-park'] };
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved });
    expect(restored.installedAppState.likes).toEqual(['town-park']);
    restored.open(); restored.launch('picdays');
    expect(restored.likeSocialPost('town-park')).toBe(false);
    expect(restored.installedAppState.likes).toEqual(['town-park']);
  });

  it('neither unlocks nor blocks the class puzzle, which has its own setup', () => {
    const phone = picDays();
    phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
    expect(phone.recordPuzzle(10)).toBe(false);
    phone.launch('picdays'); phone.navigate('preferences');
    expect(registerGameAccount(phone, 'picdays', TOKEN)).toBe(true);
    phone.launch('class-puzzle');
    expect(phone.recordPuzzle(10)).toBe(false);
    expect(registerGameAccount(phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    expect(phone.recordPuzzle(10)).toBe(true);
  });
});
