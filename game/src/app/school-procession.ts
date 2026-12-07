import { feetAtTile, TILE, type Facing } from '../core/coords';
import type { InteractionDef } from '../core/types';
import type { RenderView, ScriptedMapActor } from '../render/renderer';
import { interiorProjectedBounds } from '../render/isometric-interior';
import { projectWorld, unprojectWorld } from '../core/projection';
import type { Game } from '../session/game';
import { SCHOOL_ENTRANCES, type SchoolEntranceId } from '../story/experience/school-entrance';
import { toRuntime, type AreaRuntime } from '../world/runtime';
import { SCHOOL_CLASSROOM, SCHOOL_GYM, schoolClassDoorX } from '../world/school-layout';

export type SchoolProcessionPhase = 'teacher-entry' | 'to-gym';
type Point = { x: number; y: number };
type Segment = 'teacher-entry' | 'gather' | 'classroom-exit' | 'corridor' | 'gym';
interface Track {
  actor: ScriptedMapActor;
  points: Point[];
  lengths: number[];
  distance: number;
  delay: number;
  duration: number;
  player: boolean;
  visible: boolean;
  enterLater: boolean;
  seatedAtEnd?: boolean;
  facingAtEnd?: Facing;
}
interface Pupil { id: string; sprite: string; from: Point; player: boolean }

const SPEED = 72;
const ROW_SPACING = 1.5;
const ROW_DELAY = ROW_SPACING * TILE / SPEED;
const teacherKey = (id: SchoolEntranceId) => id === 'story.jh.entrance' ? 'school.teacher' : 'school.high.teacher';
const standingSprite = (sprite: string) => sprite.replace('-seated', '');
const tileAt = (point: Point): Point => ({ x: Math.floor(point.x / TILE), y: Math.floor((point.y - 4) / TILE) });
const face = (from: Point, to: Point): Facing => Math.abs(to.x - from.x) > Math.abs(to.y - from.y)
  ? to.x > from.x ? 'right' : 'left' : to.y > from.y ? 'down' : 'up';

/** Routes stay in the aisles; only the actor's own starting/ending chair is traversable. */
function route(area: AreaRuntime, from: Point, to: Point, allowed: (x: number, y: number) => boolean = () => true): Point[] | undefined {
  const start = from.y * area.width + from.x, goal = to.y * area.width + to.x;
  const previous = new Map<number, number>(), queue = [start];
  previous.set(start, start);
  for (let head = 0; head < queue.length && !previous.has(goal); head++) {
    const current = queue[head], x = current % area.width, y = Math.floor(current / area.width);
    for (const [nx, ny] of [[x, y + 1], [x + 1, y], [x - 1, y], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= area.width || ny >= area.height) continue;
      const next = ny * area.width + nx;
      if (previous.has(next) || !allowed(nx, ny) || (next !== goal && (area.solid[next] || area.portalAt.has(next)))) continue;
      previous.set(next, current); queue.push(next);
    }
  }
  if (!previous.has(goal)) return;
  const points: Point[] = [];
  for (let current = goal; ; current = previous.get(current)!) {
    points.push(feetAtTile(current % area.width, Math.floor(current / area.width)));
    if (current === start) break;
  }
  return points.reverse();
}

/** Use the outside aisles; enter only the destination row. */
function outsideGymSeats(x: number, y: number): boolean {
  return y < SCHOOL_GYM.rows[0] || y > SCHOOL_GYM.rows[SCHOOL_GYM.rows.length - 1] ||
    !SCHOOL_GYM.classColumns.some(columns => x >= columns[0] && x <= columns[columns.length - 1]);
}

function gymSeatRoute(area: AreaRuntime, from: Point, target: Point): Point[] | undefined {
  const columns = SCHOOL_GYM.classColumns.find(block => block.some(x => x === target.x));
  if (!columns) return;
  const left = columns[0] - 1, right = columns[columns.length - 1] + 1;
  const aisleX = target.x - left <= right - target.x ? left : right;
  const approach = { x: aisleX, y: target.y - 1 };
  const outer = route(area, from, approach, outsideGymSeats);
  const row = route(area, approach, target, (x, y) => y === approach.y || (x === target.x && y === target.y));
  if (!outer || !row) return;
  return [...outer, ...row.slice(1)];
}

