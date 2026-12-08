import { describe, expect, it } from 'vitest';
import { LATER_PARENTS, LATER_PARENTS_GREETING } from '../src/story/experience/later-parents';

const text = (lines: readonly unknown[]) => lines.map(line => typeof line === 'string' ? line : (line as { text: string }).text).join('\n');

describe('later parents conversation wording', () => {
  it('does not assume the player is visiting from elsewhere, since some players live in the family home', () => {
    const lines = text([...LATER_PARENTS_GREETING.event.intro, ...(LATER_PARENTS.event.intro ?? [])]);
    expect(lines).not.toContain('久しぶりに実家へ帰ってきた');
    expect(lines).not.toContain('来てくれたのね');
    expect(lines).not.toContain('実家に帰り');
    expect(lines).toContain('足が弱ってきて');
  });
});
