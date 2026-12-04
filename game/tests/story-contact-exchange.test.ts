import { describe, expect, it } from 'vitest';
import { CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { ChatModel } from '../src/phone/chat/model';
import { PhoneModel } from '../src/phone/model';
import { PHONE_CONTENT } from '../src/phone/content';
import { StoryDirector } from '../src/story/director';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { STORY_EVENTS } from '../src/story/events';

const phone = (owned = true, saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: owned, saved, clock: () => 0, epochClock: () => 1000 });
const names = (p: PhoneModel) => p.chatThreads.map(t => t.contact.name);
const event = (eventKey: string, areaId: string) => ({ type: 'interact' as const, areaId, interactionId: eventKey, eventKey });
function attach(story: StoryDirector, device: PhoneModel) {
  story.attach({
    say: () => true, warp: () => true, areaId: () => 'town-main',
    setPhoneOwned: owned => device.setOwned(owned),
    exchangeFriendContact: id => device.exchangeFriendContact(id),
    changeMoney: () => true, addItem: () => true, money: () => 1000, itemCount: () => 0,
    notice: () => {}, deliverMail: () => {},
  });
}

describe('contact exchange in the story', () => {
  it('starts with parents only, including when the phone is first acquired', () => {
    const device = phone(false);
    const story = StoryDirector.newGame(new LifeEventDirector(STORY_EVENTS, new LifeState()));
    attach(story, device);
    expect(device.isOwned).toBe(false);
    expect(device.exchangeFriendContact('haru')).toBe(false);
    expect(names(device)).toEqual(['お父さん','お母さん']);
    story.onMapEvent(event('home.mother','home-family-interior'));
    expect(device.isOwned).toBe(true);
    expect(names(device)).toEqual(['お父さん','お母さん']);
    expect(device.friendAccounts).toEqual([]);
    // Walking by or talking to a different person cannot register a friend.
    story.onMapEvent({type:'area-enter',areaId:'town-main'});
    story.onMapEvent(event('school.teacher','school-classroom-interior'));
    expect(names(device)).toEqual(['お父さん','お母さん']);
    const park = story.onMapEvent(event('park.friend','town-main'));
    expect(park?.speaker).toBe('ハル');
    expect(park?.lines.join('')).toContain('連絡先交換しようよ');
    expect(names(device)).toEqual(['お父さん','お母さん','ハル']);
    expect(device.friendAccounts.map(f=>f.name)).toEqual(['ハル']);
    expect(device.chatMessages('friend').map(m=>m.id)).toEqual(['contact-exchanged-haru']);
    story.onMapEvent(event('park.friend','town-main'));
    expect(device.chatMessages('friend')).toHaveLength(1);
    const restored = phone(false, device.save());
    expect(names(restored)).toEqual(names(device));
    expect(restored.chatMessages('friend')).toEqual(device.chatMessages('friend'));
    expect(restored.exchangeFriendContact('haru')).toBe(false);
  });

  it('adds Aoi only through a real school interaction, keeping other events intact', () => {
    const device = phone();
    const life = new LifeEventDirector(STORY_EVENTS, new LifeState());
    const saved = StoryDirector.newGame(life).save();
    saved.phase='stage'; saved.stageIndex=0; saved.stepsDone=['story.jh.entrance'];
    const story = StoryDirector.resume(saved, life); attach(story,device);
    expect(names(device)).toEqual(['お父さん','お母さん']);
    story.onMapEvent({type:'area-enter',areaId:'school-classroom-interior'});
    expect(device.friendAccounts).toEqual([]);
    const reply = story.onMapEvent(event('school.classmate','school-classroom-interior'));
    expect(reply?.speaker).toBe('アオイ');
    expect(reply?.lines.join('')).toContain('連絡先を交換');
    expect(device.friendAccounts.map(f=>f.name)).toEqual(['アオイ']);
    expect(device.socialFeed.some(post=>post.authorId==='aoi')).toBe(true);
    expect(life.pending?.event.id).toBe('story.optional.jh.lunch');
    expect(phone(true,device.save()).chatMessages('aoi')).toEqual(device.chatMessages('aoi'));
  });

  it('preserves an unowned legacy chat until acquisition, then migrates without losing used history', () => {
    const legacy = new ChatModel(CHAT_PROTOTYPE);
    legacy.sendMessage('friend', '残しておく会話', 100);
    const saved = { ...phone(false).save(), chat: legacy.save() };
    const device = phone(false, saved);
    expect(device.save().chat).toEqual(saved.chat);
    device.setOwned(true);
    expect(device.chatMessages('friend')).toEqual(legacy.messages('friend'));
    expect(names(device)).toContain('お父さん');
    expect(names(device)).toContain('お母さん');
    expect(names(device)).not.toContain('知り合い');
    expect(phone(true, device.save()).save().chat).toEqual(device.save().chat);
  });

  it('migrates only the untouched review contacts and preserves used conversations', () => {
    const seed = new ChatModel(CHAT_PROTOTYPE);
    const legacy = { ...phone().save(), chat: seed.save() };
    expect(names(phone(true,legacy)).sort()).toEqual(['お父さん','お母さん'].sort());
    seed.sendMessage('friend','以前の会話を残す',100);
    const used = phone(true,{...legacy,chat:seed.save()});
    expect(used.chatMessages('friend')).toEqual(seed.messages('friend'));
    expect(used.chatThreads.some(t=>t.contact.name==='知り合い')).toBe(false);
    expect(used.friendAccounts).toEqual([]);
    expect(used.exchangeFriendContact('haru')).toBe(true);
    expect(used.chatMessages('friend').slice(0,-1)).toEqual(seed.messages('friend'));
  });
});
