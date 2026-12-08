import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { LATER_REUNION_MESSAGE } from '../src/story/experience/later-reunion';

const text = (line: unknown) => typeof line === 'string' ? line : (line as { text: string }).text;
const intro = (id: string) => storyExperienceEvents(new LifeState()).find(event => event.id === id)!.intro.map(text).join('\n');

describe('dialogue names the people a choice refers to', () => {
  it('introduces Haru before the first part-time choice mentions him', () => {
    expect(intro('story.hs.part-time')).toContain('ハル');
  });
  it('shows Haru and Aoi at the university entrance before offering to join them', () => {
    const lines = intro('story.univ.entrance');
    expect(lines).toContain('ハル');
    expect(lines).toContain('アオイ');
  });
  it('keeps the reunion invitation to one gathering and one cafe visit', () => {
    expect(LATER_REUNION_MESSAGE.text).toContain('公園で集まりがある');
    expect(LATER_REUNION_MESSAGE.text).toContain('先に隣町のカフェ');
  });
});
