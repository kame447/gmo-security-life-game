import { TILE, feetAtTile, hash2, type Facing } from '../core/coords';
import { buildingRearGround, objectGroundFootprint } from '../core/object-geometry';
import { inside, neighbors, type AreaRuntime, type Point } from './runtime';
import { T } from './tiles';
import type { AmbientChoice } from './ambient-variation';
import { findCrowdDetour, type CrowdDetour } from './crowd-detour';

export type JourneyPlace = { id: string; kind: 'home' | 'building' | 'edge' | 'park'; tile: Point; threshold?: Point };
export interface JourneyWalker extends Point {
  id: string;
  sprite: string;
  facing: Facing;
  frame: 0 | 1 | 2;
  /** Clock and exact ground heading for projected animation, including lateral passing. */
  walkTime?: number;
  facingVector?: Point;
  visible: boolean;
  from: JourneyPlace;
  to: JourneyPlace;
}
type Trip = { from: JourneyPlace; to: JourneyPlace; points: Point[] };
type State = {
  walker: JourneyWalker;
  plans: Trip[][];
  circuit: number;
  trip: number;
  segment: number;
  delay: number;
  elapsed: number;
  speed: number;
  blocked: number;
  retreating: boolean;
  progress: number;
  stalled: number;
  retry: number;
  // Seconds spent beside the player on the porch of the door it came out of.
  doorWait?: number;
  /** 今よけている向き（横へ 1 / -1）。ふさがれている間は変えない。 */
  side?: 1 | -1;
  detour?: CrowdDetour;
};

const DEPARTURE_JITTER = 2;
const WALK_SPEED_MIN = 22;
const WALK_SPEED_SPREAD = 6;
const DWELL_JITTER = 4;
const ROUTE_TIE_BREAKS = 4;
const ITINERARY = 1;
const DEPARTURE = 2;
const WALK_PACE = 3;
const DWELL = 4;
const PATH_ORDER = 8;

const STEP = 1 / 60;
const EPSILON = 1e-8;
const YIELD_RETREAT_SECONDS = 1.2;
const REPLAN_SECONDS = 2.4;
const PRIORITY_WAIT_SECONDS = 0.2;
// The porch and the first tile from which the player approaches it.
const DOOR_APPROACH_DEPTH = 2;
const WALKABLE = new Set<number>([T.SIDEWALK, T.ZEBRA_H, T.ZEBRA_V, T.PARKPATH, T.PLAZA, T.DIRT]);
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const foot = (p: Point) => feetAtTile(p.x, p.y);
const tileKey = (p: Point) => `${p.x}:${p.y}`;
const face = (a: Point, b: Point): Facing => Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
  ? b.x >= a.x ? 'right' : 'left' : b.y >= a.y ? 'down' : 'up';

export function pedestrianOverlap(a: Point, b: Point): number {
  return Math.max(0, 10 - Math.abs(a.x - b.x)) * Math.max(0, 8 - Math.abs(a.y - b.y));
}

