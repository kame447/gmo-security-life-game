import { describe, expect, it } from 'vitest';
import { DIR, feetAtTile } from '../src/core/coords';
import { LifeEventDirector } from '../src/events/director';
import { positionAt, canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { StoryDirector } from '../src/story/director';
import { newStoryState } from '../src/story/state';
import { buildWorld, findPath, isSolidTile, LANDMARKS, STATION_ACCESS, validateWorld, type AreaRuntime } from '../src/world';
import { isRailGround, T } from '../src/world/tiles';
import { TRAIN_NETWORK } from '../src/travel/network';
import { MAIN_STATION_LAYOUT as layout } from '../src/world/landmarks';
import { getStationFlow } from '../src/world/station-flow';

const feetTile = (game: Game) => ({ x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) });
function walk(game: Game, target: { x: number; y: number }) {
  const areaId = game.player.areaId, route = findPath(game.area, feetTile(game), target);
  expect(route, `path to ${JSON.stringify(target)}`).not.toBeNull();
  for (let i = 1; i < route!.length; i++) {
    const previous = route![i - 1], next = route![i];
    const dir = next.x > previous.x ? 'right' : next.x < previous.x ? 'left' : next.y > previous.y ? 'down' : 'up';
    game.update(16 / 128, { dir, run: true });
    if (game.player.areaId !== areaId) return;
    expect(feetTile(game)).toEqual(next);
  }
}
const railCells = (area: AreaRuntime, includeGuard = false) => Array.from(area.ground, (tile, i) => ({ tile, x: i % area.width, y: Math.floor(i / area.width) }))
  .filter(point => isRailGround(point.tile) || (includeGuard && point.tile === T.RAIL_GUARD));

