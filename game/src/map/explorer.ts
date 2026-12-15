/**
 * マップ探索：移動・衝突・出入口の遷移・調査対象の判定だけを扱う（DOM 非依存）。
 * 会話・外見・保存は扱わず、起きたことは MapEvent として通知する。
 */
import { DIR, TILE, feetAtTile, pxToTile, type Facing } from '../core/coords';
import type { InteractionDef, MapEvent, PortalDef, SpawnPoint } from '../core/types';
import type { AreaRuntime, World } from '../world';
import { interactionFacing } from '../world/runtime';
import { T } from '../world/tiles';
import { crossingTime, watchCrossingClock } from '../town-train/crossing-clock';
import { CROSSING_PROTOTYPE, canTakeCrossingStep, crossingContains, crossingState, getCrossings, type Crossing } from '../town-train/crossings';

export interface MovementVector { readonly x: number; readonly y: number }
export interface InputState {
  /** Existing scripted movement stays in world axes. UI adapters may also supply a world vector. */
  dir: Facing | null;
  run: boolean;
  /** Automatic dash eligibility in the animation clock; absent for explicit run input. */
  autoRunReadyAtMs?: number;
  vector?: MovementVector;
}
export interface PlayerPosition { areaId: string; x: number; y: number; facing: Facing }

export const WALK_SPEED = 72;
export const RUN_SPEED = 128;
export const BIKE_SPEED = 176;
export const BIKE_DASH_SPEED = 240;
export const HITBOX = { halfW: 5, h: 8 };
// Dimensionless, normalized direction components. Native pointer roundoff must
// not disable the existing cardinal NPC passing correction.
const VECTOR_AXIS_EPSILON = 1e-6;

function outside(area: AreaRuntime, x: number, y: number): boolean {
  return x - HITBOX.halfW < 0 || x + HITBOX.halfW > area.width * TILE ||
    y - HITBOX.h < 0 || y > area.height * TILE;
}

/** Half-open hitbox bounds keep a player touching a wall outside its tile. */
export function canStand(area: AreaRuntime, x: number, y: number): boolean {
  if (outside(area, x, y)) return false;
  const left = pxToTile(x - HITBOX.halfW);
  const right = Math.ceil((x + HITBOX.halfW) / TILE) - 1;
  const top = pxToTile(y - HITBOX.h);
  const bottom = Math.ceil(y / TILE) - 1;
  for (let ty = top; ty <= bottom; ty++) {
    for (let tx = left; tx <= right; tx++) {
      if (area.solid[ty * area.width + tx]) return false;
    }
  }
  return true;
}

export function positionAt(spawn: SpawnPoint): PlayerPosition {
  return { areaId: spawn.areaId, ...feetAtTile(spawn.x, spawn.y), facing: spawn.facing };
}

/** The tile under the player's feet, used for portals and facing checks. */
const feetTile = (p: PlayerPosition) => ({ tx: pxToTile(p.x), ty: pxToTile(p.y - 4) });

export class MapExplorer {
  player: PlayerPosition;
  moving = false;
  /** Moving on foot with the run input held; the renderer draws the running motion. */
  running = false;
  walkTime = 0;
  /** On the bicycle. Outdoors only; not saved. */
  riding = false;
  private edgeContact: string | null = null;
  /** Returns false for a door the story has not opened yet; the player stops in front of it. */
  portalGuard?: (portal: PortalDef) => boolean;
  /** Dynamic actors participate in collision and safe corner correction. */
  dynamicBlocked?: (from: PlayerPosition, to: { x: number; y: number }) => boolean;
  private escape: { crossingId: string; points: { x: number; y: number }[] } | null = null;
  private retreatedThisFrame = false;
  private vectorFacing?: { player: PlayerPosition; dir: Facing; vector: MovementVector };
  private visualFacing?: { player: PlayerPosition; dir: Facing; vector: MovementVector };

  constructor(
    private readonly world: World,
    start: PlayerPosition,
    private readonly emit: (e: MapEvent) => void,
  ) {
    this.player = start;
    watchCrossingClock(this);
  }

  get area(): AreaRuntime { return this.world.areas.get(this.player.areaId)!; }
  /** World heading for the rendered character and north-up map, including screen-relative diagonals. */
  get facingVector(): MovementVector {
    if (this.vectorFacing?.player === this.player && this.vectorFacing.dir === this.player.facing) return this.vectorFacing.vector;
    const { dx, dy } = DIR[this.player.facing];
    return { x: dx, y: dy };
  }

