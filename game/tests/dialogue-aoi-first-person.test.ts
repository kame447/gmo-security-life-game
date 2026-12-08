import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';

const text = (line: unknown) => typeof line === 'string' ? line : (line as { text: string }).text;

describe('Aoi speaks of herself in the first person when asking to be found on PicDays', () => {
  it('starts with a casual invitation rather than a tutorial', () => {
    const intro = storyExperienceEvents(new LifeState()).find(event => event.id === 'story.hs.sns-invite')!.intro.map(text).join('\n');
    expect(intro).toContain('PicDaysやってる？');
    expect(intro).toContain('流行ってる');
    expect(intro).toContain('アカウント交換しない？');
  });
  it.each(['story.hs.sns-invite', 'story.hs.sns-profile'])('%s', id => {
    const intro = storyExperienceEvents(new LifeState()).find(event => event.id === id)!.intro.map(text).join('\n');
    expect(intro).toContain('私を探');
    expect(intro).not.toContain('アオイを探');
  });
});
