
import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { parseInstalledApps } from '../src/phone/installed-apps';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { EXPERIENCE_STEP_LAYOUT, newStoryState } from '../src/story/state';
import { HS_FESTIVAL_PHOTO_ID, HS_PHOTO_FOLLOWUP_ID, HS_SNS_PROFILE_ID, HS_TRIP_PHOTO_ID } from '../src/story/experience/hs-photo';
import { deliverPicDaysInvite } from '../src/story/experience/hs-registration';
import { PlayerAssets } from '../src/state/assets';
import { registerGameAccount } from './helpers/game-account';
import { FRIEND_INTRODUCTIONS } from '../src/story/friend-introductions';

const createPhone = (saved?: unknown) => new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved, clock: () => 0, epochClock: () => 1000 });
const profile = { audience: 'public' as const, birthday: true, pet: true, school: false };
const aoi = { type: 'interact' as const, eventKey: 'school.high.friend', interactionId: 'high-school-classmate', areaId: 'high-school-interior' };
function installed(device: PhoneModel) {
  device.open(); expect(device.launch('store')).toBe(true);
  expect(device.installApp('picdays')).toBe(true); expect(device.launch('picdays')).toBe(true);
}
function register(device: PhoneModel) {
  expect(registerGameAccount(device, 'picdays', 'd'.repeat(64))).toBe(true);
}
function atStep(stepId: string, device: PhoneModel, life = new LifeState(), choices: Record<string, string> = {}) {
  const stageIndex = 1;
  const stage = STORY_EXPERIENCES.layout.stages[stageIndex];
  const index = stage.steps.findIndex(step => step.eventId === stepId);
  expect(index).toBeGreaterThanOrEqual(0);
  const saved = { ...newStoryState(EXPERIENCE_STEP_LAYOUT, STORY_EXPERIENCES.layout), phase: 'stage' as const,
    stageIndex, stepsDone: stage.steps.slice(0,index).map(step => step.eventId), choices };
  const events = new LifeEventDirector(storyExperienceEvents(life),life);
  const story = StoryDirector.resume(saved,events);
  const assets = new PlayerAssets();
  const location = stage.steps[index].trigger;
  const areaId = location.kind === 'place' ? location.place.areaIds[0] : aoi.areaId;
  story.attach({ experienceAssets: assets, say: () => true, warp: () => true, areaId: () => areaId,
    setPhoneOwned: owned => device.setOwned(owned), picDaysProgress: () => device.picDaysProgress,
    exchangeFriendContact: id => device.exchangeFriendContact(id), hasFriendContact: id => device.friendAccounts.some(friend => friend.id === id),
    changeMoney: () => true, money: () => 1000, addItem: () => true, itemCount: () => 0,
    notice: () => {}, deliverMail: () => {} });
  expect(story.currentStep?.eventId).toBe(stepId);
  return { story, events, life };
}

