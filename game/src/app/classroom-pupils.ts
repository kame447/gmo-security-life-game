/**
 * 主人公のクラスの教室で、生徒を場面に合わせて席に座らせたり、席のそばに立たせたり、退室させたりする（#394 §1）。
 *
 * - 対象は `…-pupil-N` の背景の生徒だけ。名前付きの同級生（アオイなど）・先生・ほかのクラス・廊下の人物は動かさない。
 * - 場面は `classroomScene`（物語の手順と主人公の着席）で決める。授業・HR の開始は #380/#387 の着席契機に任せ、ここは読むだけ。
 * - 教室に入った時点の様子は即座に合わせ、教室の中で場面が変わったときは 1 人ずつ歩いて切り替える。
 * - 当たり判定と「しらべる」の位置は、歩き始めに行き先へ移す（IndoorWanderers と同じ仕組み）。空いた席は椅子として塞いだまま。
 * - 主人公のいるマス・すぐ隣、扉のまわり、主人公の席のまわりには立たない。道がなければ切り替えを見送る。
 */
import { TILE, feetAtTile, type Facing } from '../core/coords';
import type { InteractionDef } from '../core/types';
import type { RenderView, ScriptedMapActor } from '../render/renderer';
import type { AreaRuntime } from '../world';
import { findPath } from '../world/path';
import { CLASS_SEAT_ROOMS, pupilPlace, type ClassroomScene, type PupilPlace } from '../world/school-class-seating';

/** 試験中は私語をしない。 */
const EXAM_LINES = ['……（試験中だ。今は声をかけないでおこう）'];
const STEP_SECONDS = 0.5;
const SWITCH_INTERVAL = 0.45;
const DOOR_CLEARANCE = 2;
const DIRS: readonly [number, number, Facing][] = [[1, 0, 'right'], [-1, 0, 'left'], [0, 1, 'down'], [0, -1, 'up']];

interface Point { x: number; y: number }
interface Pupil {
  actor: InteractionDef;
  seat: Point;
  seatFacing: Facing;
  seatedSprite: string;
  lines: string[];
  spot?: Point;
  place: PupilPlace;
  route: Point[];
  goal: PupilPlace;
  from: Point;
  moving: boolean;
  progress: number;
  walkTime: number;
}

/** 教室の背景の生徒か（席に座っている `…-pupil-N`）。 */
export function isClassroomPupil(area: Pick<AreaRuntime, 'def'>, actor: InteractionDef): boolean {
  const upperHomeroom = area.def.id === 'school-classroom-2-1' || area.def.id === 'school-classroom-3-1';
  return CLASS_SEAT_ROOMS.includes(area.def.id) &&
    (!upperHomeroom || area.def.interactions.some(item => item.eventKey === 'school.classroom.seat')) &&
    actor.kind === 'npc' && actor.eventKey.includes('.pupil.')
    && (actor.sprite ?? '').endsWith('-seated');
}

export class ClassroomPupils {
  private area?: AreaRuntime;
  private pupils: Pupil[] = [];
  /** 部屋を出入りしても、席と立つ場所は最初に決めたものを使う。 */
  private readonly rooms = new Map<AreaRuntime, Pupil[]>();
  private scene?: ClassroomScene;
  private cooldown = 0;

  private tileOf(x: number, y: number, area: AreaRuntime): number { return y * area.width + x; }

  private enter(area: AreaRuntime): void {
    this.area = area; this.scene = undefined; this.cooldown = 0;
    const known = this.rooms.get(area);
    if (known) { this.pupils = known; return; }
    this.fillEmptySeats(area);
    // 生徒の座標・向き・台詞は実行中に変わる。物語配置の再構築に使う def の人物は変更しない。
    const copies = new Map<InteractionDef, InteractionDef>();
    area.interactions = area.interactions.map(actor => {
      if (!isClassroomPupil(area, actor)) return actor;
      const copy = { ...actor };
      copies.set(actor, copy);
      return copy;
    });
    for (const [index, actor] of area.interactionAt) {
      const copy = copies.get(actor);
      if (copy) area.interactionAt.set(index, copy);
    }
    const taken = new Set<number>();
    const ownSeats = area.interactions.filter(a => a.eventKey.endsWith('classroom.seat'));
    this.pupils = area.interactions.filter(actor => isClassroomPupil(area, actor)).map(actor => {
      const seat = { x: actor.x, y: actor.y };
      const spot = DIRS.map(([dx, dy]) => ({ x: seat.x + dx, y: seat.y + dy })).find(p => this.spotOk(area, p, ownSeats, taken));
      if (spot) taken.add(this.tileOf(spot.x, spot.y, area));
      return { actor, seat, seatFacing: actor.facing ?? 'left', seatedSprite: actor.sprite ?? '', lines: actor.lines, spot, place: 'seat' as PupilPlace,
        route: [], goal: 'seat' as PupilPlace, from: seat, moving: false, progress: 0, walkTime: 0 };
    });
    this.rooms.set(area, this.pupils);
  }

