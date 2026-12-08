import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import type { AreaDef, InteractionDef } from '../src/core/types';
import { IndoorWanderers, isIndoorWanderer } from '../src/app/indoor-wanderers';
import { buildWorld } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

function room(actors: InteractionDef[]): ReturnType<typeof toRuntime> {
  const width = 9, height = 9;
  const ground = new Uint8Array(width * height).fill(T.FLOOR_WOOD);
  const def: AreaDef = { id: 'shop-test-interior', name: 'テストの店', kind: 'indoor', width, height, ground, objects: [], portals: [], interactions: actors };
  return toRuntime(def);
}
const customer = (x = 4, y = 4): InteractionDef => ({ id: 'test-customer-a', kind: 'npc', name: '客', x, y, sprite: 'mother', facing: 'down', solid: true, eventKey: 'customer.test.a', lines: ['…'] });
const sequence = (...values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

describe('indoor wanderers', () => {
  it('moves only shop customers and every other hall pupil, never clerks, seated people or story actors', () => {
    const area = room([]);
    expect(isIndoorWanderer(area, customer())).toBe(true);
    expect(isIndoorWanderer(area, { ...customer(), id: 'cafe-customer-reader', sprite: 'grandma-reading-seated' })).toBe(false);
    expect(isIndoorWanderer(area, { ...customer(), id: 'bookstore-customer-reader', eventKey: 'optional.bookstore.friend' })).toBe(false);
    expect(isIndoorWanderer(area, { ...customer(), id: 'konbini-clerk', eventKey: 'shopping.konbini.clerk' })).toBe(false);
    expect(isIndoorWanderer(area, { ...customer(), id: 'school-corridor-1f-hall-pupil-2', eventKey: 'school.pupil' })).toBe(true);
    expect(isIndoorWanderer(area, { ...customer(), id: 'school-corridor-1f-hall-pupil-3', eventKey: 'school.pupil' })).toBe(false);
    const outdoor = { def: { ...area.def, kind: 'outdoor' as const } };
    expect(isIndoorWanderer(outdoor, customer())).toBe(false);
  });

  it('moves the collision and the talk target with the walker and stays within two tiles of home', () => {
    const area = room([customer()]), actor = area.interactions[0];
    const wanderers = new IndoorWanderers(sequence(0, 0.99, 0.5, 0.2));
    const far = feetAtTile(0, 8);
    for (let i = 0; i < 400; i++) {
      wanderers.update(0.1, area, far, false);
      const index = actor.y * area.width + actor.x;
      expect(area.interactionAt.get(index)).toBe(actor);
      expect(area.solid[index]).toBe(1);
      expect([...area.interactionAt.values()].filter(value => value === actor)).toHaveLength(1);
      expect(Math.abs(actor.x - 4) + Math.abs(actor.y - 4)).toBeLessThanOrEqual(2);
    }
    expect(area.solid.reduce((sum, value) => sum + value, 0)).toBe(1);
  });

  it('stays still while paused and never steps next to the player', () => {
    const area = room([customer()]), actor = area.interactions[0];
    const wanderers = new IndoorWanderers(() => 0);
    for (let i = 0; i < 100; i++) wanderers.update(0.1, area, feetAtTile(0, 0), true);
    expect([actor.x, actor.y]).toEqual([4, 4]);
    const player = feetAtTile(7, 4);
    for (let i = 0; i < 300; i++) {
      wanderers.update(0.1, area, player, false);
      expect(Math.max(Math.abs(actor.x - 7), Math.abs(actor.y - 4))).toBeGreaterThan(2);
    }
  });

  it('never starts a step while the player is walking, so it cannot cut into the path', () => {
    const area = room([customer()]), actor = area.interactions[0];
    const wanderers = new IndoorWanderers(() => 0);
    for (let i = 0; i < 200; i++) wanderers.update(0.1, area, feetAtTile(0, 8), false, true);
    expect([actor.x, actor.y]).toEqual([4, 4]);
    for (let i = 0; i < 100; i++) wanderers.update(0.1, area, feetAtTile(0, 8), false, false);
    expect([actor.x, actor.y]).not.toEqual([4, 4]);
  });

  it('draws walkers as scripted actors and hides their still pictures', () => {
    const area = room([customer()]);
    const wanderers = new IndoorWanderers(() => 0);
    wanderers.update(0.1, area, feetAtTile(0, 8), false);
    const view = wanderers.decorate({ area, player: feetAtTile(0, 8), facing: 'down' } as never);
    expect(view.scriptedActors?.map(actor => actor.id)).toEqual(['test-customer-a']);
    expect(view.hiddenActorIds?.has('test-customer-a')).toBe(true);
    expect(view.area).toBe(area);
  });

  it('finds walkers in the real shops and school corridors', () => {
    const world = buildWorld();
    const count = (id: string) => world.areas.get(id)!.interactions.filter(actor => isIndoorWanderer(world.areas.get(id)!, actor)).length;
    expect(count('shop-konbini-interior')).toBeGreaterThan(0);
    expect(count('school-corridor-1f')).toBeGreaterThan(0);
  });
});
