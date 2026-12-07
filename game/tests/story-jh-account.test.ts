import { describe, expect, it } from 'vitest';
import { STORY_EVALUATION_EVENTS, STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { LEGACY_GAME_ACCOUNT_CHOICES, JH_ACCOUNT, JH_ACCOUNT_ANSWERS, JH_ACCOUNT_ID, JH_ACCOUNT_REGISTRATION, JH_ACCOUNT_THREAD, deliverJuniorHighAccountInvite, juniorHighInviteChatScene } from '../src/story/experience/jh-account';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { vi } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { LifeEventDirector } from '../src/events/director';
import { evaluateLife } from '../src/story/score';
import { HS_REGISTRATION } from '../src/story/experience/hs-registration';
import { meetsCondition } from '../src/story/director';

describe('junior high account registration', () => {
  it('preserves both choice IDs, memories and scores for existing saves', () => {
    const contract = (events: typeof STORY_EVALUATION_EVENTS) => events.find(e => e.id === JH_ACCOUNT_ID)?.choices?.map(({id, score, memory}) => ({id,score,memory}));
    expect(contract(STORY_EXPERIENCE_EVALUATION)?.filter(c => c.id === "unique" || c.id === "reuse")).toEqual(contract(STORY_EVALUATION_EVENTS));
    // 誘いには会話の選択肢ではなく、トークの返事ボタンで答える。
    expect(STORY_EXPERIENCES.scenes.filter(e => e.scene.event.id === JH_ACCOUNT_ID)).toEqual([]);
    expect(JH_ACCOUNT_REGISTRATION.scenes).toBeUndefined();
  });
  it('answers the invitation with reply buttons inside the chat only during the step', () => {
    const position = { stageId: 'junior-high', stepId: JH_ACCOUNT_ID };
    const life = new LifeState();
    const chosen: string[] = [];
    const scene = juniorHighInviteChatScene(JH_ACCOUNT_THREAD, position, life, choice => chosen.push(choice))!;
    expect(scene.replies?.map(reply => reply.label)).toEqual(['遊んでみる']);
    scene.onSent!({ id: 'x', from: 'self', text: JH_ACCOUNT_ANSWERS['friend-play'].outgoing, atMs: 0, read: true });
    scene.onSent!({ id: 'old', from: 'self', text: 'ごめん、今日はやめておくね。', atMs: 0, read: true });
    scene.onSent!({ id: 'y', from: 'self', text: 'メモリンクってなに？', atMs: 0, read: true });
    expect(chosen).toEqual(['friend-play']);
    expect(juniorHighInviteChatScene('other-thread', position, life, () => {})).toBeUndefined();
    expect(juniorHighInviteChatScene(JH_ACCOUNT_THREAD, { stageId: 'junior-high', stepId: 'story.jh.club' }, life, () => {})).toBeUndefined();
    life.record(JH_ACCOUNT_ID, 'friend-play');
    expect(juniorHighInviteChatScene(JH_ACCOUNT_THREAD, position, life, () => {})).toBeUndefined();
  });
  it('only allows accepting the app invitation without a skip choice', () => {
    const choice = 'friend-play';
    expect(JH_ACCOUNT.category).toBe('daily');
    expect(JH_ACCOUNT.choices?.filter(c => !c.defer)).toHaveLength(1);
    expect(JH_ACCOUNT.choices?.every(c => c.score === undefined && c.memory === undefined)).toBe(true);
    const state = new LifeState();
    const director = new LifeEventDirector([JH_ACCOUNT], state);
    expect(director.begin(JH_ACCOUNT_ID, { areaId: 'school-junior-high-interior' })).not.toBeNull();
    for (const id of [...LEGACY_GAME_ACCOUNT_CHOICES,'guest-skip','guest-rock','guest-scissors','guest-paper']) expect(director.choose(id)).toBeNull();
    expect(director.choose('reply-later')?.deferred).toBe(true);
    expect(state.experienced(JH_ACCOUNT_ID)).toBe(false);
    expect(director.begin(JH_ACCOUNT_ID, { areaId: 'school-junior-high-interior' })).not.toBeNull();
    expect(director.choose(choice)).not.toBeNull();
    expect(LifeState.from(state.toJSON()).chose(JH_ACCOUNT_ID, choice)).toBe(true);
    expect(evaluateLife({ [JH_ACCOUNT_ID]: choice }, 0, STORY_EXPERIENCE_EVALUATION).judgments)
      .toEqual({ safe: 0, normal: 0, risky: 0 });
    const leak = HS_REGISTRATION.steps.find(step => step.eventId === 'story.hs.leak-notice')!;
    expect(meetsCondition(leak.when!, { [JH_ACCOUNT_ID]: choice })).toBe(false);
  });
  it('retains every retired registration and only exposes that leak notice to registered accounts', () => {
    const leak = HS_REGISTRATION.steps.find(step => step.eventId === 'story.hs.leak-notice')!;
    expect(meetsCondition(leak.when!, {})).toBe(false);
    const evaluation = STORY_EXPERIENCE_EVALUATION.find(e => e.id === JH_ACCOUNT_ID)!;
    for (const id of ['guest-skip','guest-rock','guest-scissors','guest-paper']) {
      expect(evaluation.choices?.some(c => c.id === id)).toBe(true);
      expect(meetsCondition(leak.when!, { [JH_ACCOUNT_ID]: id })).toBe(false);
    }
    for (const id of LEGACY_GAME_ACCOUNT_CHOICES) {
      expect(evaluation.choices?.some(c => c.id === id)).toBe(true);
      expect(meetsCondition(leak.when!, { [JH_ACCOUNT_ID]: id })).toBe(true);
      if (id.startsWith('setup-')) expect(evaluateLife({ [JH_ACCOUNT_ID]: id }, 0, STORY_EXPERIENCE_EVALUATION).judgments)
        .toEqual({ safe: 0, normal: 0, risky: 0 });
    }
  });
  it('delivers the invitation only during the relevant story step', () => {
    const phone = { ensureChatThread: vi.fn(() => true), deliverChatMessage: vi.fn(() => ({ok: false as const, reason: 'duplicate-id' as const})) };
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:'story.jh.club'},phone,1);
    expect(phone.deliverChatMessage).not.toHaveBeenCalled();
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:JH_ACCOUNT_ID},phone,2);
    expect(phone.deliverChatMessage).toHaveBeenCalledWith(JH_ACCOUNT_THREAD,expect.objectContaining({id:'jh-first-account-invite',atMs:2,text:expect.stringContaining('フレンドマッチ')}));
  });
});
