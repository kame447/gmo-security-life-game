import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { WORK_TIMELINE } from '../src/story/experience/work-timeline';
import { WORK_INITIAL_PASSWORD, WORK_PRIVATE_PASSWORD, workAccountOutcome, workPasswordRules } from '../src/story/experience/pc/work-account-setup';
import { securityReport } from '../src/story/security-report';

const passes = (value: string) => workPasswordRules(value).every(rule => rule.ok);

describe('company PC first sign-in', () => {
  it('uses a realistic policy: 10+ ASCII characters with upper, lower, digit and symbol', () => {
    expect(passes('Sora-2026#Desk')).toBe(true);
    expect(passes(WORK_PRIVATE_PASSWORD)).toBe(true);
    expect(passes('みかん-ちゃいろ-4821')).toBe(false);
    expect(passes('short1!A')).toBe(false);
    expect(passes('nouppercase-2026')).toBe(false);
    expect(passes('NoSymbol20261')).toBe(false);
    expect(passes(WORK_INITIAL_PASSWORD)).toBe(false);
  });

  it('maps the password and the additional authentication separately to the recorded choices', () => {
    expect(workAccountOutcome(false, true)).toBe('unique');
    expect(workAccountOutcome(true, false)).toBe('reuse');
    expect(workAccountOutcome(false, false)).toBe('unique-later');
    expect(workAccountOutcome(true, true)).toBe('reuse-mfa');
    const event = storyExperienceEvents(new LifeState()).find(item => item.id === WORK_TIMELINE.accountSetup)!;
    const ids = event.choices!.map(choice => choice.id);
    for (const outcome of ['unique', 'reuse', 'unique-later', 'reuse-mfa']) expect(ids).toContain(outcome);
    for (const choice of event.choices!) expect(securityReport(event, choice)?.lesson).toMatch(/会社用と私用.*追加の認証/);
    expect(event.choices!.find(choice => choice.id === 'unique-later')!.score?.judgment).toBe('normal');
    expect(event.choices!.find(choice => choice.id === 'reuse-mfa')!.score?.judgment).toBe('normal');
  });
});