  /** Actual movement for the sprite; interaction still uses the intended forward direction. */
  get visualFacingVector(): MovementVector {
    if (this.visualFacing?.player === this.player && this.visualFacing.dir === this.player.facing) return this.visualFacing.vector;
    return this.facingVector;
  }

  /** Stop the walk animation without touching position or edge state (e.g. while a dialog is open). */
  halt(): void { this.moving = this.escape !== null; this.running = false; }

  /** Safety runs before drawing even when a map/dialog has stopped ordinary Game.update. */
  crossingTick(timeSeconds: number, dt: number, input: InputState): void {
    this.retreatedThisFrame = false;
    const crossing = getCrossings(this.area).find(c => crossingContains(c, this.player.x, this.player.y) &&
      crossingState(this.area, c, timeSeconds).blocked);
    if (!crossing) { if (this.escape) this.moving = false; this.escape = null; return; }
    this.vectorFacing = undefined;
    this.visualFacing = undefined;
    const state = crossingState(this.area, crossing, timeSeconds);
    const length = (points: { x: number; y: number }[]) => {
      let x = this.player.x, y = this.player.y, distance = 0;
      for (const p of points) { distance += Math.abs(p.x - x) + Math.abs(p.y - y); x = p.x; y = p.y; }
      return distance;
    };
    let points = this.escapePoints(crossing), speed = WALK_SPEED;
    if (!points) return; // Every standable authored position has a tested, clear escape route.
    const exitDirection = input.vector && Number.isFinite(input.vector.y) && Math.abs(input.vector.y) > 1e-9
      ? (input.vector.y < 0 ? 'up' : 'down') : input.dir;
    if (exitDirection === 'up' || exitDirection === 'down') {
      const requested = this.escapePoints(crossing, exitDirection === 'up' ? crossing.northWaitY : crossing.southWaitY);
      // Reserve enough time for walking even if the player releases run or changes their mind next frame.
      if (requested && state.nextArrivalIn > length(requested) / WALK_SPEED + CROSSING_PROTOTYPE.escapeMarginSeconds) {
        points = requested; speed = input.run ? RUN_SPEED : WALK_SPEED;
      }
    }
    this.escape = { crossingId: crossing.id, points };
    const distance = length(points);
    // A restored save or a suspended tab can arrive too late for walking. Recover before its first train frame.
    const recover = state.nextArrivalIn <= distance / WALK_SPEED + CROSSING_PROTOTYPE.escapeMarginSeconds;
    let remaining = recover ? distance : dt * speed;
    this.moving = remaining > 0;
    this.retreatedThisFrame = this.moving;
    while (remaining > 1e-9 && points.length) {
      const p = points[0], dx = p.x - this.player.x, dy = p.y - this.player.y;
      const length = Math.abs(dx) + Math.abs(dy), step = Math.min(length, remaining);
      if (length < 1e-9) { points.shift(); continue; }
      this.player.facing = dx ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      this.player.x += Math.sign(dx) * step; this.player.y += Math.sign(dy) * step;
      if (!recover) this.walkTime += step / speed;
      remaining -= step;
      if (step >= length) points.shift();
    }
    if (!points.length) { this.escape = null; this.moving = false; }
  }

  /** Straight walking routes to either wait line, validated against the unchanged static hitbox. */
  private escapePoints(c: Crossing, requestedY?: number): { x: number; y: number }[] | null {
    const { x, y } = this.player;
    const candidates: { points: { x: number; y: number }[]; distance: number }[] = [];
    const middleX = Math.max(c.left + HITBOX.halfW, Math.min(c.right - HITBOX.halfW, x));
    for (const targetY of requestedY === undefined ? [c.northWaitY, c.southWaitY] : [requestedY]) for (const targetX of [x, middleX]) {
      const points = [{ x: targetX, y }, { x: targetX, y: targetY }].filter((p, i) =>
        i === 0 ? p.x !== x : p.y !== y);
      let from = { x, y }, distance = 0, valid = true;
      for (const p of points) {
        const length = Math.abs(p.x - from.x) + Math.abs(p.y - from.y), count = Math.ceil(length);
        for (let i = 1; i <= count; i++) if (!canStand(this.area,
          from.x + (p.x - from.x) * i / count, from.y + (p.y - from.y) * i / count)) { valid = false; break; }
        distance += length; from = p;
      }
      const tile = feetTile({ ...this.player, ...from });
      if (valid && !this.area.portalAt.has(tile.ty * this.area.width + tile.tx)) candidates.push({ points, distance });
    }
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates[0]?.points ?? null;
  }

