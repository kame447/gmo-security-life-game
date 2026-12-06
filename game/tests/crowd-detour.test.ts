import { describe, expect, it } from 'vitest';
import { feetAtTile } from '../src/core/coords';
import { buildWorld } from '../src/world';
import { findCrowdDetour } from '../src/world/crowd-detour';
import { PedestrianJourneys, PedestrianNetwork, pedestrianOverlap, type JourneyPlace, type JourneyWalker } from '../src/world/pedestrian-journeys';
import { toRuntime } from '../src/world/runtime';
import { T } from '../src/world/tiles';

function corridor(wide: boolean) {
  const template = buildWorld().areas.get('town-main')!.def;
  const width = 12, height = 12;
  const ground = new Uint8Array(width * height).fill(T.WALL);
  for (let y = 1; y < height - 1; y++) {
    ground[y * width + 5] = T.SIDEWALK;
    ground[y * width + 6] = T.ASPHALT;
    ground[y * width + 7] = T.ASPHALT;
    if (wide) ground[y * width + 4] = T.SIDEWALK;
  }
  return new PedestrianNetwork(toRuntime({
    ...template, width, height, ground, objects: [], interactions: [], portals: [], districts: [],
  }));
}
const path = Array.from({ length: 7 }, (_, i) => feetAtTile(5, i + 2));
const start = path[2];
const blocked = (p: { x: number; y: number }) => pedestrianOverlap(p, path[3]) > 1e-8;

describe('crowd bypass', () => {
  it('prefers a sidewalk bypass even if a road shoulder is available', () => {
    const net = corridor(true);
    const route = findCrowdDetour(start, path, 3, p => net.safeFootprint(p), p => net.roadsideFootprint(p), blocked);
    expect(route).toBeDefined();
    expect(route!.roadside).toBe(false);
    expect(route!.points.every(p => net.safeFootprint(p) && !blocked(p))).toBe(true);
    expect(route!.points.at(-1)).toEqual(path[route!.resume - 1]);
  });

  it('can use the immediately adjacent asphalt shoulder and returns to the sidewalk', () => {
    const net = corridor(false);
    const route = findCrowdDetour(start, path, 3, p => net.safeFootprint(p), p => net.roadsideFootprint(p), blocked);
    expect(route).toBeDefined();
    expect(route!.roadside).toBe(true);
    expect(route!.points.some(p => net.roadsideFootprint(p))).toBe(true);
    expect(route!.points.every(p => (net.safeFootprint(p) || net.roadsideFootprint(p)) && !blocked(p))).toBe(true);
    expect(net.safeFootprint(route!.points.at(-1)!)).toBe(true);
    expect(net.roadsideFootprint(feetAtTile(7, 5))).toBe(false);
    expect(net.roadsideFootprint(feetAtTile(4, 5))).toBe(false);
  });

  it('does not use the road when traffic makes it unavailable', () => {
    const net = corridor(false);
    expect(findCrowdDetour(start, path, 3, p => net.safeFootprint(p), () => false, blocked)).toBeUndefined();
  });
});

describe('live crowd recovery', () => {
  it('clears a stationary NPC in a one-tile passage without overlap or leaving the shoulder', () => {
    const net = corridor(false);
    const journeys = new PedestrianJourneys(net.area);
    const from: JourneyPlace = { id: 'from', kind: 'edge', tile: { x: 5, y: 2 } };
    const to: JourneyPlace = { id: 'to', kind: 'park', tile: { x: 5, y: 8 } };
    const stationary: JourneyWalker = { id: 'stationary', sprite: 'friend', facing: 'up', frame: 0, visible: true, from, to, ...path[3] };
    const moving: JourneyWalker = { id: 'moving', sprite: 'friend', facing: 'down', frame: 0, visible: true, from, to, ...path[2] };
    const makeState = (walker: JourneyWalker, delay: number) => ({
      walker, plans: [[{ from, to, points: path }]], circuit: 0, trip: 0, segment: 3, delay,
      elapsed: 0, speed: 24, blocked: 0, retreating: false, progress: -Infinity, stalled: 0, retry: 0,
    });
    // Use a deterministic fixture to isolate the actual fixed-tick movement
    // from itinerary generation and random departure times.
    const states = (journeys as unknown as { states: ReturnType<typeof makeState>[] }).states;
    journeys.walkers.push(stationary, moving);
    states.push(makeState(stationary, 100), makeState(moving, 0));
    let usedShoulder = false;
    for (let tick = 0; tick < 60 * 15; tick++) {
      journeys.step({ x: -100, y: -100 }, () => false, [], () => true);
      expect(pedestrianOverlap(stationary, moving)).toBeLessThan(1e-7);
      const onShoulder = net.roadsideFootprint(moving);
      usedShoulder ||= onShoulder;
      expect(onShoulder || net.safeFootprint(moving)).toBe(true);
      if (moving.y >= path[5].y) break;
    }
    expect(usedShoulder).toBe(true);
    expect(moving.y).toBeGreaterThanOrEqual(path[5].y);
    expect(net.safeFootprint(moving)).toBe(true);
  });
});

describe('passing lane at a waypoint', () => {
  it('continues past the centre waypoint when two opposing walkers have already separated laterally', () => {
    const template = buildWorld().areas.get('town-neighbor')!.def;
    const width = 12, height = 14, ground = new Uint8Array(width * height).fill(T.WALL);
    // Keep the one-tile passing lane independent of authored town buildings.
    for (let x = 1; x < width - 1; x++) ground[10 * width + x] = T.SIDEWALK;
    const area = toRuntime({ ...template, width, height, ground, objects: [], interactions: [], portals: [], districts: [] });
    const journeys = new PedestrianJourneys(area);
    const route = [6, 7, 8, 9].map(x => feetAtTile(x, 10));
    const from: JourneyPlace = { id: 'left', kind: 'park', tile: { x: 6, y: 10 } };
    const to: JourneyPlace = { id: 'right', kind: 'park', tile: { x: 9, y: 10 } };
    const rightward: JourneyWalker = { id: 'rightward', sprite: 'friend', facing: 'right', frame: 1, visible: true, from, to, x: 120, y: 168 };
    const leftward: JourneyWalker = { id: 'leftward', sprite: 'classmate', facing: 'left', frame: 1, visible: true, from: to, to: from, x: 120, y: 176 };
    const makeState = (walker: JourneyWalker, points: typeof route, segment: number) => ({
      walker, plans: [[{ from: walker.from, to: walker.to, points }]], circuit: 0, trip: 0, segment, delay: 0,
      elapsed: 0, speed: 24, blocked: 0, retreating: false, progress: -Infinity, stalled: 0, retry: 0,
    });
    const states = (journeys as unknown as { states: ReturnType<typeof makeState>[] }).states;
    journeys.walkers.splice(0, journeys.walkers.length, rightward, leftward);
    states.splice(0, states.length, makeState(rightward, route, 1), makeState(leftward, [...route].reverse(), 2));
    for (let tick = 0; tick < 28; tick++) {
      journeys.step({ x: -100, y: -100 }, () => false);
      expect(pedestrianOverlap(rightward, leftward)).toBeLessThan(1e-7);
      expect(journeys.network.safeFootprint(rightward)).toBe(true);
      expect(journeys.network.safeFootprint(leftward)).toBe(true);
    }
    expect(rightward.x).toBeGreaterThan(129);
    expect(leftward.x).toBeLessThan(111);
  });
});
