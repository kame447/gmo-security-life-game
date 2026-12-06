import { TILE } from '../core/coords';
import { CAR_W, CAR_H } from '../render/car-sprite';
import type { AreaRuntime, Point } from './runtime';
import { T } from './tiles';
import { PedestrianJourneys } from './pedestrian-journeys';

// The avenue at the south edge of the residential blocks. The two lanes
// continue off both map edges, using the existing road bridge at the river.
export const CAR_WIDTH = CAR_W;
export const CAR_HEIGHT = CAR_H;
export const DOG_LEAD = 16;
const CAR_HALF = CAR_WIDTH / 2;
const LINE_SETBACK = 4;
const BUMPER_GAP = 2;
const STEPS_PER_SECOND = 60;
const CAR_SPEED = 66;
const ACCELERATION = 48;
const BRAKING = 96;

export const ROAD_SCENE = {
  leftTile: 0,
  rightTile: 127,
  crossingWest: 43,
  crossingEast: 46,
  lanes: [
    { direction: 1, row: 38, insetY: 0, signal: { tileX: 47, tileY: 37 } },
    { direction: -1, row: 40, insetY: 0, signal: { tileX: 42, tileY: 41 } },
  ],
} as const;

export const WALK_ROUTES = [
  { sprite: 'clerk', row: 37, start: 48, end: 59, stops: [48, 59, 74, 51, 68], speed: 19, offset: 0.6, dog: true },
] as const;

export type SignalPhase = 'green' | 'amber' | 'red';
type Lane = (typeof ROAD_SCENE.lanes)[number];
type WalkRoute = (typeof WALK_ROUTES)[number];
type TileTest = (tile: number) => boolean;

const road = (tile: number) => tile === T.ASPHALT || tile === T.ZEBRA_H || tile === T.BRIDGE;
const sidewalk = (tile: number) => tile === T.SIDEWALK;
// Cross the north/south side streets only on their marked crosswalks.
const walkableRouteTile = (tile: number) => sidewalk(tile) || tile === T.ZEBRA_V;
const zebra = (tile: number) => tile === T.ZEBRA_H;
const asphalt = (tile: number) => tile === T.ASPHALT;
const bridgeDeck = (tile: number) => tile === T.BRIDGE;
const center = (tile: number) => tile * TILE + TILE / 2;

/** Validate the swept footprint against the live map, including non-solid props and NPCs. */
function clearTiles(area: AreaRuntime, left: number, top: number, right: number, bottom: number, allow: TileTest): boolean {
  if (left < 0 || top < 0 || right >= area.width || bottom >= area.height) return false;
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const index = y * area.width + x;
    if (!allow(area.ground[index]) || area.solid[index] || area.portalAt.has(index) || area.interactionAt.has(index)) return false;
  }
  return !area.objects.some(o => o.x <= right && o.x + o.w > left && o.y <= bottom && o.y + o.h > top);
}

export function validRoadScene(area: AreaRuntime): boolean {
  const { leftTile, rightTile, crossingWest, crossingEast, lanes } = ROAD_SCENE;
  const north = lanes[0].row, south = lanes[1].row;
  // A bridge must carry both lanes and the centre of this avenue.
  if (leftTile !== 0 || rightTile !== area.width - 1 ||
      !clearTiles(area, crossingWest, north, crossingWest, south, zebra) ||
      !clearTiles(area, crossingEast, north, crossingEast, south, zebra)) return false;
  for (let x = leftTile; x <= rightTile; x++) {
    const bridge = area.ground[north * area.width + x] === T.BRIDGE ||
      area.ground[south * area.width + x] === T.BRIDGE;
    if (bridge && !clearTiles(area, x, north, x, south, bridgeDeck)) return false;
  }
  return lanes.every(lane => {
    const { tileX, tileY } = lane.signal;
    const lineTile = Math.floor(stopLine(lane) / TILE);
    return lane.insetY + CAR_HEIGHT <= TILE &&
      clearTiles(area, leftTile, lane.row, rightTile, lane.row, road) &&
      clearTiles(area, lineTile, lane.row, lineTile, lane.row, asphalt) &&
      clearTiles(area, tileX, tileY, tileX, tileY, sidewalk);
  });
}

