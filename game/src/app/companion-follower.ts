/**
 * 高校の入学日の朝、待ち合わせで「高校まで一緒に行こう」と話した同級生が、教室に着くまで主人公の後ろをついて歩く
 * （2026-12-08 の利用者の指示）。
 *
 * - 物語の段階が `story.hs.arrival.<コース>.classroom`（待ち合わせの後、教室に着くまで）の間だけ動く。
 * - 主人公の歩いた跡をたどり、少し後ろ（約 1 マス半）を歩く。部屋が変わったら、入ってきた場所から歩き直す。
 * - 教室（`STORY_PLACES.highSchool`）では、教室に置いた同級生がいるので、ついて歩く同級生は出さない。
 * - ついて歩く同級生はぶつからず、主人公の通り道をふさがない。描画は台本の人物（`scriptedActors`）の仕組みを使う。
 */
import { TILE, pxToTile, type Facing } from '../core/coords';
import { canStand, WALK_SPEED } from '../map/explorer';
import type { RenderView, ScriptedMapActor } from '../render/renderer';
import { STORY_PLACES } from '../story/config';
import { JH_COURSES } from '../story/experience/jh-admissions';
import type { AreaRuntime } from '../world';
import type { TravelResult } from '../travel/session';

/** 主人公からどれだけ後ろを歩くか（ピクセル）。 */
const FOLLOW_DISTANCE = TILE * 1.5;
const MOVEMENT_EPSILON = 1e-6;

interface Point { x: number; y: number }
interface TrailPoint extends Point { distance: number }

/** 待ち合わせの後、教室に着くまでの段階なら、ついて歩く同級生。 */
export function arrivalCompanion(stepId: string | undefined, invited = false): { id: string; name: string; sprite: string } | undefined {
  // 中年編の「実家へ帰る」で、母に誘われて買い物に出ている間は、母が主人公の後ろをゆっくりついて歩く。
  if (stepId === 'story.later.parents') return invited ? { id: 'story.later.parents.companion', name: 'お母さん', sprite: 'mother' } : undefined;
  const course = JH_COURSES.find(item => stepId === `story.hs.arrival.${item.id}.classroom`);
  return course && { id: `story.hs.arrival.${course.id}.companion`, name: course.firstDay.classmate, sprite: course.firstDay.classmateSprite };
}

/** The first-day follower intentionally misses the train and catches up at the destination. */
export class CompanionTrainAside {
  private name?: string;

  get pending(): boolean { return this.name !== undefined; }

  boarded(stepId: string | undefined): string | undefined {
    // Do not include other followers, such as the mother on a later-life outing.
    this.name = arrivalCompanion(stepId)?.name;
    return this.name && this.name + '「待ってー！」';
  }

  finish(result?: TravelResult): { speaker: string; lines: string[] } | undefined {
    const speaker = this.name;
    this.name = undefined;
    return speaker && result?.ok
      ? { speaker, lines: ['電車に乗れなかったから、ワープしてきたよ！'] }
      : undefined;
  }
}

/** Only the explicit home shortcut with a first-day classmate gets this gag. */
export function companionHomeWarpAside(stepId: string | undefined, before: Point & { areaId: string },
  after: Point & { areaId: string }): { speaker: string; lines: string[] } | undefined {
  const companion = arrivalCompanion(stepId);
  if (!companion || (before.areaId === after.areaId &&
      Math.hypot(before.x - after.x, before.y - after.y) <= MOVEMENT_EPSILON)) return;
  return { speaker: companion.name, lines: ['あれっ、もう家！？ 私もワープしてきたよ！'] };
}

export class CompanionFollower {
  private areaId?: string;
  private trail: TrailPoint[] = [];
  private position?: Point;
  private facing: Facing = 'down';
  private moving = false;
  private walkTime = 0;
  private companion?: ReturnType<typeof arrivalCompanion>;

  get location(): (Point & { areaId: string }) | undefined {
    return this.position && this.areaId ? { ...this.position, areaId: this.areaId } : undefined;
  }

