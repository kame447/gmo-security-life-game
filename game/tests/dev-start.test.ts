import { describe, expect, it } from 'vitest';
import { createDevStartSave, DEV_START_SCENES } from '../src/app/dev-start';
import { activeSaveKey } from '../src/app/save-slot';
import { SAVE_KEY } from '../src/app/local-save';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { StoryDirector } from '../src/story/director';
import { storyExperienceEvents } from '../src/story/events';
import { SCHOOL_ENTRANCES } from '../src/story/experience/school-entrance';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { JH_ADMISSIONS, JH_CHECK_ID, jhEnrollmentFlag } from '../src/story/experience/jh-admissions';
import { parseStorySave } from '../src/story/state';
import { buildWorld } from '../src/world';

describe('developer start at high school', () => {
  it('builds a valid save at the start of the high-school stage for each course', () => {
    const world = buildWorld();
    for (const [id, { course }] of Object.entries(DEV_START_SCENES)) {
      const data = createDevStartSave(world, id as keyof typeof DEV_START_SCENES);
      const story = parseStorySave(data.story, STORY_EXPERIENCES.layout)!;
      expect(STORY_EXPERIENCES.layout.stages[story.stageIndex].id, id).toBe('high-school');
      expect(story).toMatchObject({ phase: 'stage', stepsDone: [] });
      const life = LifeState.from(data.life);
      expect(life.flag(jhEnrollmentFlag(course)), id).toBe(true);
      expect(life.checkResult(JH_CHECK_ID, 1)).toMatchObject({ succeeded: true, routeId: course });
      expect(life.experienced(JH_ADMISSIONS.exam)).toBe(true);
      expect(life.experienced(JH_ADMISSIONS.schoolChoice + '.admitted.1.' + course)).toBe(true);
      expect(life.experienced('story.jh.entrance')).toBe(true);
      expect(story.choices).toMatchObject({
        'story.jh.club': 'drawing', 'story.jh.first-account': 'friend-play',
        'story.jh.memo-link-ranking': 'private', 'story.jh.app-permission': 'deny',
        'story.jh.os-update': 'immediate', [JH_ADMISSIONS.application]: course,
      });
      for (const [eventId, choiceId] of Object.entries(story.choices)) {
        expect(life.chose(eventId, choiceId), eventId).toBe(true);
      }
      expect(life.experienced('story.jh.aoi.meet')).toBe(true);
      expect(life.experienced('story.haru.meet')).toBe(true);
      expect(life.relationship('school.junior-high.classmate').points).toBeGreaterThan(0);
      expect(life.relationship('town.park.friend').points).toBeGreaterThan(0);
      const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved: data.phone });
      expect(phone.friendAccounts.map(friend => friend.id).sort()).toEqual(['aoi', 'haru']);
      expect(phone.memoLinkProgress).toEqual({ installed: true, signedIn: true, playedWithHaru: true, haruExposure: 'private' });
      expect(phone.memoLinkPrivacy).toEqual({ ranking: false, history: false });
      expect(phone.puzzlePermissions).toBe('deny');
      expect(phone.softwareUpdate?.status).toBe('installed');
      expect(phone.installedAppState.installed).toEqual(['class-puzzle']);
      expect(phone.screenPinStatus).toBe('deferred');
      const director = StoryDirector.resume(story, new LifeEventDirector(storyExperienceEvents(life), life));
      expect(director.knowsFriend('aoi')).toBe(true);
      expect(director.knowsFriend('haru')).toBe(true);
      expect(data.phone?.owned).toBe(true);
      expect(data.assets?.items.some(item => item.itemId === 'transit-ic-card')).toBe(true);
    }
  });

  it('reunites with Aoi after the high-school ceremony without introducing her again', () => {
    const data = createDevStartSave(buildWorld(), 'hs-start-v2');
    const saved = parseStorySave(data.story, STORY_EXPERIENCES.layout)!;
    const school = SCHOOL_ENTRANCES['story.hs.entrance'];
    saved.entranceHomeroom = saved.entranceCeremony = 'story.hs.entrance';
    saved.stepsDone = ['story.hs.arrival.academic.meet'];
    const life = LifeState.from(data.life);
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true, saved: data.phone });
    const director = StoryDirector.resume(saved, new LifeEventDirector(storyExperienceEvents(life), life));
    director.attach({
      say: () => true, areaId: () => school.classroom, experienceAssets: new PlayerAssets(),
      hasMapInteraction: (a, key) => (school.gym === a && school.seat === key) ||
        (school.classroom === a && school.classroomSeat === key),
      warp: () => true, setPhoneOwned: () => {}, changeMoney: () => true,
      addItem: () => true, money: () => 30000, itemCount: () => 0, notice: () => {}, deliverMail: () => {},
      hasFriendContact: id => phone.friendAccounts.some(friend => friend.id === id),
      exchangeFriendContact: id => phone.exchangeFriendContact(id),
    });
    const before = phone.chatMessages('aoi').length;
    const reply = director.onMapEvent({ type: 'interact', areaId: school.classroom,
      eventKey: school.classmate, interactionId: school.classmate });
    expect(reply?.speaker).toBe('アオイ');
    expect(reply?.lines.join('')).toContain('高校でも同じクラスだね');
    expect(reply?.lines.join('')).not.toContain('私はアオイ');
    expect(phone.chatMessages('aoi')).toHaveLength(before);
  });

  it('uses its own save slot so the ordinary save is never touched', () => {
    expect(activeSaveKey('?localReview=hs-start')).toBe(`${SAVE_KEY}.review.hs-start`);
    expect(activeSaveKey('?localReview=hs-start-v2')).toBe(`${SAVE_KEY}.review.hs-start-v2`);
    expect(activeSaveKey('')).toBe(SAVE_KEY);
  });
});
