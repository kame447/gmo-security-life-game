import { describe, expect, it } from 'vitest';
import { CHAT_PROTOTYPE } from '../src/data/chat-prototype';
import { ChatModel } from '../src/phone/chat/model';
import { PhoneModel } from '../src/phone/model';
import { PHONE_CONTENT } from '../src/phone/content';
import { StoryDirector } from '../src/story/director';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { STORY_EVENTS } from '../src/story/events';
import type { StoryInteraction } from '../src/story/friend-introductions';
import type { DialogReply } from '../src/events/dialog';
import { SCHOOL_ENTRANCES } from '../src/story/experience/school-entrance';

const phone = (owned = true, saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: owned, saved, clock: () => 0, epochClock: () => 1000 });
const names = (p: PhoneModel) => p.chatThreads.map(t => t.contact.name);
const event = (eventKey: string, areaId: string) => ({ type: 'interact' as const, areaId, interactionId: eventKey, eventKey });
function attach(story: StoryDirector, device: PhoneModel, nearbyFriend?: () => StoryInteraction | undefined, opened: DialogReply[] = [], ceremony = false) {
  story.attach({
    say: (speaker, lines, sources) => { opened.push({ speaker, lines: [...lines], sources }); return true; },
    warp: () => true, areaId: () => 'town-main',
    setPhoneOwned: owned => device.setOwned(owned),
    exchangeFriendContact: id => device.exchangeFriendContact(id),
    hasFriendContact: id => device.friendAccounts.some(friend => friend.id === id),
    nearbyFriend,
    hasMapInteraction: ceremony ? (areaId, eventKey) => Object.values(SCHOOL_ENTRANCES).some(school =>
      (school.gym === areaId && school.seat === eventKey) ||
      (school.classroom === areaId && school.classroomSeat === eventKey)) : undefined,
    changeMoney: () => true, addItem: () => true, money: () => 1000, itemCount: () => 0,
    notice: () => {}, deliverMail: () => {},
  });
}

describe('contact exchange in the story', () => {
  it('greets from the adjacent tile after the school opening and does not replay on reload', () => {
    const device = phone();
    const life = LifeState.fresh();
    const director = new LifeEventDirector(STORY_EVENTS, life);
    const saved = StoryDirector.newGame(director, true).save();
    saved.phase = 'stage';
    const nearby = () => event('school.classmate', 'school-classroom-interior');
    const opened: DialogReply[] = [];
    const early = StoryDirector.resume(saved, director);
    attach(early, device, nearby, opened);
    early.tick(0, true);
    expect(device.friendAccounts).toEqual([]);
    saved.stepsDone = ['story.jh.entrance'];
    const story = StoryDirector.resume(saved, director);
    attach(story, device, nearby, opened);
    story.tick(0, false);
    expect(opened).toHaveLength(0);
    story.tick(0, true);
    expect(opened[0]?.speaker).toBe('アオイ');
    expect(opened[0]?.lines[0]).toContain('私はアオイ');
    expect(opened[0]?.sources?.at(-1)?.voice).toBe('system');
    expect(device.chatMessages('aoi').map(message => message.id)).toEqual(['contact-exchanged-aoi']);
    expect(life.relationship('school.junior-high.classmate').points).toBe(1);
    expect(director.pending).toBeNull();
    const reloadedPhone = phone(true, device.save());
    const reloadedLife = LifeState.from(life.toJSON());
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(STORY_EVENTS, reloadedLife));
    attach(resumed, reloadedPhone, nearby, opened);
    resumed.tick(0, true);
    expect(opened).toHaveLength(1);
    expect(reloadedPhone.chatMessages('aoi')).toHaveLength(1);
    expect(resumed.knowsFriend('aoi')).toBe(true);
  });

  it.each([false, true])('does not introduce Aoi twice at the ceremony (previously known: %s)', known => {
    const device = phone();
    const state = LifeState.fresh();
    if (known) {
      state.record('story.jh.aoi.meet', null);
      device.exchangeFriendContact('aoi');
    }
    const life = new LifeEventDirector(STORY_EVENTS, state);
    const saved = StoryDirector.newGame(life).save();
    saved.phase = 'stage';
    saved.stageIndex = 0;
    saved.schoolOnboarding = true;
    saved.classConfirmed = true;
    saved.entranceHomeroom = 'story.jh.entrance';
    saved.entranceCeremony = 'story.jh.entrance';
    const story = StoryDirector.resume(saved, life);
    attach(story, device, undefined, [], true);
    const interaction = event('school.classmate', 'school-classroom-interior');
    const reply = story.onMapEvent(interaction);
    expect(reply?.speaker).toBe('アオイ');
    expect(reply?.lines.join('')).toContain('同じクラス');
    expect(reply?.lines.join('').match(/私はアオイ/g)?.length ?? 0).toBe(known ? 0 : 1);
    expect(story.stepsDone).toContain('story.jh.entrance');
    expect(device.chatMessages('aoi')).toHaveLength(1);
    const restored = phone(true, device.save());
    const resumed = StoryDirector.resume(story.save(), new LifeEventDirector(STORY_EVENTS, LifeState.from(state.toJSON())));
    attach(resumed, restored);
    const next = resumed.onMapEvent(interaction);
    expect(next?.lines.join('') ?? '').not.toContain('私はアオイ');
    expect(restored.chatMessages('aoi')).toHaveLength(1);
  });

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
    expect(park?.lines[0]).toBe('おっ、久しぶり！');
    expect(park?.lines.join('')).toContain('スマホもらったんだ！ それなら連絡先交換しようよ');
    expect(park?.lines.join('')).not.toMatch(/僕はハル|初めまして/);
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

  it('does not mention a new phone when an older save exchanges Haru’s contact later', () => {
    const device = phone();
    const life = new LifeEventDirector(STORY_EVENTS, new LifeState());
    const saved = StoryDirector.newGame(life).save();
    saved.phase = 'stage'; saved.stageIndex = 0; saved.errandsDone = ['park'];
    const story = StoryDirector.resume(saved, life); attach(story, device);
    const reply = story.onMapEvent(event('park.friend', 'town-main'));
    expect(reply?.speaker).toBe('ハル');
    expect(reply?.lines[0]).toContain('まだ連絡先交換してなかった');
    expect(reply?.lines.join('')).not.toMatch(/スマホもらった|僕はハル/);
    expect(device.chatMessages('friend').map(m => m.id)).toEqual(['contact-exchanged-haru']);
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