describe('high-school PicDays integration', () => {
  it('uses actual profile and follow actions instead of a map choice, including after restoring the phone', () => {
    const device = createPhone();
    const { story, events, life } = atStep(HS_SNS_PROFILE_ID,device);
    expect(story.status().detail).toContain('連絡先');
    expect(deliverPicDaysInvite(story.experiencePosition,device,1000)).toBe(false);
    expect(story.onMapEvent(aoi)?.lines.join('')).toContain('PicDays');
    expect(events.pending).toBeNull();
    expect(device.friendAccounts.some(f => f.id === 'aoi')).toBe(true);
    expect(deliverPicDaysInvite(story.experiencePosition,device,1000)).toBe(true);
    expect(deliverPicDaysInvite(story.experiencePosition,device,1001)).toBe(true);
    expect(device.chatMessages('aoi').filter(m => m.id === 'hs-picdays-invite')).toHaveLength(1);
    expect(story.status().detail).toContain('ストア');
    installed(device);
    expect(device.savePicDaysProfile(profile)).toBe(false);
    expect(story.status().detail).toContain('登録');
    register(device);
    expect(story.status().detail).toContain('プロフィール');
    expect(device.savePicDaysProfile(profile)).toBe(true);
    expect(story.status().detail).toContain('フォロー');
    story.tick(0,true);
    expect(story.currentStep?.eventId).toBe(HS_SNS_PROFILE_ID);
    expect(device.followSocialAuthor('aoi-books')).toBe(true);
    const restored = createPhone(device.save());
    expect(restored.picDaysProgress).toMatchObject({installed:true,signedIn:true,profileChoice:'all',followedAoi:true});
    story.tick(0,false);
    expect(story.choices[HS_SNS_PROFILE_ID]).toBeUndefined();
    device.close();
    story.tick(0,true);
    expect(story.choices[HS_SNS_PROFILE_ID]).toBe('all');
    expect(life.chose(HS_SNS_PROFILE_ID,'all')).toBe(true);
    expect(story.stepsDone).toContain(HS_SNS_PROFILE_ID);
    expect(story.currentStep?.eventId).not.toBe(HS_SNS_PROFILE_ID);
  });
  it('recovers a missing contact in an older save only when talking to Aoi', () => {
    const device = createPhone(), life = new LifeState();
    life.record(FRIEND_INTRODUCTIONS.aoi.eventId,null);
    const { story, events } = atStep(HS_SNS_PROFILE_ID,device,life);
    expect(deliverPicDaysInvite(story.experiencePosition,device,1000)).toBe(false);
    expect(story.onMapEvent(aoi)?.lines.join('')).toContain('PicDays');
    expect(events.pending).toBeNull();
    expect(device.friendAccounts.some(f => f.id === 'aoi')).toBe(true);
  });
  it('uses the effective private-account audience and preserves fictional fields on reload', () => {
    const device = createPhone(); device.exchangeFriendContact('aoi');
    installed(device); register(device);
    device.navigate('preferences');
    expect(device.setSocialPrivacy({privateAccount:true,posts:'public',stories:'public'})).toBe(true);
    device.launch('picdays');
    expect(device.savePicDaysProfile(profile)).toBe(true);
    expect(device.picDaysProgress.profileChoice).toBe('friends-extra');
    expect(device.installedAppState.picDaysProfile?.audience).toBe('friends');
    expect(createPhone(device.save()).picDaysProgress.profileChoice).toBe('friends-extra');
  });
  it.each(['ask', 'leave'] as const)('publishes the festival photo after trip=%s and retains its masks and audience', tripChoice => {
    const device = createPhone(); device.exchangeFriendContact('aoi'); installed(device); register(device);
    const { story, events, life } = atStep(HS_FESTIVAL_PHOTO_ID,device,new LifeState(),{[HS_TRIP_PHOTO_ID]:tripChoice});
    expect(story.onMapEvent({ ...aoi, areaId: 'high-school-classroom-2-1' })?.lines.join('')).toContain('PicDays');
    expect(events.pending).toBeNull();
    story.tick(0,true);
    expect(story.currentStep?.eventId).toBe(HS_FESTIVAL_PHOTO_ID);
    expect(story.completePicDaysMessage('consult')).toBeNull();
    const photo = { audience:'public' as const, covered:['name-tag' as const] };
    expect(device.publishPicDaysFestivalPhoto(photo)).toBe(true);
    expect(device.publishPicDaysFestivalPhoto(photo)).toBe(false);
    expect(createPhone(device.save()).installedAppState.picDaysFestivalPhoto).toEqual(photo);
    device.close(); story.tick(0,true);
    expect(life.chose(HS_FESTIVAL_PHOTO_ID,'public-partial')).toBe(true);
    expect(story.choices[HS_FESTIVAL_PHOTO_ID]).toBe('public-partial');
    expect(story.stepsDone).toContain(HS_FESTIVAL_PHOTO_ID);
    expect(story.currentStep?.eventId).toBe(HS_PHOTO_FOLLOWUP_ID);
    expect(life.experienced(HS_PHOTO_FOLLOWUP_ID)).toBe(false);
    expect(story.status().detail).toContain('メッセージ');
    expect(story.completePicDaysMessage('consult')?.choice.id).toBe('consult');
    expect(story.completePicDaysMessage('consult')).toBeNull();
    expect(life.chose(HS_PHOTO_FOLLOWUP_ID,'consult')).toBe(true);
    device.open(); device.launch('picdays');
    expect(device.removePicDaysFestivalPhoto()).toBe(true);
    expect(createPhone(device.save()).installedAppState.picDaysFestivalPhoto).toBeUndefined();
  });
  it('ignores malformed or unrelated profile and photo save data', () => {
    const base = {v:1,installed:['picdays'],likes:[],following:[],posts:[],puzzle:{completed:0,bestMoves:null}};
    expect(parseInstalledApps({...base,picDaysProfile:{...profile,pet:'true'}})?.picDaysProfile).toBeUndefined();
    expect(parseInstalledApps({...base,picDaysFestivalPhoto:{audience:'public',covered:['invalid']}})?.picDaysFestivalPhoto).toBeUndefined();
    expect(parseInstalledApps({...base,installed:[],picDaysProfile:profile})?.picDaysProfile).toBeUndefined();
  });
});


