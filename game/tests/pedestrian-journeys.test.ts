import { describe, expect, it } from 'vitest';
import { feetAtTile, TILE } from '../src/core/coords';
import { canStand, HITBOX, WALK_SPEED } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { buildWorld } from '../src/world';
import { AmbientLife, carBlocks } from '../src/world/ambient-life';
import { PedestrianJourneys, PedestrianNetwork, pedestrianOverlap } from '../src/world/pedestrian-journeys';
import { T } from '../src/world/tiles';

const world = buildWorld();
const town = world.areas.get('town-main')!;
const away = { x: -100, y: -100 };
// Measure persistent stalls beyond the time a single pedestrian's feet take to pass.
const MAX_PASSING_TICKS = Math.ceil(60 * HITBOX.halfW * 2 / 22);
describe('destination-based town pedestrians', () => {
  it('connects actual homes and map edges to reachable destinations using safe cardinal paths', () => {
    const network = new PedestrianNetwork(town);
    const life = new AmbientLife(town);
    const walkers = life.journeys.walkers;
    expect(walkers.filter(w => w.from.kind === 'home')).toHaveLength(3);
    expect(walkers.filter(w => w.from.kind === 'edge')).toHaveLength(3);
    for (const w of walkers) {
      const path = network.path(w.from.tile, w.to.tile)!;
      expect(path.length).toBeGreaterThan(5);
      for (const [i, p] of path.entries()) {
        expect(network.open(p)).toBe(true);
        const tile = town.ground[p.y * town.width + p.x];
        expect([T.ASPHALT, T.WATER, T.RAIL, T.LANE_H, T.LANE_V, T.CROSSING]).not.toContain(tile);
        if (i) expect(Math.abs(p.x - path[i-1].x) + Math.abs(p.y - path[i-1].y)).toBe(1);
      }
    }
  });

  it('spawns at doorsteps or outside the map, moves continuously, and visits multiple destinations', () => {
    const life = new AmbientLife(town);
    const people = life.journeys.walkers;
    const visited = new Set<string>();
    const spawned = new Set<string>();
    const departed = new Set<string>();
    const edgeDeparted = new Set<string>();
    const yPositions = new Set<number>();
    let maxStep = 0, maxOverlap = 0;
    for (let tick = 0; tick < 60 * 270; tick++) {
      const before = people.map(w => ({ ...w }));
      life.advanceBy(1 / 60, away);
      people.forEach((w, i) => {
        const previous = before[i];
        if (w.visible && !previous.visible) {
          spawned.add(w.id);
          if (w.from.kind === 'edge') expect(w.x < 0 || w.x > town.width * TILE || w.y < 0 || w.y > town.height * TILE).toBe(true);
        }
        if (w.visible && previous.visible) maxStep = Math.max(maxStep, Math.hypot(w.x-previous.x,w.y-previous.y));
        if (previous.visible && !w.visible) {
          expect(previous.to.kind).not.toBe('park');
          if (previous.to.kind === 'edge') {
            expect(w.x < -16 || w.x > town.width * TILE + 16 || w.y < -16 || w.y > town.height * TILE + 16).toBe(true);
            edgeDeparted.add(w.id);
          }
          visited.add(previous.to.id);
          departed.add(w.id);
        }
        if (w.visible) yPositions.add(Math.floor(w.y / TILE));
      });
      if (tick % 15 === 0) {
        const active = people.filter(w => w.visible);
        for (let i=0; i<active.length; i++) for(let j=i+1;j<active.length;j++) maxOverlap = Math.max(maxOverlap, pedestrianOverlap(active[i],active[j]));
      }
    }
    expect(maxStep).toBeLessThan(1);
    expect(maxOverlap).toBeLessThan(1e-7);
    expect(spawned.size).toBe(6);
    expect(departed.size).toBeGreaterThanOrEqual(3);
    expect(edgeDeparted.size).toBeGreaterThanOrEqual(1);
    expect(visited.size).toBeGreaterThanOrEqual(4);
    expect(yPositions.size).toBeGreaterThan(12);
  }, 20_000);

  it('does not block an invisible pedestrian; moving pedestrians block the player', () => {
    const life = new AmbientLife(town);
    const w = life.journeys.walkers[0];
    const from = { x: w.x - 12, y: w.y }, into = { x: w.x - 8, y: w.y };
    expect(life.journeys.blocksPlayer(from, into)).toBe(false);
    for (let i = 0; i < 60; i++) life.advanceBy(1/60, away);
    expect(w.visible).toBe(true);
    expect(life.journeys.blocksPlayer({ x: w.x - 12, y: w.y }, { x: w.x - 8, y: w.y })).toBe(true);
  });

  it('keeps vehicles from overlapping journey pedestrians', () => {
    const life = new AmbientLife(town);
    let overlaps = 0;
    for (let tick=0; tick<60*120; tick++) {
      life.advanceBy(1/60,away);
      for (const w of life.journeys.walkers) if (w.visible) {
        for (const car of life.cars) if (carBlocks(car, w, w)) overlaps++;
      }
    }
    expect(overlaps).toBe(0);
  }, 20_000);

  const entranceRuns = ['town-main', 'town-neighbor'].flatMap(id =>
    [undefined, 101, 202, 303].map(seed => ({ id, seed })));
  it.each(entranceRuns)('keeps entrances clear over six minutes in $id with seed $seed', ({ id, seed }) => {
    const area = world.areas.get(id)!;
    const life = new AmbientLife(area, seed);
    const entrances = area.def.portals.flatMap(portal =>
      Array.from({ length: portal.from.w ?? 1 }, (_, column) => ({
        id: portal.id,
        foot: feetAtTile(portal.from.x + column, portal.from.y + 1),
      })),
    );
    const homes = life.journeys.network.places.filter(place => place.kind === 'home')
      .map(place => ({ id: place.id, foot: feetAtTile(place.tile.x, place.tile.y) }));
    const doorsteps = [...entrances, ...homes];
    const stopped = new Map<string, number>();
    let peak = 0;
    let longestStop = 0;
    for (let tick = 0; tick < 60 * 360; tick++) {
      const before = life.journeys.walkers.map(({ x, y, visible }) => ({ x, y, visible }));
      life.advanceBy(1 / 60, away);
      const active = life.journeys.walkers.filter(walker => walker.visible);
      for (const entrance of doorsteps) {
        const nearby = active.filter(walker => Math.hypot(walker.x - entrance.foot.x, walker.y - entrance.foot.y) <= 2 * TILE);
        peak = Math.max(peak, nearby.length);
      }
      life.journeys.walkers.forEach((walker, i) => {
        const previous = before[i];
        const stayed = walker.visible && previous.visible && walker.x === previous.x && walker.y === previous.y
          && doorsteps.some(({ foot }) => Math.hypot(walker.x - foot.x, walker.y - foot.y) <= 2 * TILE);
        const ticks = stayed ? (stopped.get(walker.id) ?? 0) + 1 : 0;
        stopped.set(walker.id, ticks);
        longestStop = Math.max(longestStop, ticks);
      });
    }
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(2);
    expect(longestStop).toBeLessThanOrEqual(MAX_PASSING_TICKS);
  }, 20_000);

  it('keeps the walk from school into the bookstore clear at the world editor regression point', () => {
    const schoolExit = world.areas.get('school-corridor-1f')!.def.portals.find(portal => portal.id === 'school-exit')!;
    const game = new Game(world, { start: schoolExit.to });
    const door = town.def.portals.find(portal => portal.id === 'bookstore-enter')!;
    const entrance = feetAtTile(door.from.x, door.from.y);
    const from = { x: entrance.x - 0.6, y: entrance.y + 2 * TILE + 0.2 };
    const next = { x: from.x, y: from.y - 0.6 };
    expect(canStand(game.area, from.x, from.y)).toBe(true);
    expect(canStand(game.area, next.x, next.y)).toBe(true);
    let longestWait = 0, consecutive = 0, firstBlocked = 0;
    for (let tick = 0; tick < 90 * 60; tick++) {
      game.advanceAmbient(1 / 60);
      consecutive = game.ambientLife.blocksPlayer(from, next) ? consecutive + 1 : 0;
      if (consecutive && !firstBlocked) firstBlocked = tick + 1;
      longestWait = Math.max(longestWait, consecutive);
    }
    expect(longestWait).toBeGreaterThan(0); // The pedestrian still has collision.
    expect(longestWait).toBeLessThanOrEqual(MAX_PASSING_TICKS);

    const walking = new Game(world, { start: schoolExit.to });
    for (let tick = 0; tick < firstBlocked; tick++) walking.advanceAmbient(1 / 60);
    walking.player = { areaId: 'town-main', ...from, facing: 'up' };
    const walkTicks = Math.ceil(60 * (from.y - feetAtTile(door.from.x, door.from.y).y) / WALK_SPEED);
    for (let tick = 0; tick < walkTicks + MAX_PASSING_TICKS && walking.player.areaId === 'town-main'; tick++) {
      walking.advanceAmbient(1 / 60);
      walking.update(1 / 60, { dir: 'up', run: false });
    }
    expect(walking.player.areaId).toBe(door.to.areaId);
  });

  it.each([
    { player: { x: 1257, y: 600 }, next: { x: 1257, y: 601 } },
    { player: { x: 1239.6, y: 605.2 }, next: { x: 1238.6, y: 605.2 } },
  ])('yields on the north sidewalk of the eastern crossing from $player', ({ player, next }) => {
    const life = new AmbientLife(town);
    expect(canStand(town, player.x, player.y)).toBe(true);
    expect(canStand(town, next.x, next.y)).toBe(true);
    let consecutive = 0;
    let longestWait = 0;
    let overlap = 0;
    for (let tick = 0; tick < 90 * 60; tick++) {
      life.advanceBy(1 / 60, player);
      consecutive = life.journeys.blocksPlayer(player, next) ? consecutive + 1 : 0;
      longestWait = Math.max(longestWait, consecutive);
      for (const walker of life.journeys.walkers) if (walker.visible) {
        overlap = Math.max(overlap, pedestrianOverlap(player, walker));
      }
    }
    expect(longestWait).toBeGreaterThan(0);
    // The existing yield delay plus time to move back through one pavement tile.
    expect(longestWait).toBeLessThanOrEqual(2 * 60);
    expect(overlap).toBeLessThan(1e-7);
  });

  it('waits inside the bookstore while the first step out is occupied', () => {
    const journeys = new PedestrianJourneys(town);
    const visitor = journeys.walkers.find(walker => walker.to.id === 'bookstore-enter')!;
    for (let tick = 0; tick < 90 * 60 && visitor.from.id !== 'bookstore-enter'; tick++) journeys.step(away, () => false);
    expect(visitor.from.id).toBe('bookstore-enter');
    expect(visitor.visible).toBe(false);
    const porch = feetAtTile(visitor.from.tile.x, visitor.from.tile.y);
    const entrance = { x: visitor.x, y: visitor.y };
    for (let tick = 0; tick < 15 * 60; tick++) {
      journeys.step(away, point => pedestrianOverlap(porch, point) > 0);
      expect(visitor.visible).toBe(false);
    }
    for (let tick = 0; tick < 30; tick++) journeys.step(away, () => false);
    expect(visitor.visible).toBe(true);
    expect(visitor.y).toBeGreaterThan(entrance.y);
  });

  it('steps back into the office instead of pinning the player beside its door', () => {
    const areaId = 'town-neighbor', neighbor = world.areas.get(areaId)!;
    const door = neighbor.def.portals.find(portal => portal.id === 'office-enter')!;
    const game = new Game(world, { start: { areaId, x: door.from.x, y: door.from.y + 3, facing: 'up' } });
    const porch = feetAtTile(door.from.x, door.from.y + 1);
    const leaving = () => game.ambientLife.journeys.walkers.find(walker =>
      walker.visible && walker.from.id === door.id && Math.abs(walker.y - porch.y) < 5);
    for (let tick = 0; tick < 600 * 60 && !leaving(); tick++) game.advanceAmbient(1 / 60);
    expect(leaving()).toBeDefined();
    // Where the CI player stood, beside the worker, when both stopped moving.
    game.player = { areaId, x: porch.x - 3.6, y: porch.y + 1.8, facing: 'up' };
    for (let tick = 0; tick < 15 * 60 && game.player.areaId === areaId; tick++) {
      game.advanceAmbient(1 / 60);
      game.update(1 / 60, { dir: game.player.x < porch.x - 2 ? 'right' : 'up', run: false });
    }
    expect(game.player.areaId).toBe(door.to.areaId);
  });

  it('only creates journeys on outdoor maps', () => {
    for (const area of world.areas.values()) if (area.def.kind === 'indoor') expect(new AmbientLife(area).journeys.walkers).toHaveLength(0);
    expect(new AmbientLife(world.areas.get('town-neighbor')!).journeys.walkers.length).toBeGreaterThan(0);
  });
});

