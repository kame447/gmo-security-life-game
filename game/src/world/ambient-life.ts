import { TILE } from '../core/coords';
import { objectGroundFootprint } from '../core/object-geometry';
import { CAR_COLORS, CAR_W, CAR_H } from '../render/car-sprite';
import type { AreaRuntime, Point } from './runtime';
import { T } from './tiles';
import { PedestrianJourneys } from './pedestrian-journeys';
import { ambientChoice, type AmbientChoice } from './ambient-variation';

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
const VEHICLE_WAIT_MIN = 2;
const VEHICLE_WAIT_SPREAD = 6;
const DOG_TOP_SPEED_MIN = 17;
const DOG_TOP_SPEED_SPREAD = 5;
const DOG_OUTING_STOPS = 10;
const DOG_STOP_WAIT_SPREAD = 4;
const DOG_TURN_GUARD = 0.45;
const OFF_MAP_DOG_TILE = -2;
const CAR_ROUTE = 20;
const CAR_DELAY = 21;
const CAR_PALETTE = 22;
const CAR_BODY = 23;
const DOG_STOP = 30;
const DOG_SPEED = 31;
const DOG_PAUSE = 32;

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
type SignalLane = (typeof ROAD_SCENE.lanes)[number];
type Lane = { direction: 1 | -1; row: number; insetY: number; signal?: SignalLane['signal'] };
const OTHER_LANES: readonly Lane[] = [
  { direction: 1, row: 9, insetY: 0 }, { direction: -1, row: 10, insetY: 0 },
  { direction: 1, row: 76, insetY: 0 }, { direction: -1, row: 78, insetY: 0 },
];
type WalkRoute = { sprite: string; row: number; start: number; end: number; stops: readonly number[];
  speed: number; offset: number; dog: boolean };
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
  return !area.objects.some(object => {
    const o = objectGroundFootprint(object);
    return o.x <= right && o.x + o.w > left && o.y <= bottom && o.y + o.h > top;
  });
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
export function signalPosition(lane: SignalLane): { x: number; y: number; baseY: number } {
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
  /** Actual movement, so stopping or yielding does not keep the feet walking. */
  walkTime?: number;
  facingVector?: Point;
}

function walkSchedule(route: WalkRoute, choose?: AmbientChoice) {
  const legs = route.stops.map((from, i) => {
    const to = route.stops[(i + 1) % route.stops.length];
    const travel = Math.abs(center(to) - center(from)) / route.speed;
    const wait = choose ? 1.5 + choose(0, i, DOG_PAUSE) * DOG_STOP_WAIT_SPREAD : i === 0 ? 0.8 : 1.5 + (i % 3) * 1.3;
    return { from, to, travel, duration: travel + wait };
  });
  return { legs, period: legs.reduce((sum, leg) => sum + leg.duration, 0) };
}

function variedWalkRoute(area: AreaRuntime, route: WalkRoute, choose: AmbientChoice, doorColumns: readonly number[]): WalkRoute {
  // Enter from the west immediately after loading. Check the whole swept
  // sidewalk against live layout edits before extending the existing route.
  const right = Math.floor((center(Math.max(...route.stops)) + DOG_LEAD + 7) / TILE);
  const hasWestApproach = clearTiles(area, 0, route.row, right, route.row, walkableRouteTile);
  const stops: number[] = hasWestApproach ? [OFF_MAP_DOG_TILE, OFF_MAP_DOG_TILE] : [route.start];
  const candidates = Array.from({ length: Math.max(...route.stops) - route.start + 1 }, (_, i) => route.start + i)
    .filter(x => area.ground[route.row * area.width + x] === T.SIDEWALK &&
      !doorColumns.some(door => Math.abs(center(door) - center(x)) <= DOG_LEAD + TILE));
  const stopsToVisit = candidates.length > 1 ? candidates : route.stops;
  for (let i = 0; i < DOG_OUTING_STOPS; i++) {
    const options = stopsToVisit.filter(stop => stop !== stops.at(-1));
    stops.push(options[Math.floor(choose(0, i, DOG_STOP) * options.length)]);
  }
  return { ...route, stops, offset: 0, speed: DOG_TOP_SPEED_MIN + choose(0, 0, DOG_SPEED) * DOG_TOP_SPEED_SPREAD };
}