  /**
   * 名前付きの同級生・受験席の椅子は、その人がいない手順では空席のままになる。主人公の席以外に空席を残さないよう、
   * 人も調べる対象も置かれていない椅子には背景の生徒を座らせる（置き直しや受験席の調べる範囲が来れば、その手順では座らせない）。
   */
  private fillEmptySeats(area: AreaRuntime): void {
    const pupils = area.interactions.filter(actor => isClassroomPupil(area, actor));
    if (!pupils.length) return;
    // 定義（def）の配列は共有されるので、書き換えずにこの部屋の実行時の配列だけを差し替える。
    const added: InteractionDef[] = [];
    let n = 0;
    for (const chair of area.objects) {
      if (chair.kind !== 'chair-wood' || chair.w !== 1 || chair.h !== 1) continue;
      const index = this.tileOf(chair.x, chair.y, area);
      if (area.interactionAt.has(index)) continue;
      const model = pupils[n++ % pupils.length];
      const facing = chair.facing ?? model.facing ?? 'left';
      const filler: InteractionDef = { id: `${area.def.id}-pupil-seat-${chair.x}-${chair.y}`, kind: 'npc', name: model.name, x: chair.x, y: chair.y,
        solid: true, sprite: model.sprite, facing, eventKey: `${area.def.id}.pupil.seat.${chair.x}.${chair.y}`, lines: model.lines };
      added.push(filler);
      area.interactionAt.set(index, filler);
      area.solid[index] = 1;
    }
    if (added.length) area.interactions = [...area.interactions, ...added];
  }