describe('pedestrians do not tremble while blocked', () => {
  /** 0.5 秒のうちに 3 回以上向きが逆になり、ほとんど進んでいない（小刻みに震えて見える）回数。 */
  function trembles(area: typeof town, seed: number, player: { x: number; y: number }, seconds: number): number {
    const life = new AmbientLife(area, seed);
    const history = life.journeys.walkers.map(() => [] as ({ x: number; y: number } | null)[]);
    let count = 0;
    for (let t = 0; t < seconds * 60; t++) {
      life.advanceBy(1 / 60, player);
      life.journeys.walkers.forEach((w, i) => {
        const h = history[i];
        h.push(w.visible ? { x: w.x, y: w.y } : null);
        if (h.length > 31) h.shift();
        if (h.length < 31 || h.some(p => !p)) return;
        const points = h as { x: number; y: number }[];
        let reversals = 0;
        const last = { x: 0, y: 0 };
        for (let j = 1; j < points.length; j++) for (const axis of ['x', 'y'] as const) {
          const d = points[j][axis] - points[j - 1][axis];
          if (Math.abs(d) < 0.01) continue;
          if (last[axis] && Math.sign(d) !== last[axis]) reversals++;
          last[axis] = Math.sign(d);
        }
        const net = Math.hypot(points[30].x - points[0].x, points[30].y - points[0].y);
        if (reversals >= 3 && net < 3) { count++; h.length = 0; }
      });
    }
    return count;
  }

  it('keeps sidestepping the same way instead of stepping back and forth at a door the player stands in', () => {
    // 2026-12-08 の指摘：八百屋の入口の前に立つと、入ろうとする通行人が歩道の端で上下に震えていた。
    expect(trembles(town, 1, { x: 200, y: 830 }, 40)).toBe(0);
  });
});
