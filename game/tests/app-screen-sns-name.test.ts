import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('SNS app name', () => {
  it('uses the story\'s SNS name in the app label', () => {
    const source = readFileSync(new URL('../src/story/experience/app-screens.ts', import.meta.url), 'utf8');
    expect(source).toContain("sns: 'PicDays'");
    expect(source).not.toContain('ひよこSNS');
  });
});
