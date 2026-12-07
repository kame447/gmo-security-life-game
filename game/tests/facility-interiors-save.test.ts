import { expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { Game } from '../src/session/game';
import { canStand } from '../src/map/explorer';
import { parseSave } from '../src/state/save';
import { buildWorld, findPath } from '../src/world';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

it('recovers a blocked old room position to an exit-connected tile while preserving the saved life', () => {
  const world = buildWorld(), width = 12, height = 8;
  const ground = new Uint8Array(width * height).fill(T.WALL_TOP);
  for (let y = 1; y < height - 1; y++) for (let x = 3; x < width - 1; x++) ground[y * width + x] = T.FLOOR_CLASS;
  ground[width + 1] = T.FLOOR_CLASS; // A closer open tile, but enclosed on every side.
  ground[7 * width + 6] = T.MAT;
  const area = toRuntime({ id: 'office-interior', name: '改装後の室内', kind: 'indoor', width, height, ground,
    objects: [], interactions: [], portals: [{ id: 'fixture-exit', from: { x: 6, y: 7 }, to: world.start }] });
  world.areas.set(area.def.id, area);
  const game = new Game(world);
  game.assets.addItem('notebook', 2);
  const raw = { ...game.serialize(), areaId: area.def.id, ...feetAtTile(1, 2), facing: 'up' as const,
    story: { stageIndex: 3, choices: { 'story.work.job-offer': 'move' } }, life: { history: ['preserved'] } };
  const restored = parseSave(raw, world)!;
  expect(restored).toMatchObject({ areaId: area.def.id, story: raw.story, life: raw.life, assets: raw.assets, appearance: raw.appearance, phone: raw.phone });
  expect(canStand(area, restored.x, restored.y)).toBe(true);
  expect(restored.x).not.toBe(feetAtTile(1, 1).x);
  expect(findPath(area, { x: Math.floor(restored.x / 16), y: Math.floor((restored.y - 4) / 16) }, { x: 6, y: 7 })).not.toBeNull();
});

it.each(['university-interior', 'office-interior', 'neighbor-shop-cafe-interior', 'shop-konbini-interior'])(
  'keeps a valid old %s save exactly in place', areaId => {
    const world = buildWorld(), area = world.areas.get(areaId)!;
    const arrival = [...world.areas.values()].flatMap(room => room.def.portals).find(portal => portal.to.areaId === areaId)!.to;
    const raw = { ...new Game(world).serialize(), areaId, ...feetAtTile(arrival.x, arrival.y), facing: 'left' as const };
    expect(canStand(area, raw.x, raw.y)).toBe(true);
    const restored = parseSave(raw, world)!;
    expect({ areaId: restored.areaId, x: restored.x, y: restored.y, facing: restored.facing })
      .toEqual({ areaId, x: raw.x, y: raw.y, facing: raw.facing });
  });
