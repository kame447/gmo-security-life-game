import { describe, expect, it } from 'vitest';
import { buildWorld } from '../src/world';
import { schoolBackgroundDialogue } from '../src/life/school-dialogue';

describe('high school remarks after school', () => {
  const world = buildWorld();
  const actors = [...world.areas].filter(([id]) => id.startsWith('high-school-')).flatMap(([areaId, area]) =>
    area.def.interactions.filter(a => a.kind === 'npc').map(actor => ({ areaId, actor })));

  it('does not talk about this morning or the lunch break', () => {
    let checked = 0;
    for (const { areaId, actor } of actors) {
      const lines = schoolBackgroundDialogue(actor, areaId, { stage: 'high-school' }, 'after-school');
      if (!lines) continue;
      checked += 1;
      expect(lines.join('\n'), actor.id).not.toMatch(/今朝|朝の|お昼|昼休み|次の授業/);
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('keeps those remarks during ordinary class time', () => {
    const all = actors.flatMap(({ areaId, actor }) => schoolBackgroundDialogue(actor, areaId, { stage: 'high-school' }, 'class') ?? []);
    expect(all.join('\n')).toMatch(/朝の電車|昼休み/);
  });
});