export function validWalkRoute(area: AreaRuntime, route: WalkRoute): boolean {
  const left = Math.floor((center(Math.min(...route.stops)) - 9) / TILE);
  const right = Math.floor((center(Math.max(...route.stops)) + (route.dog ? DOG_LEAD + 7 : 8)) / TILE);
  return clearTiles(area, left, route.row, right, route.row, walkableRouteTile);
}

export function stopLine(lane: Lane): number {
  return lane.direction === 1 ? ROAD_SCENE.crossingWest * TILE - LINE_SETBACK
    : (ROAD_SCENE.crossingEast + 1) * TILE + LINE_SETBACK;
}

export const SIGNAL_WIDTH = 17;
export const SIGNAL_HEIGHT = 25;
export function signalPosition(lane: Lane): { x: number; y: number; baseY: number } {
  const baseY = lane.signal.tileY * TILE + (lane.direction === 1 ? TILE - 3 : 5);
  return { x: lane.signal.tileX * TILE + Math.floor((TILE - SIGNAL_WIDTH) / 2), y: baseY - SIGNAL_HEIGHT, baseY };
}

export function carTop(lane: Lane): number { return lane.row * TILE + lane.insetY; }

function signalAt(seconds: number): SignalPhase {
  const cycle = seconds % 16;
  return cycle < 7 ? 'green' : cycle < 9.5 ? 'amber' : 'red';
}

export interface Walker {
  readonly route: WalkRoute;
  y: number;
  x: number;
  direction: 1 | -1;
  frame: 0 | 1 | 2;
}

// A circuit of destinations with different travel lengths and dwell times, not a two-point patrol.
const walkSchedules = new Map(WALK_ROUTES.map(route => {
  const legs = route.stops.map((from, i) => {
    const to = route.stops[(i + 1) % route.stops.length];
    const travel = Math.abs(center(to) - center(from)) / route.speed;
    return { from, to, travel, duration: travel + (i === 0 ? 0.8 : 1.5 + (i % 3) * 1.3) };
  });
  return [route, { legs, period: legs.reduce((sum, leg) => sum + leg.duration, 0) }] as const;
}));

function walkAt(walker: Walker, seconds: number): void {
  const { route } = walker;
  const { legs, period } = walkSchedules.get(route)!;
  let elapsed = ((seconds + route.offset) % period + period) % period;
  for (const leg of legs) {
    if (elapsed >= leg.duration) { elapsed -= leg.duration; continue; }
    walker.direction = leg.to > leg.from ? 1 : -1;
    walker.x = center(leg.from) + walker.direction * Math.min(elapsed, leg.travel) * route.speed;
    walker.frame = elapsed >= leg.travel ? 0 : Math.floor(elapsed / 0.16) % 2 === 0 ? 1 : 2;
    return;
  }
}

/** Feet hitboxes, not the taller sprite bounds. Allow escape from a restored overlapping position. */
function overlap(a: Point, b: Point, halfWidth = 5, height = 8): number {
  return Math.max(0, Math.min(a.x + 5, b.x + halfWidth) - Math.max(a.x - 5, b.x - halfWidth)) *
    Math.max(0, Math.min(a.y, b.y) - Math.max(a.y - 8, b.y - height));
}
function walkerOverlap(player: Point, walker: Walker): number {
  return overlap(player, walker) + (walker.route.dog ? overlap(player, { x: walker.x + DOG_LEAD, y: walker.y }, 7, 6) : 0);
}
export function walkerBlocks(walker: Walker, from: Point, to: Point): boolean {
  const next = walkerOverlap(to, walker);
  return next > 1e-8 && next >= walkerOverlap(from, walker) - 1e-8;
}

export interface Car {
  readonly lane: Lane;
  x: number;
  speed: number;
  braking: boolean;
}

function stopCenter(lane: Lane): number {
  return stopLine(lane) - lane.direction * (CAR_HALF + BUMPER_GAP);
}

