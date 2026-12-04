import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { PairPuzzle, parseInstalledApps } from '../src/phone/installed-apps';

describe('installed phone apps', () => {
  it('requires the store and installation before launch; keeps existing home apps', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    expect(phone.content.apps.map(a => a.id)).toEqual(['messages','mail','web','life','store','data']);
    expect(phone.save().installedApps).toBeUndefined();
    phone.open();
    expect(phone.launch('picdays')).toBe(false);
    expect(phone.installApp('picdays')).toBe(false);
    expect(phone.launch('store')).toBe(true);
    expect(phone.installApp('picdays')).toBe(true);
    expect(phone.installApp('picdays')).toBe(false);
    expect(phone.content.apps.some(a => a.id === 'picdays')).toBe(true);
    expect(phone.launch('picdays')).toBe(true);
  });
  it('saves likes, follows, posts and audience changes without affecting other apps', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.open(); phone.launch('store'); phone.installApp('picdays'); phone.launch('picdays');
    expect(phone.likeSocialPost('town-park')).toBe(true);
    expect(phone.followSocialAuthor('town-park')).toBe(true);
    expect(phone.publishSocialPost('park','friends')).toBe(true);
    const id = phone.installedAppState.posts[0].id;
    expect(phone.changeSocialAudience(id,'private')).toBe(true);
    expect(phone.publishSocialPost('real user data','public')).toBe(false);
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: phone.save() });
    expect(restored.installedAppState).toEqual(phone.installedAppState);
    expect(restored.isOpen).toBe(false);
    restored.open(); restored.launch('picdays');
    expect(restored.deleteSocialPost(id)).toBe(true);
    expect(restored.installedAppState.posts).toEqual([]);
    expect(restored.launch('web')).toBe(true);
  });
  it('repairs invalid local app data and preserves old save shape', () => {
    expect(parseInstalledApps({v:1,installed:['unknown','picdays','picdays'],likes:['town-park','invalid'],posts:[{id:1,topic:'park',audience:'friends'},{id:1,topic:'study',audience:'public'},{id:2,topic:'invalid',audience:'public'}]})).toEqual({
      v:1,installed:['picdays'],likes:['town-park'],following:[],posts:[{id:1,topic:'park',audience:'friends'}],puzzle:{completed:0,bestMoves:null}
    });
    expect(parseInstalledApps({v:2})).toBeUndefined();
  });
  it('allows repeating matching rounds without scoring life progress', () => {
    const round = new PairPuzzle(() => 0.5);
    expect(round.tiles.length).toBe(12);
    for (let n=0;n<6;n++) {
      const pair = round.tiles.flatMap((value,i) => value === n ? [i] : []);
      expect(round.flip(pair[0])).toBe(true);
      expect(round.flip(pair[0])).toBe(false);
      expect(round.flip(pair[1])).toBe(true);
    }
    expect(round.completed).toBe(true);
    expect(round.moves).toBe(6);
    expect(round.flip(0)).toBe(false);
    const phone = new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    phone.open(); phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
    expect(phone.recordPuzzle(6)).toBe(true);
    expect(phone.recordPuzzle(9)).toBe(true);
    expect(phone.installedAppState.puzzle).toEqual({completed:2,bestMoves:6});
    expect(phone.recordPuzzle(1)).toBe(false);
    phone.home(); expect(phone.recordPuzzle(6)).toBe(false);
  });
});
