import { describe, expect, it } from 'vitest';
import { homeroomWelcomeLines } from '../src/story/director';

describe('high school homeroom welcome', () => {
  it('does not introduce the homeroom teacher twice', () => {
    expect(homeroomWelcomeLines(true).join('')).not.toContain('担任です');
  });
  it('still introduces the teacher when no earlier greeting was shown', () => {
    expect(homeroomWelcomeLines(false)[0]).toContain('今日からこのクラスの担任です');
  });
  it('keeps the next-day instructions in both cases', () => {
    for (const introduced of [true, false]) expect(homeroomWelcomeLines(introduced)[1]).toContain('明日の時間割と持ち物');
  });
});