function routingArea(area: AreaRuntime, hidden: ReadonlySet<string>): AreaRuntime {
  return toRuntime({ ...area.def, interactions: area.interactions.filter(actor => !hidden.has(actor.id)),
    objects: area.objects.map(object => object.kind === 'chair-wood' ? { ...object, solid: true } : object) });
}

function track(id: string, sprite: string, points: Point[], delay = 0, player = false, enterLater = false, timing = points): Track {
  const lengths = timing.slice(1).map((point, index) => Math.hypot(point.x - timing[index].x, point.y - timing[index].y));
  const distance = lengths.reduce((sum, length) => sum + length, 0);
  return { actor: { id, sprite: standingSprite(sprite), ...points[0], facing: 'down', moving: false, walkTime: 0 },
    points, lengths, distance, delay, duration: delay + distance / SPEED, player, visible: !enterLater, enterLater };
}

/** Both sides follow the same centre line clock, so the inner pupil slows down at each corner. */
function corridorPath(startX: number, endX: number, endY: number, offset = 0): { points: Point[]; timing: Point[] } {
  const points: Point[] = [], timing: Point[] = [];
  const add = (x: number, y: number, dx: number, dy: number) => {
    timing.push(feetAtTile(x, y));
    points.push(feetAtTile(x + dy * offset, y - dx * offset));
  };
  const radius = 1.5, steps = 8;
  add(startX + 0.5, 1, 0, 1);
  add(startX + 0.5, 3.5, 0, 1);
  for (let step = 1; step <= steps; step++) {
    const angle = Math.PI - step / steps * Math.PI / 2;
    add(startX + 2 + Math.cos(angle) * radius, 3.5 + Math.sin(angle) * radius,
      Math.sin(angle), -Math.cos(angle));
  }
  add(endX - 1, 5, 1, 0);
  for (let step = 1; step <= steps; step++) {
    const angle = -Math.PI / 2 + step / steps * Math.PI / 2;
    add(endX - 1 + Math.cos(angle) * radius, 6.5 + Math.sin(angle) * radius,
      -Math.sin(angle), Math.cos(angle));
  }
  add(endX + 0.5, endY, 0, 1);
  return { points, timing };
}

function advance(track: Track, time: number): void {
  track.visible = !track.enterLater || time >= track.delay;
  const elapsed = Math.max(0, time - track.delay);
  let remaining = Math.min(track.distance, elapsed * SPEED);
  const actor = track.actor;
  actor.moving = time >= track.delay && remaining < track.distance;
  actor.walkTime = elapsed;
  actor.seated = track.seatedAtEnd && time >= track.duration;
  for (let index = 0; index < track.lengths.length; index++) {
    const length = track.lengths[index], from = track.points[index], to = track.points[index + 1];
    if (remaining > length && index < track.lengths.length - 1) { remaining -= length; continue; }
    const fraction = length ? Math.min(1, remaining / length) : 1;
    actor.x = from.x + (to.x - from.x) * fraction;
    actor.y = from.y + (to.y - from.y) * fraction;
    if (length) actor.facing = face(from, to);
    break;
  }
  if (actor.seated) actor.facing = 'down';
  if (time >= track.duration && track.facingAtEnd) actor.facing = track.facingAtEnd;
}

/** A short choreography on the real classroom, corridor and gym; no separate movie is opened. */
export class SchoolProcession {
  private school?: SchoolEntranceId;
  private stage?: Segment;
  private running = false;
  private elapsed = 0;
  private tracks: Track[] = [];
  private pupils: Pupil[] = [];
  private teacher?: InteractionDef;
  private hidden = new Set<string>();
  private sourceArea?: AreaRuntime;
  private renderArea?: AreaRuntime;
  private pendingTeacher?: SchoolEntranceId;
  private pendingSource?: AreaRuntime;
  private pendingArea?: AreaRuntime;
  private readonly pendingRecords = new Map<AreaRuntime, InteractionDef>();
  private ceremonyView = false;
  private gymTargets: InteractionDef[] = [];

