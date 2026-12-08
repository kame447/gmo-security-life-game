/**
 * 高校の入学日の朝、待ち合わせで「高校まで一緒に行こう」と話した同級生が、教室に着くまで主人公の後ろをついて歩く
 * （2026-12-08 の利用者の指示）。
 *
 * - 物語の段階が `story.hs.arrival.<コース>.classroom`（待ち合わせの後、教室に着くまで）の間だけ動く。
 * - 主人公の歩いた跡をたどり、少し後ろ（約 1 マス半）を歩く。部屋が変わったら、入ってきた場所から歩き直す。
 * - 教室（`STORY_PLACES.highSchool`）では、教室に置いた同級生がいるので、ついて歩く同級生は出さない。
 * - ついて歩く同級生はぶつからず、主人公の通り道をふさがない。描画は台本の人物（`scriptedActors`）の仕組みを使う。
 */
import { TILE, type Facing } from '../core/coords';
import type { RenderView, ScriptedMapActor } from '../render/renderer';
import { STORY_PLACES } from '../story/config';
import { JH_COURSES } from '../story/experience/jh-admissions';
import type { AreaRuntime } from '../world';
import type { TravelResult } from '../travel/session';

/** 主人公からどれだけ後ろを歩くか（ピクセル）。 */
const FOLLOW_DISTANCE = TILE * 1.5;
const TRAIL_LIMIT = 96;

interface Point { x: number; y: number }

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

export class CompanionFollower {
  private areaId?: string;
  private trail: Point[] = [];
  private position?: Point;
  private facing: Facing = 'down';
  private moving = false;
  private walkTime = 0;
  private companion?: ReturnType<typeof arrivalCompanion>;

  update(dt: number, area: AreaRuntime, player: Point, stepId: string | undefined, invited = false): void {
    this.companion = arrivalCompanion(stepId, invited);
    const indoors = stepId === 'story.later.parents'
      ? area.def.id !== 'town-main'
      : STORY_PLACES.highSchool.areaIds.some(id => id === area.def.id);
    const classroom = indoors;
    if (!this.companion || classroom) { this.reset(); return; }
    if (area.def.id !== this.areaId) {
      // 部屋が変わったら、主人公が入ってきた場所から歩き直す。
      this.areaId = area.def.id;
      this.trail = [{ x: player.x, y: player.y }];
      this.position = { x: player.x, y: player.y };
    }
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(player.x - last.x, player.y - last.y) >= 1) {
      this.trail.push({ x: player.x, y: player.y });
      if (this.trail.length > TRAIL_LIMIT) this.trail.shift();
    }
    const target = this.pointBehind(FOLLOW_DISTANCE);
    const before = this.position ?? target;
    const dx = target.x - before.x, dy = target.y - before.y;
    this.moving = Math.hypot(dx, dy) > 0.2;
    if (this.moving) {
      this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      this.walkTime += dt;
    }
    this.position = target;
  }

  /** 主人公の歩いた跡を、主人公から distance だけさかのぼった点。跡が短ければ跡の始まり（入ってきた場所）。 */
  private pointBehind(distance: number): Point {
    let left = distance;
    for (let i = this.trail.length - 1; i > 0; i--) {
      const a = this.trail[i], b = this.trail[i - 1], length = Math.hypot(a.x - b.x, a.y - b.y);
      if (length >= left) {
        const t = left / length;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
      left -= length;
    }
    return { ...this.trail[0] };
  }

  private reset(): void {
    this.areaId = undefined;
    this.trail = [];
    this.position = undefined;
    this.moving = false;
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