describe('PicDays photo response actions', () => {
  it('keeps the evidence and completed actions across reload, deletes the real post, and blocks/report once', () => {
    let device = createPhone(); installed(device); register(device);
    const photo = { audience: 'public' as const, covered: ['name-tag' as const] };
    expect(device.publishPicDaysFestivalPhoto(photo)).toBe(true);
    expect(device.takePicDaysSafetyAction('report')).toBe(false);
    expect(device.takePicDaysSafetyAction('remove-photo')).toBe(false);
    for (const action of ['save-message', 'consult', 'remove-photo', 'block', 'report'] as const) {
      expect(device.takePicDaysSafetyAction(action)).toBe(true);
      expect(device.takePicDaysSafetyAction(action)).toBe(false);
      device = createPhone(device.save()); device.open(); device.launch('picdays');
      expect(device.picDaysSafety?.completed).toContain(action);
      expect(device.picDaysSafety?.savedPhoto).toEqual(photo);
    }
    expect(device.installedAppState.picDaysFestivalPhoto).toBeUndefined();
    expect(device.picDaysSafety?.completed).toEqual(['save-message', 'consult', 'remove-photo', 'block', 'report']);
    const snapshot = device.picDaysSafety!; snapshot.completed.length = 0;
    expect(device.picDaysSafety?.completed).toHaveLength(5);
  });
  it('can preserve a message after the player already removed their own post', () => {
    const device = createPhone(); installed(device); register(device);
    expect(device.takePicDaysSafetyAction('save-message')).toBe(true);
    expect(device.picDaysSafety?.savedPhoto).toBeUndefined();
    expect(device.takePicDaysSafetyAction('consult')).toBe(true);
    expect(device.takePicDaysSafetyAction('remove-photo')).toBe(true);
  });
  it('rejects an out-of-order completion list and ignores data without PicDays', () => {
    const base = {v:1,installed:['picdays'],likes:[],following:[],posts:[],puzzle:{completed:0,bestMoves:null}};
    expect(parseInstalledApps({...base,picDaysSafety:{completed:['report']}})?.picDaysSafety).toBeUndefined();
    expect(parseInstalledApps({...base,picDaysSafety:{completed:['save-message','save-message']}})?.picDaysSafety).toBeUndefined();
    expect(parseInstalledApps({...base,installed:[],picDaysSafety:{completed:['save-message']}})?.picDaysSafety).toBeUndefined();
  });
});