  constructor(private readonly game: Game) {}

  get active(): boolean { return this.running; }
  get segment(): Segment | undefined { return this.stage; }

  setTeacherPending(school?: SchoolEntranceId): void {
    if (school !== this.pendingTeacher) this.restorePendingTeacher();
    this.pendingTeacher = school;
    if (!school) return;
    const area = this.game.world.areas.get(SCHOOL_ENTRANCES[school].classroom);
    if (!area || (area === this.pendingSource && this.pendingArea)) return;
    const teacher = area.interactions.find(actor => actor.eventKey === teacherKey(school)) ??
      [...this.pendingRecords].find(([source]) => source.def.id === area.def.id)?.[1];
    if (!teacher) return;
    this.pendingRecords.set(area, teacher);
    // Preserve runtime identity so the story's placement installer can still restore its own layers.
    Object.assign(area, toRuntime({ ...area.def, objects: area.objects,
      interactions: area.interactions.filter(actor => actor.id !== teacher.id) }));
    this.pendingSource = area;
    this.pendingArea = toRuntime({ ...area.def, objects: area.objects, interactions: area.interactions });
  }

  private restorePendingTeacher(): void {
    for (const [area, teacher] of this.pendingRecords) if (!area.interactions.some(actor => actor.id === teacher.id)) {
      Object.assign(area, toRuntime({ ...area.def, objects: area.objects, interactions: [...area.interactions, teacher] }));
    }
    this.pendingRecords.clear();
    this.pendingSource = this.pendingArea = undefined;
  }

  setCeremonyView(active: boolean): void { this.ceremonyView = active; }

  /** Return to the classroom before the completed ceremony checkpoint is saved. */
  returnAfterCeremony(nextEventKey?: string): boolean {
    if (!this.ceremonyView || this.running) return false;
    const config = Object.values(SCHOOL_ENTRANCES).find(school =>
      school.gym === this.game.player.areaId && school.classmate === nextEventKey);
    if (!config || !this.game.seatAt(config.classroomSeat, config.classroom)) return false;
    this.ceremonyView = false;
    this.sourceArea = this.renderArea = undefined;
    this.tracks = [];
    return true;
  }

  start(school: SchoolEntranceId, phase: SchoolProcessionPhase): boolean {
    if (this.running) return false;
    this.restorePendingTeacher(); this.pendingTeacher = undefined;
    const config = SCHOOL_ENTRANCES[school], classroom = this.game.world.areas.get(config.classroom);
    if (!classroom) return false;
    // Checkpoints can be saved in the corridor. Rebuild this short sequence from its classroom start.
    if (!this.game.seatAt(config.classroomSeat, config.classroom)) return false;
    const teacher = classroom.interactions.find(actor => actor.eventKey === teacherKey(school));
    if (!teacher) return false;
    this.school = school; this.teacher = teacher;
    this.tracks = []; this.elapsed = 0;
    if (phase === 'teacher-entry') {
      const hidden = new Set([teacher.id]), routing = routingArea(classroom, hidden);
      const points = route(routing, { x: SCHOOL_CLASSROOM.frontDoor.x, y: SCHOOL_CLASSROOM.frontDoor.y - 1 }, teacher);
      if (!points) return false;
      this.setArea(classroom, hidden);
      this.tracks = [track(teacher.id, teacher.sprite ?? 'teacher', points)];
      this.stage = 'teacher-entry'; this.running = true;
      return true;
    }
    const gym = this.game.world.areas.get(config.gym);
    const gymSeat = gym?.interactions.find(actor => actor.eventKey === config.seat);
    if (!gym || !gymSeat) return false;
    const classmates = classroom.interactions.filter(actor => actor.kind === 'npc' && actor.id !== teacher.id);
    const ownSeat = classroom.interactions.find(actor => actor.eventKey === config.classroomSeat);
    if (!ownSeat) return false;
    // The protagonist joins the first pair; classmates keep their authored appearances.
    const ordered = classmates.map(actor => ({ id: actor.id, sprite: actor.sprite ?? 'school-student-short',
      from: { x: actor.x, y: actor.y }, player: false }));
    ordered.splice(1, 0, { id: 'player', sprite: '', from: tileAt(this.game.player), player: true });
    this.pupils = ordered;
    this.gymTargets = gym.interactions.filter(actor => actor.kind === 'npc' &&
      actor.id.includes('-class-1-pupil-'))
      .sort((a, b) => a.y - b.y || a.x - b.x).slice(0, classmates.length);
    if (this.gymTargets.length < classmates.length) return false;
    const hidden = new Set([teacher.id, ...classmates.map(actor => actor.id)]), routing = routingArea(classroom, hidden);
    const gathered: Track[] = [];
    const teacherRoute = route(routing, teacher, { x: 4, y: 16 });
    if (!teacherRoute) return false;
    gathered.push(track(teacher.id, teacher.sprite ?? 'teacher', teacherRoute));
    for (const [index, pupil] of this.pupils.entries()) {
      const slot = { x: SCHOOL_CLASSROOM.frontDoor.x + index % 2, y: 15 - Math.floor(index / 2) * ROW_SPACING };
      const points = route(routing, pupil.from, { ...slot,
        y: pupil.from.y < slot.y ? Math.floor(slot.y) : Math.ceil(slot.y) });
      if (!points) return false;
      if (slot.y % 1) points.push(feetAtTile(slot.x, slot.y));
      gathered.push(track(pupil.id, pupil.sprite, points, Math.floor(index / 2) * 0.12, pupil.player));
    }
    this.setArea(classroom, hidden);
    this.tracks = gathered; this.stage = 'gather'; this.running = true;
    this.update(0);
    return true;
  }

