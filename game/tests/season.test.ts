import { describe, expect, it } from 'vitest';
import type { ObjectDef } from '../src/core/types';
import { seasonalObject } from '../src/render/season';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { storySeason } from '../src/story/season';

const stage = (id: string) => STORY_EXPERIENCES.layout.stages.find(item => item.id === id)!;
const at = (stageId: string, eventId: string) => storySeason({ phase: 'stage', stage: stage(stageId), currentStep: { eventId } });

describe('seasons follow the story (#290)', () => {
  it('reads the season from the nearest seasonal event so far', () => {
    expect(storySeason({ phase: 'errands', stage: stage('junior-high') })).toBe('spring');
    expect(at('junior-high', 'story.jh.entrance')).toBe('spring');
    expect(at('junior-high', 'story.jh.admissions.exam')).toBe('winter');
    expect(at('high-school', 'story.hs.lesson')).toBe('spring');
    expect(at('high-school', 'story.hs.trip')).toBe('summer');
    expect(at('high-school', 'story.hs.festival-day')).toBe('autumn');
    expect(at('high-school', 'story.hs.career-exam')).toBe('winter');
  });

  it('adds cherry trees in spring and keeps every tree green in other seasons', () => {
    const trees: ObjectDef[] = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, kind: 'tree', x: i * 3, y: i * 7, w: 1, h: 1, solid: true, style: i % 2 ? 'green' : undefined }));
    const cherry: ObjectDef = { id: 'c', kind: 'tree', x: 1, y: 1, w: 1, h: 1, solid: true, style: 'cherry' };
    const dark: ObjectDef = { id: 'd', kind: 'tree', x: 2, y: 2, w: 1, h: 1, solid: true, style: 'dark' };
    const spring = trees.map(tree => seasonalObject(tree, 'spring'));
    expect(spring.filter(tree => tree.style === 'cherry').length).toBeGreaterThan(5);
    expect(spring.filter(tree => tree.style !== 'cherry').length).toBeGreaterThan(5);
    expect(seasonalObject(cherry, 'spring').style).toBe('cherry');
    expect(seasonalObject(dark, 'spring').style).toBe('dark');
    for (const season of ['summer', 'autumn', 'winter'] as const) {
      expect([...trees, cherry].map(tree => seasonalObject(tree, season)).some(tree => tree.style === 'cherry')).toBe(false);
    }
    // 秋は紅葉（赤と黄色が混ざる）。常緑樹は緑のまま。
    const autumn = [...trees, cherry].map(tree => seasonalObject(tree, 'autumn').style);
    expect(autumn.every(style => style === 'autumn-red' || style === 'autumn-yellow')).toBe(true);
    expect(new Set(autumn).size).toBe(2);
    expect(seasonalObject(dark, 'autumn').style).toBe('dark');
    expect([...trees, cherry].map(tree => seasonalObject(tree, 'winter')).some(tree => tree.style?.startsWith('autumn'))).toBe(false);
    expect(seasonalObject(trees[0], 'spring')).toBe(seasonalObject(trees[0], 'spring'));
    const bench: ObjectDef = { id: 'b', kind: 'bench', x: 0, y: 0, w: 1, h: 1, solid: true };
    expect(seasonalObject(bench, 'summer')).toBe(bench);
  });
});
