import { describe, expect, it } from 'vitest';
import { lifeEventSpeaker } from '../src/ui/life-event-panel';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import type { InteractionDef } from '../src/core/types';
import { interactionDisplayName } from '../src/world/named-friends';

const park = { id: 'park-friend', kind: 'npc', name: '友達', eventKey: 'park.friend' } as unknown as InteractionDef;

describe('life event result speaker', () => {
  it('uses the same name as the intro for the park friend', () => {
    const event = CHILDHOOD_SAMPLE_EVENTS.find(e => e.id === 'sample.park-play')!;
    const pending = { event, interactionId: 'park-friend' };
    expect(lifeEventSpeaker(pending, [park], interactionDisplayName)).toBe('ハル');
    expect(lifeEventSpeaker(pending, [park], actor => actor.name)).toBe('友達');
  });
});