  private setArea(area: AreaRuntime, hidden: Set<string>): void {
    this.sourceArea = area; this.hidden = hidden;
    this.renderArea = toRuntime({ ...area.def, interactions: area.interactions.filter(actor => !hidden.has(actor.id)), objects: area.objects });
  }

  update(dt: number): void {
    if (!this.running || !this.school || !this.stage || !Number.isFinite(dt) || dt < 0) return;
    this.elapsed += Math.min(dt, 0.25);
    for (const path of this.tracks) advance(path, this.elapsed);
    const player = this.tracks.find(path => path.player);
    if (player) {
      if (this.stage === 'gym' && this.elapsed >= player.duration) {
        if (!this.game.seated) this.game.seatAt(SCHOOL_ENTRANCES[this.school].seat);
      } else {
        const { x, y, facing } = player.actor;
        this.game.player = { areaId: this.sourceArea!.def.id, x, y, facing };
      }
    }
    const doneAt = this.stage === 'classroom-exit' || this.stage === 'corridor'
      ? player?.duration ?? 0 : Math.max(...this.tracks.map(path => path.duration));
    if (this.elapsed < doneAt) return;
    if (this.stage === 'teacher-entry') {
      this.tracks[0].actor.facing = this.teacher!.facing ?? 'right';
      this.running = false;
    } else if (this.stage === 'gather') this.leaveClassroom();
    else if (this.stage === 'classroom-exit') this.enterCorridor();
    else if (this.stage === 'corridor') this.enterGym();
    else {
      this.game.seatAt(SCHOOL_ENTRANCES[this.school].seat);
      this.running = false;
    }
  }

  private leaveClassroom(): void {
    this.tracks = this.tracks.map((path, index) => {
      const from = { x: path.actor.x, y: path.actor.y };
      return track(path.actor.id, path.actor.sprite, [from, { x: from.x, y: Math.min(feetAtTile(4, 17).y, from.y + 2 * TILE) }],
        index ? 0.15 : 0, path.player);
    });
    this.stage = 'classroom-exit'; this.elapsed = 0;
  }