  private spotOk(area: AreaRuntime, p: Point, ownSeats: InteractionDef[], taken: Set<number>): boolean {
    if (p.x < 1 || p.y < 1 || p.x >= area.width - 1 || p.y >= area.height - 1) return false;
    const index = this.tileOf(p.x, p.y, area);
    if (area.solid[index] || area.interactionAt.has(index) || taken.has(index)) return false;
    for (const portal of area.portalAt.keys()) {
      if (Math.abs((portal % area.width) - p.x) <= DOOR_CLEARANCE && Math.abs(Math.floor(portal / area.width) - p.y) <= DOOR_CLEARANCE) return false;
    }
    return !ownSeats.some(s => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) <= 1);
  }

  /** 教室の外へ出た。次に教室へ入ったとき、その時点の場面へ歩かずに合わせ直す。 */
  leave(): void { this.area = undefined; }

  /** 教室の外では何もしない。scene は呼び出し側で classroomScene から求める。 */
  update(dt: number, area: AreaRuntime, player: Point, paused: boolean, scene: ClassroomScene): void {
    if (area !== this.area) this.enter(area);
    if (!this.pupils.length) return;
    const playerTile = { x: Math.floor(player.x / TILE), y: Math.floor(player.y / TILE) };
    const near = (p: Point) => Math.abs(p.x - playerTile.x) <= 1 && Math.abs(p.y - playerTile.y) <= 1;
    for (const pupil of this.pupils) pupil.actor.lines = scene === 'exam' ? EXAM_LINES : pupil.lines;
    if (this.scene === undefined) {
      this.scene = scene;
      this.pupils.forEach((pupil, rank) => this.snap(area, pupil, pupilPlace(scene, rank), near));
      return;
    }
    if (paused) return;
    for (const pupil of this.pupils) {
      if (!pupil.moving) continue;
      pupil.progress = Math.min(1, pupil.progress + dt / STEP_SECONDS);
      pupil.walkTime += dt;
      if (pupil.progress < 1) continue;
      pupil.moving = false;
      if (pupil.route.length) continue;
      pupil.place = pupil.goal;
      if (pupil.place === 'seat') { pupil.actor.sprite = pupil.seatedSprite; pupil.actor.facing = pupil.seatFacing; }
      if (pupil.place === 'gone') this.vanish(area, pupil);
    }
    this.scene = scene;
    this.cooldown -= dt;
    for (const pupil of this.pupils) if (!pupil.moving && pupil.route.length) this.advance(area, pupil, near);
    if (this.cooldown > 0) return;
    for (const [rank, pupil] of this.pupils.entries()) {
      const want = pupilPlace(scene, rank);
      if (pupil.moving || pupil.route.length || pupil.place === want) continue;
      if (this.begin(area, pupil, want, near)) { this.cooldown = SWITCH_INTERVAL; break; }
    }
  }

  /** 教室に入った時点の様子へ、歩かずに合わせる。 */
  private snap(area: AreaRuntime, pupil: Pupil, want: PupilPlace, near: (p: Point) => boolean): void {
    const target = want === 'aisle' ? pupil.spot : want === 'seat' ? pupil.seat : undefined;
    if (want === 'aisle' && (!target || near(target))) return;
    this.release(area, pupil);
    pupil.moving = false; pupil.route = [];
    if (want === 'gone') { pupil.place = 'gone'; return; }
    pupil.actor.x = target!.x; pupil.actor.y = target!.y;
    pupil.actor.sprite = want === 'seat' ? pupil.seatedSprite : pupil.seatedSprite.replace('-seated', '');
    pupil.actor.facing = want === 'seat' ? pupil.seatFacing : 'left';
    this.occupy(area, pupil);
    pupil.place = want; pupil.goal = want;
  }

  private begin(area: AreaRuntime, pupil: Pupil, want: PupilPlace, near: (p: Point) => boolean): boolean {
    const here = { x: pupil.actor.x, y: pupil.actor.y };
    let route: Point[] | null = null;
    if (want === 'aisle') route = pupil.spot ? [pupil.spot] : null;
    else if (want === 'seat') route = pupil.place === 'aisle' ? [pupil.seat] : null;
    else {
      const first = pupil.place === 'seat' && pupil.spot ? [pupil.spot] : [];
      const start = first[0] ?? here;
      const exits = [...area.portalAt.keys()].map(i => ({ x: i % area.width, y: Math.floor(i / area.width) - 1 }));
      let best: Point[] | null = null;
      const freed = this.tileOf(start.x, start.y, area), keep = area.solid[freed];
      area.solid[freed] = 0;
      for (const exit of exits) {
        const path = findPath(area, start, exit);
        if (path && (!best || path.length < best.length)) best = path;
      }
      area.solid[freed] = keep;
      if (!best) return false;
      route = [...first, ...best.slice(first.length ? 1 : 1)];
    }
    if (!route || !route.length) { if (want === 'seat' && pupil.place === 'gone') return this.returnSeat(area, pupil, near); return false; }
    pupil.goal = want; pupil.route = route;
    return this.advance(area, pupil, near);
  }

  private returnSeat(area: AreaRuntime, pupil: Pupil, near: (p: Point) => boolean): boolean {
    if (near(pupil.seat)) return false;
    this.snap(area, pupil, 'seat', near);
    return true;
  }

  /** 次の 1 マスへ。主人公や他の人物がいれば待つ。 */
  private advance(area: AreaRuntime, pupil: Pupil, near: (p: Point) => boolean): boolean {
    const next = pupil.route[0];
    const index = this.tileOf(next.x, next.y, area);
    const isSeat = next.x === pupil.seat.x && next.y === pupil.seat.y;
    if (near(next) || area.interactionAt.has(index) || (!isSeat && area.solid[index])) return false;
    pupil.route.shift();
    const actor = pupil.actor;
    this.release(area, pupil);
    pupil.from = { x: actor.x, y: actor.y };
    const facing = DIRS.find(([dx, dy]) => actor.x + dx === next.x && actor.y + dy === next.y)?.[2] ?? actor.facing ?? 'left';
    actor.x = next.x; actor.y = next.y; actor.facing = facing;
    actor.sprite = pupil.seatedSprite.replace('-seated', '');
    this.occupy(area, pupil);
    pupil.moving = true; pupil.progress = 0;
    return true;
  }

  private release(area: AreaRuntime, pupil: Pupil): void {
    const index = this.tileOf(pupil.actor.x, pupil.actor.y, area);
    if (area.interactionAt.get(index) !== pupil.actor) return;
    area.interactionAt.delete(index);
    // 空いた席は椅子として塞いだまま。通路は空ける。
    if (!(pupil.actor.x === pupil.seat.x && pupil.actor.y === pupil.seat.y)) area.solid[index] = 0;
  }

  private occupy(area: AreaRuntime, pupil: Pupil): void {
    const index = this.tileOf(pupil.actor.x, pupil.actor.y, area);
    area.interactionAt.set(index, pupil.actor); area.solid[index] = 1;
  }

  /** 退室：扉の前で、当たり判定と「しらべる」から外す。 */
  private vanish(area: AreaRuntime, pupil: Pupil): void { this.release(area, pupil); }

  decorate(view: RenderView): RenderView {
    if (view.area !== this.area || view.scriptedActors) return view;
    const shown = this.pupils.filter(p => p.moving);
    const hidden = this.pupils.filter(p => p.moving || p.place === 'gone');
    if (!hidden.length) return view;
    const actors: ScriptedMapActor[] = shown.map(p => {
      const to = feetAtTile(p.actor.x, p.actor.y), from = feetAtTile(p.from.x, p.from.y), t = p.progress;
      return { id: p.actor.id, sprite: p.actor.sprite ?? 'friend', facing: p.actor.facing ?? 'left',
        x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, moving: true, walkTime: p.walkTime };
    });
    const wrapped = Object.create(view) as RenderView;
    Object.defineProperty(wrapped, 'scriptedActors', { value: actors });
    Object.defineProperty(wrapped, 'hiddenActorIds', { value: new Set(hidden.map(p => p.actor.id)) });
    return wrapped;
  }
}
