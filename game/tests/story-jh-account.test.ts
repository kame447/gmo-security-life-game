import { describe, expect, it } from 'vitest';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { JH_ACCOUNT_ID, JH_ACCOUNT_REGISTRATION, JH_ACCOUNT_THREAD, deliverJuniorHighAccountInvite } from '../src/story/experience/jh-account';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { vi } from 'vitest';

describe('junior high account registration', () => {
  it('preserves both choice IDs, memories and scores for existing saves', () => {
    const contract = (events: typeof STORY_EVALUATION_EVENTS) => events.find(e => e.id === JH_ACCOUNT_ID)?.choices?.map(({id, score, memory}) => ({id,score,memory}));
    expect(contract(STORY_EXPERIENCE_EVALUATION)).toEqual(contract(STORY_EVALUATION_EVENTS));
    expect(STORY_EXPERIENCES.scenes.filter(e => e.scene.event.id === JH_ACCOUNT_ID)).toEqual(JH_ACCOUNT_REGISTRATION.scenes);
    expect(JH_ACCOUNT_REGISTRATION.scenes?.[0].scene.trigger).toEqual({type:'chat',target:JH_ACCOUNT_THREAD});
  });
  it('delivers the invitation only during the relevant story step', () => {
    const phone = { ensureChatThread: vi.fn(() => true), deliverChatMessage: vi.fn(() => ({ok: false as const, reason: 'duplicate-id' as const})) };
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:'story.jh.club'},phone,1);
    expect(phone.deliverChatMessage).not.toHaveBeenCalled();
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:JH_ACCOUNT_ID},phone,2);
    expect(phone.deliverChatMessage).toHaveBeenCalledWith(JH_ACCOUNT_THREAD,expect.objectContaining({id:'jh-first-account-invite',atMs:2}));
  });
});