  private enterCorridor(): void {
    const config = SCHOOL_ENTRANCES[this.school!], classroom = this.sourceArea!;
    const exit = classroom.def.portals.find(portal => portal.to.areaId.includes('corridor') && portal.from.x === SCHOOL_CLASSROOM.frontDoor.x);
    const corridor = exit && this.game.world.areas.get(exit.to.areaId);
    const gymDoor = corridor?.def.portals.find(portal => portal.to.areaId === config.gym);
    if (!exit || !corridor || !gymDoor || !this.game.warp(exit.to)) { this.running = false; return; }
    this.setArea(corridor, new Set());
    const startX = schoolClassDoorX(1), endX = gymDoor.from.x;
    const lead = corridorPath(startX, endX, gymDoor.from.y);
    this.tracks = [track(this.teacher!.id, this.teacher!.sprite ?? 'teacher', lead.points)];
    for (const [index, pupil] of this.pupils.entries()) {
      const { points, timing } = corridorPath(startX, endX, gymDoor.from.y, index % 2 - 0.5);
      const delay = ROW_DELAY + Math.floor(index / 2) * ROW_DELAY;
      this.tracks.push(track(pupil.id, pupil.sprite, points, delay, pupil.player, true, timing));
    }
    this.stage = 'corridor'; this.elapsed = 0;
    this.update(0);
  }

  private enterGym(): void {
    const config = SCHOOL_ENTRANCES[this.school!], corridor = this.sourceArea!;
    const door = corridor.def.portals.find(portal => portal.to.areaId === config.gym)!;
    const gym = this.game.world.areas.get(config.gym)!;
    const seat = gym.interactions.find(actor => actor.eventKey === config.seat)!;
    const principal = gym.interactions.find(actor => actor.id === `${gym.def.id}-principal`);
    const hidden = new Set([...this.gymTargets.map(actor => actor.id), `${gym.def.id}-teacher-14`]);
    if (principal) hidden.add(principal.id);
    const routing = routingArea(gym, hidden);
    const plans: Track[] = [];
    const teacherTarget = gym.interactions.find(actor => actor.id === `${gym.def.id}-teacher-14`)
      ?? { x: SCHOOL_GYM.classColumns[0][0] - 2, y: SCHOOL_GYM.stage.y - 3 };
    const teacherRoute = route(routing, door.to, teacherTarget, outsideGymSeats);
    if (!teacherRoute) { this.running = false; return; }
    const teacherPlan = track(this.teacher!.id, this.teacher!.sprite ?? 'teacher', teacherRoute);
    teacherPlan.seatedAtEnd = gym.objects.some(object => object.kind === 'chair-wood' &&
      object.x === teacherTarget.x && object.y === teacherTarget.y);
    plans.push(teacherPlan);
    let targetIndex = 0;
    for (const [index, pupil] of this.pupils.entries()) {
      const target = pupil.player ? seat : this.gymTargets[targetIndex++];
      const points = gymSeatRoute(routing, { x: door.to.x + index % 2, y: door.to.y }, target);
      if (!points) { this.running = false; return; }
      const plan = track(pupil.id, pupil.sprite, points, 0.45 + Math.floor(index / 2) * ROW_DELAY, pupil.player, true);
      plan.seatedAtEnd = !pupil.player;
      plans.push(plan);
    }
    if (principal) {
      const entry = { x: SCHOOL_GYM.stage.x + 1, y: principal.y };
      const points = route(routing, entry, principal, (x, y) =>
        x > SCHOOL_GYM.stage.x && x < SCHOOL_GYM.stage.x + SCHOOL_GYM.stage.w - 1 && y === principal.y);
      if (!points) { this.running = false; return; }
      const plan = track(principal.id, principal.sprite ?? 'teacher', points,
        Math.max(...plans.map(path => path.duration)) + 0.5, false, true);
      plan.facingAtEnd = principal.facing ?? 'up';
      plans.push(plan);
    }
    if (!this.game.warp(door.to)) { this.running = false; return; }
    this.setArea(gym, hidden);
    this.tracks = plans; this.stage = 'gym'; this.elapsed = 0;
    this.update(0);
  }