  /** Get on or off the bicycle. Getting on is allowed only outdoors; returns whether the state changed. */
  toggleBicycle(): boolean {
    if (!this.riding && this.area.def.kind !== 'outdoor') return false;
    this.riding = !this.riding;
    return true;
  }

  update(dt: number, input: InputState): void {
    this.running = false;
    if (this.escape || this.retreatedThisFrame) { this.moving = this.escape !== null; return; }
    this.moving = false;
    if (!Number.isFinite(dt) || dt <= 0) return;
    let vector: MovementVector | undefined;
    if (input.vector) {
      const { x, y } = input.vector, length = Math.hypot(x, y);
      if (!Number.isFinite(length) || length < 1e-9) { this.edgeContact = null; return; }
      vector = { x: x / length, y: y / length };
    }
    if (!input.dir && !vector) { this.edgeContact = null; return; }
    const dir = input.dir ?? (Math.abs(vector!.x) > Math.abs(vector!.y)
      ? (vector!.x > 0 ? 'right' : 'left') : (vector!.y > 0 ? 'down' : 'up'));
    this.player.facing = dir;
    this.vectorFacing = vector ? { player: this.player, dir, vector } : undefined;
    this.visualFacing = { player: this.player, dir, vector: this.facingVector };
    const before = { player: this.player, x: this.player.x, y: this.player.y };
    const speed = this.riding ? (input.run ? BIKE_DASH_SPEED : BIKE_SPEED) : input.run ? RUN_SPEED : WALK_SPEED;
    let remaining = dt * speed;
    while (remaining > 0) {
      const step = Math.min(1, remaining);
      const next = vector ? this.nextVectorPosition(vector, step) : this.nextPosition(dir, step);
      if (!next) break;
      if (this.blockedPortalAt(next)) break;
      this.player.x = next.x;
      this.player.y = next.y;
      this.moving = true;
      this.edgeContact = null;
      this.walkTime += step / speed;
      remaining -= step;
      if (this.enterPortal()) break;
    }
    this.running = this.moving && input.run && !this.riding;
    if (this.moving && before.player === this.player) {
      const dx = this.player.x - before.x, dy = this.player.y - before.y, distance = Math.hypot(dx, dy);
      if (distance > 1e-9) this.visualFacing = { player: this.player, dir, vector: { x: dx / distance, y: dy / distance } };
    }
  }

  private canMoveTo(x: number, y: number): boolean {
    if (this.dynamicBlocked?.(this.player, { x, y }) || !canStand(this.area, x, y)) return false;
    const time = crossingTime();
    return time === null || getCrossings(this.area).every(c => canTakeCrossingStep(c, crossingState(this.area, c, time), this.player, { x, y }));
  }

  /** At most one world pixel per step. A blocked diagonal slides along a safe component, without extra speed. */
  private nextVectorPosition(vector: MovementVector, step: number): { x: number; y: number } | null {
    if (Math.abs(vector.x) < VECTOR_AXIS_EPSILON) return this.nextPosition(vector.y > 0 ? 'down' : 'up', step);
    if (Math.abs(vector.y) < VECTOR_AXIS_EPSILON) return this.nextPosition(vector.x > 0 ? 'right' : 'left', step);
    const { x, y } = this.player, nx = x + vector.x * step, ny = y + vector.y * step;
    if (this.canMoveTo(nx, ny)) return { x: nx, y: ny };
    const candidates = Math.abs(vector.x) > Math.abs(vector.y)
      ? [{ x: nx, y }, { x, y: ny }] : [{ x, y: ny }, { x: nx, y }];
    for (const candidate of candidates) if (this.canMoveTo(candidate.x, candidate.y)) return candidate;
    if (outside(this.area, nx, ny)) {
      const dir: Facing = nx - HITBOX.halfW < 0 ? 'left' : nx + HITBOX.halfW > this.area.width * TILE ? 'right' :
        ny - HITBOX.h < 0 ? 'up' : 'down';
      const key = `${this.player.areaId}:${dir}`;
      if (key !== this.edgeContact) { this.edgeContact = key; this.emit({ type: 'edge', areaId: this.player.areaId, side: dir }); }
    }
    return null;
  }