describe('station, crossings and railway bridge', () => {
  it('registers the only station staff event inside the main station', () => {
    const world = buildWorld(), station = world.areas.get(STATION_ACCESS.areaId)!;
    expect(validateWorld(world, { railLinks: TRAIN_NETWORK.railLinks() })).toEqual([]);
    expect(world.facilities.get('station')?.interior).toBe('full');
    expect(station.width).toBe(36);
    const owners = [...world.areas.values()].flatMap(area => area.interactions
      .filter(item => item.id === 'station-staff' || item.eventKey === 'station.staff')
      .map(item => ({ areaId: area.def.id, ...item })));
    expect(owners).toMatchObject([{ areaId: STATION_ACCESS.areaId, id: 'station-staff', eventKey: 'station.staff',
      kind: 'npc', name: '駅員さん', sprite: 'staff', facing: 'down', solid: true }]);
    const [staff] = owners;
    expect(station.ground[staff.y * station.width + staff.x]).toBe(T.PLAZA);
    expect(station.portalAt.has(staff.y * station.width + staff.x)).toBe(false);
  });
  it('walks from home through the station entrance, ticket gate and platform and returns through the original door', () => {
    const game = new Game(buildWorld());
    walk(game, LANDMARKS.stationFront);
    walk(game, STATION_ACCESS.outdoorEntrance);
    expect(game.player).toEqual(positionAt(STATION_ACCESS.entry));
    // 改札の前までは歩けるが、改札は通れない。ホームへは行き先を選んだあとの移動（乗車側）で入る。
    walk(game, { x: 17, y: 11 });
    game.update(1 / 120, { dir: 'up', run: false });
    expect(game.facingInteraction()?.id).toBe('station-ticket');
    game.update(0.5, { dir: 'up', run: true });
    expect(feetTile(game)).toEqual({ x: 17, y: 11 });
    game.player = positionAt(STATION_ACCESS.boarding);
    game.update(1 / 120, { dir: STATION_ACCESS.boarding.facing, run: false });
    expect(game.facingInteraction()?.id).toBe(STATION_ACCESS.interaction.id);
    expect(game.area.ground[feetTile(game).y * game.area.width + feetTile(game).x]).toBe(T.PLAZA);
    game.player = positionAt({ areaId: STATION_ACCESS.areaId, x: 17, y: 11, facing: 'down' });
    walk(game, { x: 17, y: 17 });
    expect(game.player).toEqual(positionAt({ areaId: 'town-main', ...LANDMARKS.stationFront, facing: 'down' }));
  });
  it('has no path around the ticket gates or from either platform side onto the tracks', () => {
    const station = buildWorld().areas.get(STATION_ACCESS.areaId)!;
    // 改札（2タイル）は solid な操作対象で、歩いては通れない。
    expect(findPath(station, STATION_ACCESS.entry, STATION_ACCESS.boarding)).not.toBeNull();
    expect(findPath(station, STATION_ACCESS.entry, getStationFlow(STATION_ACCESS.stationId).platform.boardTile)).toBeNull();
    expect(findPath(station, STATION_ACCESS.entry, STATION_ACCESS.arrival)).not.toBeNull(); // 改札の外（通路）
    for (const x of [17, 18]) expect(isSolidTile(station, x, 10)).toBe(true);
    for (const point of railCells(station)) {
      expect(isSolidTile(station, point.x, point.y)).toBe(true);
      expect(findPath(station, STATION_ACCESS.entry, point)).toBeNull();
      expect(canStand(station, ...Object.values(feetAtTile(point.x, point.y)) as [number, number])).toBe(false);
    }
  });
  it('walks into the station, finishes the errand, reaches both gate approach tiles and returns outside', () => {
    const story = StoryDirector.resume({ ...newStoryState(), phase: 'errands' }, new LifeEventDirector([]));
    const game = new Game(buildWorld(), { sink: story });
    walk(game, LANDMARKS.stationFront);
    walk(game, STATION_ACCESS.outdoorEntrance);
    expect(game.player).toEqual(positionAt(STATION_ACCESS.entry));
    const staff = game.area.interactions.find(item => item.eventKey === 'station.staff')!;
    walk(game, { x: staff.x, y: staff.y + 2 });
    game.update(1 / 120, { dir: 'up', run: false });
    expect(game.facingInteraction()?.id).toBe(staff.id);
    game.action();
    expect(game.dialog).toMatchObject({ speaker: '駅員', lines: [expect.stringContaining('ICカード'), expect.any(String)] });
    expect(story.errandsDone).toEqual(['station']);
    while (game.dialog) game.action();
    const { gate } = getStationFlow('station');
    walk(game, gate.front);
    walk(game, gate.outside);
    const exit = game.area.def.portals.find(portal => portal.id === STATION_ACCESS.exitPortalId)!;
    walk(game, exit.from);
    expect(game.player).toEqual(positionAt(exit.to));
    walk(game, STATION_ACCESS.outdoorEntrance);
    expect(game.player).toEqual(positionAt(STATION_ACCESS.entry));
  });
  it('continues the rails across both river banks on a railway-only bridge', () => {
    const town = buildWorld().areas.get('town-main')!;
    for (let y = layout.trackY; y < layout.trackY + layout.trackRows; y++) {
      for (let x = 0; x < town.width; x++) {
        const fence = y === layout.trackY + 1 && x >= layout.building.x - 3 && x < layout.building.x + layout.building.w + 3;
        expect(isRailGround(town.ground[y * town.width + x]) || fence, `${x},${y}`).toBe(true);
      }
      for (let x = 116; x <= 120; x++) {
        expect(town.ground[y * town.width + x]).toBe(T.RAIL_BRIDGE);
        expect(isSolidTile(town, x, y)).toBe(true);
        expect(findPath(town, LANDMARKS.homeFront, { x, y })).toBeNull();
      }
      expect(isRailGround(town.ground[y * town.width + 115])).toBe(true);
      expect(isRailGround(town.ground[y * town.width + 121])).toBe(true);
    }
    for (const y of [layout.trackY - 1, layout.trackY + layout.trackRows]) for (let x = 116; x <= 120; x++) expect(town.ground[y * town.width + x]).toBe(T.WATER);
  });
  it.each([56, 80, 125])('crosses the road and sidewalks at x=%i in both directions using Game movement', x => {
    const world = buildWorld(), town = world.areas.get('town-main')!;
    for (let y = layout.trackY; y < layout.trackY + layout.trackRows; y++) {
      expect(town.ground[y * town.width + x]).toBe(T.CROSSING);
      expect(isSolidTile(town, x, y)).toBe(false);
    }
    const game = new Game(world);
    game.player = positionAt({ areaId: 'town-main', x, y: layout.trackY - 1, facing: 'down' });
    walk(game, { x, y: layout.trackY + layout.trackRows + 1 }); walk(game, { x, y: layout.trackY - 1 });
    expect(feetTile(game)).toEqual({ x, y: layout.trackY - 1 });
    // Sidewalks beside each carriageway also have the crossing surface and no hidden fence.
    const roadEdges = x === 56 ? [55, 58] : x === 80 ? [78, 82] : [124, 127];
    for (const edge of roadEdges) for (let y = layout.trackY; y < layout.trackY + layout.trackRows; y++) {
      expect(town.ground[y * town.width + edge]).toBe(T.CROSSING);
      expect(isSolidTile(town, edge, y)).toBe(false);
    }
  });
  it.each([false, true])('keeps movement out of track tiles at every exposed border (run=%s)', run => {
    const world = buildWorld(), game = new Game(world);
    let borders = 0;
    for (const areaId of ['town-main', STATION_ACCESS.areaId]) {
      const area = world.areas.get(areaId)!;
      for (const point of railCells(area, true).filter(p => p.tile !== T.CROSSING)) {
        expect(isSolidTile(area, point.x, point.y)).toBe(true);
        for (const [direction, { dx, dy }] of Object.entries(DIR)) {
          const from = { x: point.x - dx, y: point.y - dy };
          if (isSolidTile(area, from.x, from.y)) continue;
          borders++;
          game.player = positionAt({ areaId, ...from, facing: direction as keyof typeof DIR });
          game.update(2, { dir: direction as keyof typeof DIR, run });
          const tile = feetTile(game), standing = game.area.ground[tile.y * game.area.width + tile.x];
          expect([T.RAIL, T.RAIL_BRIDGE, T.CROSSING_SIGNAL, T.RAIL_GUARD]).not.toContain(standing);
          expect(canStand(game.area, game.player.x, game.player.y)).toBe(true);
        }
      }
    }
    expect(borders).toBeGreaterThan(200);
  });
  it('preserves station/platform and crossing saves without changing variant or appearance', () => {
    const world = buildWorld();
    for (const spawn of [STATION_ACCESS.entry, STATION_ACCESS.boarding, STATION_ACCESS.arrival,
      { areaId: 'town-main', x: 56, y: layout.trackY + 1, facing: 'down' as const }]) {
      const game = new Game(world); game.player = positionAt(spawn);
      const saved = game.serialize(), restored = new Game(buildWorld(), { save: saved });
      expect(restored.serialize()).toEqual(saved);
      expect(restored.world.variant.stage).toBe('childhood');
    }
  });
});
