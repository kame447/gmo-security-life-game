/**
 * 店の中のお客さんと、学校の廊下の生徒の一部を、その場の近くでゆっくり歩き回らせる
 * （2026-12-08 のテストプレイの指摘：NPC が店の中でもうろうろするように／校内の生徒も一部は歩かせて）。
 *
 * - 元の位置から 2 マス以内で、数秒おきに隣の空いたマスへ 1 マスずつ歩く。
 * - 歩き始めに当たり判定と「しらべる」の位置を行き先のマスへ移すので、ぶつかる・話しかけるは今いる場所で働く。
 * - 会話中や操作できないときは止まる。主人公のまわり 2 マスには入らない。
 * - 主人公が歩いている間は新しく歩き出さない（主人公が 1.5 秒以上止まっているときだけ歩き出す）。
 *   歩いている主人公の行く手に人物が割り込んで、道をふさがないようにする。
 * - 店員・先生・物語に関わる人物・座っている人物は動かさない。描画は入学式の行進と同じ台本の人物の仕組みを使う。
 */
import { TILE, feetAtTile, type Facing } from '../core/coords';
import type { InteractionDef } from '../core/types';
import type { RenderView, ScriptedMapActor } from '../render/renderer';
import type { AreaRuntime } from '../world';

const STEP_SECONDS = 0.75;
const WAIT_MIN = 2;
const WAIT_SPREAD = 4;
const RADIUS = 2;
/** 主人公のまわりの、人物が入らない範囲（マス）。 */
const PLAYER_CLEARANCE = 2;
/** 主人公がこれだけ止まっていたら、人物が歩き出してよい（秒）。 */
const PLAYER_IDLE_BEFORE_STEP = 1.5;

/** 歩き回らせる人物か。店のお客さん（座っていない）と、廊下の生徒の半分。 */
export function isIndoorWanderer(area: Pick<AreaRuntime, 'def'>, actor: InteractionDef): boolean {
  if (area.def.kind !== 'indoor' || actor.kind !== 'npc' || !actor.solid) return false;
  if ((actor.sprite ?? '').includes('seated')) return false;
  if (/-customer-/.test(actor.id)) return actor.eventKey.startsWith('customer.');
  const hall = actor.id.match(/corridor-\df-hall-pupil-(\d+)$/);
  return !!hall && Number(hall[1]) % 2 === 0;
}

interface Walker {
  actor: InteractionDef;
  home: { x: number; y: number };
  from: { x: number; y: number };
  moving: boolean;
  progress: number;
  wait: number;
  walkTime: number;
}

const DIRECTIONS: readonly [number, number, Facing][] = [[1, 0, 'right'], [-1, 0, 'left'], [0, 1, 'down'], [0, -1, 'up']];

export class IndoorWanderers {
  private area?: AreaRuntime;
  private walkers: Walker[] = [];
  /** 元の位置は、同じ部屋に戻ってきたときも最初の位置を使う。 */
  private readonly homes = new Map<string, { x: number; y: number }>();
  private playerIdle = 0;

  constructor(private readonly random: () => number = Math.random) {}

  /** 部屋が変わったら、その部屋の歩き回る人物を集め直す。 */
  private enter(area: AreaRuntime): void {
    this.area = area;
    this.walkers = area.interactions.filter(actor => isIndoorWanderer(area, actor)).map(actor => {
      const key = `${area.def.id}:${actor.id}`;
      if (!this.homes.has(key)) this.homes.set(key, { x: actor.x, y: actor.y });
      return { actor, home: this.homes.get(key)!, from: { x: actor.x, y: actor.y }, moving: false, progress: 0,
        wait: WAIT_MIN + this.random() * WAIT_SPREAD, walkTime: 0 };
    });
  }

  update(dt: number, area: AreaRuntime, player: { x: number; y: number }, paused: boolean, playerMoving = false): void {
    if (area !== this.area) { this.enter(area); this.playerIdle = 0; }
    this.playerIdle = playerMoving ? 0 : this.playerIdle + dt;
    if (paused || !this.walkers.length) return;
    const playerTile = { x: Math.floor(player.x / TILE), y: Math.floor(player.y / TILE) };
    for (const walker of this.walkers) {
      if (walker.moving) {
        walker.progress = Math.min(1, walker.progress + dt / STEP_SECONDS);
        walker.walkTime += dt;
        if (walker.progress >= 1) { walker.moving = false; walker.wait = WAIT_MIN + this.random() * WAIT_SPREAD; }
        continue;
      }
      walker.wait -= dt;
      if (walker.wait > 0 || this.playerIdle < PLAYER_IDLE_BEFORE_STEP) continue;
      walker.wait = WAIT_MIN + this.random() * WAIT_SPREAD;
      const options = DIRECTIONS.filter(([dx, dy]) => this.free(area, walker, walker.actor.x + dx, walker.actor.y + dy, playerTile));
      if (!options.length) continue;
      const [dx, dy, facing] = options[Math.floor(this.random() * options.length)];
      this.step(area, walker, walker.actor.x + dx, walker.actor.y + dy, facing);
    }
  }

  private free(area: AreaRuntime, walker: Walker, x: number, y: number, player: { x: number; y: number }): boolean {
    if (x < 0 || y < 0 || x >= area.width || y >= area.height) return false;
    if (Math.abs(x - walker.home.x) + Math.abs(y - walker.home.y) > RADIUS) return false;
    if (Math.abs(x - player.x) <= PLAYER_CLEARANCE && Math.abs(y - player.y) <= PLAYER_CLEARANCE) return false;
    const index = y * area.width + x;
    return !area.solid[index] && !area.portalAt.has(index) && !area.interactionAt.has(index);
  }

  /** 当たり判定と「しらべる」の位置を行き先へ移してから、見た目を滑らかに動かす。 */
  private step(area: AreaRuntime, walker: Walker, x: number, y: number, facing: Facing): void {
    const actor = walker.actor, before = actor.y * area.width + actor.x, after = y * area.width + x;
    area.interactionAt.delete(before); area.solid[before] = 0;
    area.interactionAt.set(after, actor); area.solid[after] = 1;
    walker.from = { x: actor.x, y: actor.y };
    actor.x = x; actor.y = y; actor.facing = facing;
    walker.moving = true; walker.progress = 0;
  }

  /** 描画に渡す人物。歩き回る人物は台本の人物として描き、元の静止した絵は隠す。 */
  decorate(view: RenderView): RenderView {
    if (view.area !== this.area || !this.walkers.length || view.scriptedActors) return view;
    const actors: ScriptedMapActor[] = this.walkers.map(walker => {
      const to = feetAtTile(walker.actor.x, walker.actor.y), from = feetAtTile(walker.from.x, walker.from.y);
      const t = walker.moving ? walker.progress : 1;
      return { id: walker.actor.id, sprite: walker.actor.sprite ?? 'friend', facing: walker.actor.facing ?? 'down',
        x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, moving: walker.moving, walkTime: walker.walkTime };
    });
    const wrapped = Object.create(view) as RenderView & { scriptedActors: ScriptedMapActor[]; hiddenActorIds: ReadonlySet<string> };
    Object.defineProperty(wrapped, 'scriptedActors', { value: actors });
    Object.defineProperty(wrapped, 'hiddenActorIds', { value: new Set(actors.map(actor => actor.id)) });
    return wrapped;
  }
}
