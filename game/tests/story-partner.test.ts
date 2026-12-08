import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { partnerChat, partnerPlacements, PARTNER_EVENT_IDS } from '../src/story/partner';
import { buildWorld } from '../src/world';
import { hasAuthoredCharacter } from '../src/render/people/profiles';

const life = (gender: 'female' | 'male' | 'unspecified') => LifeState.create({ profile: { gender, personality: 'balanced' } });
const text = (value: unknown) => JSON.stringify(value);

describe('the partner follows the protagonist (#290)', () => {
  it('keeps Aoi as the partner for a male or unspecified protagonist', () => {
    for (const gender of ['male', 'unspecified'] as const) {
      const events = new Map(storyExperienceEvents(life(gender)).map(event => [event.id, event]));
      const confession = events.get('story.univ.confession')!;
      expect(confession.speaker).toBe('アオイ');
      expect(text(confession.intro)).toContain('アオイ');
    }
  });

  it('makes Haru the partner for a female protagonist, in every partner event', () => {
    const events = new Map(storyExperienceEvents(life('female')).map(event => [event.id, event]));
    for (const id of PARTNER_EVENT_IDS) {
      if (id.startsWith('story.later.reunion') || id === 'story.later.week') continue; // 再会はアオイになる（下のテスト）
      const event = events.get(id);
      if (!event) continue;
      const all = text([event.speaker, event.title, event.intro, event.prompt, event.choices]);
      expect(all, id).not.toContain('アオイ');
    }
    const confession = events.get('story.univ.confession')!;
    expect(confession.speaker).toBe('ハル');
    expect(text(confession.choices)).toContain('ハルと、これからも会う約束をして付き合い始めた');
    // Outside the partner events, Aoi stays Aoi.
    expect(events.get('story.univ.part-time.order')!.speaker).toBe('アオイ');
  });

  it('recalls the same partner later at work (career review and mentoring)', () => {
    for (const [gender, partner, other] of [['female', 'ハル', 'アオイ'], ['male', 'アオイ', 'ハル']] as const) {
      const state = life(gender);
      state.record('story.univ.thesis', 'team');
      state.record('story.work.partner', 'marry');
      const events = new Map(storyExperienceEvents(state).map(event => [event.id, event]));
      for (const id of ['story.work.career-review', 'story.work.mentor']) {
        const intro = text(events.get(id)!.intro);
        expect(intro, `${gender} ${id}`).toContain(partner);
        expect(intro, `${gender} ${id}`).not.toContain(other);
      }
    }
  });

  it('places Haru, with Haru artwork, wherever the partner stands', () => {
    const partners = STORY_EXPERIENCES.placements.filter(p => p.interaction && ['later-partner', 'work-partner-aoi', 'univ-confession-aoi'].includes(p.interaction.id));
    expect(partners.length).toBeGreaterThan(0);
    const swapped = partnerPlacements(partners, life('female'));
    for (const placement of swapped) {
      expect(placement.interaction!.name).toBe('ハル');
      expect(placement.interaction!.sprite).toMatch(/^haru/);
      expect(hasAuthoredCharacter(placement.interaction!.sprite!, placement.interaction!.id)).toBe(true);
      expect(text(placement.interaction!.lines ?? [])).not.toContain('アオイ');
    }
    expect(partnerPlacements(partners, life('female'))).toEqual(swapped);
    expect(partnerPlacements(partners, life('female'))[0]).toBe(swapped[0]);
    expect(partnerPlacements(partners, life('male'))).toEqual(partners);
    const cafeFriend = STORY_EXPERIENCES.placements.find(p => p.interaction?.id === 'univ.cafe.aoi')!;
    expect(partnerPlacements([cafeFriend], life('female'))[0]).toBe(cafeFriend);
  });

  it('turns the later reunion into a reunion with Aoi, at the cafe and on the phone', () => {
    const events = new Map(storyExperienceEvents(life('female')).map(event => [event.id, event]));
    const reunion = events.get('story.later.reunion')!;
    expect(reunion.title).toBe('アオイとの再会');
    expect(reunion.speaker).toBe('アオイ');
    expect(JSON.stringify(reunion.choices)).toContain('school.junior-high.classmate');
    const world = buildWorld(), cafe = world.areas.get('neighbor-shop-cafe-interior')!;
    const friend = cafe.interactions.find(person => person.eventKey === 'optional.cafe.friend')!;
    const extra = partnerPlacements([], life('female'), 'later');
    expect(extra).toHaveLength(1);
    expect(extra[0].removeInteractionIds).toEqual([friend.id]);
    expect(extra[0].interaction).toMatchObject({ name: 'アオイ', x: friend.x, y: friend.y, eventKey: friend.eventKey });
    expect(hasAuthoredCharacter(extra[0].interaction!.sprite!, extra[0].interaction!.id)).toBe(true);
    expect(partnerPlacements([], life('female'), 'work')).toHaveLength(0);
    expect(partnerPlacements([], life('male'), 'later')).toHaveLength(0);
    const invite = { threadId: 'friend', id: 'x', text: 'ハルより' };
    expect(partnerChat(invite, life('female'), 'aoi', 'friend')).toMatchObject({ threadId: 'aoi', text: 'アオイより' });
    expect(partnerChat({ ...invite, threadId: 'aoi' }, life('female'), 'aoi', 'friend').threadId).toBe('friend');
    expect(partnerChat(invite, life('male'), 'aoi', 'friend')).toBe(invite);
  });
});