  view(game: Game = this.game, viewport?: { width: number; height: number }): RenderView {
    let area = game.area, actors: ScriptedMapActor[] | undefined;
    let playerTrack: Track | undefined;
    if (this.renderArea && this.sourceArea?.def.id === game.player.areaId) {
      if (this.sourceArea !== area) this.setArea(area, this.hidden);
      area = this.renderArea;
      actors = this.tracks.filter(path => !path.player && path.visible).map(path => path.actor);
      playerTrack = this.tracks.find(path => path.player);
    } else if (!this.running) {
      this.sourceArea = this.renderArea = undefined;
      this.tracks = [];
    }
    if (!this.running && !actors && this.pendingTeacher && game.player.areaId === SCHOOL_ENTRANCES[this.pendingTeacher].classroom) {
      if (this.pendingSource !== area) {
        this.pendingSource = area;
        this.pendingArea = toRuntime({ ...area.def, objects: area.objects,
          interactions: area.interactions.filter(actor => actor.eventKey !== teacherKey(this.pendingTeacher!)) });
      }
      area = this.pendingArea!;
    }
    const principalEntering = this.running && this.stage === 'gym' &&
      this.tracks.some(path => path.actor.id.endsWith('-principal') && path.visible);
    const ceremony = (this.ceremonyView || principalEntering) &&
      (area.def.id === 'school-gym-interior' || area.def.id === 'high-school-gym-interior');
    if (area === game.area && !actors && !ceremony) return game;
    const camera = !viewport ? undefined : ceremony ? this.assemblyCamera(area, viewport)
      : this.running && this.stage === 'teacher-entry' ? this.teacherEntryCamera(area, game.player, viewport) : undefined;
    return { area, player: game.player, appearance: game.appearance, ambientLife: game.ambientLife, dialog: game.dialog, camera,
      moving: this.running && playerTrack ? playerTrack.actor.moving : game.moving,
      walkTime: this.running && playerTrack ? playerTrack.actor.walkTime : game.walkTime,
      seated: game.seated, riding: game.riding, running: false,
      facingVector: this.running && playerTrack ? undefined : game.facingVector,
      visualFacingVector: this.running && playerTrack ? undefined : game.visualFacingVector,
      scriptedActors: actors, hidePlayer: this.running && !!playerTrack && !playerTrack.visible, instant: true };
  }

  private teacherEntryCamera(area: AreaRuntime, player: Point, viewport: { width: number; height: number }): RenderView['camera'] {
    const preferredZoom = Math.max(1, Math.round(viewport.width / (26 * TILE) * 0.67));
    const bounds = interiorProjectedBounds(area);
    if ((bounds.width - 8) * preferredZoom <= viewport.width) {
      const center = unprojectWorld(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      return { centerX: center.x, centerY: center.y, zoom: preferredZoom };
    }
    // Keep the doorway, the teacher's full walk and the seated protagonist in one stable frame.
    const points = [...this.tracks[0].points, player].map(point => projectWorld(point.x, point.y));
    const left = Math.min(...points.map(point => point.x)) - 32, right = Math.max(...points.map(point => point.x)) + 32;
    const top = Math.min(...points.map(point => point.y)) - 48, bottom = Math.max(...points.map(point => point.y)) + 20;
    const zoom = Math.min(preferredZoom, Math.max(1, Math.floor(Math.min(viewport.width / (right - left), viewport.height / (bottom - top)))));
    const center = unprojectWorld((left + right) / 2, (top + bottom) / 2);
    return { centerX: center.x, centerY: center.y, zoom };
  }

  private assemblyCamera(area: AreaRuntime, viewport: { width: number; height: number }): RenderView['camera'] {
    const bounds = interiorProjectedBounds(area);
    const zoom = Math.max(1, Math.floor(Math.min(viewport.width / bounds.width, viewport.height / bounds.height)));
    const center = unprojectWorld(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    // Narrow screens retain readable pixels and frame the protagonist's class together with the stage.
    if (bounds.width * zoom > viewport.width) {
      const focus = feetAtTile(SCHOOL_GYM.ownSeat.x, (SCHOOL_GYM.ownSeat.y + SCHOOL_GYM.stage.y + 1) / 2);
      return { centerX: focus.x, centerY: focus.y, zoom };
    }
    return { centerX: center.x, centerY: center.y, zoom };
  }
}
