import { describe, expect, it } from 'vitest';
import { feetAtTile, TILE } from '../src/core/coords';
import { Game } from '../src/session/game';
import { pedestrianOverlap } from '../src/world/pedestrian-journeys';
import { canStand, HITBOX, MapExplorer } from '../src/map/explorer';
import { buildWorld } from '../src/world';
import {
  AmbientLife, CAR_HEIGHT, CAR_WIDTH, DOG_LEAD, ROAD_SCENE, WALK_ROUTES, carBlocks,
  carTop, stopLine, validRoadScene, validWalkRoute, walkerBlocks,
} from '../src/world/ambient-life';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';
import { selectAmbientSeed } from '../src/world/ambient-variation';

const world = buildWorld();
const town = world.areas.get('town-main')!;
const away = { x: 0, y: 0 };
const frame = (life: AmbientLife, begin: number, end: number, player = away) => {
  for (let tick = begin; tick <= end; tick++) life.advance(tick / 60, player);
};

describe('ambient life in the residential avenue', () => {
  it('checks every lane and path, plus both zebra strips and signal footings, in the live town', () => {
    const life = new AmbientLife(town);
    expect(validRoadScene(town)).toBe(true);
    expect(WALK_ROUTES.map(route => validWalkRoute(town, route))).toEqual([true]);
    expect(life.cars).toHaveLength(2);
    expect(life.walkers.map(walker => walker.route.dog)).toEqual([true]);
    expect(new AmbientLife(world.areas.get('town-neighbor')!).cars).toHaveLength(0);
    for (const area of world.areas.values()) if (area.def.kind === 'indoor') {
      const indoors = new AmbientLife(area);
      expect(indoors.cars).toHaveLength(0);
      expect(indoors.walkers).toHaveLength(0);
    }
  });

  it('disables invalid traffic or an invalid walk without changing the terrain', () => {
    for (const [x, y, tile] of [[12, 38, T.CROSSING], [86, 39, T.WATER], [43, 39, T.ASPHALT], [42, 41, T.GRASS]]) {
      const ground = town.ground.slice();
      ground[y * town.width + x] = tile;
      const life = new AmbientLife(toRuntime({ ...town.def, ground }));
      expect(life.cars, `invalid tile at ${x},${y}`).toHaveLength(0);
      expect(life.walkers).toHaveLength(1);
    }
    const signalGround = town.ground.slice();
    signalGround[37 * town.width + 47] = T.GRASS;
    const invalidSignal = new AmbientLife(toRuntime({ ...town.def, ground: signalGround }));
    expect(invalidSignal.cars).toHaveLength(0);
    expect(invalidSignal.walkers).toHaveLength(0);
    const objects = [...town.objects, { id: 'on-route', kind: 'tree', x: 49, y: 37, w: 1, h: 1, solid: false }];
    expect(new AmbientLife(toRuntime({ ...town.def, objects })).walkers.map(walker => walker.route.dog)).toEqual([]);
    const npc = { ...town.interactions[0], x: 70, y: 40, solid: false };
    expect(new AmbientLife(toRuntime({ ...town.def, interactions: [...town.interactions, npc] })).cars).toHaveLength(0);
  });

  it('brakes before both zebras on red, then accelerates in the correct lanes on green', () => {
    const life = new AmbientLife(town);
    frame(life, 0, 180);
    expect(life.phase).toBe('red');
    for (const car of life.cars) {
      expect(car.speed).toBe(0);
      expect(car.braking).toBe(true);
      expect(car.x + car.lane.direction * CAR_WIDTH / 2).toBe(stopLine(car.lane) - car.lane.direction * 2);
    }
    const stops = life.cars.map(car => car.x);
    frame(life, 181, 410);
    expect(life.phase).toBe('green');
    for (const [index, car] of life.cars.entries()) {
      expect((car.x - stops[index]) * car.lane.direction).toBeGreaterThan(10);
      expect(car.speed).toBeGreaterThan(0);
    }
  });

  it('does not remain stopped at green because a pedestrian waits outside the lane', () => {
    for (const [index, lane] of ROAD_SCENE.lanes.entries()) {
      const life = new AmbientLife(town);
      frame(life, 0, 180);
      const car = life.cars[index], stop = car.x;
      const top = carTop(lane);
      const player = { x: stop + lane.direction * (CAR_WIDTH / 2 + 22),
        y: index === 0 ? top - 2 : top + CAR_HEIGHT + 10 };
      frame(life, 181, 450, player);
      expect(life.phase).toBe('green');
      expect((car.x - stop) * lane.direction).toBeGreaterThan(20);
    }
  });

  it('never enters a red zebra across repeated traversals and wraps only outside the map', () => {
    const life = new AmbientLife(town);
    const width = town.width * TILE;
    let wraps = 0;
    let redEntries = 0;
    let badWraps = 0;
    const half = CAR_WIDTH / 2;
    const entry = [ROAD_SCENE.crossingWest * TILE, (ROAD_SCENE.crossingEast + 1) * TILE];
    for (let tick = 0; tick < 60 * 120; tick++) {
      const before = life.cars.map(car => car.x);
      life.advance(tick / 60, away);
      for (const [index, car] of life.cars.entries()) {
        const { direction } = car.lane;
        const edge = entry[index] - direction * half;
        if ((before[index] - edge) * direction <= 0 && (car.x - edge) * direction > 0 && life.phase === 'red') redEntries++;
        if ((car.x - before[index]) * direction >= 0) continue;
        wraps++;
        if (direction === 1 ? before[index] < width + half - 2 || car.x !== -half
          : before[index] > -half + 2 || car.x !== width + half) badWraps++;
      }
    }
    expect(wraps).toBeGreaterThan(4);
    expect(badWraps).toBe(0);
    expect(redEntries).toBe(0);
  });

  it('yields before reaching a player in either lane and remains solid', () => {
    for (const [index, lane] of ROAD_SCENE.lanes.entries()) {
      const life = new AmbientLife(town);
      const car = life.cars[index];
      const player = { x: car.x + 58 * lane.direction, y: carTop(lane) + CAR_HEIGHT };
      frame(life, 0, 410, player);
      expect(life.phase).toBe('green');
      expect(car.speed).toBe(0);
      expect((player.x - car.x) * lane.direction - CAR_WIDTH / 2).toBeCloseTo(22);
      const stopped = car.x;
      expect(carBlocks(car, player, player)).toBe(false);
      expect(carBlocks(car, player, { x: car.x, y: player.y })).toBe(true);
      expect(carBlocks(car, player, { x: car.x, y: carTop(lane) - 8 })).toBe(false);
      frame(life, 411, 480);
      expect((car.x - stopped) * lane.direction).toBeGreaterThan(10);
    }
  });

  it('blocks entry into a stopped car but permits crossing beside it and escape from overlap', () => {
    const life = new AmbientLife(town);
    frame(life, 0, 180);
    const car = life.cars[0];
    const x = car.x, y = carTop(car.lane);
    const groundBefore = town.ground.slice(), collisionBefore = town.solid.slice();
    const approach = { x, y };
    expect(life.blocksPlayer(approach, { x, y: y + 1 })).toBe(true);
    expect(life.blocksPlayer({ x, y: y + 2 }, approach)).toBe(false);
    const beside = { x: x + CAR_WIDTH + 10, y };
    for (let step = 0; step < 32; step++) {
      const next = { ...beside, y: y + step };
      expect(canStand(town, next.x, next.y)).toBe(true);
      expect(life.blocksPlayer(beside, next)).toBe(false);
    }
    expect(town.ground).toEqual(groundBefore);
    expect(town.solid).toEqual(collisionBefore);
  });

  it('visits multiple blocks and intermediate destinations instead of repeating the original short patrol', () => {
    const life = new AmbientLife(town);
    const visited = life.walkers.map(() => new Set<number>());
    for (let tick = 0; tick < 60 * 300; tick++) {
      life.advanceBy(1 / 60, away);
      life.walkers.forEach((walker, index) => {
        if (walker.frame === 0) visited[index].add(Math.round(walker.x));
      });
    }
    life.walkers.forEach((_walker, index) => {
      expect(visited[index].size).toBeGreaterThanOrEqual(5);
      expect(Math.max(...visited[index]) - Math.min(...visited[index])).toBeGreaterThan(24 * TILE);
    });
  });

  it('keeps the handler and dog on the same sidewalk through both turnarounds', () => {
    const life = new AmbientLife(town);
    const pair = life.walkers.find(walker => walker.route.dog)!;
    const headings = new Set<number>();
    let offSidewalk = 0;
    let jumps = 0;
    for (let tick = 0; tick < 60 * 65; tick++) {
      const dogX = pair.x + DOG_LEAD;
      life.advance(tick / 60, away);
      headings.add(pair.direction);
      if (tick > 0 && Math.abs(pair.x + DOG_LEAD - dogX) > pair.route.speed / 60 + 1e-6) jumps++;
      for (const walker of life.walkers) {
        const row = Math.floor(walker.y / TILE);
        const left = Math.floor((walker.x - 9) / TILE);
        const right = Math.floor((walker.x + (walker.route.dog ? DOG_LEAD + 7 : 8)) / TILE);
        for (let x = left; x <= right; x++) if (![T.SIDEWALK, T.ZEBRA_V].includes(town.ground[row * town.width + x] as typeof T.SIDEWALK | typeof T.ZEBRA_V)) offSidewalk++;
      }
    }
    expect(headings).toEqual(new Set([1, -1]));
    expect(offSidewalk).toBe(0);
    expect(jumps).toBe(0);
  });

  it('allows a player to pass a dog walker encountered on the sidewalk', () => {
    const life = new AmbientLife(town);
    const walker = life.walkers[0];
    const start = { x: walker.x - 12, y: walker.y, facing: 'right' as const, areaId: 'town-main' };
    const initialX = start.x;
    const explorer = new MapExplorer(world, start, () => {});
    explorer.dynamicBlocked = (from, to) => life.blocksPlayer(from, to);
    for (let tick = 0; tick < 360; tick++) {
      life.advanceBy(1 / 60, explorer.player);
      explorer.update(1 / 60, { dir: 'right', run: false });
      expect(life.blocksPlayer(explorer.player, explorer.player)).toBe(false);
    }
    expect(explorer.player.x).toBeGreaterThan(initialX + 50);
  });

  it('passes a pedestrian pinned at the end of a one-tile sidewalk without stepping into traffic', () => {
    const life = new AmbientLife(town);
    const walker = life.walkers[0];
    const end = walker.route.end * TILE + TILE / 2;
    for (let tick = 0; tick < 1200 && walker.x < end - 1e-8; tick++) life.advanceBy(1 / 60, away);
    expect(walker.x).toBeCloseTo(end);
    const explorer = new MapExplorer(world, { areaId: 'town-main', x: end - 10, y: walker.y - 1.1333333333, facing: 'right' }, () => {});
    explorer.dynamicBlocked = (from, to) => life.blocksPlayer(from, to);
    for (let tick = 0; tick < 300 && explorer.player.x < end + 2; tick++) {
      life.advanceBy(1 / 60, explorer.player);
      explorer.update(1 / 60, { dir: 'right', run: false });
      expect(life.blocksPlayer(explorer.player, explorer.player)).toBe(false);
      expect(explorer.player.y - HITBOX.h).toBeGreaterThanOrEqual(walker.route.row * TILE - 1e-8);
      expect(explorer.player.y).toBeLessThanOrEqual((walker.route.row + 1) * TILE + 1e-8);
      expect(walker.y - HITBOX.h).toBeGreaterThanOrEqual(walker.route.row * TILE - 1e-8);
      expect(walker.y).toBeLessThanOrEqual((walker.route.row + 1) * TILE + 1e-8);
    }
    expect(explorer.player.x).toBeGreaterThanOrEqual(end + 2);
  });

  it('gives the same positions at different frame rates and avoids catch-up after a suspended tab', () => {
    const first = new AmbientLife(town), second = new AmbientLife(town);
    frame(first, 0, 560);
    for (let tick = 0; tick <= 560; tick += 2) second.advance(tick / 60, away);
    expect(first.cars).toEqual(second.cars);
    expect(first.walkers).toEqual(second.walkers);
    expect(first.phase).toBe(second.phase);
    const positions = first.cars.map(car => car.x);
    first.advance(120, away);
    expect(first.phase).toBe(second.phase);
    for (const [index, car] of first.cars.entries()) expect(Math.abs(car.x - positions[index])).toBeLessThan(7);
  });
});


