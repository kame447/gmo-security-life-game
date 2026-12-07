import { describe, expect, it } from 'vitest';
import { DIR } from '../src/core/coords';
import { isPersonId } from '../src/render/people/catalog';
import { installExperiencePlacements } from '../src/story/experience/registry';
import { buildWorld, findPath, validateWorld } from '../src/world';
import { TRAIN_NETWORK } from '../src/travel/network';
import { createTown } from '../src/world/town';
import { createNeighborTown } from '../src/world/towns/neighbor';
import { toRuntime } from '../src/world/runtime';
import { schoolOutdoorWelcomeDays, syncSchoolOutdoorWelcome } from '../src/world/school-outdoor-welcome';

function fixture() {
  const town = toRuntime(createTown()), neighbor = toRuntime(createNeighborTown());
  return { areas: new Map([[town.def.id, town], [neighbor.def.id, neighbor]]) };
}
const off = { school: false, 'high-school': false };

describe('outdoor school welcome day', () => {
  it('preserves the complete world graph and globally unique object and interaction IDs', () => {
    const world = buildWorld();
    syncSchoolOutdoorWelcome(world, { school: true, 'high-school': true });
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
  });
  it('starts with the first commute and excludes exams, later visits, and the preceding errands', () => {
    expect(schoolOutdoorWelcomeDays({ stageId: 'junior-high', stepId: 'story.jh.entrance' })).toEqual({ ...off, school: true });
    for (const stepId of ['story.hs.entrance', 'story.hs.arrival.academic.meet', 'story.hs.arrival.technical.classroom', 'story.hs.arrival.applied.classroom']) {
      expect(schoolOutdoorWelcomeDays({ stageId: 'high-school', stepId })).toEqual({ ...off, 'high-school': true });
    }
    for (const position of [{ stageId: 'junior-high' }, { stageId: 'junior-high', stepId: 'story.jh.admissions.exam' },
      { stageId: 'high-school', stepId: 'story.hs.festival' }, { stageId: 'university', stepId: 'story.hs.entrance' }]) {
      expect(schoolOutdoorWelcomeDays(position)).toEqual(off);
    }
  });

  it('keeps the decorations and parents on the way home, and removes them after the first night', () => {
    const position = { stageId: 'junior-high', stepId: 'story.jh.club' };
    expect(schoolOutdoorWelcomeDays({ ...position, awaitingClubDay: true })).toEqual({ ...off, school: true });
    expect(schoolOutdoorWelcomeDays({ ...position, awaitingClubDay: false })).toEqual(off);
  });

  it.each([
    { school: 'school', areaId: 'town-main', waypoints: [[101, 36], [101, 34], [96, 34], [96, 21], [103, 21], [103, 19]], gate: [[100, 35], [101, 35], [102, 35]] },
    { school: 'high-school', areaId: 'town-neighbor', waypoints: [[16, 29], [16, 26], [3, 26], [3, 13], [13, 13], [13, 11]], gate: [[15, 27], [16, 27], [17, 27], [18, 27]] },
  ] as const)('keeps $school walking approaches, doors, and conversations reachable', ({ school, areaId, waypoints, gate }) => {
    const world = fixture();
    syncSchoolOutdoorWelcome(world, { ...off, [school]: true });
    const area = world.areas.get(areaId)!;
    const start = { x: waypoints[0][0], y: waypoints[0][1] };
    for (let index = 1; index < waypoints.length; index++) {
      const [x0, y0] = waypoints[index - 1], [x1, y1] = waypoints[index];
      const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
      for (let x = x0, y = y0; ; x += dx, y += dy) {
        expect(area.solid[y * area.width + x], `${x},${y}`).toBe(0);
        if (x === x1 && y === y1) break;
      }
    }
    for (const [x, y] of gate) expect(area.solid[y * area.width + x]).toBe(0);
    const additions = area.interactions.filter(actor => actor.id.startsWith(`${school}-outdoor-welcome-`));
    expect(additions.filter(actor => actor.kind === 'npc')).toHaveLength(6);
    expect(additions.filter(actor => actor.kind === 'sign')).toHaveLength(2);
    for (const actor of additions) {
      if (actor.kind === 'npc') expect(isPersonId(actor.sprite!)).toBe(true);
      expect(Object.values(DIR).some(({ dx, dy }) => findPath(area, start, { x: actor.x + dx, y: actor.y + dy }) !== null), actor.id).toBe(true);
    }
  });

  it('restores ordinary grounds exactly and remains idempotent when a save is resumed', () => {
    const world = fixture(), original = new Map(world.areas);
    const days = { school: true, 'high-school': true };
    syncSchoolOutdoorWelcome(world, days);
    const active = new Map(world.areas);
    syncSchoolOutdoorWelcome(world, days);
    for (const [id, area] of active) expect(world.areas.get(id)).toBe(area);
    syncSchoolOutdoorWelcome(world, off);
    for (const [id, before] of original) {
      const after = world.areas.get(id)!;
      expect(after.objects).toEqual(before.objects);
      expect(after.interactions).toEqual(before.interactions);
      expect(after.solid).toEqual(before.solid);
      expect(after.ground).toBe(before.ground);
      expect(after.def.portals).toBe(before.def.portals);
    }
  });

  it('retains a course classmate across placement restore and leaves unrelated town edits intact', () => {
    const world = fixture(), neighbor = world.areas.get('town-neighbor')!;
    const edited = { id: 'custom-town-bench', kind: 'bench', x: 24, y: 28, w: 2, h: 1, solid: true };
    world.areas.set(neighbor.def.id, toRuntime({ ...neighbor.def, objects: [...neighbor.objects, edited] }));
    syncSchoolOutdoorWelcome(world, { ...off, 'high-school': true });
    const restore = installExperiencePlacements(world, [{ areaId: 'town-neighbor', at: { stageId: 'high-school', stepIds: ['story.hs.arrival.academic.meet'] },
      interaction: { id: 'course-classmate', eventKey: 'course.meet', kind: 'npc', name: '同級生', sprite: 'hs-student', x: 34, y: 42, solid: false, lines: ['一緒に学校へ行こう。'] } }]);
    expect(world.areas.get('town-neighbor')!.interactions.some(actor => actor.id === 'course-classmate')).toBe(true);
    restore();
    syncSchoolOutdoorWelcome(world, off);
    expect(world.areas.get('town-neighbor')!.objects).toContainEqual(edited);
    expect(world.areas.get('town-neighbor')!.interactions.some(actor => actor.id === 'course-classmate')).toBe(false);
  });

  it('does not plant a solid prop inside a user-edited obstacle', () => {
    const world = fixture(), town = world.areas.get('town-main')!;
    const edited = { id: 'custom-planter', kind: 'planter', x: 106, y: 36, w: 2, h: 1, solid: true };
    world.areas.set(town.def.id, toRuntime({ ...town.def, objects: [...town.objects, edited] }));
    syncSchoolOutdoorWelcome(world, { ...off, school: true });
    const updated = world.areas.get('town-main')!;
    expect(updated.objects).toContainEqual(edited);
    expect(updated.objects.some(object => object.id === 'school-outdoor-welcome-sign-0')).toBe(false);
    expect(updated.interactions.some(actor => actor.id === 'school-outdoor-welcome-sign-inspect-0')).toBe(false);
  });
});
