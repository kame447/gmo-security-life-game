import { describe, expect, it } from 'vitest';
import { storyHudTitle } from '../src/ui/story-hud';

describe('story HUD title', () => {
  it.each([
    ['中学生（1/5）', '中学生'],
    ['高校2年生（2/5）', '高校2年生'],
    ['大学生（3/5）', '大学生'],
    ['社会人（4/5）', '社会人'],
    ['老後（5/5）', '老後'],
    ['今日の予定 0/4', '今日の予定'],
    ['今日の予定 3/4', '今日の予定'],
    ['今日の予定 完了', '今日の予定 完了'],
    ['序章', '序章'],
    ['おしまい', 'おしまい'],
    ['高校3年生', '高校3年生'],
  ])('formats %s as %s', (input, expected) => {
    expect(storyHudTitle(input)).toBe(expected);
  });
});