export class PedestrianNetwork {
  private readonly free: Uint8Array;
  private readonly roadside: Uint8Array;
  private readonly doorApproaches = new Map<number, string>();
  private readonly cache = new Map<string, Point[] | null>();
  readonly places: JourneyPlace[] = [];
  constructor(readonly area: AreaRuntime) {
    const { width, height, ground } = area;
    this.roadside = new Uint8Array(ground.length);
    if (area.def.kind !== 'outdoor') { this.free = new Uint8Array(0); return; }
    const rearLawns = new Uint8Array(ground.length);
    for (const object of area.objects) {
      const rear = buildingRearGround(object);
      if (!rear) continue;
      for (let y = rear.y; y < rear.y + rear.h; y++) for (let x = rear.x; x < rear.x + rear.w; x++) {
        if (inside(area, x, y) && ground[y * width + x] === T.GRASS) rearLawns[y * width + x] = 1;
      }
    }
    this.free = Uint8Array.from(ground, (t, i) => Number(!area.solid[i] && !area.portalAt.has(i) &&
      !area.interactionAt.has(i) && (WALKABLE.has(t) || rearLawns[i] || (t === T.BRIDGE && this.footbridge(i)))));
    const obstacles = area.objects.filter(o => !(o.layer === 'decal' && !o.solid)).map(objectGroundFootprint);
    for (const o of obstacles) {
      for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) {
        if (inside(area, x, y)) this.free[y * width + x] = 0;
      }
    }
    // Only the immediately adjacent asphalt edge, never tracks, crossings or
    // road centres. Check static objects using the same footprint as paths.
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (ground[i] !== T.ASPHALT || area.solid[i] || area.portalAt.has(i) || area.interactionAt.has(i)) continue;
      if (!neighbors({ x, y }).some(p => this.open(p) && ground[p.y * width + p.x] === T.SIDEWALK)) continue;
      if (obstacles.some(o => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)) continue;
      this.roadside[i] = 1;
    }
    const add = (place: JourneyPlace) => { if (this.open(place.tile)) this.places.push(place); };
    for (const o of area.objects) {
      if (!['house', 'apartment'].includes(o.kind) || o.facilityId) continue;
      const tile = { x: o.x + Math.floor(o.w / 2), y: o.y + o.h };
      add({ id: o.id ?? `home-${tile.x}-${tile.y}`, kind: 'home', tile,
        threshold: { x: foot(tile).x, y: tile.y * TILE - 2 } });
    }
    for (const p of area.def.portals) {
      const bottom = p.from.y + 1;
      for (let y = p.from.y; y < bottom + DOOR_APPROACH_DEPTH; y++) {
        for (let x = p.from.x; x < p.from.x + (p.from.w ?? 1); x++) {
          if (inside(area, x, y)) this.doorApproaches.set(y * width + x, p.id);
        }
      }
      if (p.facilityId === 'home-family') continue;
      const tile = { x: p.from.x, y: bottom };
      add({ id: p.id, kind: 'building', tile, threshold: { x: foot(tile).x, y: tile.y * TILE - 2 } });
    }
    for (let y = 0; y < height; y++) for (const x of [0, width - 1]) {
      const tile = { x, y };
      if (ground[y * width + x] !== T.SIDEWALK && ground[y * width + x] !== T.ZEBRA_V) continue;
      add({ id: `edge-${x}-${y}`, kind: 'edge', tile,
        threshold: { x: x === 0 ? -24 : width * TILE + 24, y: foot(tile).y } });
    }
    for (let x = 0; x < width; x++) for (const y of [0, height - 1]) {
      const tile = { x, y };
      if (ground[y * width + x] !== T.SIDEWALK) continue;
      add({ id: `edge-${x}-${y}`, kind: 'edge', tile,
        threshold: { x: foot(tile).x, y: y === 0 ? -24 : height * TILE + 32 } });
    }
    // Select real park paths, not a lawn, road or inaccessible decorative object.
    const district = area.def.districts?.find(d => d.id.includes('park'));
    if (district) for (let y = district.y; y < district.y + district.h; y += 4) {
      for (let x = district.x; x < district.x + district.w; x += 4) {
        const tile = { x, y };
        if (inside(area, x, y) && ground[y * width + x] === T.PARKPATH) add({ id: `park-${x}-${y}`, kind: 'park', tile });
      }
    }
  }

  // A pedestrian bridge must join park paths at both ends. Do not route a walker
  // along the river's vehicular bridge or over rail tracks.
  private footbridge(i: number): boolean {
    const { width, height, ground } = this.area;
    const x = i % width, y = Math.floor(i / width);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const end = (sign: number) => {
        let xx = x + dx * sign, yy = y + dy * sign;
        while (xx >= 0 && yy >= 0 && xx < width && yy < height && ground[yy * width + xx] === T.BRIDGE) {
          xx += dx * sign; yy += dy * sign;
        }
        return inside(this.area, xx, yy) && ground[yy * width + xx] === T.PARKPATH;
      };
      if (end(-1) && end(1)) return true;
    }
    return false;
  }

  open(p: Point): boolean {
    return inside(this.area, p.x, p.y) && !!this.free[p.y * this.area.width + p.x];
  }

  doorApproach(p: Point): string | undefined {
    const x = Math.floor(p.x / TILE), y = Math.floor((p.y - 4) / TILE);
    if (inside(this.area, x, y)) return this.doorApproaches.get(y * this.area.width + x);
  }

  path(from: Point, to: Point, order = 0): Point[] | null {
    if (!this.open(from) || !this.open(to)) return null;
    const { width, height } = this.area;
    const start = from.y * width + from.x, end = to.y * width + to.x, key = `${start}:${end}:${order}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const prev = new Int32Array(width * height).fill(-1), queue = [start];
    prev[start] = start;
    for (let i = 0; i < queue.length && prev[end] < 0; i++) {
      const at = queue[i];
      const adjacent = neighbors({ x: at % width, y: Math.floor(at / width) });
      for (let direction = 0; direction < adjacent.length; direction++) {
        const p = adjacent[(direction + order) % adjacent.length];
        if (!this.open(p)) continue;
        const n = p.y * width + p.x;
        if (prev[n] !== -1) continue;
        prev[n] = at; queue.push(n);
      }
    }
    let result: Point[] | null = null;
    if (prev[end] >= 0) {
      result = [];
      for (let n = end; ; n = prev[n]) {
        result.push({ x: n % width, y: Math.floor(n / width) });
        if (n === start) break;
      }
      result.reverse();
    }
    this.cache.set(key, result);
    // Searching the reverse of an already found route adds no new geography.
    if (order) this.cache.set(`${end}:${start}:${order}`, result && [...result].reverse());
    return result;
  }

  trip(from: JourneyPlace, to: JourneyPlace, order = 0): Trip | null {
    if (same(from.tile, to.tile)) return null;
    const path = this.path(from.tile, to.tile, order);
    if (!path || path.length < 6) return null;
    const points = path.map(foot);
    if (from.threshold) points.unshift(from.threshold);
    if (to.threshold) points.push(to.threshold);
    return { from, to, points };
  }

  roadsideFootprint(p: Point): boolean {
    const { width, ground } = this.area;
    let touchesRoad = false;
    for (let y = Math.floor((p.y - 8) / TILE); y <= Math.ceil(p.y / TILE) - 1; y++) {
      for (let x = Math.floor((p.x - 5) / TILE); x <= Math.ceil((p.x + 5) / TILE) - 1; x++) {
        if (!inside(this.area, x, y)) return false;
        const i = y * width + x;
        if (this.roadside[i]) { touchesRoad = true; continue; }
        if (!this.open({ x, y }) || ground[i] === T.ZEBRA_H || ground[i] === T.ZEBRA_V) return false;
      }
    }
    return touchesRoad;
  }

  // Safe lateral clearance at an ordinary path tile; never sidestep into traffic.
  safeFootprint(p: Point): boolean {
    const { width, ground } = this.area;
    for (let y = Math.floor((p.y - 8) / TILE); y <= Math.ceil(p.y / TILE) - 1; y++) {
      for (let x = Math.floor((p.x - 5) / TILE); x <= Math.ceil((p.x + 5) / TILE) - 1; x++) {
        if (!this.open({ x, y }) || [T.ZEBRA_H, T.ZEBRA_V].some(t => t === ground[y * width + x])) return false;
      }
    }
    return true;
  }
}

function makeTrips(network: PedestrianNetwork, from: JourneyPlace, targets: JourneyPlace[], seed: number, order = 0): Trip[] {
  // Prefer useful destinations (shopping, school, park) rather than immediately
  // walking back out of town. The hash varies the choice by actor.
  const rank = (a: JourneyPlace, b: JourneyPlace) => {
    const d = Math.abs(a.tile.x - b.tile.x) + Math.abs(a.tile.y - b.tile.y);
    return d + hash2(b.tile.x, b.tile.y, seed) * 24;
  };
  const choose = (current: JourneyPlace, options: JourneyPlace[]) => {
    const ordered = [...options].sort((a,b) => rank(current,a) - rank(current,b));
    for (const to of ordered) {
      const trip = network.trip(current, to, order);
      if (trip && network.trip(to, from, order)) return trip;
    }
    return null;
  };
  const destinations = targets.filter(p => p.kind === 'building' || p.kind === 'park');
  const edges = targets.filter(p => p.kind === 'edge' && p.id !== from.id);
  const first = choose(from, destinations) ?? choose(from, edges);
  if (!first) return [];
  const trips = [first];
  const second = choose(first.to, from.kind === 'edge' ? edges : destinations.filter(p => p.id !== first.to.id));
  if (second) trips.push(second);
  const back = network.trip(trips[trips.length - 1].to, from, order);
  return back ? [...trips, back] : [];
}

export class PedestrianJourneys {
  readonly walkers: JourneyWalker[] = [];
  readonly network: PedestrianNetwork;
  private readonly states: State[] = [];
  constructor(area: AreaRuntime, private readonly choose?: AmbientChoice) {
    this.network = new PedestrianNetwork(area);
    if (area.def.kind !== 'outdoor') return;
    const { places } = this.network;
    const homes = places.filter(p => p.kind === 'home');
    const edges = places.filter(p => p.kind === 'edge');
    const destinations = places.filter(p => p.kind === 'building' || p.kind === 'park');
    // A mix of residents leaving actual doorsteps and visitors arriving from
    // map boundaries. Prefer connected routes; skip disconnected places safely.
    const near = (a: JourneyPlace, b: JourneyPlace) => Math.abs(a.tile.x - b.tile.x) + Math.abs(a.tile.y - b.tile.y);
    const anchor = { tile: { x: area.width * 0.28, y: area.height * 0.33 } } as JourneyPlace;
    homes.sort((a, b) => near(a, anchor) - near(b, anchor));
    edges.sort((a, b) => near(a, anchor) - near(b, anchor));
    const candidates = [...homes.slice(0, 12), ...edges.slice(0, 12)];
    const sprites = ['teacher', 'classmate', 'friend', 'clerk', 'grandma', 'shopkeeper'];
    const assignedStops = new Map<string, JourneyWalker>();
    const reserveStops = (trips: Trip[], walker: JourneyWalker) => {
      for (const { to } of trips) {
        if (to.kind === 'building' || to.kind === 'park') assignedStops.set(tileKey(to.tile), walker);
      }
    };
    let residents = 0, visitors = 0;
    for (const from of candidates) {
      if (from.kind === 'home' ? residents >= 3 : visitors >= 3) continue;
      const seed = this.states.length + 21;
      // A doorstep or park stop has room for one visitor. Pick another
      // destination when an itinerary already uses that physical stop.
      const available = destinations.filter(place => !assignedStops.has(tileKey(place.tile)));
      const targets = [...available, ...edges];
      const trips = makeTrips(this.network, from, targets,
        choose ? Math.floor(choose(seed, 0, ITINERARY) * 0x1_0000_0000) : seed);
      if (!trips.length) continue;
      const first = trips[0];
      const walker: JourneyWalker = { id: `journey-${area.def.id}-${seed}`, sprite: sprites[this.states.length],
        ...first.points[0], facing: face(first.points[0], first.points[1]), frame: 0, visible: false, from, to: first.to };
      reserveStops(trips, walker);
      this.walkers.push(walker);
      this.states.push({ walker, plans: [trips], circuit: 0, trip: 0, segment: 1,
        delay: this.states.length * 2.7 + 0.5 + (choose ? choose(seed, 0, DEPARTURE) * DEPARTURE_JITTER : 0),
        elapsed: 0, speed: choose ? WALK_SPEED_MIN + choose(seed, 0, WALK_PACE) * WALK_SPEED_SPREAD : 22 + seed % 7, blocked: 0, retreating: false, progress: -Infinity, stalled: 0, retry: 0 });
      if (from.kind === 'home') residents++; else visitors++;
    }
    if (!choose) return;
    // Allocate everyone's first trip before offering alternatives, so the
    // first residents do not take all the useful destinations.
    for (const [actor, state] of this.states.entries()) {
      const { walker } = state;
      const available = destinations.filter(place => {
        const owner = assignedStops.get(tileKey(place.tile));
        return owner === undefined || owner === walker;
      });
      const rankSeed = Math.floor(choose(actor, 1, ITINERARY) * 0x1_0000_0000);
      const order = 1 + Math.floor(choose(actor, 1, PATH_ORDER) * (ROUTE_TIE_BREAKS - 1));
      const alternate = makeTrips(this.network, walker.from, [...available, ...edges], rankSeed, order);
      if (alternate.length) {
        reserveStops(alternate, walker);
        state.plans.push(alternate);
      }
    }
  }

  blocksPlayer(from: Point, to: Point): boolean {
    return this.walkers.some(w => {
      if (!w.visible) return false;
      const next = pedestrianOverlap(to, w);
      return next > 1e-8 && next >= pedestrianOverlap(from, w) - 1e-8;
    });
  }

  step(player: Point, obstacle: (p: Point, from: Point) => boolean, otherPedestrians: readonly Point[] = [], roadClear: (p: Point) => boolean = () => false): void {
    const playerDoor = this.network.doorApproach(player);
    for (const [actor, state] of this.states.entries()) {
      const { walker: w } = state;
      const before = { x: w.x, y: w.y };
      try {
      if (state.delay > 0) { state.delay -= STEP; w.frame = 0; continue; }
      const plan = state.plans[state.circuit % state.plans.length];
      const trip = plan[state.trip];
      const others = this.walkers.filter(a => a !== w && a.visible);
      const yieldingAtDoor = playerDoor !== undefined && playerDoor === trip.to.id;
      const approaching = (p: Point, person: Point) => {
        const overlap = pedestrianOverlap(p, person);
        return overlap > 1e-8 && overlap >= pedestrianOverlap(w, person) - 1e-8;
      };
      const blockedByPlayer = (p: Point) => approaching(p, player);
      const blocked = (p: Point) => (yieldingAtDoor && this.network.doorApproach(w) !== playerDoor &&
          this.network.doorApproach(p) === playerDoor) || obstacle(p, w) ||
        blockedByPlayer(p) || others.some(person => approaching(p, person));
      if (!w.visible) {
        // Wait behind the door until there is room to take the first step out.
        const doorstep = trip.from.threshold ? trip.points[1] : w;
        if (playerDoor === trip.from.id || Math.hypot(player.x - doorstep.x, player.y - doorstep.y) < TILE || obstacle(w, w) || obstacle(doorstep, w) || pedestrianOverlap(w, player) > 0 ||
            others.some(a => pedestrianOverlap(w, a) > 0 || pedestrianOverlap(doorstep, a) > 0)) continue;
        w.visible = true;
      }
      // Just outside its own door, step back inside rather than pin the player
      // against the porch. The hidden walker comes out again once it is clear.
      state.doorWait = trip.from.threshold && this.network.doorApproach(w) === trip.from.id &&
        Math.hypot(player.x - w.x, player.y - w.y) < TILE ? (state.doorWait ?? 0) + STEP : 0;
      if (state.doorWait > YIELD_RETREAT_SECONDS) {
        Object.assign(w, trip.points[0]);
        w.visible = false; w.frame = 0;
        state.segment = 1; state.blocked = 0; state.retreating = false; state.doorWait = 0;
        state.progress = -Infinity; state.stalled = 0; state.detour = undefined;
        continue;
      }
      const target = trip.points[state.segment];
      if (!target) {
        const dwell = trip.to.kind === 'edge' ? 5 + state.speed % 7 : trip.to.kind === 'park' ? 3 : 7 + state.speed % 5;
        state.trip = (state.trip + 1) % plan.length;
        if (state.trip === 0) {
          state.circuit++;
          if (this.choose) state.speed = WALK_SPEED_MIN + this.choose(actor, state.circuit, WALK_PACE) * WALK_SPEED_SPREAD;
        }
        const next = state.plans[state.circuit % state.plans.length][state.trip];
        state.segment = 1; state.blocked = 0; state.retreating = false;
        state.progress = -Infinity; state.stalled = 0; state.retry = 0; state.detour = undefined;
        w.from = next.from; w.to = next.to;
        // Park visitors pause in view; buildings and map edges are the only
        // hidden destinations. The next trip starts at the same threshold.
        w.visible = trip.to.kind === 'park';
        state.delay = dwell + (this.choose ? this.choose(actor, state.circuit, DWELL + state.trip) * DWELL_JITTER : 0);
        w.frame = 0;
        continue;
      }
      const shift = state.speed * STEP;
      // Count actual itinerary progress, not merely animation or oscillation.
      const progress = state.segment * TILE - Math.hypot(target.x - w.x, target.y - w.y);
      if (progress > state.progress + 1) {
        state.progress = progress;
        state.stalled = 0;
      } else state.stalled += STEP;
      state.retry = Math.max(0, state.retry - STEP);
      const sidewalk = (p: Point) => this.network.safeFootprint(p);
      const roadEdge = (p: Point) => this.network.roadsideFootprint(p) && roadClear(p);
      if (state.detour) {
        const detour = state.detour;
        const next = detour.points[0];
        const d = Math.hypot(next.x - w.x, next.y - w.y);
        const amount = Math.min(d, shift);
        const p = d > EPSILON ? { x: w.x + (next.x - w.x) * amount / d, y: w.y + (next.y - w.y) * amount / d } : next;
        // Traffic must be clear when entering the shoulder. Once there, let
        // the pedestrian finish returning while cars yield, not strand them.
        const safe = sidewalk(p) || this.network.roadsideFootprint(p) &&
          (this.network.roadsideFootprint(w) || roadClear(p));
        if (safe && !blocked(p)) {
          if (d > EPSILON) w.facing = face(w, p);
          Object.assign(w, p);
          state.blocked = 0;
          state.elapsed += STEP;
          w.frame = (Math.floor(state.elapsed / 0.16) % 2 + 1) as 1 | 2;
          if (d <= amount + EPSILON) detour.points.shift();
          if (!detour.points.length) {
            state.segment = detour.resume;
            state.detour = undefined;
            state.stalled = 0;
            state.progress = -Infinity;
          }
          continue;
        }
        w.frame = 0;
        state.blocked += STEP;
        if (sidewalk(w)) {
          // A moving pedestrian invalidated the bypass; resume ordinary
          // collision handling on the sidewalk without waiting in the way.
          state.detour = undefined;
        } else if (state.blocked > YIELD_RETREAT_SECONDS && state.retry === 0) {
          state.retry = REPLAN_SECONDS;
          const replacement = findCrowdDetour(w, trip.points, state.segment, sidewalk,
            p => this.network.roadsideFootprint(p) && (this.network.roadsideFootprint(w) || roadClear(p)), blocked);
          if (replacement) { state.detour = replacement; state.blocked = 0; }
          else if (sidewalk(w)) state.detour = undefined;
        }
        if (state.detour) continue;
      }
      const replan = () => {
        if (state.stalled < REPLAN_SECONDS || state.retry > 0) return false;
        state.retry = REPLAN_SECONDS;
        const detour = findCrowdDetour(w, trip.points, state.segment, sidewalk, roadEdge, blocked);
        if (!detour) return false;
        state.detour = detour;
        state.retreating = false;
        state.blocked = 0;
        return true;
      };
      const retreat = () => {
        if (state.segment <= 1) return false;
        const back = trip.points[state.segment - 2];
        const bx = back.x - w.x, by = back.y - w.y, distance = Math.hypot(bx, by);
        if (distance <= 1e-8) { state.segment--; state.retreating = false; return true; }
        const amount = Math.min(distance, shift);
        let p = amount === distance ? back : { x: w.x + bx / distance * amount, y: w.y + by / distance * amount };
        if (blocked(p)) {
          if (!blockedByPlayer(p) || !bx || !by) return false;
          // Rejoining the path diagonally can lead into the player. Move along the sidewalk first.
          p = Math.abs(bx) >= Math.abs(by)
            ? { x: w.x + Math.sign(bx) * Math.min(Math.abs(bx), shift), y: w.y }
            : { x: w.x, y: w.y + Math.sign(by) * Math.min(Math.abs(by), shift) };
          if (!this.network.safeFootprint(p) || blocked(p)) return false;
        }
        w.facing = face(w, p);
        Object.assign(w, p);
        w.frame = 1;
        state.retreating = !same(p, back);
        if (!state.retreating) state.segment--;
        return true;
      };
      if (state.retreating && retreat()) continue;
      const dx = target.x - w.x, dy = target.y - w.y, distance = Math.hypot(dx, dy);
      const amount = Math.min(distance, state.speed * STEP);
      const candidate = distance ? { x: w.x + dx / distance * amount, y: w.y + dy / distance * amount } : target;
      if (!blocked(candidate)) {
        if (distance > 1e-8) w.facing = face(w, candidate);
        Object.assign(w, candidate);
        if (distance <= amount + 1e-8) state.segment++;
        state.retreating = false;
        state.blocked = 0; state.elapsed += STEP;
        w.frame = (Math.floor(state.elapsed / 0.16) % 2 + 1) as 1 | 2;
        continue;
      }
      state.blocked += STEP;
      // Limit recovery to NPC crowd conflicts; leave ordinary waits alone.
      const priorityBlocker = others.find(person => approaching(candidate, person));
      const crowdBlocked = priorityBlocker !== undefined && !blockedByPlayer(candidate) && !obstacle(candidate, w);
      // At a door let the departing walker out before an arriving walker
      // enters the single-file threshold.
      const doorway = this.network.doorApproach(w);
      if (crowdBlocked && doorway && trip.to.id === doorway &&
          this.network.doorApproach(priorityBlocker) === doorway &&
          priorityBlocker.from.id === doorway && retreat()) continue;
      if (crowdBlocked && state.stalled >= REPLAN_SECONDS) {
        const otherActor = this.walkers.indexOf(priorityBlocker);
        const preferred = actor > otherActor;
        if ((preferred || state.stalled >= REPLAN_SECONDS + PRIORITY_WAIT_SECONDS) && replan()) continue;
        // The preferred actor gets the first recovery attempt; otherwise
        // retain ordinary movement rather than standing in a doorway.
      }
      // Try the lateral half of the same sidewalk, not the road. Keep the
      // destination and resume the route after the other person has passed.
      const previous = trip.points[state.segment - 1];
      const horizontal = Math.abs(target.x - previous.x) >= Math.abs(target.y - previous.y);
      const nearby = [player, ...otherPedestrians, ...others]
        .filter(a => Math.hypot(a.x-w.x,a.y-w.y) < 24)
        .sort((a,b) => Math.hypot(a.x-w.x,a.y-w.y)-Math.hypot(b.x-w.x,b.y-w.y));
      const nearest = nearby[0];
      const side = nearest ? horizontal ? (w.y <= nearest.y ? -1 : 1) : (w.x <= nearest.x ? -1 : 1) : (horizontal ? 1 : -1);
      const longitudinal = horizontal ? dx : dy;
      // A walker can reach the next route point's longitudinal coordinate
      // while still on its lateral passing lane. Do not require rejoining
      // the occupied centre line at every tile boundary. Continue on that
      // lane only if the next segment goes straight and its first step is safe.
      const onward = trip.points[state.segment + 1];
      if (Math.abs(longitudinal) < EPSILON && onward) {
        const along = horizontal ? target.x - previous.x : target.y - previous.y;
        const nextAlong = horizontal ? onward.x - target.x : onward.y - target.y;
        const nextAcross = horizontal ? onward.y - target.y : onward.x - target.x;
        if (along * nextAlong > 0 && Math.abs(nextAcross) < EPSILON) {
          const delta = Math.sign(nextAlong) * Math.min(Math.abs(nextAlong), shift);
          const p = { x: w.x + (horizontal ? delta : 0), y: w.y + (horizontal ? 0 : delta) };
          if (this.network.safeFootprint(p) && !blocked(p)) {
            w.facing = face(w, p);
            Object.assign(w, p);
            state.segment++;
            state.blocked = 0;
            state.elapsed += STEP;
            w.frame = (Math.floor(state.elapsed / 0.16) % 2 + 1) as 1 | 2;
            continue;
          }
        }
      }
      const forward = { x: w.x + (horizontal ? Math.sign(dx) * Math.min(Math.abs(dx), shift) : 0),
        y: w.y + (horizontal ? 0 : Math.sign(dy) * Math.min(Math.abs(dy), shift)) };
      if (Math.abs(longitudinal) > 1e-8 && this.network.safeFootprint(forward) && !blocked(forward)) {
        Object.assign(w, forward); w.frame = 1; continue;
      }
      // Repeated sidesteps can keep a walker animating without clearing a narrow approach.
      if (state.blocked > YIELD_RETREAT_SECONDS && blockedByPlayer(candidate) && retreat()) continue;
      w.frame = 0;
      // ふさがれ始めにだけ、よける向きを決める。その後は同じ向きへよけ続け、動けなければその場で待つ。
      // 毎回選び直すと、歩道の端で「逆側へ 1 歩・元へ 1 歩」を繰り返し、小刻みに震えて見える（2026-12-08 の指摘）。
      if (state.blocked <= STEP + 1e-9) state.side = undefined;
      for (const sign of state.side ? [state.side] : [side, -side] as const) {
        // Try one adjoining clear tile when the current path is too narrow
        // for two bodies. Safe footprints still exclude roads and crossings.
        const row = Math.floor((w.y - 4) / TILE), col = Math.floor(w.x / TILE);
        const y = Math.max(row * TILE + 8, Math.min((row + 1) * TILE, w.y + sign * shift));
        const nearDoor = playerDoor !== undefined && this.network.doorApproach(w) === playerDoor;
        const extendedX = w.x + sign * shift;
        const x = this.choose || nearDoor || state.blocked > YIELD_RETREAT_SECONDS
          ? extendedX : Math.max(col * TILE + 5, Math.min((col + 1) * TILE - 5, extendedX));
        const p = horizontal ? { x: w.x, y } : { x, y: w.y };
        if (!horizontal && Math.abs(x - target.x) > TILE) continue;
        if (same(w, p)) continue;
        if (this.network.safeFootprint(p) && !blocked(p)) {
          Object.assign(w, p); w.frame = 1; state.side = sign as 1 | -1; break;
        }
        w.frame = 0;
      }
      // If a one-tile vertical corridor cannot be shared, retreat along the
      // already traversed path instead of oscillating around the obstacle.
      if (w.frame === 0) {
        if (crowdBlocked && (actor > this.walkers.indexOf(priorityBlocker) || state.blocked > PRIORITY_WAIT_SECONDS)) {
          // If there is no lateral clearance, one walker backs up immediately
          // rather than both waiting the ordinary retreat timeout.
          if (retreat()) continue;
        }
        if (state.blocked > YIELD_RETREAT_SECONDS) retreat();
      }
      } finally {
        const dx = w.x - before.x, dy = w.y - before.y;
        const distance = Math.hypot(dx, dy);
        if (w.visible && distance > EPSILON) {
          w.facing = face(before, w);
          w.facingVector = { x: dx / distance, y: dy / distance };
          w.walkTime = (w.walkTime ?? 0) + distance / state.speed;
          w.frame = (Math.floor(w.walkTime / .16) % 2 + 1) as 1 | 2;
        } else w.frame = 0;
      }
    }
  }
}