  /** A successful warp gag places the classmate beside, rather than on top of, the player. */
  warpBeside(area: AreaRuntime, player: Point, stepId: string | undefined): void {
    this.companion = arrivalCompanion(stepId);
    if (!this.companion) { this.reset(); return; }
    this.reset();
    this.areaId = area.def.id;
    const candidates = [[-TILE, 0], [TILE, 0], [0, TILE], [0, -TILE]];
    const adjacent = candidates.map(([dx, dy]) => ({ x: player.x + dx, y: player.y + dy })).find(point => {
      const tile = pxToTile(point.y - 4) * area.width + pxToTile(point.x);
      if (area.portalAt.has(tile)) return false;
      // Keep the short connecting path walkable as well as the endpoint.
      for (let i = 1; i <= TILE; i++) {
        const t = i / TILE;
        if (!canStand(area, player.x + (point.x - player.x) * t, player.y + (point.y - player.y) * t)) return false;
      }
      return true;
    }) ?? { ...player };
    this.position = adjacent;
    this.trail = [{ ...adjacent, distance: 0 }, { ...player, distance: Math.hypot(player.x - adjacent.x, player.y - adjacent.y) }];
    this.facing = Math.abs(player.x - adjacent.x) > Math.abs(player.y - adjacent.y)
      ? player.x > adjacent.x ? 'right' : 'left' : player.y < adjacent.y ? 'up' : 'down';
  }

  update(_dt: number, area: AreaRuntime, player: Point, stepId: string | undefined, invited = false): void {
    this.companion = arrivalCompanion(stepId, invited);
    const classroom = stepId === 'story.later.parents'
      ? area.def.id !== 'town-main'
      : STORY_PLACES.highSchool.areaIds.some(id => id === area.def.id);
    if (!this.companion || classroom) { this.reset(); return; }
    if (area.def.id !== this.areaId) {
      this.reset();
      this.areaId = area.def.id;
      this.trail = [{ ...player, distance: 0 }];
      this.position = { ...player };
    }
    const last = this.trail[this.trail.length - 1];
    const dx = player.x - last.x, dy = player.y - last.y;
    const travelled = Math.hypot(dx, dy);
    if (travelled > MOVEMENT_EPSILON) {
      const next = { ...player, distance: last.distance + travelled };
      const previous = this.trail[this.trail.length - 2];
      // Coalesce straight motion without quantizing position or losing corners.
      const px = previous ? last.x - previous.x : 0, py = previous ? last.y - previous.y : 0;
      if (previous && px * dx + py * dy > 0 &&
          Math.abs(px * dy - py * dx) <= MOVEMENT_EPSILON * Math.hypot(px, py) * travelled) {
        this.trail[this.trail.length - 1] = next;
      } else this.trail.push(next);
      const targetDistance = next.distance - FOLLOW_DISTANCE;
      // Retain the segment straddling the follower, not a fixed number of frames.
      while (this.trail.length > 2 && this.trail[1].distance <= targetDistance) this.trail.shift();
    }
    const target = this.pointBehind();
    const before = this.position ?? target;
    const moveX = target.x - before.x, moveY = target.y - before.y;
    const moved = Math.hypot(moveX, moveY);
    this.moving = moved > MOVEMENT_EPSILON;
    if (this.moving) {
      this.facing = Math.abs(moveX) > Math.abs(moveY) ? (moveX > 0 ? 'right' : 'left') : (moveY > 0 ? 'down' : 'up');
      // Match the stride to actual movement rather than elapsed time.
      this.walkTime += moved / WALK_SPEED;
    }
    this.position = target;
  }

  private pointBehind(): Point {
    const first = this.trail[0], last = this.trail[this.trail.length - 1];
    const distance = last.distance - FOLLOW_DISTANCE;
    const second = this.trail[1];
    if (!second || distance <= first.distance) return { x: first.x, y: first.y };
    const t = Math.min(1, (distance - first.distance) / (second.distance - first.distance));
    return { x: first.x + (second.x - first.x) * t, y: first.y + (second.y - first.y) * t };
  }

  private reset(): void {
    this.areaId = undefined;
    this.trail = [];
    this.position = undefined;
    this.moving = false;
    this.walkTime = 0;
    this.facing = 'down';
  }

  /** ついて歩く同級生を台本の人物として足す。ほかの台本の人物（歩き回る人物など）はそのまま残す。 */
  decorate(view: RenderView): RenderView {
    if (!this.companion || !this.position || view.area.def.id !== this.areaId) return view;
    const actor: ScriptedMapActor = { id: this.companion.id, sprite: this.companion.sprite, facing: this.facing,
      x: this.position.x, y: this.position.y, moving: this.moving, walkTime: this.walkTime };
    const wrapped = Object.create(view) as RenderView;
    Object.defineProperty(wrapped, 'scriptedActors', { value: [...(view.scriptedActors ?? []), actor] });
    return wrapped;
  }
}