function walkAt(walker: Walker, seconds: number, schedule: ReturnType<typeof walkSchedule>): void {
  const { route } = walker;
  const { legs, period } = schedule;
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
  lane: Lane;
  x: number;
  speed: number;
  braking: boolean;
  color: number;
  body: 0 | 1;
}

type VehiclePlan = { routes: readonly Lane[]; trip: number; departure: number };

function planCar(car: Car, plan: VehiclePlan, tick: number, choose: AmbientChoice): void {
  const actor = car.lane.direction, trip = plan.trip++;
  car.lane = plan.routes[trip % plan.routes.length];
  car.color = Math.floor(choose(actor, trip, CAR_PALETTE) * CAR_COLORS.length);
  car.body = choose(actor, trip, CAR_BODY) < 0.5 ? 0 : 1;
  car.x = car.lane.direction === 1 ? -CAR_HALF : (ROAD_SCENE.rightTile + 1) * TILE + CAR_HALF;
  car.speed = 0;
  car.braking = false;
  plan.departure = tick + Math.round((VEHICLE_WAIT_MIN + choose(actor, trip, CAR_DELAY) * VEHICLE_WAIT_SPREAD) * STEPS_PER_SECOND);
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

function drive(car: Car, player: Point, phase: SignalPhase, pedestrians: readonly Point[]): boolean {
  const { lane } = car;
  const sign = lane.direction;
  const signalDistance = lane.signal ? (stopCenter(lane) - car.x) * sign : -Infinity;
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
  return sign === 1 ? car.x - CAR_HALF >= right : car.x + CAR_HALF <= 0;
}

/** Fixed-tick, display-only motion. A suspended tab never fast-forwards through a crossing. */
export class AmbientLife {
  readonly cars: Car[] = [];
  readonly walkers: Walker[] = [];
  readonly journeys: PedestrianJourneys;
  readonly signalLanes: readonly SignalLane[];
  readonly trafficLanes: readonly Lane[];
  private readonly choose?: AmbientChoice;
  private readonly vehiclePlans = new Map<Car, VehiclePlan>();
  private readonly dogSchedules = new Map<Walker, ReturnType<typeof walkSchedule>>();
  private readonly dogTurnTicks = new Map<Walker, number>();
  private lastFrame?: number;
  private tick = Math.round(10 * STEPS_PER_SECOND);
  private remainder = 0;
  private readonly walkClocks = new Map<Walker, number>();
  private readonly walkDirections = new Map<Walker, 1 | -1>();

  constructor(area: AreaRuntime, seed?: number) {
    this.choose = seed === undefined ? undefined : ambientChoice(seed);
    this.journeys = new PedestrianJourneys(area, this.choose);
    const mainTown = area.def.id === 'town-main' && area.def.kind === 'outdoor';
    this.signalLanes = mainTown && validRoadScene(area) ? ROAD_SCENE.lanes : [];
    this.trafficLanes = this.choose && mainTown
      ? [...this.signalLanes, ...OTHER_LANES.filter(lane => clearTiles(area, 0, lane.row, area.width - 1, lane.row, road))]
      : this.signalLanes;
    for (const direction of [1, -1] as const) {
      const routes = this.trafficLanes.filter(lane => lane.direction === direction);
      const lane = routes[0];
      if (!lane) continue;
      const car: Car = { lane, x: stopCenter(lane) - direction * 76, speed: CAR_SPEED, braking: false,
        color: direction === 1 ? 1 : 2, body: 0 };
      if (this.choose) {
        // Shuffle once per direction so each usable exit is served before
        // repeating a road. Waiting times and vehicles still vary per trip.
        const choose = this.choose;
        const orderedRoutes = [...routes].sort((a, b) => choose(direction, a.row, CAR_ROUTE) - choose(direction, b.row, CAR_ROUTE));
        const plan = { routes: orderedRoutes, trip: 0, departure: 0 };
        planCar(car, plan, this.tick, this.choose);
        this.vehiclePlans.set(car, plan);
      }
      this.cars.push(car);
    }
    if (!mainTown) return;
    for (const base of WALK_ROUTES) if (validWalkRoute(area, base)) {
      const doorColumns = this.journeys.network.places
        .filter(place => place.threshold && place.kind !== 'edge' && place.tile.y === base.row)
        .map(place => place.tile.x);
      const route = this.choose ? variedWalkRoute(area, base, this.choose, doorColumns) : base;
      const schedule = walkSchedule(route, this.choose);
      const walker: Walker = { route, y: (route.row + 1) * TILE - 2, x: center(route.start), direction: 1, frame: 0 };
      walkAt(walker, 0, schedule);
      this.walkers.push(walker);
      this.dogSchedules.set(walker, schedule);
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
      for (const car of this.cars) {
        const plan = this.vehiclePlans.get(car);
        if (plan && this.tick < plan.departure) continue;
        if (!drive(car, player, phase, people)) continue;
        if (plan && this.choose) planCar(car, plan, this.tick, this.choose);
        else car.x = car.lane.direction === 1 ? -CAR_HALF : (ROAD_SCENE.rightTile + 1) * TILE + CAR_HALF;
      }
      this.journeys.step(player, (p, from) => this.cars.some(car => carBlocks(car, from, p)) ||
        this.walkers.some(w => walkerBlocks(w, from, p)),
        this.walkers.flatMap(w => [w, { x: w.x + DOG_LEAD, y: w.y }]),
        p => p.x >= 3 * TILE && p.x <= (this.journeys.network.area.width - 3) * TILE &&
          !this.cars.some(car => {
            const top = carTop(car.lane);
            return p.y > top && p.y - 8 < top + CAR_HEIGHT && Math.abs(p.x - car.x) < CAR_HALF + 96;
          }));
      for (const walker of this.walkers) {
        const before = { x: walker.x, y: walker.y };
        try {
        const currentTime = this.walkClocks.get(walker) ?? 0;
        const direction = this.walkDirections.get(walker) ?? 1;
        const schedule = this.dogSchedules.get(walker)!;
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
          walkAt(next, time, schedule);
          if (sign === -1) next.direction = next.direction === 1 ? -1 : 1;
          const overlap = walkerOverlap(player, next);
          return { time, next, allowed: (overlap <= 1e-8 || overlap < walkerOverlap(player, walker) - 1e-8) &&
            !people.some(p => walkerOverlap(p, next) > 1e-8 && walkerOverlap(p, next) >= walkerOverlap(p, walker) - 1e-8) };
        };
        const canTurn = !this.choose || this.tick - (this.dogTurnTicks.get(walker) ?? -Infinity) >= DOG_TURN_GUARD * STEPS_PER_SECOND;
        // A short backward step is a yield. Resume the outing after the
        // sidewalk clears, instead of retracing the whole day's route.
        let sign = this.choose && !near && canTurn ? 1 : direction;
        let chosen = candidate(sign);
        if (!chosen.allowed) {
          shift(targetY);
          chosen = candidate(sign);
        }
        if (!chosen.allowed) {
          // A blocked NPC must not wait forever for a player who is also blocked.
          // Turn around along the same validated sidewalk; never teleport or overlap.
          if (!canTurn) { walker.frame = 0; continue; }
          sign = sign === 1 ? -1 : 1;
          chosen = candidate(sign);
        }
        if (!chosen.allowed) { walker.frame = 0; continue; }
        if (sign !== direction) this.dogTurnTicks.set(walker, this.tick);
        Object.assign(walker, chosen.next);
        this.walkClocks.set(walker, chosen.time);
        this.walkDirections.set(walker, sign);
        } finally {
          const dx = walker.x - before.x, dy = walker.y - before.y;
          const distance = Math.hypot(dx, dy);
          if (distance > 1e-8) {
            walker.facingVector = { x: dx / distance, y: dy / distance };
            walker.walkTime = (walker.walkTime ?? 0) + distance / walker.route.speed;
            walker.frame = (Math.floor(walker.walkTime / .16) % 2 + 1) as 1 | 2;
          } else walker.frame = 0;
        }
      }
    }
  }
}
