import { describe, expect, it } from 'vitest';
import { APP_SCREENS } from '../src/story/experience/app-screens';
import { LifeState } from '../src/events/life-state';
import { dialogReply } from '../src/events/dialog';
import { STORY_EXPERIENCE_EVALUATION, storyExperienceEvents } from '../src/story/events';
import { WORK_JOB_CONDITIONS } from '../src/story/experience/work-followups';

describe('app screens for post-junior-high events', () => {
  it('only map existing events and their real choice ids', () => {
    for (const [eventId, screen] of Object.entries(APP_SCREENS)) {
      const event = STORY_EXPERIENCE_EVALUATION.find(item => item.id === eventId);
      expect(event, eventId).toBeDefined();
      expect(storyExperienceEvents(new LifeState()).some(item => item.id === eventId), eventId).toBe(true);
      const ids = new Set(event!.choices?.map(choice => choice.id));
      for (const id of Object.keys(screen.actions ?? {})) expect(ids.has(id), `${eventId}/${id}`).toBe(true);
      for (const row of screen.table?.rows ?? []) expect(row, eventId).toHaveLength(screen.table!.columns.length);
    }
  });

  it('shows both password separation and the additional authentication in the actual account choices', () => {
    const screen = APP_SCREENS['story.work.account-setup'];
    expect(screen.app).toBe('settings');
    expect(screen.actions?.unique).toContain('会社専用のパスワードと追加の認証');
    expect(screen.actions?.reuse).toContain('私用と同じパスワード');
    expect(screen.actions?.reuse).toContain('追加の認証は後回し');
  });

  it('separates take-home pay, living expenses and the amount that either budget choice adds', () => {
    const screen = APP_SCREENS['story.work.payday'];
    const event = storyExperienceEvents(new LifeState()).find(item => item.id === 'story.work.payday')!;
    expect(screen.table?.rows.map(row => row[1])).toEqual(['200,000円', '−100,000円', '100,000円']);
    expect(event.choices?.map(choice => choice.score?.moneyYen)).toEqual([100_000, 100_000]);
  });

  it('compares the same job conditions as the offer dialogue and separates the one-time payment from salary', () => {
    const screen = APP_SCREENS['story.work.job-offer'];
    const rows = screen.table!.rows;
    expect(rows).toContainEqual(['担当する仕事', WORK_JOB_CONDITIONS.current.role, WORK_JOB_CONDITIONS.offered.role]);
    expect(rows).toContainEqual(['勤務時間', WORK_JOB_CONDITIONS.current.hours, WORK_JOB_CONDITIONS.offered.hours]);
    expect(rows).toContainEqual(['毎月の給与', WORK_JOB_CONDITIONS.current.monthlyPay, WORK_JOB_CONDITIONS.offered.monthlyPay]);
    expect(rows).toContainEqual(['入社時の支度金', 'なし', '300,000円（一度のみ）']);
    const event = storyExperienceEvents(new LifeState()).find(item => item.id === 'story.work.job-offer')!;
    expect(event.choices?.find(choice => choice.id === 'move')?.score?.moneyYen).toBe(WORK_JOB_CONDITIONS.offered.startGrantYen);
  });

  it('shows the initial bank transfer before the player can delay the response', () => {
    const id = 'story.work.bank-fraud';
    const event = storyExperienceEvents(new LifeState()).find(item => item.id === id)!;
    expect(dialogReply(event.speaker, event.intro).lines.join('')).toContain('20万円');
    expect(APP_SCREENS[id].body.join('')).toContain('−200,000円');
    expect(APP_SCREENS[id].body.join('')).not.toContain('400,000');
    expect(event.choices?.find(choice => choice.id === 'delay-review')?.result.join('')).toContain('さらに20万円');
  });

  it('describes the company connection as already stopped while asking for investigation records', () => {
    const screen = APP_SCREENS['story.work.account-takeover'];
    expect(screen.body.join('')).toContain('停止して調査中');
    expect(screen.body.join('')).toContain('分かる範囲で共有');
    expect(screen.actions?.share).toContain('今すぐ共有');
  });

  it('shows a current periodic training and makes the additional improvement work optional', () => {
    const screen = APP_SCREENS['story.later.training'];
    expect(screen.body.join('')).toContain('今年の定期研修');
    expect(screen.body.join('')).toContain('参加は任意');
    expect(screen.body.join('')).not.toContain('以前の USB メモリの件をきっかけ');
    expect(screen.actions?.practice).toContain('普段の仕事で実践');
    expect(screen.actions?.improve).toContain('担当業務と時間を調整');
  });
});
