import { describe, expect, it } from 'vitest';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { ACCOUNT_WORDS, ACCOUNT_SUFFIXES, accountChoiceId, JH_ACCOUNT, JH_ACCOUNT_ID, JH_ACCOUNT_REGISTRATION, JH_ACCOUNT_THREAD, deliverJuniorHighAccountInvite } from '../src/story/experience/jh-account';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { vi } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { evaluateLife } from '../src/story/score';

describe('junior high account registration', () => {
  it('preserves both choice IDs, memories and scores for existing saves', () => {
    const contract = (events: typeof STORY_EVALUATION_EVENTS) => events.find(e => e.id === JH_ACCOUNT_ID)?.choices?.map(({id, score, memory}) => ({id,score,memory}));
    expect(contract(STORY_EXPERIENCE_EVALUATION)?.filter(c => c.id === "unique" || c.id === "reuse")).toEqual(contract(STORY_EVALUATION_EVENTS));
    expect(STORY_EXPERIENCES.scenes.filter(e => e.scene.event.id === JH_ACCOUNT_ID)).toEqual(JH_ACCOUNT_REGISTRATION.scenes);
    expect(JH_ACCOUNT_REGISTRATION.scenes?.[0].scene.trigger).toEqual({type:'chat',target:JH_ACCOUNT_THREAD});
  });
  it('sets up a first account without invented earlier credentials or a security score', () => {
    expect(JH_ACCOUNT.category).toBe('daily');
    expect(JH_ACCOUNT.choices).toHaveLength(9);
    expect(JH_ACCOUNT.choices?.every(c => c.score === undefined && c.memory === undefined)).toBe(true);
    expect(JH_ACCOUNT.choices?.map(c => c.id)).not.toContain('reuse');
    expect(JH_ACCOUNT.choices?.map(c => c.id)).not.toContain('unique');
    const state = new LifeState();
    const director = new LifeEventDirector([JH_ACCOUNT], state);
    const start = () => director.begin(JH_ACCOUNT_ID, { areaId: 'school-junior-high-interior' });
    expect(start()).not.toBeNull();
    expect(director.choose('reuse')).toBeNull();
    expect(director.choose(accountChoiceId(0, 1))).not.toBeNull();
    const saved = state.toJSON();
    expect(LifeState.from(saved).chose(JH_ACCOUNT_ID, 'setup-1-2')).toBe(true);
    expect(JSON.stringify(saved)).not.toContain(ACCOUNT_WORDS[0] + ACCOUNT_SUFFIXES[1]);
    expect(evaluateLife({ [JH_ACCOUNT_ID]: 'setup-1-2' }, 0, STORY_EXPERIENCE_EVALUATION).judgments)
      .toEqual({ safe: 0, normal: 0, risky: 0 });
  });
  it('delivers the invitation only during the relevant story step', () => {
    const phone = { ensureChatThread: vi.fn(() => true), deliverChatMessage: vi.fn(() => ({ok: false as const, reason: 'duplicate-id' as const})) };
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:'story.jh.club'},phone,1);
    expect(phone.deliverChatMessage).not.toHaveBeenCalled();
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:JH_ACCOUNT_ID},phone,2);
    expect(phone.deliverChatMessage).toHaveBeenCalledWith(JH_ACCOUNT_THREAD,expect.objectContaining({id:'jh-first-account-invite',atMs:2}));
  });
});
