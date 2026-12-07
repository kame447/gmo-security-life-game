import { facingToHeading, type ViewHeading } from '../core/projection';
import type { InteractionDef } from '../core/types';
import type { Game } from '../session/game';
import type { Renderer } from '../render/renderer';
import { projectedCharacterSprite } from '../render/people/isometric';
import type { AreaRuntime } from '../world/runtime';
import { SCHOOL_ENTRANCES, type SchoolEntranceId } from '../story/experience/school-entrance';

const headings: readonly ViewHeading[] = ['up', 'right', 'down', 'left'].map(facing => facingToHeading(facing as 'up' | 'right' | 'down' | 'left'));

/** Prepare only the two upcoming rooms and the classmates' walking poses. */
export class SchoolRenderPreparation {
  private school?: SchoolEntranceId;
  private stage?: string;
  private classroom?: AreaRuntime;
  private classmates?: readonly InteractionDef[];
  private rooms: AreaRuntime[] = [];
  private roomIndex = 0;
  private walking?: Generator<void>;
  private walkingReady = false;

  constructor(private readonly game: Game, private readonly renderer: Renderer) {}

  get ready(): boolean { return this.roomIndex === this.rooms.length && this.walkingReady; }

  tick(school?: SchoolEntranceId): void {
    if (!school) {
      this.school = undefined; this.classroom = undefined; this.classmates = undefined;
      this.rooms = []; this.walking = undefined; this.walkingReady = false;
      return;
    }
    const config = SCHOOL_ENTRANCES[school];
    if (!this.game.area.def.id.startsWith(`${config.facilityId}-`)) return;
    const classroom = this.game.world.areas.get(config.classroom);
    const corridor = this.game.world.areas.get(`${config.facilityId}-corridor-1f`);
    const gym = this.game.world.areas.get(config.gym);
    if (!classroom || !corridor || !gym) return;
    const stage = this.renderer.lifeStage;
    if (this.school !== school || this.stage !== stage || this.classroom !== classroom ||
        this.classmates !== classroom.interactions || this.rooms[0] !== gym || this.rooms[1] !== corridor) {
      this.school = school; this.stage = stage; this.classroom = classroom;
      this.classmates = classroom.interactions; this.rooms = [gym, corridor]; this.roomIndex = 0;
      this.walking = this.walkingPoses(classroom, stage);
      this.walkingReady = false;
    }
    const deadline = performance.now() + 2;
    while (this.roomIndex < this.rooms.length) {
      const remaining = deadline - performance.now();
      if (remaining <= 0 || !this.renderer.prepare(this.rooms[this.roomIndex], remaining)) return;
      this.roomIndex++;
    }
    while (!this.walkingReady && performance.now() < deadline) this.walkingReady = !!this.walking?.next().done;
  }

  private *walkingPoses(classroom: AreaRuntime, stage: string | undefined): Generator<void> {
    for (const actor of classroom.interactions) {
      if (actor.kind !== 'npc') continue;
      const sprite = (actor.sprite ?? 'friend').replace('-seated', '');
      // Character profiles and their cached poses stay the same across these rooms.
      for (const heading of headings) for (let frame = 0; frame < 4; frame++) {
        projectedCharacterSprite(sprite, { heading, action: 'walk', frame, stage, actorId: actor.id });
        yield;
      }
    }
  }
}
