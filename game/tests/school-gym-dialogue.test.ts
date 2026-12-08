import { describe, expect, it } from 'vitest';
import { buildWorld } from '../src/world';
import { schoolBackgroundDialogue } from '../src/life/school-dialogue';

const CEREMONY = /式の間|先生の話が始まるまで|入口の花|同じ学年のみんなが集まると/;

describe('gym dialogue outside the entrance ceremony', () => {
  const world = buildWorld(undefined, { includeHighSchoolPreview: true });
  const gyms = (['school-gym-interior', 'high-school-gym-interior'] as const).map(id => ({ id, area: world.areas.get(id)! }));
  const cases = [
    ['junior club', { stage: 'junior-high', stepId: 'story.jh.club', stepsDone: ['story.jh.entrance'] }, 'class', 'school-gym-interior'],
    ['high school class', { stage: 'high-school' }, 'class', 'high-school-gym-interior'],
  ] as const;

  it.each(cases)('does not repeat ceremony lines on an ordinary day (%s)', (_name, context, visit, areaId) => {
    const area = gyms.find(gym => gym.id === areaId)!.area;
    const actors = area.def.interactions.filter(a => a.kind === 'npc' && /-(class-\d+-pupil|teacher)-\d+$/.test(a.id));
    expect(actors.length).toBeGreaterThan(0);
    for (const actor of actors) {
      const lines = schoolBackgroundDialogue(actor, areaId, context, visit)!;
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.join('\n')).not.toMatch(CEREMONY);
    }
  });

  it('keeps the ceremony lines before the ceremony', () => {
    const area = gyms[0].area;
    const teacher = area.def.interactions.find(a => /-teacher-\d+$/.test(a.id))!;
    const lines = schoolBackgroundDialogue(teacher, 'school-gym-interior', { stage: 'junior-high', stepId: 'story.jh.entrance', schoolDay: 'before-ceremony' }, 'class')!;
    expect(lines.join('\n')).toContain('式の間');
  });
});
