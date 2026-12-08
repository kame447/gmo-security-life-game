import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { LifeEventDirector } from '../src/events/director';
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
  it('shows Aoi in the final project before the choice that asks her', () => {
    const events = storyExperienceEvents(new LifeState());
    expect(events.find(event => event.id === 'story.univ.thesis')!.intro.map(text).join('\n')).toContain('アオイ');
  });
  it('mentions Aoi in the career consultation before offering to ask questions with her', () => {
    expect(intro('story.optional.hs.study')).toContain('アオイ');
  });
  it('keeps the reunion invitation to one gathering and one cafe visit', () => {
    expect(LATER_REUNION_MESSAGE.text).toContain('公園で集まりがある');
    expect(LATER_REUNION_MESSAGE.text).toContain('先に隣町のカフェ');
  });
  it('does not promise a meeting with Aoi in the club result before they have spoken', () => {
    const run = (met: boolean) => {
      const life = new LifeState();
      if (met) life.record('story.jh.aoi.meet', null);
      const events = new LifeEventDirector(storyExperienceEvents(life), life);
      events.begin('story.jh.club', { areaId: 'school-classroom-interior' });
      const outcome = events.choose('drawing')!;
      return outcome.lines.join("");
    };
    expect(run(false)).not.toContain('会う約束');
    expect(run(true)).toContain('アオイと次の作品制作で会う約束をした');
  });
});
