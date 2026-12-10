import { describe, expect, it } from 'vitest';
import { lifeEventSpeaker } from '../src/ui/life-event-panel';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import type { InteractionDef } from '../src/core/types';
import { interactionDisplayName } from '../src/world/named-friends';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { STORY_EVENTS, storyExperienceEvents } from '../src/story/events';

const park = { id: 'park-friend', kind: 'npc', name: '友達', eventKey: 'park.friend' } as unknown as InteractionDef;

describe('life event result speaker', () => {
  it('uses the same name as the intro for the park friend', () => {
    const event = CHILDHOOD_SAMPLE_EVENTS.find(e => e.id === 'sample.park-play')!;
    const pending = { event, interactionId: 'park-friend' };
    expect(lifeEventSpeaker(pending, [park], interactionDisplayName)).toBe('ハル');
    expect(lifeEventSpeaker(pending, [park], actor => actor.name)).toBe('友達');
  });

  it('does not put narration in the park friend\'s mouth', () => {
    for (const id of ['sample.park-play', 'sample.park-play.later']) {
      const event = CHILDHOOD_SAMPLE_EVENTS.find(e => e.id === id)!;
      for (const choice of event.choices ?? []) {
        expect(choice.result.every(line => typeof line !== 'string'), `${id}/${choice.id}`).toBe(true);
      }
    }
    const tag = CHILDHOOD_SAMPLE_EVENTS.find(e => e.id === 'sample.park-play')!.choices!.find(c => c.id === 'tag')!;
    expect(tag.result).toContainEqual({ text: 'たくさん走って、くたくたになった。', voice: 'narration' });
  });
});

describe('park play by age', () => {
  // 本番と同じく、ストーリーの出来事と一緒に定義の検証を通す。
  const park = (life: LifeState) => new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...STORY_EVENTS], life).available('park.friend')?.id;

  it('passes definition checks with both the legacy and the current story', () => {
    expect(() => new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...STORY_EVENTS])).not.toThrow();
    expect(() => new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...storyExperienceEvents(new LifeState())])).not.toThrow();
  });

  it('offers tag and the sandbox only in childhood', () => {
    expect(park(new LifeState())).toBe('sample.park-play');
    const teen = new LifeState();
    teen.record('story.jh.entrance', null);
    expect(park(teen)).toBeUndefined();
  });

  it('offers putter golf instead after working life', () => {
    const later = new LifeState();
    later.record('story.jh.entrance', null);
    later.record('story.work.job-offer', 'stay');
    expect(park(later)).toBe('sample.park-play.later');
    const labels = CHILDHOOD_SAMPLE_EVENTS.find(e => e.id === 'sample.park-play.later')!.choices!.map(c => c.label);
    expect(labels).toContain('パターゴルフ');
    expect(labels).not.toContain('鬼ごっこ');
    expect(labels).not.toContain('砂場でお城作り');
  });
});
