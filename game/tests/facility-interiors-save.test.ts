import { expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { Game } from '../src/session/game';
import { canStand } from '../src/map/explorer';
import { parseSave, recoverInteriorPosition } from '../src/state/save';
import { LifeState } from '../src/events/life-state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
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

it.each([{ x: 10, y: 6 }, { x: 12, y: 10 }])(
  'recovers an old 3F save covered by a transferred coworker at $x,$y', tile => {
    const world = buildWorld(), life = new LifeState();
    life.record('story.work.job-offer', 'move');
    const initial = new Game(world);
    initial.assets.addItem('notebook', 2);
    const raw = { ...initial.serialize(), areaId: 'office-floor-3', ...feetAtTile(tile.x, tile.y), facing: 'left' as const,
      story: { stageIndex: 4, choices: { 'story.work.job-offer': 'move' } }, life: life.toJSON() };
    const unchanged = structuredClone(raw), game = new Game(world, { save: raw });
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
    installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements,
      { stageId: 'later', stepId: 'story.later.promotion' }, life));
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(false);

    const recovered = recoverInteriorPosition(game.area, game.player, game.seated)!;
    expect(recovered).toBeDefined();
    game.player = recovered;
    expect(game.player.areaId).toBe('office-floor-3');
    expect(game.player.facing).toBe('left');
    expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    const path = findPath(game.area, from, { x: 11, y: 3 });
    expect(path).not.toBeNull();
    expect(game.area.portalAt.has(from.y * game.area.width + from.x)).toBe(false);
    expect(game.assets.snapshot()).toEqual(raw.assets);
    expect(game.appearance).toEqual(raw.appearance);
    expect(raw).toEqual(unchanged);
    const before = { ...game.player };
    const next = path![1];
    const dir = next.x < from.x ? 'left' : next.x > from.x ? 'right' : next.y < from.y ? 'up' : 'down';
    game.update(1 / 60, { dir, run: false });
    expect({ x: game.player.x, y: game.player.y }).not.toEqual({ x: before.x, y: before.y });
  });

it('keeps a valid position exactly where it was after conditional actors are installed', () => {
  const world = buildWorld(), game = new Game(world), life = new LifeState();
  life.record('story.work.job-offer', 'move');
  game.player = { areaId: 'office-floor-3', ...feetAtTile(11, 3), facing: 'down' };
  const before = { ...game.player };
  installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements,
    { stageId: 'later', stepId: 'story.later.promotion' }, life));
  expect(recoverInteriorPosition(game.area, game.player, game.seated)).toBeUndefined();
  expect(game.player).toEqual(before);
});

it('does not move an actively seated player out of a solid classroom chair', () => {
  const world = buildWorld(), game = new Game(world, { sink: {
    onMapEvent: event => event.type === 'interact' ? { lines: ['席に座った。'], seat: true } : undefined,
  } });
  const area = world.areas.get('school-classroom-interior')!;
  const seat = area.interactions.find(item => item.eventKey === 'school.classroom.seat')!;
  game.player = { areaId: area.def.id, ...feetAtTile(seat.x + 1, seat.y), facing: 'left' };
  game.action();
  expect(game.seated).toBe(true);
  expect(canStand(game.area, game.player.x, game.player.y)).toBe(false);
  const before = { ...game.player };
  expect(recoverInteriorPosition(game.area, game.player, game.seated)).toBeUndefined();
  expect(game.player).toEqual(before);
  expect(game.seated).toBe(true);
});
