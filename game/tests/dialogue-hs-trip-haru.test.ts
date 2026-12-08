import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';

describe('Haru at the trip planning', () => {
  it('does not presuppose an earlier shared group', () => {
    const intro = storyExperienceEvents(new LifeState()).find(event => event.id === 'story.hs.trip-plan')!.intro
      .map(line => typeof line === 'string' ? line : line.text).join('\n');
    expect(intro).not.toContain('今回は');
    expect(intro).not.toContain('高校でも一緒');
    expect(intro).toContain('アオイと僕も同じ班');
    // 自由行動の行き先は「回る順番」で考える。「歩く順番」は不自然（2026-12-08 の利用者の試遊指摘）。
    expect(intro).not.toContain('歩く順番');
    expect(intro).toContain('回る順番');
  });
});
