import { describe, expect, it } from 'vitest';
import { T } from '../src/world/tiles';
import { buildWorld } from '../src/world';

describe('自宅の床', () => {
  it('uses wood flooring everywhere and no tatami room', () => {
    const world = buildWorld();
    for (const id of ['home-family-interior', 'home-family-2f']) {
      const area = world.areas.get(id)!;
      expect([...area.ground].includes(T.FLOOR_TATAMI), id).toBe(false);
      expect([...area.ground].filter(tile => tile === T.FLOOR_WOOD).length, id).toBeGreaterThan(20);
    }
  });

  it('keeps no tatami in any room of the town', () => {
    const tatami = [...buildWorld().areas.values()].filter(area => area.ground.includes(T.FLOOR_TATAMI)).map(area => area.def.id);
    expect(tatami).toEqual([]);
  });

  it('draws the same tall stairs (1 × 2 tiles) upstairs and downstairs', () => {
    const world = buildWorld();
    for (const id of ['home-family-interior', 'home-family-2f']) {
      const stairs = world.areas.get(id)!.def.objects.filter(object => object.kind === 'stairs');
      expect(stairs.map(object => [object.w, object.h]), id).toEqual([[1, 2]]);
    }
  });
});