/** Cars are solid while visible; an overlapping restored player may still leave. */
function carOverlap(car: Car, player: Point): number {
  const top = carTop(car.lane);
  return Math.max(0, Math.min(player.x + 5, car.x + CAR_HALF) - Math.max(player.x - 5, car.x - CAR_HALF)) *
    Math.max(0, Math.min(player.y, top + CAR_HEIGHT) - Math.max(player.y - 8, top));
}
export function carBlocks(car: Car, from: Point, to: Point): boolean {
  const next = carOverlap(car, to);
  return next > 1e-8 && next >= carOverlap(car, from) - 1e-8;
}

function drive(car: Car, player: Point, phase: SignalPhase, pedestrians: readonly Point[]): void {
  const { lane } = car;
  const sign = lane.direction;
  const signalDistance = (stopCenter(lane) - car.x) * sign;
  let distance = phase !== 'green' && signalDistance >= 0 ? signalDistance : Infinity;
  // After yielding near the line, a car may be past its regular stop point
  // while still outside the zebra. Hold there on red until the next green.
  if (phase === 'red' && signalDistance < 0 && signalDistance >= -(LINE_SETBACK + BUMPER_GAP)) distance = 0;
  // Yield to feet actually entering the lane, not people waiting on the curb.
  // The solid car footprint also prevents pedestrians from stepping into its body.
  const top = carTop(lane);
  for (const person of [player, ...pedestrians]) {
    const ahead = (person.x - car.x) * sign;
    const inLane = person.y > top && person.y - 8 < top + CAR_HEIGHT;
    if (inLane && ahead >= 0) {
      distance = Math.min(distance, Math.max(0, ahead - CAR_HALF - 22));
    }
  }
  const desired = Math.min(CAR_SPEED, Math.sqrt(2 * BRAKING * distance));
  car.braking = desired < car.speed || desired === 0;
  car.speed = car.braking
    ? Math.max(desired, car.speed - BRAKING / STEPS_PER_SECOND)
    : Math.min(desired, car.speed + ACCELERATION / STEPS_PER_SECOND);
  const advance = Math.min(distance, car.speed / STEPS_PER_SECOND);
  // Snap an exact stop to the line to keep floating point rounding on the approach side.
  if (advance === signalDistance && phase !== 'green') car.x = stopCenter(lane);
  else car.x += sign * advance;
  if (advance === distance) { car.speed = 0; car.braking = true; }

  const right = (ROAD_SCENE.rightTile + 1) * TILE;
  if (sign === 1 ? car.x - CAR_HALF >= right : car.x + CAR_HALF <= 0) {
    car.x = sign === 1 ? -CAR_HALF : right + CAR_HALF;
  }
}

/** Fixed-tick, display-only motion. A suspended tab never fast-forwards through a crossing. */
export class AmbientLife {
  readonly cars: Car[] = [];
  readonly walkers: Walker[] = [];
  readonly journeys: PedestrianJourneys;
  private lastFrame?: number;
  private tick = Math.round(10 * STEPS_PER_SECOND);
  private remainder = 0;
  private readonly walkClocks = new Map<Walker, number>();
  private readonly walkDirections = new Map<Walker, 1 | -1>();

  constructor(area: AreaRuntime) {
    this.journeys = new PedestrianJourneys(area);
    if (area.def.id !== 'town-main' || area.def.kind !== 'outdoor') return;
    if (validRoadScene(area)) for (const lane of ROAD_SCENE.lanes) {
      this.cars.push({ lane, x: stopCenter(lane) - lane.direction * 76, speed: CAR_SPEED, braking: false });
    }
    for (const route of WALK_ROUTES) if (validWalkRoute(area, route)) {
      const walker: Walker = { route, y: (route.row + 1) * TILE - 2, x: center(route.start), direction: 1, frame: 0 };
      walkAt(walker, 0);
      this.walkers.push(walker);
      this.walkClocks.set(walker, 0);
      this.walkDirections.set(walker, 1);
    }
  }

  get phase(): SignalPhase { return signalAt(this.tick / STEPS_PER_SECOND); }