describe('seeded outdoor life', () => {
  it('defaults only development automation to classic and accepts explicit development seeds', () => {
    const start = new Date('2026-12-06T09:00:00Z'), later = new Date('2026-12-06T10:00:00Z');
    const first = () => 0.25, another = () => 0.75;
    const choose = (development: boolean, automated: boolean, requested: string | null = null) =>
      selectAmbientSeed({ development, automated, requested }, start, first);
    const production = choose(false, false);
    expect(production).toEqual(expect.any(Number));
    expect(choose(false, true)).toBe(production);
    expect(choose(true, false)).toBe(production);
    expect(choose(true, true)).toBeUndefined();
    expect(choose(false, false, 'classic')).toBe(production);
    expect(choose(false, true, '101')).toBe(production);
    expect(choose(true, false, 'classic')).toBeUndefined();
    expect(choose(true, false, '101')).toBe(101);
    expect(choose(true, true, '202')).toBe(202);
    expect(choose(true, true, 'random')).toBe(production);
    const options = { development: false, automated: false, requested: null };
    expect(selectAmbientSeed(options, start, another)).not.toBe(production);
    expect(selectAmbientSeed(options, later, first)).not.toBe(production);
  });

  it('replays a seed and varies departures, destinations, route choices, and appearances across three seeds', () => {
    const summaries = [];
    for (const seed of [101, 202, 303]) {
      const life = new AmbientLife(town, seed), replay = new AmbientLife(town, seed);
      const lanes = new Set<number>(), carLooks = new Set<string>(), carDepartures: number[] = [];
      const destinations = new Set<string>(), dogPoints = new Set<number>();
      const threshold = ROAD_SCENE.crossingWest * TILE;
      let overlaps = 0, redEntries = 0, offSidewalk = 0;
      for (let tick = 0; tick < 60 * 360; tick++) {
        const before = life.cars.map(car => ({ x: car.x, lane: car.lane }));
        life.advanceBy(1 / 60, away);
        replay.advanceBy(1 / 60, away);
        for (const [index, car] of life.cars.entries()) {
          const { direction, row, signal } = car.lane;
          expect(life.trafficLanes).toContain(car.lane);
          if (car.x !== before[index].x && before[index].x === (direction === 1 ? -CAR_WIDTH / 2 : town.width * TILE + CAR_WIDTH / 2)) {
            carDepartures.push(tick);
          }
          if (car.x >= CAR_WIDTH / 2 && car.x <= town.width * TILE - CAR_WIDTH / 2) {
            lanes.add(row);
            carLooks.add(`${car.body}:${car.color}`);
          }
          const edge = direction === 1 ? threshold : (ROAD_SCENE.crossingEast + 1) * TILE;
          const front = car.x + direction * CAR_WIDTH / 2, past = before[index].x + direction * CAR_WIDTH / 2;
          if (before[index].lane === car.lane && signal && (past - edge) * direction <= 0
              && (front - edge) * direction > 0 && life.phase === 'red') redEntries++;
          if (life.journeys.walkers.some(walker => walker.visible && carBlocks(car, walker, walker))) overlaps++;
        }
        for (const walker of life.journeys.walkers) {
          if (!walker.visible) continue;
          destinations.add(walker.to.id);
          if (life.walkers.some(dog => walkerBlocks(dog, walker, walker))) overlaps++;
          if (life.journeys.walkers.some(other => other !== walker && other.visible && pedestrianOverlap(walker, other) > 1e-7)) overlaps++;
        }
        const dog = life.walkers[0];
        if (dog.x >= 9 && dog.frame === 0) dogPoints.add(Math.round(dog.x));
        for (let x = Math.max(0, Math.floor((dog.x - 9) / TILE)); x <= Math.floor((dog.x + DOG_LEAD + 7) / TILE); x++) {
          const tile = town.ground[dog.route.row * town.width + x];
          if (tile !== T.SIDEWALK && tile !== T.ZEBRA_V) offSidewalk++;
        }
        if (tick % 600 === 0) {
          expect(life.cars).toEqual(replay.cars);
          expect(life.walkers).toEqual(replay.walkers);
          expect(life.journeys.walkers).toEqual(replay.journeys.walkers);
        }
      }
      expect(lanes).toEqual(new Set([9, 10, 38, 40, 76, 78]));
      expect(carLooks.size).toBeGreaterThan(2);
      expect(destinations.size).toBeGreaterThan(5);
      expect(dogPoints.size).toBeGreaterThan(3);
      expect(overlaps).toBe(0);
      expect(redEntries).toBe(0);
      expect(offSidewalk).toBe(0);
      summaries.push(JSON.stringify({ carDepartures, destinations: [...destinations], dogPoints: [...dogPoints] }));
    }
    expect(new Set(summaries).size).toBe(3);
  }, 20_000);

  it('keeps visits continuous in one session and lets ambient actors enter naturally on reload', () => {
    const game = new Game(world, { ambientSeed: 101 });
    const outdoor = game.ambientLife;
    for (let tick = 0; tick < 20 * 60; tick++) game.advanceAmbient(1 / 60);
    const entry = town.def.portals.find(portal => portal.id === 'home-enter')!;
    const saved = game.serialize();
    expect(game.warp(entry.to)).toBe(true);
    expect(game.ambientLife.cars).toHaveLength(0);
    expect(game.warp(world.start)).toBe(true);
    expect(game.ambientLife).toBe(outdoor);
    const reloaded = new Game(world, { save: saved, ambientSeed: 202 });
    expect(reloaded.player).toMatchObject({ areaId: saved.areaId, x: saved.x, y: saved.y, facing: saved.facing });
    expect(reloaded.ambientLife.journeys.walkers.every(walker => !walker.visible)).toBe(true);
    expect(reloaded.ambientLife.walkers[0].x + DOG_LEAD + 7).toBeLessThanOrEqual(0);
    expect(reloaded.ambientLife.cars.every(car => car.x <= -CAR_WIDTH / 2 || car.x >= town.width * TILE + CAR_WIDTH / 2)).toBe(true);
    const safe = feetAtTile(world.start.x, world.start.y);
    expect(reloaded.ambientLife.blocksPlayer(safe, safe)).toBe(false);
  });
});