  /** One sub-pixel step with corner correction; null when blocked (emitting an edge once per contact). */
  private nextPosition(dir: Facing, step: number): { x: number; y: number } | null {
    const { dx, dy } = DIR[dir];
    const nx = this.player.x + dx * step;
    const ny = this.player.y + dy * step;
    const pedestrianBlocked = this.dynamicBlocked?.(this.player, { x: nx, y: ny }) ?? false;
    const canMove = (x: number, y: number): boolean => this.canMoveTo(x, y);
    if (canMove(nx, ny)) return { x: nx, y: ny };
    if (outside(this.area, nx, ny)) {
      const key = `${this.player.areaId}:${dir}`;
      if (key !== this.edgeContact) {
        this.edgeContact = key;
        this.emit({ type: 'edge', areaId: this.player.areaId, side: dir });
      }
      return null;
    }
    // Correct small corner overlaps, checking the entire lateral route.
    for (const sign of [-1, 1]) {
      for (let offset = 1; offset <= 5; offset++) {
        const cx = this.player.x + (dy ? sign * offset : 0);
        let cy = this.player.y + (dx ? sign * offset : 0);
        // A lateral correction around a moving pedestrian must stay on the sidewalk
        // rather than steer the player into traffic. Static corner correction is unchanged.
        if (pedestrianBlocked && dx) {
          const row = pxToTile(this.player.y - 4);
          if (this.area.ground[row * this.area.width + pxToTile(cx)] !== T.SIDEWALK) break;
          // Fractional frame steps rarely land exactly on the sidewalk edge.
          cy = Math.max(row * TILE + HITBOX.h, Math.min((row + 1) * TILE, cy));
        }
        if (!canMove(cx, cy)) break;
        if (canMove(cx + dx * step, cy + dy * step)) return { x: cx + dx * step, y: cy + dy * step };
      }
    }
    return null;
  }

  /** A guarded portal acts as a wall and is reported once per contact, like the map edge. */
  private blockedPortalAt(next: { x: number; y: number }): boolean {
    if (!this.portalGuard) return false;
    const { tx, ty } = feetTile({ ...this.player, ...next });
    const portal = this.area.portalAt.get(ty * this.area.width + tx);
    if (!portal || this.portalGuard(portal)) return false;
    const key = `${this.player.areaId}:portal:${portal.id}`;
    if (key !== this.edgeContact) {
      this.edgeContact = key;
      this.emit({ type: 'portal-blocked', areaId: this.player.areaId, portalId: portal.id });
    }
    return true;
  }

  private enterPortal(): boolean {
    const { tx, ty } = feetTile(this.player);
    const portal = this.area.portalAt.get(ty * this.area.width + tx);
    if (!portal) return false;
    const fromAreaId = this.player.areaId;
    this.player = positionAt({ ...portal.to });
    if (this.area.def.kind !== 'outdoor') this.riding = false;
    this.emit({ type: 'portal', portalId: portal.id, fromAreaId, toAreaId: portal.to.areaId, facilityId: portal.facilityId });
    this.emit({ type: 'area-enter', areaId: this.player.areaId });
    return true;
  }

  facingInteraction(): InteractionDef | undefined {
    const { tx, ty } = feetTile(this.player);
    const primary = interactionFacing(this.area, tx, ty, this.player.facing);
    if (primary || this.vectorFacing?.player !== this.player || this.vectorFacing.dir !== this.player.facing) return primary;
    const vector = this.vectorFacing.vector;
    // A screen-facing diagonal can address either forward-adjacent tile, still using the existing counter/wall rules.
    if (Math.abs(vector.x) < .35 || Math.abs(vector.y) < .35) return undefined;
    const alternate = this.player.facing === 'up' || this.player.facing === 'down'
      ? (vector.x < 0 ? 'left' : 'right') : (vector.y < 0 ? 'up' : 'down');
    return interactionFacing(this.area, tx, ty, alternate);
  }

  reset(start: PlayerPosition): void {
    this.player = start;
    this.moving = false;
    this.walkTime = 0;
    this.riding = false;
    this.edgeContact = null;
    this.escape = null;
    this.retreatedThisFrame = false;
    this.vectorFacing = undefined;
    this.visualFacing = undefined;
  }
}