  advance(timeSec: number, player: Point): void {
    const elapsed = this.lastFrame === undefined ? 0 : Math.max(0, timeSec - this.lastFrame);
    this.lastFrame = timeSec;
    this.advanceBy(elapsed, player);
  }

  blocksPlayer(from: Point, to: Point): boolean {
    return this.journeys.blocksPlayer(from, to) || this.walkers.some(walker => walkerBlocks(walker, from, to)) ||
      this.cars.some(car => carBlocks(car, from, to));
  }

  advanceBy(elapsed: number, player: Point): void {
    if (!Number.isFinite(elapsed) || elapsed <= 0) return;
    this.remainder += Math.min(elapsed, 0.1) * STEPS_PER_SECOND;
    const steps = Math.floor(this.remainder + 1e-8);
    this.remainder -= steps;
    for (let step = 0; step < steps; step++) {
      this.tick++;
      const phase = this.phase;
      const people = this.journeys.walkers.filter(w => w.visible);
      for (const car of this.cars) drive(car, player, phase, people);
      this.journeys.step(player, (p, from) => this.cars.some(car => carBlocks(car, from, p)) ||
        this.walkers.some(w => walkerBlocks(w, from, p)),
        this.walkers.flatMap(w => [w, { x: w.x + DOG_LEAD, y: w.y }]));
      for (const walker of this.walkers) {
        const currentTime = this.walkClocks.get(walker) ?? 0;
        const direction = this.walkDirections.get(walker) ?? 1;
        const homeY = (walker.route.row + 1) * TILE - 2;
        // Two eight-pixel feet hitboxes can pass in a sixteen-pixel sidewalk.
        // Shift within the validated sidewalk instead of entering the road.
        const upper = walker.route.row * TILE + 8;
        const lower = (walker.route.row + 1) * TILE;
        const nearby = [player, ...people].filter(p => Math.abs(p.x - walker.x) < 40 && Math.abs(p.y - homeY) < 16)
          .sort((a, b) => Math.abs(a.x - walker.x) - Math.abs(b.x - walker.x));
        const closest = nearby[0];
        const targetY = !closest ? homeY : Math.abs(closest.y - upper) >= Math.abs(closest.y - lower) ? upper : lower;
        const near = !!closest;
        const shift = (target: number) => {
          const y = walker.y + Math.sign(target - walker.y) *
            Math.min(Math.abs(target - walker.y), walker.route.speed / STEPS_PER_SECOND);
          if (walkerOverlap(player, { ...walker, y }) <= walkerOverlap(player, walker) + 1e-8 &&
              !people.some(p => walkerOverlap(p, { ...walker, y }) > walkerOverlap(p, walker) + 1e-8)) walker.y = y;
        };
        if (near || walker.y !== homeY) shift(near ? targetY : homeY);
        const candidate = (sign: 1 | -1) => {
          const time = currentTime + sign / STEPS_PER_SECOND;
          const next = { ...walker };
          walkAt(next, time);
          if (sign === -1) next.direction = next.direction === 1 ? -1 : 1;
          const overlap = walkerOverlap(player, next);
          return { time, next, allowed: (overlap <= 1e-8 || overlap < walkerOverlap(player, walker) - 1e-8) &&
            !people.some(p => walkerOverlap(p, next) > 1e-8 && walkerOverlap(p, next) >= walkerOverlap(p, walker) - 1e-8) };
        };
        let chosen = candidate(direction);
        let sign = direction;
        if (!chosen.allowed) {
          shift(targetY);
          chosen = candidate(direction);
        }
        if (!chosen.allowed) {
          // A blocked NPC must not wait forever for a player who is also blocked.
          // Turn around along the same validated sidewalk; never teleport or overlap.
          sign = direction === 1 ? -1 : 1;
          chosen = candidate(sign);
        }
        if (!chosen.allowed) { walker.frame = 0; continue; }
        Object.assign(walker, chosen.next);
        this.walkClocks.set(walker, chosen.time);
        this.walkDirections.set(walker, sign);
      }
    }
  }
}
