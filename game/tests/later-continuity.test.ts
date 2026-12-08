import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { bindLaterHistory } from '../src/story/experience/later-life';
import { bindWorkHistory } from '../src/story/experience/work-history';

const text = (lines: readonly unknown[]) => lines.map(line => typeof line === 'string' ? line : (line as { text: string }).text).join('\n');
function introOf(id: string, choices: Record<string, string>) {
  const life = new LifeState();
  for (const [eventId, choiceId] of Object.entries(choices)) life.record(eventId, choiceId);
  const bound = bindLaterHistory(bindWorkHistory(storyExperienceEvents(life), life), life);
  return text(bound.find(event => event.id === id)!.intro);
}

describe('later events refer back to earlier choices', () => {
  it('introduces the sister as someone who lives away from the family home', () => {
    expect(introOf('story.later.nephew-game', {})).toContain('別の町で暮らす姉の子ども');
  });

  it.each([
    ['story.work.invoice-aftermath', 'hide', '降格になったあとも'],
    ['story.work.invoice-aftermath', 'report', '減給で済んだ'],
    ['story.work.mistake', 'hide', '一人で直そうとした反省'],
    ['story.work.mistake', 'report', 'すぐ報告できた'],
  ])('mentions %s/%s before the promotion talk', (eventId, choiceId, phrase) => {
    for (const job of [{} as Record<string, string>, { 'story.work.job-offer': 'move' }]) {
      const intro = introOf('story.later.promotion', { [eventId]: choiceId, ...job });
      expect(intro).toContain(phrase);
      expect(intro).toContain('来月の体制');
    }
  });

  it('keeps the promotion talk unchanged without an earlier incident, and prefers the payment incident', () => {
    expect(introOf('story.later.promotion', {})).not.toMatch(/降格|減給|訂正/);
    const both = introOf('story.later.promotion', { 'story.work.mistake': 'report', 'story.work.invoice-aftermath': 'hide' });
    expect(both).toContain('降格');
    expect(both).not.toContain('すぐ報告できた');
  });

  it('accepts an employer-prefixed mistake choice', () => {
    expect(introOf('story.later.promotion', { 'story.work.mistake': 'it-hide' })).toContain('一人で直そうとした反省');
  });

  it.each([['save', '貯金の習慣'], ['balance', '楽しみに使う分と残す分']])('links the housing talk to the payday choice %s', (choice, phrase) => {
    expect(introOf('story.later.home', { 'story.work.payday': choice })).toContain(phrase);
    expect(introOf('story.later.home', {})).not.toContain(phrase);
  });
});
